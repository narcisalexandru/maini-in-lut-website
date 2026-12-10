import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AwbLabel } from './entities/awb-label.entity';
import { mergePdfBuffers } from './sameday/pdf-merge';

export interface SavedAwbLabel {
  awbNumber: string;
  recipientName: string;
  createdAt: Date;
}

@Injectable()
export class AwbLabelArchive {
  constructor(
    @InjectRepository(AwbLabel)
    private readonly labels: Repository<AwbLabel>,
  ) {}

  async save(input: { awbNumber: string; recipientName: string; pdf: Buffer }): Promise<void> {
    const existing = await this.labels.findOne({ where: { awbNumber: input.awbNumber } });
    if (existing) {
      existing.recipientName = input.recipientName;
      existing.pdf = input.pdf;
      await this.labels.save(existing);
      return;
    }
    await this.labels.save(this.labels.create(input));
  }

  async list(): Promise<SavedAwbLabel[]> {
    return this.labels.find({
      select: { awbNumber: true, recipientName: true, createdAt: true },
      order: { createdAt: 'DESC' },
    });
  }

  async getPdf(awbNumber: string): Promise<Buffer | null> {
    const label = await this.labels.findOne({ where: { awbNumber } });
    return label ? Buffer.from(label.pdf) : null;
  }

  async remove(awbNumber: string): Promise<void> {
    const result = await this.labels.delete({ awbNumber });
    if (!result.affected) {
      throw new NotFoundException('Eticheta nu mai este salvată.');
    }
  }

  async combine(awbNumbers: string[]): Promise<Buffer> {
    const buffers: Buffer[] = [];
    for (const awbNumber of awbNumbers) {
      const pdf = await this.getPdf(awbNumber);
      if (!pdf) {
        throw new NotFoundException(`Eticheta ${awbNumber} nu este salvată.`);
      }
      buffers.push(pdf);
    }
    return mergePdfBuffers(buffers);
  }
}
