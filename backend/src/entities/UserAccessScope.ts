import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Brand } from './Brand';
import { FactoryUnit } from './FactoryUnit';

export enum UserRole {
  MASTER = 'MASTER',
  ADMIN_BRAND = 'ADMIN_BRAND',
  PCP = 'PCP',
  VIEWER = 'VIEWER',
}

@Entity({ name: 'UserAccessScope' })
@Index('idx_user_access_scope_email', ['email'])
@Index('idx_user_access_scope_factory_unit_id', ['factoryUnitId'])
@Index('idx_user_access_scope_brand_id', ['brandId'])
export class UserAccessScope {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 120, unique: true })
  authUserId: string;

  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 150 })
  displayName: string;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.PCP })
  role: UserRole;

  @Column({ type: 'int', nullable: true })
  factoryUnitId: number | null;

  @Column({ type: 'int', nullable: true })
  brandId: number | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @ManyToOne(() => FactoryUnit, (unit) => unit.userAccessScopes, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'factoryUnitId' })
  factoryUnit: FactoryUnit | null;

  @ManyToOne(() => Brand, (brand) => brand.userAccessScopes, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'brandId' })
  brand: Brand | null;
}
