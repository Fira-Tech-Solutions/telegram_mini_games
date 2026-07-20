import { SmsParser, SmsParseResult } from './sms-parser.interface';

/**
 * CBE Birr (Mobile Banking) SMS parser.
 *
 * Example format (placeholder - update with real samples):
 * "ETB 1,500.00 received from John Doe. Ref: CBE123456789. Date: 2024-01-15 14:30:00."
 *
 * NOTE: Update this parser with real CBE Birr SMS samples before going live.
 */
export class CbeBirrParser implements SmsParser {
  readonly name = 'cbe-birr';
  readonly provider = 'cbe-birr';

  private readonly senderPatterns = [
    /cbe\s*birr/i,
    /\bcbe\b.*birr/i,
    /1179/i, // CBE Birr shortcode
  ];

  matches(sender: string, body: string): boolean {
    if (this.senderPatterns.some((p) => p.test(sender))) {
      return true;
    }

    const bodyIndicators = [
      /cbe\s*birr/i,
      /mobile\s*banking/i,
    ];

    return bodyIndicators.some((p) => p.test(body));
  }

  parse(body: string): SmsParseResult | null {
    // TODO: Replace with real CBE Birr SMS regex patterns
    const amountMatch = body.match(
      /(?:ETB\s*)?([\d,]+\.?\d*)\s*(?:received|sent|deposited|credited)/i,
    );
    if (!amountMatch) return null;

    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (isNaN(amount) || amount <= 0) return null;

    const refMatch = body.match(
      /(?:ref|transaction)[:\s]*([A-Z0-9]+)/i,
    );
    const providerTxnId = refMatch?.[1] || `cbebr_${Date.now()}`;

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
