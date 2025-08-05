import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { ChatConversationEntity } from './chat-conversation.entity';

@Entity('chat_messages')
export class ChatMessageEntity extends BaseEntity {
  @Column('text')
  content: string;

  @Column()
  role: 'user' | 'assistant' | 'system';

  @Column()
  conversationId: string;

  @ManyToOne('ChatConversationEntity', 'messages')
  @JoinColumn({ name: 'conversationId' })
  conversation: ChatConversationEntity;

  @Column({ nullable: true })
  agent: string;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;
}
