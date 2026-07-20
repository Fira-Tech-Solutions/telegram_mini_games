import { IsString, IsOptional, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ConfirmDepositDto {
  @ApiProperty({
    enum: ['sms_text', 'screenshot'],
    description: 'Type of proof',
  })
  @IsString()
  @IsIn(['sms_text', 'screenshot'])
  proofType: 'sms_text' | 'screenshot';

  @ApiPropertyOptional({
    description: 'Raw SMS text (if proofType is sms_text)',
  })
  @IsString()
  @IsOptional()
  proofContent?: string;

  @ApiPropertyOptional({
    description: 'Screenshot URL (if proofType is screenshot)',
  })
  @IsString()
  @IsOptional()
  proofFileUrl?: string;
}
