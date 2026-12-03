import { Column, Entity, OneToMany, PrimaryColumn } from 'typeorm';
import { ApprovalRule } from './ApprovalRule';
import { CommunicationUnitDispatch } from './CommunicationUnitDispatch';
import { TvConfirmation } from './TvConfirmation';
import { UserAccessScope } from './UserAccessScope';

@Entity({ name: 'FactoryUnit' })
export class FactoryUnit {
  @PrimaryColumn({ type: 'int' })
  id: number;

  @Column({ type: 'varchar', length: 20, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @Column({ type: 'boolean', default: false })
  enableRequisitions: boolean;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  aliases: string[];

  @OneToMany(() => UserAccessScope, (scope) => scope.factoryUnit)
  userAccessScopes: UserAccessScope[];

  @OneToMany(() => ApprovalRule, (rule) => rule.factoryUnit)
  approvalRules: ApprovalRule[];

  @OneToMany(() => CommunicationUnitDispatch, (dispatch) => dispatch.factoryUnit)
  dispatches: CommunicationUnitDispatch[];

  @OneToMany(() => TvConfirmation, (confirmation) => confirmation.factoryUnit)
  tvConfirmations: TvConfirmation[];
}
