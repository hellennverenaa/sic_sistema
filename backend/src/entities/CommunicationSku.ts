import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Communication } from './Communication';
import { ProductSku } from './ProductSku';

@Entity({ name: 'CommunicationSku' })
@Unique('uq_communication_sku_comm_code', ['communicationId', 'skuCode'])
@Index('idx_communication_sku_comm_id', ['communicationId'])
@Index('idx_communication_sku_product_sku_id', ['productSkuId'])
export class CommunicationSku {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  communicationId: number;

  @Column({ type: 'int', nullable: true })
  productSkuId: number | null;

  @Column({ type: 'varchar', length: 60 })
  skuCode: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  combinationLabel: string | null;

  @ManyToOne(() => Communication, (communication) => communication.skus, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'communicationId' })
  communication: Communication;

  @ManyToOne(() => ProductSku, (productSku) => productSku.communicationSkus, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'productSkuId' })
  productSku: ProductSku | null;
}
