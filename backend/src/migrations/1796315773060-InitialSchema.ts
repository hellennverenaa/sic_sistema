import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1796315773060 implements MigrationInterface {
    name = 'InitialSchema1796315773060'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "sic"."CommunicationSku" ("id" SERIAL NOT NULL, "communicationId" integer NOT NULL, "productSkuId" integer, "skuCode" character varying(60) NOT NULL, "combinationLabel" character varying(255), CONSTRAINT "PK_18746f67039c76ad1c3af4a22f2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sic"."ProductSku" ("id" SERIAL NOT NULL, "modelId" integer NOT NULL, "skuCode" character varying(60) NOT NULL, "combination" character varying(255), "unitMeasure" character varying(20), "active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_59193d6b788f1103205d21f1081" UNIQUE ("skuCode"), CONSTRAINT "PK_7dddff10b5c1806355ff18f1fcf" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sic"."ProductModel" ("id" SERIAL NOT NULL, "brandId" integer NOT NULL, "erpDescription" character varying(255) NOT NULL, "shortName" character varying(150) NOT NULL, "qrSlug" character varying(180) NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_5d7ed8e1d3996285a9c01c6ea5f" UNIQUE ("qrSlug"), CONSTRAINT "PK_789f89d4ba4720e03745e77c924" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "sic"."UserAccessScope_role_enum" AS ENUM('MASTER', 'ADMIN_BRAND', 'PCP', 'VIEWER')`);
        await queryRunner.query(`CREATE TABLE "sic"."UserAccessScope" ("id" SERIAL NOT NULL, "authUserId" character varying(120) NOT NULL, "email" character varying(255) NOT NULL, "displayName" character varying(150) NOT NULL, "role" "sic"."UserAccessScope_role_enum" NOT NULL DEFAULT 'PCP', "factoryUnitId" integer, "brandId" integer, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_fe4737b64cddbf2b93bef469ba1" UNIQUE ("authUserId"), CONSTRAINT "PK_3365c8c89db53a3848f0eaeea11" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sic"."Brand" ("id" SERIAL NOT NULL, "code" character varying(30) NOT NULL, "name" character varying(100) NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_df9444de7e9481d3f75effbdafd" UNIQUE ("code"), CONSTRAINT "PK_a4a45d0f897767860c6c8209b96" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sic"."CommunicationAttachment" ("id" SERIAL NOT NULL, "communicationId" integer NOT NULL, "originalName" character varying(255) NOT NULL, "storedName" character varying(255) NOT NULL, "mimeType" character varying(120) NOT NULL, "sizeBytes" integer NOT NULL, "storagePath" character varying(500) NOT NULL, "isInline" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8531d5a2823ded53ebf51f8623e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sic"."CommunicationChange" ("id" SERIAL NOT NULL, "communicationId" integer NOT NULL, "processName" character varying(150), "fromText" text NOT NULL, "toText" text NOT NULL, "targetSkuCodes" text array NOT NULL DEFAULT '{}', "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_0a81dff1894e7b0540563ac5081" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "sic"."Communication_combinationscope_enum" AS ENUM('ALL_COMBINATIONS', 'SPECIFIC_SKUS', 'UNKNOWN')`);
        await queryRunner.query(`CREATE TABLE "sic"."Communication" ("id" SERIAL NOT NULL, "gmailThreadId" character varying(120) NOT NULL, "brandId" integer, "modelId" integer, "rawModelName" character varying(255), "projectCode" character varying(100), "operation" character varying(120), "subject" character varying(500) NOT NULL, "rawBody" text NOT NULL, "combinationScope" "sic"."Communication_combinationscope_enum" NOT NULL DEFAULT 'UNKNOWN', "senderName" character varying(180) NOT NULL, "senderEmail" character varying(255) NOT NULL, "evaluationMatrix" jsonb, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_07cccafe8d9dcefbc7c6aa31a19" UNIQUE ("gmailThreadId"), CONSTRAINT "PK_7ffb209c7a446f547f347eb079e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sic"."TvConfirmation" ("id" SERIAL NOT NULL, "dispatchId" integer NOT NULL, "factoryUnitId" integer NOT NULL, "tvIdentifier" character varying(120) NOT NULL, "confirmedByUser" character varying(180), "confirmedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_88248b5a9e5e18abfcecefa0f35" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "sic"."CommunicationUnitDispatch_status_enum" AS ENUM('MISSING_DE_PARA', 'PENDING_PCP', 'NEEDS_REVIEW', 'ACTIVE', 'ARCHIVED')`);
        await queryRunner.query(`CREATE TABLE "sic"."CommunicationUnitDispatch" ("id" SERIAL NOT NULL, "communicationId" integer NOT NULL, "factoryUnitId" integer NOT NULL, "status" "sic"."CommunicationUnitDispatch_status_enum" NOT NULL DEFAULT 'PENDING_PCP', "effectiveSchedule" character varying(255), "approverName" character varying(180), "approverEmail" character varying(255), "approvalType" character varying(60), "lastReplySnippet" text, "adjustedOrders" text array NOT NULL DEFAULT '{}', "approvedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_976f8ec0c5ae2d22ea08c0dd182" UNIQUE ("communicationId", "factoryUnitId"), CONSTRAINT "PK_f1ebe68ccdd332f76f872014c23" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sic"."FactoryUnit" ("id" integer NOT NULL, "code" character varying(20) NOT NULL, "name" character varying(120) NOT NULL, "active" boolean NOT NULL DEFAULT true, "enableRequisitions" boolean NOT NULL DEFAULT false, "aliases" text array NOT NULL DEFAULT '{}', CONSTRAINT "UQ_179b9587e8ea8e52324882fdc1d" UNIQUE ("code"), CONSTRAINT "PK_0a895aa0ab987372265732fe0d7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "sic"."ApprovalRule_ruletype_enum" AS ENUM('PCP_LOCAL', 'PCP_CORPORATE', 'VIA_VERDE')`);
        await queryRunner.query(`CREATE TABLE "sic"."ApprovalRule" ("id" SERIAL NOT NULL, "factoryUnitId" integer, "ruleType" "sic"."ApprovalRule_ruletype_enum" NOT NULL, "approverIdentifier" character varying(150) NOT NULL, "displayName" character varying(150), "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_a7cd817d43634bb1651527346f6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationSku" ADD CONSTRAINT "FK_be03c6d44bb49bfc20c4f17345a" FOREIGN KEY ("communicationId") REFERENCES "sic"."Communication"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationSku" ADD CONSTRAINT "FK_ee7bebbd1672e64ffa3f8311256" FOREIGN KEY ("productSkuId") REFERENCES "sic"."ProductSku"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."ProductSku" ADD CONSTRAINT "FK_7064c8574b62f9155c26ce4fb02" FOREIGN KEY ("modelId") REFERENCES "sic"."ProductModel"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."ProductModel" ADD CONSTRAINT "FK_18ae7404239ab767e4798b04f2a" FOREIGN KEY ("brandId") REFERENCES "sic"."Brand"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."UserAccessScope" ADD CONSTRAINT "FK_104eb64f01c9eba22512372d76e" FOREIGN KEY ("factoryUnitId") REFERENCES "sic"."FactoryUnit"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."UserAccessScope" ADD CONSTRAINT "FK_a88fc7854b520baf19e0f8563a0" FOREIGN KEY ("brandId") REFERENCES "sic"."Brand"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationAttachment" ADD CONSTRAINT "FK_b007d89a3348cc7798081f18e8a" FOREIGN KEY ("communicationId") REFERENCES "sic"."Communication"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationChange" ADD CONSTRAINT "FK_05c1644758bad9148f4b6cf3ce0" FOREIGN KEY ("communicationId") REFERENCES "sic"."Communication"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."Communication" ADD CONSTRAINT "FK_d98148b0c079f1ad97702218118" FOREIGN KEY ("brandId") REFERENCES "sic"."Brand"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."Communication" ADD CONSTRAINT "FK_ffcdc2bdb6fde84f333827a5824" FOREIGN KEY ("modelId") REFERENCES "sic"."ProductModel"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."TvConfirmation" ADD CONSTRAINT "FK_3cb1afa1c74b62d706edfdad74b" FOREIGN KEY ("dispatchId") REFERENCES "sic"."CommunicationUnitDispatch"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."TvConfirmation" ADD CONSTRAINT "FK_68402ff11d440dedfd76a1c5a56" FOREIGN KEY ("factoryUnitId") REFERENCES "sic"."FactoryUnit"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationUnitDispatch" ADD CONSTRAINT "FK_79fa71b89abb095bd81e7407ffb" FOREIGN KEY ("communicationId") REFERENCES "sic"."Communication"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationUnitDispatch" ADD CONSTRAINT "FK_c012542f441f8a7b005a1fef2e2" FOREIGN KEY ("factoryUnitId") REFERENCES "sic"."FactoryUnit"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sic"."ApprovalRule" ADD CONSTRAINT "FK_893d6035020fa4ebe5e8ba6d176" FOREIGN KEY ("factoryUnitId") REFERENCES "sic"."FactoryUnit"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "sic"."ApprovalRule" DROP CONSTRAINT "FK_893d6035020fa4ebe5e8ba6d176"`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationUnitDispatch" DROP CONSTRAINT "FK_c012542f441f8a7b005a1fef2e2"`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationUnitDispatch" DROP CONSTRAINT "FK_79fa71b89abb095bd81e7407ffb"`);
        await queryRunner.query(`ALTER TABLE "sic"."TvConfirmation" DROP CONSTRAINT "FK_68402ff11d440dedfd76a1c5a56"`);
        await queryRunner.query(`ALTER TABLE "sic"."TvConfirmation" DROP CONSTRAINT "FK_3cb1afa1c74b62d706edfdad74b"`);
        await queryRunner.query(`ALTER TABLE "sic"."Communication" DROP CONSTRAINT "FK_ffcdc2bdb6fde84f333827a5824"`);
        await queryRunner.query(`ALTER TABLE "sic"."Communication" DROP CONSTRAINT "FK_d98148b0c079f1ad97702218118"`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationChange" DROP CONSTRAINT "FK_05c1644758bad9148f4b6cf3ce0"`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationAttachment" DROP CONSTRAINT "FK_b007d89a3348cc7798081f18e8a"`);
        await queryRunner.query(`ALTER TABLE "sic"."UserAccessScope" DROP CONSTRAINT "FK_a88fc7854b520baf19e0f8563a0"`);
        await queryRunner.query(`ALTER TABLE "sic"."UserAccessScope" DROP CONSTRAINT "FK_104eb64f01c9eba22512372d76e"`);
        await queryRunner.query(`ALTER TABLE "sic"."ProductModel" DROP CONSTRAINT "FK_18ae7404239ab767e4798b04f2a"`);
        await queryRunner.query(`ALTER TABLE "sic"."ProductSku" DROP CONSTRAINT "FK_7064c8574b62f9155c26ce4fb02"`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationSku" DROP CONSTRAINT "FK_ee7bebbd1672e64ffa3f8311256"`);
        await queryRunner.query(`ALTER TABLE "sic"."CommunicationSku" DROP CONSTRAINT "FK_be03c6d44bb49bfc20c4f17345a"`);
        await queryRunner.query(`DROP TABLE "sic"."ApprovalRule"`);
        await queryRunner.query(`DROP TYPE "sic"."ApprovalRule_ruletype_enum"`);
        await queryRunner.query(`DROP TABLE "sic"."FactoryUnit"`);
        await queryRunner.query(`DROP TABLE "sic"."CommunicationUnitDispatch"`);
        await queryRunner.query(`DROP TYPE "sic"."CommunicationUnitDispatch_status_enum"`);
        await queryRunner.query(`DROP TABLE "sic"."TvConfirmation"`);
        await queryRunner.query(`DROP TABLE "sic"."Communication"`);
        await queryRunner.query(`DROP TYPE "sic"."Communication_combinationscope_enum"`);
        await queryRunner.query(`DROP TABLE "sic"."CommunicationChange"`);
        await queryRunner.query(`DROP TABLE "sic"."CommunicationAttachment"`);
        await queryRunner.query(`DROP TABLE "sic"."Brand"`);
        await queryRunner.query(`DROP TABLE "sic"."UserAccessScope"`);
        await queryRunner.query(`DROP TYPE "sic"."UserAccessScope_role_enum"`);
        await queryRunner.query(`DROP TABLE "sic"."ProductModel"`);
        await queryRunner.query(`DROP TABLE "sic"."ProductSku"`);
        await queryRunner.query(`DROP TABLE "sic"."CommunicationSku"`);
    }

}
