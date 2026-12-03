import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Brand } from './Brand';
import { CommunicationAttachment } from './CommunicationAttachment';
import { CommunicationChange } from './CommunicationChange';
import { CommunicationSku } from './CommunicationSku';
import { CommunicationUnitDispatch } from './CommunicationUnitDispatch';
import { ProductModel } from './ProductModel';

export enum CombinationScope {
  ALL_COMBINATIONS = 'ALL_COMBINATIONS',
  SPECIFIC_SKUS = 'SPECIFIC_SKUS',
  UNKNOWN = 'UNKNOWN',
}

@Entity({ name: 'Communication' })
@Index('idx_communication_brand_id', ['brandId'])
@Index('idx_communication_model_id', ['modelId'])
@Index('idx_communication_created_at', ['createdAt'])
export class Communication {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 120, unique: true })
  gmailThreadId: string;

  @Column({ type: 'int', nullable: true })
  brandId: number | null;

  @Column({ type: 'int', nullable: true })
  modelId: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  rawModelName: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  projectCode: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  operation: string | null;

  @Column({ type: 'varchar', length: 500 })
  subject: string;

  @Column({ type: 'text' })
  rawBody: string;

  @Column({
    type: 'enum',
    enum: CombinationScope,
    default: CombinationScope.UNKNOWN,
  })
  combinationScope: CombinationScope;

  @Column({ type: 'varchar', length: 180 })
  senderName: string;

  @Column({ type: 'varchar', length: 255 })
  senderEmail: string;

  @Column({ type: 'jsonb', nullable: true })
  evaluationMatrix: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Brand, (brand) => brand.communications, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'brandId' })
  brand: Brand | null;

  @ManyToOne(() => ProductModel, (model) => model.communications, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'modelId' })
  model: ProductModel | null;

  @OneToMany(() => CommunicationChange, (change) => change.communication)
  changes: CommunicationChange[];

  @OneToMany(() => CommunicationSku, (sku) => sku.communication)
  skus: CommunicationSku[];

  @OneToMany(() => CommunicationAttachment, (attachment) => attachment.communication)
  attachments: CommunicationAttachment[];

  @OneToMany(() => CommunicationUnitDispatch, (dispatch) => dispatch.communication)
  dispatches: CommunicationUnitDispatch[];
}
