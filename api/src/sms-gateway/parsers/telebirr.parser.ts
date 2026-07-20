import { SmsParser, SmsParseResult } from './sms-parser.interface';

/**
 * TeleBirr (Ethio Telecom) SMS parser.
 *
 * Example format (placeholder - update with real samples):
 * "ETB 1,500.00 received from John Doe. Transaction ID: TB123456789. Date: 2024-01-15 14:30:00. New balance: ETB 25,000.00"
 *
 * NOTE: Update this parser with real TeleBirr SMS samples before going live.
 */
export class TelebirrParser implements SmsParser {
  readonly name = 'telebirr';
  readonly provider = 'telebirr';

  private readonly senderPatterns = [
    /telebirr/i,
    /ethio\s*telecom/i,
    /1160/i, // TeleBirr shortcode
  ];

  matches(sender: string, body: string): boolean {
    if (this.senderPatterns.some((p) => p.test(sender))) {
      return true;
    }

    const bodyIndicators = [
      /telebirr/i,
      /ethio\s*telecom/i,
      /\bTB\d{6,}/i,
    ];

    return bodyIndicators.some((p) => p.test(body));
  }

  parse(body: string): SmsParseResult | null {
    // TODO: Replace with real TeleBirr SMS regex patterns
    const amountMatch = body.match(
      /(?:ETB\s*)?([\d,]+\.?\d*)\s*(?:received|sent|deposited|credited)/i,
    );
    if (!amountMatch) return null;

    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (isNaN(amount) || amount <= 0) return null;

    const refMatch = body.match(
      /(?:transaction\s*id|ref)[:\s]*([A-Z0-9]+)/i,
    );
    const providerTxnId = refMatch?.[1] || `tb_${Date.now()}`;

    const dateMatch = body.match(
      /(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/,
    );
    const timestamp = dateMatch ? new Date(dateMatch[1]) : new Date();

    return {
      amount,
      providerTxnId,
      timestamp,
    };
  }
}
