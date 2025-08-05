import { ApiProperty } from '@nestjs/swagger';

export class ChatResponseDto {
  @ApiProperty({
    description: 'The response message from the assistant',
    example: 'Machine learning is a subset of artificial intelligence...',
  })
  message: string;

  @ApiProperty({
    description: 'Conversation ID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  conversationId: string;

  @ApiProperty({
    description: 'Agent that processed the request',
    example: 'document-rag',
  })
  agent: string;

  @ApiProperty({
    description: 'Processing metadata',
    example: { processingTime: 1234, tokensUsed: 156 },
  })
  metadata?: Record<string, any>;

  @ApiProperty({
    description: 'Referenced documents or sources',
    type: [Object],
    required: false,
  })
  references?: any[];
}
