import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { ChatService } from './chat.service';
import { ChatRequestDto } from '../common/dto/chat-request.dto';
import { ChatResponseDto } from '../common/dto/chat-response.dto';
import { ChatMessageEntity } from '../common/entities/chat-message.entity';
import { Response } from 'express';

@ApiTags('Chat')
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  @ApiOperation({
    summary: 'Send a message to the AI assistant',
    description:
      'Send a message and get AI response. Automatically selects appropriate agent (document RAG or web scraper) based on content.',
  })
  @ApiBody({ type: ChatRequestDto })
  @ApiResponse({
    status: 200,
    description: 'AI response generated successfully',
    type: ChatResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request format',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
  })
  async chat(@Body() chatRequest: ChatRequestDto): Promise<ChatResponseDto> {
    return this.chatService.processMessage(chatRequest);
  }

  @Post('stream')
  @ApiOperation({
    summary: 'Send a message with Server-Sent Events streaming',
    description:
      'Send a message and get real-time streaming AI response using SSE. Perfect for UI integration.',
  })
  @ApiBody({ type: ChatRequestDto })
  @ApiResponse({
    status: 200,
    description: 'Streaming AI response via Server-Sent Events',
    headers: {
      'Content-Type': { description: 'text/event-stream' },
      'Cache-Control': { description: 'no-cache' },
      Connection: { description: 'keep-alive' },
    },
  })
  async streamChat(
    @Body() chatRequest: ChatRequestDto,
    @Res() res: Response,
  ): Promise<void> {
    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // Helper function to send SSE events
    const sendEvent = (type: string, data: any) => {
      res.write(`event: ${type}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      // Send initial event
      sendEvent('start', {
        agent: chatRequest.message.includes('http')
          ? 'WebScraper'
          : 'DocumentRAG',
        message: `🚀 Starting ${chatRequest.message.includes('http') ? 'WebScraper' : 'DocumentRAG'} agent...`,
        timestamp: new Date().toISOString(),
      });

      await this.chatService.processMessageStream(
        chatRequest,
        (chunk: string) => {
          sendEvent('chunk', {
            content: chunk,
            timestamp: new Date().toISOString(),
          });
        },
      );

      // Send completion event
      sendEvent('complete', {
        message: '✅ Response completed',
        timestamp: new Date().toISOString(),
      });

      res.end();
    } catch (error) {
      // Send error event
      sendEvent('error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });
      res.end();
    }
  }

  @Get('conversations/:id/history')
  @ApiOperation({ summary: 'Get conversation history' })
  @ApiResponse({
    status: 200,
    description: 'Conversation history',
    type: [ChatMessageEntity],
  })
  async getHistory(
    @Param('id', ParseUUIDPipe) conversationId: string,
  ): Promise<ChatMessageEntity[]> {
    return this.chatService.getConversationHistory(conversationId);
  }
}
