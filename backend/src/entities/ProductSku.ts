import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CommunicationSku } from './CommunicationSku';
import { ProductModel } from './ProductModel';

@Entity({ name: 'ProductSku' })
@Index('idx_product_sku_model_id', ['modelId'])
export class ProductSku {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  modelId: number;

  @Column({ type: 'varchar', length: 60, unique: true })
  skuCode: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  combination: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unitMeasure: string | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @ManyToOne(() => ProductModel, (model) => model.skus, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'modelId' })
  model: ProductModel;

  @OneToMany(() => CommunicationSku, (commSku) => commSku.productSku)
  communicationSkus: CommunicationSku[];
}
