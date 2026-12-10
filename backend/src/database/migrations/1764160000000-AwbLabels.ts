import { MigrationInterface, QueryRunner } from 'typeorm';

export class AwbLabels1764160000000 implements MigrationInterface {
  name = 'AwbLabels1764160000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "awb_label" (
        "id" SERIAL PRIMARY KEY,
        "awbNumber" character varying(40) NOT NULL,
        "recipientName" character varying(150) NOT NULL DEFAULT '',
        "pdf" bytea NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_awb_label_awbNumber" UNIQUE ("awbNumber")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "awb_label"`);
  }
}
