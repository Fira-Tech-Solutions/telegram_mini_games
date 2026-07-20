export interface SmsParseResult {
  amount: number;
  providerTxnId: string;
  counterparty?: string;
  timestamp: Date;
}

export interface SmsParser {
  readonly name: string;
  readonly provider: string;

  /**
   * Determine if this SMS is from this provider.
   */
  matches(sender: string, body: string): boolean;

  /**
   * Parse the SMS body and extract transaction details.
   * Returns null if the body doesn't match expected template.
   */
  parse(body: string): SmsParseResult | null;
}
