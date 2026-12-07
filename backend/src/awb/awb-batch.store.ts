import { Injectable } from '@nestjs/common';

const BATCH_TTL_MS = 6 * 60 * 60 * 1000;

interface AwbBatch {
  expiresAt: number;
  labels: Map<string, Buffer>;
  combined: Buffer | null;
}

@Injectable()
export class AwbBatchStore {
  private readonly batches = new Map<string, AwbBatch>();

  create(batchId: string): void {
    this.sweep();
    this.batches.set(batchId, {
      expiresAt: Date.now() + BATCH_TTL_MS,
      labels: new Map(),
      combined: null,
    });
  }

  saveLabel(batchId: string, awbNumber: string, pdf: Buffer): void {
    const batch = this.getBatch(batchId);
    if (batch) {
      batch.labels.set(awbNumber, pdf);
    }
  }

  saveCombined(batchId: string, pdf: Buffer): void {
    const batch = this.getBatch(batchId);
    if (batch) {
      batch.combined = pdf;
    }
  }

  getLabel(batchId: string, awbNumber: string): Buffer | null {
    return this.getBatch(batchId)?.labels.get(awbNumber) ?? null;
  }

  getCombined(batchId: string): Buffer | null {
    return this.getBatch(batchId)?.combined ?? null;
  }

  private getBatch(batchId: string): AwbBatch | null {
    const batch = this.batches.get(batchId);
    if (!batch) {
      return null;
    }
    if (batch.expiresAt <= Date.now()) {
      this.batches.delete(batchId);
      return null;
    }
    return batch;
  }

  private sweep(): void {
    const now = Date.now();
    this.batches.forEach((batch, batchId) => {
      if (batch.expiresAt <= now) {
        this.batches.delete(batchId);
      }
    });
  }
}
