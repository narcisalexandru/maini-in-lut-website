import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAwbController } from './admin-awb.controller';
import { AwbBatchStore } from './awb-batch.store';
import { AwbLabelArchive } from './awb-label.archive';
import { AwbService } from './awb.service';
import { AwbLabel } from './entities/awb-label.entity';
import { SamedayAwbClient } from './sameday/sameday-awb.client';

@Module({
  imports: [TypeOrmModule.forFeature([AwbLabel])],
  controllers: [AdminAwbController],
  providers: [AwbService, SamedayAwbClient, AwbBatchStore, AwbLabelArchive],
})
export class AwbModule {}
