import { Injectable, Logger } from '@nestjs/common';

export interface ParsedSmsFields {
  amount: number | null;
  txnId: string | null;
  recipient: string | null;
  sender: string | null;
  timestamp: Date | null;
}

@Injectable()
export class SmsParserService {
  private readonly logger = new Logger(SmsParserService.name);

  /**
   * Parse any bank/wallet SMS text and extract structured fields.
   * Supports: Telebirr, CBE, CBE Birr — both sender-side and receiver-side SMS.
   */
  parse(body: string): ParsedSmsFields {
    const amount = this.extractAmount(body);
    const txnId = this.extractTxnId(body);
    const recipient = this.extractRecipient(body);
    const sender = this.extractSender(body);
    const timestamp = this.extractTimestamp(body);

    this.logger.debug(`Parsed SMS: amount=${amount}, txnId=${txnId}, recipient=${recipient}, sender=${sender}, timestamp=${timestamp}`);

    return { amount, txnId, recipient, sender, timestamp };
  }

  /**
   * Extract monetary amount from SMS text.
   * Handles: ETB 10.00, ETB10.00, 5.00Br., 5.00Br, $10.37, 1,500.00 Birr
   * IMPORTANT: "ETB" pattern uses \s* (optional space) to catch both ETB10.00 and ETB 10.00,
   * and matches the FIRST occurrence (the transfer amount, not service fees later in the SMS).
   */
  private extractAmount(body: string): number | null {
    const patterns = [
      // "ETB 10.00" or "ETB10.00" — combined to match first occurrence
      /ETB\s*([\d,]+\.?\d{0,2})/i,
      // "5.00Br." or "5.00Br" — CBE Birr
      /([\d,]+\.?\d{0,2})\s*Br\.?/i,
      // "$10.37" or "$1,500.00"
      /\$\s*([\d,]+\.?\d{0,2})/i,
      // "Amount: 10.37" or "amount 1500"
      /(?:amount|sum|total)[:\s]*(?:ETB|\$)?\s*([\d,]+\.?\d{0,2})/i,
      // "1500.00 Birr" or "1,500 Birr"
      /([\d,]+\.?\d{0,2})\s*(?:birr)/i,
      // "received 10.37" or "sent 1500.00"
      /(?:received|sent|deposited|credited|withdrawn)[:\s]*(?:ETB|\$)?\s*([\d,]+\.?\d{0,2})/i,
      // Fallback: any number with exactly 2 decimal places
      /(?:[\s:,]|^)(\d{1,3}(?:,\d{3})*\.\d{2})(?:\s|$|[.,])/,
    ];

    for (const pattern of patterns) {
      const match = body.match(pattern);
      if (match) {
        const amount = parseFloat(match[1].replace(/,/g, ''));
        if (!isNaN(amount) && amount > 0 && amount < 1000000) {
          return amount;
        }
      }
    }

    return null;
  }

