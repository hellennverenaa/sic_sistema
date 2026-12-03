import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Communication } from './Communication';

@Entity({ name: 'CommunicationAttachment' })
@Index('idx_communication_attachment_comm_id', ['communicationId'])
export class CommunicationAttachment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  communicationId: number;

  @Column({ type: 'varchar', length: 255 })
  originalName: string;

  @Column({ type: 'varchar', length: 255 })
  storedName: string;

  @Column({ type: 'varchar', length: 120 })
  mimeType: string;

  @Column({ type: 'int' })
  sizeBytes: number;

  @Column({ type: 'varchar', length: 500 })
  storagePath: string;

  @Column({ type: 'boolean', default: false })
  isInline: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Communication, (communication) => communication.attachments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'communicationId' })
  communication: Communication;
}
