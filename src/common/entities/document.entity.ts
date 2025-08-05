import { Entity, Column } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('documents')
export class DocumentEntity extends BaseEntity {
  @Column()
  filename: string;

  @Column()
  originalName: string;

  @Column()
  mimeType: string;

  @Column()
  size: number;

  @Column()
  path: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ default: 'pending' })
  status: 'pending' | 'processing' | 'completed' | 'failed';

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ default: 0 })
  chunksCount: number;
}
