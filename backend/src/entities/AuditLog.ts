import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export enum AuditAction {
  DISPATCH_APPROVED = 'DISPATCH_APPROVED',
  DE_PARA_UPDATED = 'DE_PARA_UPDATED',
  DISPATCH_ARCHIVED = 'DISPATCH_ARCHIVED',
  TV_CONFIRMED = 'TV_CONFIRMED',
  RULE_CREATED = 'RULE_CREATED',
  RULE_TOGGLED = 'RULE_TOGGLED',
  USER_CREATED = 'USER_CREATED',
  USER_UPDATED = 'USER_UPDATED',
  UNIT_UPDATED = 'UNIT_UPDATED',
  BRAND_UPDATED = 'BRAND_UPDATED',
  CATALOG_IMPORTED = 'CATALOG_IMPORTED',
}

@Entity({ name: 'AuditLog' })
@Index('idx_audit_log_created_at', ['createdAt'])
@Index('idx_audit_log_action_created_at', ['action', 'createdAt'])
@Index('idx_audit_log_unit_created_at', ['factoryUnitCode', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 60 })
  action: string;

  @Column({ type: 'varchar', length: 60 })
  entityType: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  entityId: string | null;

  @Column({ type: 'varchar', length: 180 })
  actorName: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  actorEmail: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  factoryUnitCode: string | null;

  @Column({ type: 'varchar', length: 500 })
  summary: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
