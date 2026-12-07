import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { RolesGuard } from '../common/guards/roles.guard';
import { AwbBatchStore } from './awb-batch.store';
import { AwbService } from './awb.service';
import { GenerateAwbDto } from './dto/generate-awb.dto';
import { ParseAwbDto } from './dto/parse-awb.dto';
import { ShipmentListDto } from './dto/awb-shipment.dto';

@Controller('admin/awb')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class AdminAwbController {
  constructor(
    private readonly awbService: AwbService,
    private readonly batches: AwbBatchStore,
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
}
