import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { TelegramService } from '../telegram/telegram.service';
import { SmsParserService, ParsedSmsFields } from './sms-parser.service';
import { Decimal } from '@prisma/client/runtime/library';

interface IncomingSms {
  sender: string;
  body: string;
  receivedAt: Date;
  deviceId?: string;
  rawMessage?: any;
  messageId?: string;
}

export interface ProcessResult {
  smsLogId: string;
  parsed: boolean;
  matched: boolean;
  depositRequestId: string | null;
  autoApproved: boolean;
  matchScore: number;
  reason?: string;
}

@Injectable()
export class SmsGatewayService {
  private readonly logger = new Logger(SmsGatewayService.name);

  constructor(
    private prisma: PrismaService,
    private walletService: WalletService,
    private telegram: TelegramService,
    private smsParser: SmsParserService,
  ) {}

  async processIncomingSms(sms: IncomingSms): Promise<ProcessResult> {
    // Step 1: Log raw SMS (immutable audit trail)
    const rawLog = await this.prisma.rawSmsLog.create({
      data: {
        sender: sms.sender,
        body: sms.body,
        receivedAt: sms.receivedAt,
        deviceId: sms.deviceId,
        parsed: false,
      },
    });

    this.logger.log(`Raw SMS logged: ${rawLog.id} from ${sms.sender}`);

    // Step 2: Parse SMS to extract structured fields
    const bankParsed = this.smsParser.parse(sms.body);

    if (!bankParsed.amount) {
      this.logger.warn(`Could not extract amount from SMS from ${sms.sender}`);
      await this.prisma.rawSmsLog.update({
        where: { id: rawLog.id },
        data: { parsed: false, parserUsed: 'no_amount' },
      });
      return {
        smsLogId: rawLog.id,
        parsed: false,
        matched: false,
        depositRequestId: null,
        autoApproved: false,
        matchScore: 0,
        reason: 'no_amount_extracted',
      };
    }

    this.logger.log(`SMS parsed: amount=${bankParsed.amount}, txnId=${bankParsed.txnId}, sender=${bankParsed.sender}`);

    // Store parsed fields on the raw log
    await this.prisma.rawSmsLog.update({
      where: { id: rawLog.id },
      data: {
        parsed: true,
        parserUsed: 'sms_parser_service',
        parsedAmount: bankParsed.amount ? new Decimal(bankParsed.amount) : null,
        parsedTxnId: bankParsed.txnId || null,
        parsedSender: bankParsed.sender || null,
        parsedTimestamp: bankParsed.timestamp || null,
      },
    });

    // Step 3: Find all pending deposit_requests where user has submitted proof
    const candidates = await this.prisma.depositRequest.findMany({
      where: {
        status: 'pending_match',
        expiresAt: { gt: new Date() },
        userSmsText: { not: null },
      },
      include: { user: { select: { id: true, telegramId: true, firstName: true, username: true } } },
      orderBy: { createdAt: 'desc' },
    });

    if (candidates.length === 0) {
      this.logger.log('No pending deposits with user proof found');
      return {
        smsLogId: rawLog.id,
        parsed: true,
        matched: false,
        depositRequestId: null,
        autoApproved: false,
        matchScore: 0,
        reason: 'no_candidates',
      };
    }

    // Step 4: Score each candidate against bank SMS
    let bestMatch: { deposit: typeof candidates[0]; score: number; breakdown: string } | null = null;

    for (const deposit of candidates) {
      const score = this.calculateMatchScore(bankParsed, deposit);
      if (score.total > (bestMatch?.score || 0)) {
        bestMatch = { deposit, score: score.total, breakdown: score.breakdown };
      }
    }

    if (!bestMatch || bestMatch.score === 0) {
      this.logger.log(`No match found among ${candidates.length} candidates`);

      // Post alert about unmatched SMS
      await this.telegram.postAlert(
        `Unmatched bank SMS received:\nAmount: $${bankParsed.amount}\nFrom: ${bankParsed.sender || sms.sender}\nTxnID: ${bankParsed.txnId || 'N/A'}\n\nNo pending deposit requests match this payment.`,
      );

      return {
        smsLogId: rawLog.id,
        parsed: true,
        matched: false,
        depositRequestId: null,
        autoApproved: false,
        matchScore: 0,
        reason: 'no_match',
      };
    }

    const { deposit, score, breakdown } = bestMatch;

    // Step 5: Determine action based on score
    if (score >= 80) {
      // High confidence — auto-approve
      await this.autoApproveDeposit(deposit, bankParsed, rawLog.id, score);

      await this.telegram.postAutoApproval({
        depositId: deposit.id,
        depositReference: deposit.depositReference,
        userId: deposit.userId,
        userName: deposit.user.firstName || deposit.user.username || 'Unknown',
        username: deposit.user.username,
        telegramId: deposit.user.telegramId?.toString() ?? null,
        amount: deposit.claimedAmount.toString(),
        paymentMethod: deposit.paymentMethod,
        proofType: 'sms_text',
        parsedTxnId: bankParsed.txnId,
        score,
        smsText: sms.body.substring(0, 300),
        matchBreakdown: breakdown,
        status: 'auto_approved',
      });

      // Notify user
      if (deposit.user.telegramId) {
        await this.telegram.notifyUserDepositCredited(
          Number(deposit.user.telegramId),
          deposit.claimedAmount.toString(),
        );
      }

      return {
        smsLogId: rawLog.id,
        parsed: true,
        matched: true,
        depositRequestId: deposit.id,
        autoApproved: true,
        matchScore: score,
      };
    }

    if (score >= 50) {
      // Medium confidence — flag for manual review
      await this.prisma.depositRequest.update({
        where: { id: deposit.id },
        data: {
          status: 'manual_review',
          matchedSmsId: rawLog.id,
          matchConfidence: 'score_medium',
          matchScore: score,
          bankParsedAmount: new Decimal(bankParsed.amount),
          bankParsedTxnId: bankParsed.txnId,
          bankParsedSender: bankParsed.sender,
          bankParsedTime: bankParsed.timestamp,
          providerTxnId: bankParsed.txnId,
        },
      });

      await this.telegram.postDepositRequest({
        depositId: deposit.id,
        depositReference: deposit.depositReference,
        userId: deposit.userId,
        userName: deposit.user.firstName || deposit.user.username || 'Unknown',
        username: deposit.user.username,
        telegramId: deposit.user.telegramId?.toString() ?? null,
        amount: deposit.claimedAmount.toString(),
        paymentMethod: deposit.paymentMethod,
        proofType: 'sms_text',
        parsedTxnId: bankParsed.txnId,
        score,
        smsText: sms.body.substring(0, 300),
        matchBreakdown: breakdown,
        status: 'pending_review',
      });

      // Notify user
      if (deposit.user.telegramId) {
        await this.telegram.notifyUserDepositPending(
          Number(deposit.user.telegramId),
          deposit.claimedAmount.toString(),
        );
      }

      return {
        smsLogId: rawLog.id,
        parsed: true,
        matched: true,
        depositRequestId: deposit.id,
        autoApproved: false,
        matchScore: score,
        reason: 'manual_review',
      };
    }

    // Low confidence — suspicious
    await this.prisma.depositRequest.update({
      where: { id: deposit.id },
      data: {
        status: 'manual_review',
        matchedSmsId: rawLog.id,
        matchConfidence: 'score_low',
        matchScore: score,
        bankParsedAmount: new Decimal(bankParsed.amount),
        bankParsedTxnId: bankParsed.txnId,
        bankParsedSender: bankParsed.sender,
        bankParsedTime: bankParsed.timestamp,
        manualReviewNote: `Low match score (${score}/100). Possible mismatch.`,
      },
    });

    await this.telegram.postDepositRequest({
      depositId: deposit.id,
      depositReference: deposit.depositReference,
      userId: deposit.userId,
      userName: deposit.user.firstName || deposit.user.username || 'Unknown',
      username: deposit.user.username,
      telegramId: deposit.user.telegramId?.toString() ?? null,
      amount: deposit.claimedAmount.toString(),
      paymentMethod: deposit.paymentMethod,
      proofType: 'sms_text',
      parsedTxnId: bankParsed.txnId,
      score,
      smsText: sms.body.substring(0, 300),
      matchBreakdown: breakdown,
      status: 'suspicious',
    });

    return {
      smsLogId: rawLog.id,
      parsed: true,
      matched: true,
      depositRequestId: deposit.id,
      autoApproved: false,
      matchScore: score,
      reason: 'suspicious',
    };
  }

