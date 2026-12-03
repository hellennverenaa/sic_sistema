import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CommunicationUnitDispatch } from './CommunicationUnitDispatch';
import { FactoryUnit } from './FactoryUnit';

@Entity({ name: 'TvConfirmation' })
@Index('idx_tv_confirmation_dispatch_id', ['dispatchId'])
@Index('idx_tv_confirmation_factory_unit_id', ['factoryUnitId'])
export class TvConfirmation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  dispatchId: number;

  @Column({ type: 'int' })
  factoryUnitId: number;

  @Column({ type: 'varchar', length: 120 })
  tvIdentifier: string;

  @Column({ type: 'varchar', length: 180, nullable: true })
  confirmedByUser: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  confirmedAt: Date;

  @ManyToOne(() => CommunicationUnitDispatch, (dispatch) => dispatch.tvConfirmations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'dispatchId' })
  dispatch: CommunicationUnitDispatch;

  @ManyToOne(() => FactoryUnit, (unit) => unit.tvConfirmations, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'factoryUnitId' })
  factoryUnit: FactoryUnit;
}
