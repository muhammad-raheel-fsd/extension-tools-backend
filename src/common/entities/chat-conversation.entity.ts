import { Entity, Column, OneToMany } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('chat_conversations')
export class ChatConversationEntity extends BaseEntity {
  @Column()
  title: string;

  @Column({ nullable: true })
  userId: string;

  @Column({ default: true })
  isActive: boolean;

  @OneToMany('ChatMessageEntity', 'conversation')
  messages: any[];
}
