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
import { Brand } from './Brand';
import { Communication } from './Communication';
import { ProductSku } from './ProductSku';

@Entity({ name: 'ProductModel' })
@Unique('uq_product_model_brand_erp_desc', ['brandId', 'erpDescription'])
@Index('idx_product_model_brand_id', ['brandId'])
export class ProductModel {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  brandId: number;

  @Column({ type: 'varchar', length: 255 })
  erpDescription: string;

  @Column({ type: 'varchar', length: 150 })
  shortName: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  qrSlug: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @ManyToOne(() => Brand, (brand) => brand.productModels, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'brandId' })
  brand: Brand;

  @OneToMany(() => ProductSku, (sku) => sku.model)
  skus: ProductSku[];

  @OneToMany(() => Communication, (communication) => communication.model)
  communications: Communication[];
}
