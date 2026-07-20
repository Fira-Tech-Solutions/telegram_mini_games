import { SmsParser, SmsParseResult } from './sms-parser.interface';

/**
 * Commercial Bank of Ethiopia (CBE) SMS parser.
 *
 * Example format (placeholder - update with real samples):
 * "ETB 1,500.00 received from John Doe (****1234) on 2024-01-15 14:30:00. Ref: TXN123456789. Balance: ETB 25,000.00"
 *
 * NOTE: Update this parser with real CBE SMS samples before going live.
 */
export class CbeParser implements SmsParser {
  readonly name = 'cbe';
  readonly provider = 'cbe';

  // Common CBE sender identifiers
  private readonly senderPatterns = [
    /cbe/i,
    /commercial\s*bank/i,
    /1166/i, // CBE shortcode
  ];

  matches(sender: string, body: string): boolean {
    // Check sender
    if (this.senderPatterns.some((p) => p.test(sender))) {
      return true;
    }

    // Check body for CBE indicators
    const bodyIndicators = [
      /commercial\s*bank/i,
      /\bCBE\b/,
      /account\s*(?:no|number)/i,
    ];

    return bodyIndicators.some((p) => p.test(body));
  }

  parse(body: string): SmsParseResult | null {
    // TODO: Replace with real CBE SMS regex patterns
    // Common patterns:
    // - Amount: ETB X,XXX.XX or just X,XXX.XX
    // - Transaction ID: Ref: XXXXX or TXN: XXXXX
    // - Date: YYYY-MM-DD HH:MM:SS

    const amountMatch = body.match(
      /(?:ETB\s*)?([\d,]+\.?\d*)\s*(?:received|sent|deposited|credited)/i,
    );
    if (!amountMatch) return null;

    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (isNaN(amount) || amount <= 0) return null;

    const refMatch = body.match(
      /(?:ref|txn|transaction)[:\s]*([A-Z0-9]+)/i,
    );
    const providerTxnId = refMatch?.[1] || `cbe_${Date.now()}`;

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