  /**
   * Calculate match score between bank SMS and a deposit request.
   * Returns total score (0-100) and breakdown.
   * Scoring: Amount (40) + TxnId (35) + Timestamp (15) + Buffer (10) = 100
   */
  private calculateMatchScore(
    bankParsed: ParsedSmsFields,
    deposit: {
      claimedAmount: Decimal;
      userParsedAmount: Decimal | null;
      userParsedTxnId: string | null;
      userParsedRecipient: string | null;
      userParsedTime: Date | null;
      paymentMethod: string;
    },
  ): { total: number; breakdown: string } {
    let score = 0;
    const parts: string[] = [];

    // Amount matching (40 points max)
    const bankAmount = bankParsed.amount;
    const claimedAmount = Number(deposit.claimedAmount);
    const userAmount = deposit.userParsedAmount ? Number(deposit.userParsedAmount) : null;

    if (bankAmount && bankAmount === claimedAmount) {
      score += 40;
      parts.push(`Amount exact match (+40): ${bankAmount} == ${claimedAmount}`);
    } else if (bankAmount && userAmount && Math.abs(bankAmount - userAmount) < 0.02) {
      score += 35;
      parts.push(`Amount close match (+35): ${bankAmount} ≈ ${userAmount}`);
    } else if (bankAmount) {
      parts.push(`Amount mismatch (+0): bank=${bankAmount}, claimed=${claimedAmount}`);
    }

    // Transaction ID matching (35 points max)
    if (bankParsed.txnId && deposit.userParsedTxnId) {
      if (bankParsed.txnId === deposit.userParsedTxnId) {
        score += 35;
        parts.push(`TxnID exact match (+35): ${bankParsed.txnId}`);
      } else if (bankParsed.txnId.includes(deposit.userParsedTxnId) || deposit.userParsedTxnId.includes(bankParsed.txnId)) {
        score += 25;
        parts.push(`TxnID partial match (+25): ${bankParsed.txnId} ~ ${deposit.userParsedTxnId}`);
      } else {
        parts.push(`TxnID mismatch (+0): bank=${bankParsed.txnId}, user=${deposit.userParsedTxnId}`);
      }
    } else if (bankParsed.txnId) {
      score += 5;
      parts.push(`Bank has TxnID, user doesn't (+5): ${bankParsed.txnId}`);
    }

    // Timestamp matching (15 points max)
    if (bankParsed.timestamp && deposit.userParsedTime) {
      const diffMs = Math.abs(bankParsed.timestamp.getTime() - deposit.userParsedTime.getTime());
      const diffMin = diffMs / 60000;
      if (diffMin < 30) {
        score += 15;
        parts.push(`Timestamp within 30min (+15): ${diffMin.toFixed(0)}min apart`);
      } else if (diffMin < 120) {
        score += 8;
        parts.push(`Timestamp within 2hr (+8): ${diffMin.toFixed(0)}min apart`);
      } else {
        parts.push(`Timestamp too far (+0): ${diffMin.toFixed(0)}min apart`);
      }
    }

    return { total: Math.min(score, 100), breakdown: parts.join('\n') };
  }

