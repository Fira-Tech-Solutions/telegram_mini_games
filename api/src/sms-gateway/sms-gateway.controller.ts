import {
  Controller,
  Post,
  Body,
  Headers,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { SmsGatewayService } from './sms-gateway.service';

interface SMSGateEvent {
  deviceId?: string;
  event: string;
  id?: string;
  payload: {
    messageId: string;
    message: string;
    sender: string;
    recipient?: string;
    receivedAt: string;
  };
}

@Controller('webhooks')
export class SmsGatewayController {
  private readonly logger = new Logger(SmsGatewayController.name);

  constructor(private smsGatewayService: SmsGatewayService) {}

  /**
   * SMSGate webhook endpoint.
   * Accepts: { event: "sms:received", payload: { messageId, message, sender, receivedAt } }
   * Also supports legacy array format for backward compatibility.
   */
  @Post('sms-gateway')
  @HttpCode(HttpStatus.OK)
  async handleSmsWebhook(
    @Body() body: SMSGateEvent | SMSGateEvent[],
    @Headers('x-webhook-secret') webhookSecret?: string,
    @Query('secret') querySecret?: string,
  ) {
    // Authenticate webhook (header or query param)
    // Only reject if a WRONG secret is explicitly provided.
    // If no secret is sent at all (e.g. SMS-Gate.app can't set headers), allow with warning.
    const expectedSecret = process.env.SMS_WEBHOOK_SECRET;
    const providedSecret = webhookSecret || querySecret;
    if (expectedSecret) {
      if (providedSecret && providedSecret !== expectedSecret) {
        this.logger.warn('Invalid webhook secret attempt');
        return { status: 'rejected', reason: 'unauthorized' };
      }
      if (!providedSecret) {
        this.logger.warn('Webhook received without secret — allowed but insecure. Set headers or query param in your SMS gateway config.');
      }
    }

    // Handle both single event and array format
    const events = Array.isArray(body) ? body : [body];

    if (!events.length) {
      return { status: 'rejected', reason: 'no events' };
    }

    this.logger.log(`Received ${events.length} SMS event(s) from gateway`);

    const results = [];
    for (const event of events) {
      // Support SMSGate format: { event, payload: { messageId, message, sender, receivedAt } }
      if (event.event === 'sms:received' && event.payload) {
        const { message, sender, messageId, receivedAt } = event.payload;

        if (!message) {
          this.logger.warn('SMS event with no message content, skipping');
          continue;
        }

        // Check allowed senders
        const allowedSenders = (process.env.ALLOWED_SMS_SENDERS || '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

        if (allowedSenders.length > 0) {
          const senderLower = sender.toLowerCase();
          if (!allowedSenders.some((s) => senderLower.includes(s))) {
            this.logger.log(`SMS from unknown sender "${sender}", skipping`);
            continue;
          }
        }

        try {
          const result = await this.smsGatewayService.processIncomingSms({
            sender,
            body: message,
            receivedAt: receivedAt ? new Date(receivedAt) : new Date(),
            deviceId: event.deviceId,
            rawMessage: event,
            messageId,
          });
          results.push(result);
        } catch (error) {
          this.logger.error(`Failed to process SMS: ${error.message}`);
          results.push({ status: 'error', error: error.message });
        }
        continue;
      }

      // Legacy format: { textMessage: { text } }
      const legacyMsg = (event as any).textMessage?.text;
      if (legacyMsg) {
        try {
          const result = await this.smsGatewayService.processIncomingSms({
            sender: (event as any).recipients?.[0]?.phoneNumber || (event as any).id || 'unknown',
            body: legacyMsg,
            receivedAt: new Date(),
            deviceId: (event as any).deviceId,
            rawMessage: event,
          });
          results.push(result);
        } catch (error) {
          this.logger.error(`Failed to process legacy SMS: ${error.message}`);
          results.push({ status: 'error', error: error.message });
        }
      }
    }

    return { status: 'processed', count: results.length, results };
  }
}
