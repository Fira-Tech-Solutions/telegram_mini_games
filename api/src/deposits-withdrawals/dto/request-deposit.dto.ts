import { IsNumber, Min, IsString, IsNotEmpty, IsIn, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RequestDepositDto {
  @ApiProperty({ description: 'Deposit amount', example: 100 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ description: 'Payment method', enum: ['telebirr', 'cbe'] })
  @IsString()
  @IsNotEmpty()
  @IsIn(['telebirr', 'cbe'])
  paymentMethod: string;

  @ApiProperty({ description: 'Payment reference number from receipt', example: 'TXN123456' })
  @IsString()
  @IsNotEmpty()
  paymentRef: string;

  @ApiProperty({ description: 'Proof type', enum: ['reference', 'message', 'screenshot'] })
  @IsString()
  @IsNotEmpty()
  @IsIn(['reference', 'message', 'screenshot'])
  proofType: string;

  @ApiPropertyOptional({ description: 'Proof text content (for reference or message types)' })
  @IsString()
  @IsOptional()
  proofContent?: string;

  @ApiPropertyOptional({ description: 'Screenshot file URL (for screenshot type)' })
  @IsString()
  @IsOptional()
  proofFileUrl?: string;
}