  /**
   * Extract transaction/reference ID from SMS text.
   * Handles: "transaction number is DGH7WR27QD", "Txn ID DGH81IQDOTW", RRN, Trace, etc.
   */
  private extractTxnId(body: string): string | null {
    const patterns = [
      // "transaction number is DGH7WR27QD" — Telebirr
      /transaction number is\s+([A-Z0-9]{4,30})/i,
      // "Txn ID DGH81IQDOTW" — CBE Birr
      /Txn\s*ID\s+([A-Z0-9]{4,30})/i,
      // "Ref: TXN123456" or "Ref #TXN123456"
      /(?:ref|reference|txn|transaction)[:\s#]*([A-Z0-9]{4,30})/i,
      // "Reference Number: 123456789"
      /(?:reference|ref)\s*(?:number|no|#|code)[:\s#]*([A-Z0-9]{4,30})/i,
      // "RRN 123456789012" or "Trace 123456"
      /(?:RRN|trace|approval|auth)[:\s#]*([A-Z0-9]{4,30})/i,
      // Generic: long alphanumeric ID that looks like a transaction reference
      /\b([A-Z]{2,5}\d{6,15})\b/,
    ];

    for (const pattern of patterns) {
      const match = body.match(pattern);
      if (match) {
        return match[1].toUpperCase();
      }
    }

    return null;
  }

  /**
   * Extract recipient name from SMS text (who the money was sent TO).
   * Only uses "to ..." patterns — unambiguous.
   * Handles: "to Samuel Fikadu (2519****9727)", "to account 1**0958 (Samuel Fikadu Erena)",
   * "to samuel fkadu"
   */
  private extractRecipient(body: string): string | null {
    const patterns = [
      // "to Samuel Fikadu (2519****9727)" — Telebirr sender
      /to\s+([A-Za-z][A-Za-z\s]{1,30}?)\s*\([^)]+\)/i,
      // "to account 1**0958 (Samuel Fikadu Erena)" — CBE sender
      /to\s+account\s+\S+\s*\(([A-Za-z][A-Za-z\s]{1,30}?)\)/i,
      // "to samuel fkadu" — CBE Birr sender (no phone/parens)
      /to\s+([A-Za-z][A-Za-z\s]{1,30}?)(?:\s+on\s+\d|\s*,|\s*\.)/i,
    ];

    for (const pattern of patterns) {
      const match = body.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Extract sender name from SMS text (who sent the money).
   * Only uses "from ..." patterns — unambiguous.
   * Handles: "from Samuel Girma(2519****9796)", "from account 1**2047 (Samuel Girma Gizaw)",
   * "from 0951749796 - SAMUEL GIRMA GIZAW"
   */
  private extractSender(body: string): string | null {
    const patterns = [
      // "from Samuel Girma(2519****9796)" — Telebirr receiver (name before phone in parens)
      /from\s+([A-Za-z][A-Za-z\s]{1,30}?)\s*\([^)]+\)/i,
      // "from account 1**2047 (Samuel Girma Gizaw)" — CBE receiver
      /from\s+account\s+\S+\s*\(([A-Za-z][A-Za-z\s]{1,30}?)\)/i,
      // "from 0951749796 - SAMUEL GIRMA GIZAW" — CBE Birr receiver (phone - NAME)
      /from\s+\S+\s*-\s*([A-Za-z][A-Za-z\s]{1,30}?)(?:\s+on\s+\d|\s*\.)/i,
    ];

    for (const pattern of patterns) {
      const match = body.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Extract timestamp from SMS text.
   * Handles: DD/MM/YYYY HH:MM:SS, DD/MM/YY HH:MM, YYYY-MM-DD HH:MM:SS, etc.
   */
  private extractTimestamp(body: string): Date | null {
    const patterns = [
      // "17/07/2026 10:50:50" (DD/MM/YYYY HH:MM:SS) — Telebirr
      /(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})/,
      // "17/07/26 10:52" (DD/MM/YY HH:MM) — CBE Birr
      /(\d{2}\/\d{2}\/\d{2}\s+\d{2}:\d{2})/,
      // "2024-01-15 14:30:00" or "2024-01-15T14:30:00"
      /(\d{4}[-/]\d{2}[-/]\d{2}[T\s]\d{2}:\d{2}(?::\d{2})?)/,
      // "15/01/2024 14:30" (DD/MM/YYYY HH:MM no seconds)
      /(\d{2}[-/]\d{2}[-/]\d{4}\s+\d{2}:\d{2}(?::\d{2})?)/,
      // "Jan 15, 2024 at 2:30 PM"
      /([A-Z][a-z]{2}\s+\d{1,2},?\s+\d{4}\s+(?:at\s+)?\d{1,2}:\d{2}\s*(?:AM|PM))/i,
      // "15 Jan 2024 14:30"
      /(\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4}\s+\d{2}:\d{2})/,
    ];

    for (const pattern of patterns) {
      const match = body.match(pattern);
      if (match) {
        const date = this.parseEthiopianDate(match[1]);
        if (date && !isNaN(date.getTime())) {
          return date;
        }
      }
    }

    return null;
  }

  /**
   * Parse date strings in Ethiopian format (DD/MM/YYYY or DD/MM/YY).
   * JavaScript's Date constructor interprets MM/DD/YYYY, so we need to swap day/month.
   */
  private parseEthiopianDate(dateStr: string): Date | null {
    // Try DD/MM/YYYY HH:MM:SS or DD/MM/YY HH:MM
    const dmyMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{2,4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (dmyMatch) {
      let [, day, month, year, hours, minutes, seconds] = dmyMatch;
      // Handle 2-digit year: 26 → 2026
      if (year.length === 2) {
        year = (parseInt(year, 10) + 2000).toString();
      }
      const date = new Date(
        parseInt(year, 10),
        parseInt(month, 10) - 1, // Month is 0-indexed
        parseInt(day, 10),
        parseInt(hours, 10),
        parseInt(minutes, 10),
        seconds ? parseInt(seconds, 10) : 0,
      );
      return date;
    }

    // Fallback: try native Date parsing for other formats
    return new Date(dateStr);
  }
}
