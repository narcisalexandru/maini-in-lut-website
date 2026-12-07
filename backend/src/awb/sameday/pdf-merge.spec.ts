import { PDFDocument } from 'pdf-lib';
import { mergePdfBuffers } from './pdf-merge';

async function onePagePdf(): Promise<Buffer> {
  const document = await PDFDocument.create();
  document.addPage([100, 100]);
  return Buffer.from(await document.save());
}

describe('mergePdfBuffers', () => {
  it('combines label pages into one file', async () => {
    const merged = await mergePdfBuffers([await onePagePdf(), await onePagePdf()]);
    const document = await PDFDocument.load(merged);
    expect(document.getPageCount()).toBe(2);
  });
});