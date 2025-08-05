import { IsString, IsOptional, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ChatRequestDto {
  @ApiProperty({
    description: 'The message from the user',
    example: 'What is machine learning?',
  })
  @IsString()
  @MaxLength(5000)
  message: string;

  @ApiPropertyOptional({
    description: 'Conversation ID for continuing existing conversation',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @ApiPropertyOptional({
    description: 'Specific agent to use for the request',
    example: 'document-rag',
  })
  @IsOptional()
  @IsString()
  agent?: string;
}
