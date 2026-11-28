import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { PlatformConfigService } from '../config/config.service';
import { SmsParserService } from '../sms-gateway/sms-parser.service';
import { TelegramService } from '../telegram/telegram.service';
import { randomUUID, randomBytes } from 'crypto';

@Injectable()
export class DepositsWithdrawalsService {
  private readonly logger = new Logger(DepositsWithdrawalsService.name);

  constructor(
    private prisma: PrismaService,
    private walletService: WalletService,
    private configService: PlatformConfigService,
    private smsParser: SmsParserService,
    private telegram: TelegramService,
  ) {}

  /**
   * Generate a short, unique deposit reference code.
   * 6 alphanumeric chars, collision-checked against active pending references.
   */
  private async generateDepositReference(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const ref = randomBytes(3).toString('hex').toUpperCase();
      const exists = await this.prisma.depositRequest.findFirst({
        where: {
          depositReference: ref,
          status: { in: ['pending_match', 'manual_review'] },
        },
      });
      if (!exists) return ref;
    }
    throw new BadRequestException('Failed to generate unique reference. Please try again.');
  }

  /**
   * Initiate a new deposit. Creates a deposit request for the user to submit proof against.
   * Reference code removed — matching uses amount + txnId + timestamp.
   */
  async initiateDeposit(
    userId: string,
    amount: number,
    paymentMethod: string,
  ) {
    const limits = await this.configService.getConfigLimits();
    const decimalAmount = new Decimal(amount);

    if (decimalAmount.lt(limits.min_deposit)) {
      throw new BadRequestException(`Minimum deposit is ${limits.min_deposit}`);
    }
    if (decimalAmount.gt(limits.max_deposit)) {
      throw new BadRequestException(`Maximum deposit is ${limits.max_deposit}`);
    }

    // Auto-expire overdue pending_match drafts
    await this.prisma.depositRequest.updateMany({
      where: {
        userId,
        status: 'pending_match',
        expiresAt: { lte: new Date() },
      },
      data: { status: 'expired' },
    });

    // Rate limit: max 3 active submitted requests per user
    const activeCount = await this.prisma.depositRequest.count({
      where: {
        userId,
        OR: [
          { status: 'manual_review' },
          {
            status: 'pending_match',
            expiresAt: { gt: new Date() },
            OR: [
              { userSmsText: { not: null } },
              { proofFileUrl: { not: null } },
            ],
          },
        ],
      },
    });

    if (activeCount >= 3) {
      throw new BadRequestException(
        'You have too many pending deposit requests. Please wait for existing ones to complete.',
      );
    }

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    // Use a simple unique reference (no user-visible code needed)
    const depositReference = `dep_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    const depositRequest = await this.prisma.depositRequest.create({
      data: {
        userId,
        paymentMethod,
        claimedAmount: decimalAmount,
        depositReference,
        status: 'pending_match',
        expiresAt,
      },
    });

    // Get receiving account info for the payment method
    const receivingAccount = this.getReceivingAccount(paymentMethod);

    return {
      depositRequestId: depositRequest.id,
      amount: amount.toString(),
      paymentMethod,
      receivingAccount,
      expiresAt,
    };
  }

  /**
   * User confirms they've made the payment (submits SMS text or screenshot).
   * New flow: parses SMS inline, creates deposit with parsed fields pre-populated.
   * SMS-based → pending_match (waits for bank SMS via SMSGate)
   * Screenshot-based → manual_review (admin approval)
   */
  async confirmDeposit(
    userId: string,
    depositRequestId: string,
    proofType: 'sms_text' | 'screenshot',
    proofContent?: string,
    proofFileUrl?: string,
  ) {
    const depositRequest = await this.prisma.depositRequest.findUnique({
      where: { id: depositRequestId },
    });

    if (!depositRequest) {
      throw new BadRequestException('Deposit request not found');
    }

    if (depositRequest.userId !== userId) {
      throw new BadRequestException('Unauthorized');
    }

    if (depositRequest.status !== 'pending_match') {
      throw new BadRequestException('Deposit request is no longer pending');
    }

    if (new Date() > depositRequest.expiresAt) {
      await this.prisma.depositRequest.update({
        where: { id: depositRequestId },
        data: { status: 'expired' },
      });
      throw new BadRequestException('Deposit request has expired. Please initiate a new one.');
    }

    let newStatus: 'pending_match' | 'manual_review' = 'pending_match';
    let manualReviewNote: string | null = null;

    // Parse user proof and store structured fields
    if (proofType === 'sms_text' && proofContent) {
      const parsed = this.smsParser.parse(proofContent);

      await this.prisma.depositRequest.update({
        where: { id: depositRequestId },
        data: {
          userSmsText: proofContent,
          userParsedAmount: parsed.amount ? new Decimal(parsed.amount) : null,
          userParsedTxnId: parsed.txnId,
          userParsedRecipient: parsed.recipient,
          userParsedTime: parsed.timestamp,
        },
      });
      // SMS-based: stays pending_match, waits for bank SMS
      newStatus = 'pending_match';
    }

    if (proofType === 'screenshot' && proofFileUrl) {
      await this.prisma.depositRequest.update({
        where: { id: depositRequestId },
        data: {
          proofFileUrl,
          manualReviewNote: 'Screenshot uploaded — awaiting admin review',
        },
      });
      // Screenshot-based: goes to manual review
      newStatus = 'manual_review';
      manualReviewNote = 'Screenshot uploaded — awaiting admin review';
    }

    // Update status
    await this.prisma.depositRequest.update({
      where: { id: depositRequestId },
      data: { status: newStatus, manualReviewNote },
    });

    const parsed = proofType === 'sms_text' && proofContent
      ? this.smsParser.parse(proofContent)
      : null;

    // Send notifications
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { telegramId: true, firstName: true, lastName: true, username: true },
      });

      const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Unknown';
      const amountStr = depositRequest.claimedAmount.toString();

      if (user?.telegramId && newStatus === 'pending_match') {
        await this.telegram.notifyUserDepositPending(
          Number(user.telegramId),
          amountStr,
        );
      }

      // Notify admin group for both screenshot and SMS deposit requests
      await this.telegram.postDepositRequest({
        depositId: depositRequestId,
        depositReference: depositRequest.depositReference,
        userId,
        userName,
        username: user?.username,
        telegramId: user?.telegramId?.toString() ?? null,
        amount: amountStr,
        paymentMethod: depositRequest.paymentMethod,
        proofType,
        proofFileUrl: proofFileUrl || depositRequest.proofFileUrl,
        parsedTxnId: parsed?.txnId ?? null,
        score: 0,
        smsText: proofType === 'sms_text' && proofContent ? proofContent : '',
        matchBreakdown: 'N/A',
        status: newStatus === 'manual_review' ? 'pending_review' : 'pending_match',
      });
    } catch (err) {
      // Don't fail the deposit if notification fails
      this.logger.warn(`Failed to send deposit notification: ${err.message}`);
    }

    return {
      depositRequestId,
      status: newStatus,
      parsed,
      message: newStatus === 'pending_match'
        ? 'Verifying your deposit. Please wait...'
        : 'Your deposit is pending admin review.',
    };
  }

  /**
   * Parse SMS text and return extracted fields (preview before confirmation).
   * Used by frontend to show user what will be submitted.
   */
  parseSmsPreview(smsText: string) {
    return this.smsParser.parse(smsText);
  }

  /**
   * Get deposit request status for polling.
   */
  async getDepositStatus(depositRequestId: string, userId: string) {
    const deposit = await this.prisma.depositRequest.findUnique({
      where: { id: depositRequestId },
      select: {
        id: true,
        status: true,
        matchScore: true,
        matchedAt: true,
        claimedAmount: true,
        expiresAt: true,
        userId: true,
      },
    });

    if (!deposit) {
      throw new BadRequestException('Deposit request not found');
    }

    if (deposit.userId !== userId) {
      throw new BadRequestException('Unauthorized');
    }

    // Auto-expire if past expiration
    if (deposit.status === 'pending_match' && new Date() > deposit.expiresAt) {
      await this.prisma.depositRequest.update({
        where: { id: depositRequestId },
        data: { status: 'expired' },
      });
      return { status: 'expired', matchScore: null, matchedAt: null };
    }

    return {
      status: deposit.status,
      matchScore: deposit.matchScore,
      matchedAt: deposit.matchedAt,
    };
  }

  /**
   * Get receiving account info for a payment method.
   */
  private getReceivingAccount(paymentMethod: string) {
    const accounts: Record<string, { number: string; name: string; holder: string }> = {
      telebirr: { number: '0952052542', name: 'TeleBirr', holder: 'Samuel Girma' },
      cbe: { number: '1000280112047', name: 'CBE', holder: 'Samuel Girma' },
      'cbe-birr': { number: '0951749796', name: 'CBE Birr', holder: 'Samuel Girma' },
    };
    return accounts[paymentMethod] || null;
  }

  /**
   * Request a deposit (legacy flow with manual approval).
   * Kept for backward compatibility.
   */
  async requestDeposit(
    userId: string,
    amount: number,
    paymentMethod: string,
    paymentRef: string,
    proofType: string,
    proofContent?: string,
    proofFileUrl?: string,
  ) {
    const limits = await this.configService.getConfigLimits();
    const decimalAmount = new Decimal(amount);

    if (decimalAmount.lt(limits.min_deposit)) {
      throw new BadRequestException(
        `Minimum deposit is ${limits.min_deposit}`,
      );
    }
    if (decimalAmount.gt(limits.max_deposit)) {
      throw new BadRequestException(
        `Maximum deposit is ${limits.max_deposit}`,
      );
    }

    // Check if payment reference has been used before
    const existingRef = await this.prisma.walletTransaction.findFirst({
      where: {
        paymentRef,
        type: 'deposit',
        status: { in: ['pending', 'confirmed'] },
      },
    });

    if (existingRef) {
      throw new BadRequestException(
        'This payment reference has already been used. Please use a unique reference number from your receipt.',
      );
    }

    const referenceId = `dep_${randomUUID()}`;

    const transaction = await this.walletService.createPendingTransaction(
      userId,
      'deposit',
      decimalAmount,
      'deposit',
      referenceId,
      paymentMethod,
      paymentRef,
      proofType,
      proofContent,
      proofFileUrl,
    );

    return {
      transactionId: transaction.id,
      referenceId,
      amount: amount.toString(),
      paymentMethod,
      paymentRef,
      proofType,
      status: 'pending',
      message:
        'Deposit request created. An admin will review and approve your deposit.',
    };
  }

  /**
   * Request a withdrawal. Creates a pending transaction requiring admin approval.
   */
  async requestWithdrawal(
    userId: string,
    amount: number,
    paymentMethod?: string,
    accountName?: string,
    accountNumber?: string,
  ) {
    const limits = await this.configService.getConfigLimits();
    const decimalAmount = new Decimal(amount);

    if (decimalAmount.lt(limits.min_withdraw)) {
      throw new BadRequestException(
        `Minimum withdrawal is ${limits.min_withdraw}`,
      );
    }
    if (decimalAmount.gt(limits.max_withdraw)) {
      throw new BadRequestException(
        `Maximum withdrawal is ${limits.max_withdraw}`,
      );
    }

    // Check daily withdrawal limit
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dailyWithdrawn = await this.prisma.walletTransaction.aggregate({
      where: {
        userId,
        type: 'withdraw',
        status: { in: ['pending', 'confirmed'] },
        createdAt: { gte: today },
      },
      _sum: { amount: true },
    });

    const totalWithdrawn = new Decimal(dailyWithdrawn._sum.amount || 0).abs();
    if (totalWithdrawn.plus(decimalAmount).gt(limits.daily_withdraw_limit)) {
      throw new BadRequestException(
        `Daily withdrawal limit of ${limits.daily_withdraw_limit} exceeded. Remaining: ${limits.daily_withdraw_limit - totalWithdrawn.toNumber()}`,
      );
    }

    // Check sufficient balance (including other pending withdrawals)
    const [balance, pendingWithdrawals] = await Promise.all([
      this.walletService.getBalance(userId),
      this.prisma.walletTransaction.aggregate({
        where: { userId, type: 'withdraw', status: 'pending' },
        _sum: { amount: true },
      }),
    ]);
    const reservedPending = new Decimal(pendingWithdrawals._sum.amount || 0).abs();
    if (new Decimal(balance).minus(reservedPending).lt(decimalAmount)) {
      throw new BadRequestException('Insufficient balance (including pending withdrawals)');
    }

    const referenceId = `wth_${randomUUID()}`;

    const transaction = await this.walletService.createPendingTransaction(
      userId,
      'withdraw',
      decimalAmount.negated(),
      'withdraw',
      referenceId,
      paymentMethod,
      accountNumber,
      paymentMethod ? 'bank_transfer' : undefined,
      accountName,
    );

    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { telegramId: true, firstName: true, lastName: true, username: true, balance: true },
      });
      const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Unknown';

      await this.telegram.postWithdrawalRequest({
        transactionId: transaction.id,
        referenceId,
        userId,
        userName,
        username: user?.username,
        telegramId: user?.telegramId?.toString() ?? null,
        currentBalance: (user?.balance ?? balance).toString(),
        amount: amount.toString(),
        paymentMethod: paymentMethod || null,
        accountName: accountName || null,
        accountNumber: accountNumber || null,
      });
    } catch (err) {
      this.logger.warn(`Failed to send withdrawal notification: ${err.message}`);
    }

    return {
      transactionId: transaction.id,
      referenceId,
      amount: amount.toString(),
      status: 'pending',
      message:
        'Withdrawal request created. An admin will review and approve your withdrawal.',
    };
  }

  /**
   * Admin: approve a pending deposit.
   */
  async approveDeposit(referenceId: string) {
    const result = await this.walletService.confirmTransaction(referenceId);
    return {
      transaction: result.transaction,
      newBalance: result.newBalance.toString(),
    };
  }

  /**
   * Admin: reject a pending deposit.
   */
  async rejectDeposit(referenceId: string, reason?: string) {
    return this.walletService.rejectTransaction(referenceId, reason);
  }

  /**
   * Admin: approve a pending withdrawal.
   * This debits the user's balance.
   */
  async approveWithdrawal(referenceId: string) {
    const pending = await this.prisma.walletTransaction.findUnique({
      where: { referenceId },
    });

    if (!pending) {
      throw new BadRequestException('Transaction not found');
    }

    if (pending.status !== 'pending') {
      throw new BadRequestException('Transaction already processed');
    }

    // Debit the user's balance
    const result = await this.walletService.debit(
      pending.userId,
      pending.amount.abs(),
      'withdraw',
      `wth_confirm_${referenceId}`,
    );

    // Mark original as confirmed
    await this.prisma.walletTransaction.update({
      where: { referenceId },
      data: { status: 'confirmed' },
    });

    try {
      const user = await this.prisma.user.findUnique({
        where: { id: pending.userId },
        select: { telegramId: true },
      });
      if (user?.telegramId) {
        await this.telegram.notifyUserWithdrawalSucceeded(
          Number(user.telegramId),
          pending.amount.abs().toString(),
          pending.paymentMethod,
        );
      }
    } catch (err) {
      this.logger.warn(`Failed to notify user of withdrawal approval: ${err.message}`);
    }

    return {
      transaction: result.transaction,
      newBalance: result.newBalance.toString(),
    };
  }

  /**
   * Admin: reject a pending withdrawal.
   */
  async rejectWithdrawal(referenceId: string, reason?: string) {
    const rejected = await this.walletService.rejectTransaction(referenceId, reason);

    try {
      const user = await this.prisma.user.findUnique({
        where: { id: rejected.userId },
        select: { telegramId: true },
      });
      if (user?.telegramId) {
        await this.telegram.notifyUserWithdrawalRejected(
          Number(user.telegramId),
          rejected.amount.abs().toString(),
          reason,
        );
      }
    } catch (err) {
      this.logger.warn(`Failed to notify user of withdrawal rejection: ${err.message}`);
    }

    return rejected;
  }

  /**
   * Channel bot: approve a pending withdrawal by transaction ID or referenceId.
   */
  async approveWithdrawalById(idOrRef: string) {
    const tx = await this.prisma.walletTransaction.findFirst({
      where: {
        type: 'withdraw',
        OR: [{ id: idOrRef }, { referenceId: idOrRef }],
      },
    });
    if (!tx) {
      throw new NotFoundException('Withdrawal request not found');
    }
    return this.approveWithdrawal(tx.referenceId);
  }

  /**
   * Channel bot: reject a pending withdrawal by transaction ID or referenceId.
   */
  async rejectWithdrawalById(idOrRef: string, reason?: string) {
    const tx = await this.prisma.walletTransaction.findFirst({
      where: {
        type: 'withdraw',
        OR: [{ id: idOrRef }, { referenceId: idOrRef }],
      },
    });
    if (!tx) {
      throw new NotFoundException('Withdrawal request not found');
    }
    return this.rejectWithdrawal(tx.referenceId, reason);
  }

  /**
   * Admin: get all pending deposits.
   */
  async getPendingDeposits() {
    return this.prisma.walletTransaction.findMany({
      where: { type: 'deposit', status: 'pending' },
      include: { user: { select: { id: true, username: true, firstName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Admin: get all pending withdrawals.
   */
  async getPendingWithdrawals() {
    return this.prisma.walletTransaction.findMany({
      where: { type: 'withdraw', status: 'pending' },
      include: { user: { select: { id: true, username: true, firstName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Admin: get deposit requests pending manual review.
   */
  async getPendingDepositRequests() {
    return this.prisma.depositRequest.findMany({
      where: { status: 'manual_review' },
      include: {
        user: { select: { id: true, username: true, firstName: true } },
        matchedSms: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Admin: get unmatched/expired deposit requests.
   */
  async getUnmatchedDepositRequests() {
    return this.prisma.depositRequest.findMany({
      where: { status: { in: ['unmatched', 'expired'] } },
      include: {
        user: { select: { id: true, username: true, firstName: true } },
        matchedSms: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Admin: manually approve a deposit request.
   */
  async approveDepositRequest(depositRequestId: string) {
    const depositRequest = await this.prisma.depositRequest.findUnique({
      where: { id: depositRequestId },
      include: { user: { select: { telegramId: true } } },
    });

    if (!depositRequest) {
      throw new BadRequestException('Deposit request not found');
    }

    if (depositRequest.status === 'confirmed') {
      throw new BadRequestException('Deposit request is already confirmed');
    }

    if (
      !['manual_review', 'pending_match', 'unmatched', 'flagged_duplicate'].includes(
        depositRequest.status,
      )
    ) {
      throw new BadRequestException('Deposit request is not pending review');
    }

    // Create wallet transaction and credit
    const walletRef = `sms_dep_${depositRequest.depositReference}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.depositRequest.update({
        where: { id: depositRequestId },
        data: {
          status: 'confirmed',
          matchedAt: new Date(),
          matchConfidence: 'manual',
        },
      });

      await tx.walletTransaction.create({
        data: {
          userId: depositRequest.userId,
          type: 'deposit',
          amount: depositRequest.claimedAmount,
          balanceAfter: 0,
          status: 'pending',
          reason: 'sms_manual_approval',
          referenceId: walletRef,
          paymentMethod: depositRequest.paymentMethod,
        },
      });
    });

    await this.walletService.confirmTransaction(walletRef);

    try {
      if (depositRequest.user?.telegramId) {
        await this.telegram.notifyUserDepositCredited(
          Number(depositRequest.user.telegramId),
          depositRequest.claimedAmount.toString(),
        );
      }
    } catch (err) {
      this.logger.warn(`Failed to notify user of deposit approval: ${err.message}`);
    }

    return {
      depositRequestId,
      status: 'confirmed',
      amount: depositRequest.claimedAmount.toString(),
      message: 'Deposit request approved and credited to user.',
    };
  }

  /**
   * Admin: reject a deposit request.
   */
  async rejectDepositRequest(depositRequestId: string, reason?: string) {
    const depositRequest = await this.prisma.depositRequest.findUnique({
      where: { id: depositRequestId },
      include: { user: { select: { telegramId: true } } },
    });

    if (!depositRequest) {
      throw new BadRequestException('Deposit request not found');
    }

    if (depositRequest.status === 'confirmed') {
      throw new BadRequestException('Deposit request is already confirmed');
    }

    const updated = await this.prisma.depositRequest.update({
      where: { id: depositRequestId },
      data: {
        status: 'unmatched',
        manualReviewNote: reason || 'Rejected by admin',
      },
    });

    try {
      if (depositRequest.user?.telegramId) {
        await this.telegram.notifyUserDepositRejected(
          Number(depositRequest.user.telegramId),
          depositRequest.claimedAmount.toString(),
          reason,
        );
      }
    } catch (err) {
      this.logger.warn(`Failed to notify user of deposit rejection: ${err.message}`);
    }

    return updated;
  }

  /**
   * Admin: get unmatched active deposit requests (for manual match).
   */
  async getUnmatchedActiveDepositRequests() {
    const deposits = await this.prisma.depositRequest.findMany({
      where: {
        status: { in: ['pending_match', 'manual_review', 'unmatched'] },
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        user: { select: { id: true, username: true, firstName: true } },
      },
    });
    return deposits.map((d) => ({
      ...d,
      claimedAmount: d.claimedAmount.toString(),
      userParsedAmount: d.userParsedAmount?.toString() ?? null,
    }));
  }

  /**
   * Admin: manually match an SMS log entry to a deposit request.
   * Links the bank SMS to a pending deposit, credits the user.
   */
  async manualMatchSmsToDeposit(smsLogId: string, depositRequestId: string) {
    const smsLog = await this.prisma.rawSmsLog.findUnique({ where: { id: smsLogId } });
    if (!smsLog) throw new NotFoundException('SMS log entry not found');
    if (!smsLog.parsedAmount) throw new BadRequestException('SMS has no parsed amount');

    const deposit = await this.prisma.depositRequest.findUnique({
      where: { id: depositRequestId },
      include: { user: { select: { id: true, telegramId: true, firstName: true } } },
    });
    if (!deposit) throw new NotFoundException('Deposit request not found');
    if (deposit.status === 'confirmed') throw new BadRequestException('Deposit already confirmed');

    const smsAmount = Number(smsLog.parsedAmount);
    const depositAmount = Number(deposit.claimedAmount);

    // Confirm the deposit
    await this.prisma.depositRequest.update({
      where: { id: depositRequestId },
      data: {
        status: 'confirmed',
        matchedSmsId: smsLogId,
        matchConfidence: 'manual',
        matchScore: 100,
        bankParsedAmount: smsLog.parsedAmount,
        bankParsedTxnId: smsLog.parsedTxnId,
        bankParsedSender: smsLog.parsedSender,
        bankParsedTime: smsLog.parsedTimestamp,
        matchedAt: new Date(),
      },
    });

    // Credit the user's wallet
    const walletRef = `sms_manual_${deposit.depositReference}`;
    await this.walletService.credit(
      deposit.userId,
      deposit.claimedAmount,
      walletRef,
      `manual_sms_match`,
    );

    // Notify user
    if (deposit.user.telegramId) {
      await this.telegram.notifyUserDepositCredited(
        Number(deposit.user.telegramId),
        deposit.claimedAmount.toString(),
      );
    }

    return {
      success: true,
      smsLogId,
      depositRequestId,
      amount: deposit.claimedAmount.toString(),
      smsAmount,
      matchType: 'manual',
    };
  }

  /**
   * Admin: get raw SMS log.
   */
  async getRawSmsLog() {
    const logs = await this.prisma.rawSmsLog.findMany({
      orderBy: { receivedAt: 'desc' },
      take: 100,
      include: {
        depositRequests: {
          include: {
            user: { select: { id: true, username: true, firstName: true } },
          },
        },
      },
    });
    return logs.map((log) => ({
      ...log,
      parsedAmount: log.parsedAmount?.toString() ?? null,
      depositRequests: log.depositRequests.map((d) => ({
        ...d,
        claimedAmount: d.claimedAmount.toString(),
        userParsedAmount: d.userParsedAmount?.toString() ?? null,
        bankParsedAmount: d.bankParsedAmount?.toString() ?? null,
      })),
    }));
  }

  /**
   * Admin: get analytics — total deposits, system balance, user count, etc.
   */
  async getAnalytics() {
    const [
      totalUsers,
      totalDeposits,
      totalWithdrawals,
      pendingDeposits,
      pendingWithdrawals,
      confirmedDeposits,
      confirmedWithdrawals,
      systemBalance,
      totalBets,
      totalWins,
    ] = await Promise.all([
      this.prisma.user.count({ where: { status: 'active' } }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'deposit', status: 'confirmed' },
        _sum: { amount: true },
        _count: true,
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'withdraw', status: 'confirmed' },
        _sum: { amount: true },
        _count: true,
      }),
      this.prisma.depositRequest.count({
        where: { status: { in: ['pending_match', 'manual_review'] } },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'pending' },
      }),
      this.prisma.depositRequest.count({
        where: { status: 'confirmed' },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'confirmed' },
      }),
      this.prisma.user.aggregate({
        _sum: { balance: true },
      }),
      this.prisma.bet.aggregate({
        _sum: { amount: true },
        _count: true,
      }),
      this.prisma.bet.aggregate({
        where: { status: 'won' },
        _sum: { payout: true },
        _count: true,
      }),
    ]);

    const totalDeposited = new Decimal(totalDeposits._sum.amount?.toString() || '0');
    const totalWithdrawn = new Decimal(totalWithdrawals._sum.amount?.toString() || '0').abs();
    const totalBetAmount = new Decimal(totalBets._sum.amount?.toString() || '0');
    const totalWonAmount = new Decimal(totalWins._sum.payout?.toString() || '0');
    const userBalanceSum = new Decimal(systemBalance._sum.balance?.toString() || '0');

    return {
      users: {
        total: totalUsers,
      },
      deposits: {
        totalConfirmed: totalDeposits._count,
        totalAmount: totalDeposited.toString(),
        pendingCount: pendingDeposits,
      },
      withdrawals: {
        totalConfirmed: confirmedWithdrawals,
        totalAmount: totalWithdrawn.toString(),
        pendingCount: pendingWithdrawals,
      },
      games: {
        totalBets: totalBets._count,
        totalBetAmount: totalBetAmount.toString(),
        totalWins: totalWins._count,
        totalWonAmount: totalWonAmount.toString(),
        houseEdge: totalBetAmount.minus(totalWonAmount).toString(),
      },
      system: {
        userBalanceTotal: userBalanceSum.toString(),
        netDeposits: totalDeposited.minus(totalWithdrawn).toString(),
      },
    };
  }

  /**
   * Admin: get ALL deposit requests (any status).
   */
  async getAllDepositRequests(limit = 100) {
    const deposits = await this.prisma.depositRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        user: { select: { id: true, username: true, firstName: true } },
      },
    });
    return deposits.map((d) => ({
      ...d,
      claimedAmount: d.claimedAmount.toString(),
      userParsedAmount: d.userParsedAmount?.toString() ?? null,
      bankParsedAmount: d.bankParsedAmount?.toString() ?? null,
    }));
  }

  /**
   * Admin: get ALL wallet transactions (any status).
   */
  async getAllTransactions(limit = 100) {
    return this.prisma.walletTransaction.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        user: { select: { id: true, username: true, firstName: true } },
      },
    });
  }
}
