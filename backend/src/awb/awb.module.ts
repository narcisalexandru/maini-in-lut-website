import { Module } from '@nestjs/common';
import { AdminAwbController } from './admin-awb.controller';
import { AwbBatchStore } from './awb-batch.store';
import { AwbService } from './awb.service';
import { SamedayAwbClient } from './sameday/sameday-awb.client';

@Module({
  controllers: [AdminAwbController],
  providers: [AwbService, SamedayAwbClient, AwbBatchStore],
})
export class AwbModule {}
