import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEnterpriseIndexesAndConstraints1796317007774 implements MigrationInterface {
    name = 'AddEnterpriseIndexesAndConstraints1796317007774'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "idx_communication_sku_product_sku_id" ON "sic"."CommunicationSku" ("productSkuId") `);
        await queryRunner.query(`CREATE INDEX "idx_communication_sku_comm_id" ON "sic"."CommunicationSku" ("communicationId") `);
        await queryRunner.query(`CREATE INDEX "idx_product_sku_model_id" ON "sic"."ProductSku" ("modelId") `);
        await queryRunner.query(`CREATE INDEX "idx_product_model_brand_id" ON "sic"."ProductModel" ("brandId") `);
        await queryRunner.query(`CREATE INDEX "idx_user_access_scope_brand_id" ON "sic"."UserAccessScope" ("brandId") `);
        await queryRunner.query(`CREATE INDEX "idx_user_access_scope_factory_unit_id" ON "sic"."UserAccessScope" ("factoryUnitId") `);
        await queryRunner.query(`CREATE INDEX "idx_user_access_scope_email" ON "sic"."UserAccessScope" ("email") `);
        await queryRunner.query(`CREATE INDEX "idx_communication_attachment_comm_id" ON "sic"."CommunicationAttachment" ("communicationId") `);
        await queryRunner.query(`CREATE INDEX "idx_communication_change_comm_id" ON "sic"."CommunicationChange" ("communicationId") `);
        await queryRunner.query(`CREATE INDEX "idx_communication_created_at" ON "sic"."Communication" ("createdAt") `);
        await queryRunner.query(`CREATE INDEX "idx_communication_model_id" ON "sic"."Communication" ("modelId") `);
        await queryRunner.query(`CREATE INDEX "idx_communication_brand_id" ON "sic"."Communication" ("brandId") `);
        await queryRunner.query(`CREATE INDEX "idx_tv_confirmation_factory_unit_id" ON "sic"."TvConfirmation" ("factoryUnitId") `);
        await queryRunner.query(`CREATE INDEX "idx_tv_confirmation_dispatch_id" ON "sic"."TvConfirmation" ("dispatchId") `);
        await queryRunner.query(`CREATE INDEX "idx_dispatch_unit_status_approved_at" ON "sic"."CommunicationUnitDispatch" ("factoryUnitId", "status", "approvedAt" DESC) `);
        await queryRunner.query(`CREATE INDEX "idx_approval_rule_unit_active" ON "sic"."ApprovalRule" ("factoryUnitId", "active") `);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationSku" ADD CONSTRAINT "uq_communication_sku_comm_code" UNIQUE ("communicationId", "skuCode")`);
        await queryRunner.query(`ALTER TABLE "sic"."ProductModel" ADD CONSTRAINT "uq_product_model_brand_erp_desc" UNIQUE ("brandId", "erpDescription")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "sic"."ProductModel" DROP CONSTRAINT "uq_product_model_brand_erp_desc"`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationSku" DROP CONSTRAINT "uq_communication_sku_comm_code"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_approval_rule_unit_active"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_dispatch_unit_status_approved_at"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_tv_confirmation_dispatch_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_tv_confirmation_factory_unit_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_communication_brand_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_communication_model_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_communication_created_at"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_communication_change_comm_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_communication_attachment_comm_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_user_access_scope_email"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_user_access_scope_factory_unit_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_user_access_scope_brand_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_product_model_brand_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_product_sku_model_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_communication_sku_comm_id"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_communication_sku_product_sku_id"`);
    }

}
