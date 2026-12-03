import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Communication } from './Communication';
import { ProductModel } from './ProductModel';
import { UserAccessScope } from './UserAccessScope';

@Entity({ name: 'Brand' })
export class Brand {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 30, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @OneToMany(() => UserAccessScope, (scope) => scope.brand)
  userAccessScopes: UserAccessScope[];

  @OneToMany(() => ProductModel, (model) => model.brand)
  productModels: ProductModel[];

  @OneToMany(() => Communication, (communication) => communication.brand)
  communications: Communication[];
}
