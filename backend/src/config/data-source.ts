import 'reflect-metadata';
import path from 'path';
import { DataSource } from 'typeorm';
import { env } from './env';
import {
  ApprovalRule,
  AuditLog,
  Brand,
  Communication,
  CommunicationAttachment,
  CommunicationChange,
  CommunicationSku,
  CommunicationUnitDispatch,
  FactoryUnit,
  ProductModel,
  ProductSku,
  TvConfirmation,
  UserAccessScope,
} from '../entities';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: env.DATABASE_URL,
  schema: env.DB_SCHEMA,
  synchronize: false,
  logging: env.NODE_ENV === 'development',
  entities: [
    FactoryUnit,
    UserAccessScope,
    Brand,
    ApprovalRule,
    AuditLog,
    ProductModel,
    ProductSku,
    Communication,
    CommunicationChange,
    CommunicationSku,
    CommunicationAttachment,
    CommunicationUnitDispatch,
    TvConfirmation,
  ],
  migrations: [path.join(__dirname, '..', 'migrations', '*.{ts,js}')],
});
