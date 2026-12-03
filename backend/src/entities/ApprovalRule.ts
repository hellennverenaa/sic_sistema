import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { FactoryUnit } from './FactoryUnit';

export enum ApprovalRuleType {
  PCP_LOCAL = 'PCP_LOCAL',
  PCP_CORPORATE = 'PCP_CORPORATE',
  VIA_VERDE = 'VIA_VERDE',
}

@Entity({ name: 'ApprovalRule' })
@Index('idx_approval_rule_unit_active', ['factoryUnitId', 'active'])
export class ApprovalRule {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int', nullable: true })
  factoryUnitId: number | null;

  @Column({ type: 'enum', enum: ApprovalRuleType })
  ruleType: ApprovalRuleType;

  @Column({ type: 'varchar', length: 150 })
  approverIdentifier: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  displayName: string | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @ManyToOne(() => FactoryUnit, (unit) => unit.approvalRules, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'factoryUnitId' })
  factoryUnit: FactoryUnit | null;
}
