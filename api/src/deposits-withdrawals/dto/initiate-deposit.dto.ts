import { IsNumber, IsString, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class InitiateDepositDto {
  @ApiProperty({ example: 100, description: 'Amount to deposit' })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({
    example: 'telebirr',
    enum: ['telebirr', 'cbe', 'cbe-birr'],
    description: 'Payment method',
  })
  @IsString()
  paymentMethod: string;
}
