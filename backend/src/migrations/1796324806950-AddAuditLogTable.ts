import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAuditLogTable1796324806950 implements MigrationInterface {
    name = 'AddAuditLogTable1796324806950'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "sic"."AuditLog" ("id" SERIAL NOT NULL, "action" character varying(60) NOT NULL, "entityType" character varying(60) NOT NULL, "entityId" character varying(120), "actorName" character varying(180) NOT NULL, "actorEmail" character varying(255), "factoryUnitCode" character varying(20), "summary" character varying(500) NOT NULL, "metadata" jsonb, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1a89a74497128c612dbda3fe042" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_audit_log_unit_created_at" ON "sic"."AuditLog" ("factoryUnitCode", "createdAt" DESC) `);
        await queryRunner.query(`CREATE INDEX "idx_audit_log_action_created_at" ON "sic"."AuditLog" ("action", "createdAt" DESC) `);
        await queryRunner.query(`CREATE INDEX "idx_audit_log_created_at" ON "sic"."AuditLog" ("createdAt" DESC) `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "sic"."idx_audit_log_created_at"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_audit_log_action_created_at"`);
        await queryRunner.query(`DROP INDEX "sic"."idx_audit_log_unit_created_at"`);
        await queryRunner.query(`DROP TABLE "sic"."AuditLog"`);
    }

}
