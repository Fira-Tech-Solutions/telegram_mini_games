import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RequestWithdrawalDto {
  @ApiProperty({ description: 'Withdrawal amount', example: 100 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ description: 'Payout method (telebirr, cbe, cbe-birr)', example: 'telebirr' })
  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @ApiPropertyOptional({ description: 'Recipient account holder name', example: 'Abebe Bikila' })
  @IsOptional()
  @IsString()
  accountName?: string;

  @ApiPropertyOptional({ description: 'Recipient phone or bank account number', example: '0911223344' })
  @IsOptional()
  @IsString()
  accountNumber?: string;
}