  /**
   * Auto-approve a deposit after high-confidence match.
   */
  private async autoApproveDeposit(
    deposit: {
      id: string;
      userId: string;
      claimedAmount: Decimal;
      depositReference: string;
    },
    bankParsed: ParsedSmsFields,
    smsLogId: string,
    score: number,
  ): Promise<void> {
    const walletRef = `sms_dep_${deposit.depositReference}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.depositRequest.update({
        where: { id: deposit.id },
        data: {
          status: 'confirmed',
          matchedSmsId: smsLogId,
          matchConfidence: 'score_high',
          matchScore: score,
          bankParsedAmount: bankParsed.amount ? new Decimal(bankParsed.amount) : null,
          bankParsedTxnId: bankParsed.txnId,
          bankParsedSender: bankParsed.sender,
          bankParsedTime: bankParsed.timestamp,
          providerTxnId: bankParsed.txnId,
          matchedAt: new Date(),
        },
      });

      await tx.walletTransaction.create({
        data: {
          userId: deposit.userId,
          type: 'deposit',
          amount: deposit.claimedAmount,
          balanceAfter: 0,
          status: 'pending',
          reason: `sms_auto_approved_score_${score}`,
          referenceId: walletRef,
          paymentMethod: 'sms_matched',
        },
      });
    });

    await this.walletService.confirmTransaction(walletRef);
    this.logger.log(`Auto-approved deposit ${deposit.id} with score ${score}`);
  }
}
