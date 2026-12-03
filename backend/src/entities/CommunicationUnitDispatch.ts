import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Communication } from './Communication';
import { FactoryUnit } from './FactoryUnit';
import { TvConfirmation } from './TvConfirmation';

export enum DispatchStatus {
  MISSING_DE_PARA = 'MISSING_DE_PARA',
  PENDING_PCP = 'PENDING_PCP',
  NEEDS_REVIEW = 'NEEDS_REVIEW',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

@Entity({ name: 'CommunicationUnitDispatch' })
@Unique(['communicationId', 'factoryUnitId'])
@Index('idx_dispatch_unit_status_approved_at', ['factoryUnitId', 'status', 'approvedAt'])
export class CommunicationUnitDispatch {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  communicationId: number;

  @Column({ type: 'int' })
  factoryUnitId: number;

  @Column({
    type: 'enum',
    enum: DispatchStatus,
    default: DispatchStatus.PENDING_PCP,
  })
  status: DispatchStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  effectiveSchedule: string | null;

  @Column({ type: 'varchar', length: 180, nullable: true })
  approverName: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  approverEmail: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  approvalType: string | null;

  @Column({ type: 'text', nullable: true })
  lastReplySnippet: string | null;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  adjustedOrders: string[];

  @Column({ type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @ManyToOne(() => Communication, (communication) => communication.dispatches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'communicationId' })
  communication: Communication;

  @ManyToOne(() => FactoryUnit, (unit) => unit.dispatches, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'factoryUnitId' })
  factoryUnit: FactoryUnit;

  @OneToMany(() => TvConfirmation, (confirmation) => confirmation.dispatch)
  tvConfirmations: TvConfirmation[];
}
