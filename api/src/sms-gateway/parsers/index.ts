import { SmsParser } from './sms-parser.interface';
import { CbeParser } from './cbe.parser';
import { TelebirrParser } from './telebirr.parser';
import { CbeBirrParser } from './cbe-birr.parser';

export { SmsParser, SmsParseResult } from './sms-parser.interface';

export const SMS_PARSERS: SmsParser[] = [
  new CbeParser(),
  new TelebirrParser(),
  new CbeBirrParser(),
];

export function matchParser(
  sender: string,
  body: string,
): SmsParser | null {
  for (const parser of SMS_PARSERS) {
    if (parser.matches(sender, body)) {
      return parser;
    }
  }
  return null;
}
