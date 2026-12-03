import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Communication } from './Communication';

@Entity({ name: 'CommunicationChange' })
@Index('idx_communication_change_comm_id', ['communicationId'])
export class CommunicationChange {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  communicationId: number;

  @Column({ type: 'varchar', length: 150, nullable: true })
  processName: string | null;

  @Column({ type: 'text' })
  fromText: string;

  @Column({ type: 'text' })
  toText: string;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  targetSkuCodes: string[];

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @ManyToOne(() => Communication, (communication) => communication.changes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'communicationId' })
  communication: Communication;
}
