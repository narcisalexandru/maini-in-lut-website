import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { RolesGuard } from '../common/guards/roles.guard';
import { AwbBatchStore } from './awb-batch.store';
import { AwbLabelArchive } from './awb-label.archive';
import { AwbService } from './awb.service';
import { CombineAwbLabelsDto } from './dto/combine-awb-labels.dto';
import { GenerateAwbDto } from './dto/generate-awb.dto';
import { ParseAwbDto } from './dto/parse-awb.dto';
import { ShipmentListDto } from './dto/awb-shipment.dto';
import { mergePdfBuffers } from './sameday/pdf-merge';

@Controller('admin/awb')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class AdminAwbController {
  constructor(
    private readonly awbService: AwbService,
    private readonly batches: AwbBatchStore,
    private readonly labels: AwbLabelArchive,
  ) {}

  @Post('parse')
  parse(@Body() dto: ParseAwbDto) {
    return { shipments: this.awbService.parse(dto.text) };
  }

  @Post('validate')
  validate(@Body() dto: ShipmentListDto) {
    return { shipments: this.awbService.validate(dto.shipments) };
  }

  @Post('resolve-lockers')
  resolveLockers(@Body() dto: ShipmentListDto) {
    return this.awbService.resolveLockers(dto.shipments).then((shipments) => ({ shipments }));
  }

  @Post('generate')
  generate(@Body() dto: GenerateAwbDto) {
    return this.awbService.generate(dto.shipments, dto.selectedIds);
  }

  @Get('labels')
  savedLabels() {
    return this.labels.list().then((labels) => ({ labels }));
  }

  @Post('labels/combine')
  async combineLabels(@Body() dto: CombineAwbLabelsDto): Promise<StreamableFile> {
    const pdf = await this.labels.combine(dto.awbNumbers);
    return this.pdfFile(pdf, 'awb-combinat.pdf');
  }

  @Post('pdf/combine')
  @UseInterceptors(
    FilesInterceptor('files', 20, {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024, files: 20 },
    }),
  )
  async combineUploads(@UploadedFiles() files: Express.Multer.File[]): Promise<StreamableFile> {
    if (!files || files.length < 2) {
      throw new BadRequestException('Încarcă cel puțin două PDF-uri.');
    }
    const buffers = files.map((file) => {
      const name = file.originalname.replace(/[\r\n"]/g, '').slice(0, 80) || 'fisier';
      if (!file.buffer.subarray(0, 5).toString('latin1').startsWith('%PDF')) {
        throw new BadRequestException(`${name} nu este un PDF.`);
      }
      return file.buffer;
    });
    try {
      return this.pdfFile(await mergePdfBuffers(buffers), 'pdf-combinat.pdf');
    } catch {
      throw new BadRequestException('Unul dintre PDF-uri nu a putut fi citit.');
    }
  }

  @Get('labels/:awbNumber')
  async downloadSavedLabel(@Param('awbNumber') awbNumber: string): Promise<StreamableFile> {
    const pdf = await this.savedPdf(awbNumber);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="awb-${awbNumber}.pdf"`,
    });
  }

  @Delete('labels/:awbNumber')
  async deleteSavedLabel(@Param('awbNumber') awbNumber: string): Promise<void> {
    this.assertAwbNumber(awbNumber);
    await this.labels.remove(awbNumber);
  }

  @Get('batches/:batchId/combined')
  downloadCombined(@Param('batchId', new ParseUUIDPipe({ version: '4' })) batchId: string): StreamableFile {
    const pdf = this.batches.getCombined(batchId);
    if (!pdf) {
      throw new NotFoundException('PDF-ul combinat nu mai este disponibil.');
    }
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: 'attachment; filename="awb-sameday.pdf"',
    });
  }

  @Get('batches/:batchId/labels/:awbNumber')
  downloadLabel(
    @Param('batchId', new ParseUUIDPipe({ version: '4' })) batchId: string,
    @Param('awbNumber') awbNumber: string,
  ): StreamableFile {
    if (!/^[A-Za-z0-9-]{3,40}$/.test(awbNumber)) {
      throw new NotFoundException('AWB-ul nu este disponibil.');
    }
    const pdf = this.batches.getLabel(batchId, awbNumber);
    if (!pdf) {
      throw new NotFoundException('Eticheta nu mai este disponibilă.');
    }
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="awb-${awbNumber}.pdf"`,
    });
  }

  private pdfFile(pdf: Buffer, filename: string): StreamableFile {
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
    });
  }

  private async savedPdf(awbNumber: string): Promise<Buffer> {
    this.assertAwbNumber(awbNumber);
    const pdf = await this.labels.getPdf(awbNumber);
    if (!pdf) {
      throw new NotFoundException('Eticheta nu mai este disponibilă.');
    }
    return pdf;
  }

  private assertAwbNumber(awbNumber: string): void {
    if (!/^[A-Za-z0-9-]{3,40}$/.test(awbNumber)) {
      throw new NotFoundException('AWB-ul nu este disponibil.');
    }
  }
}
