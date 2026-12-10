import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  AwbGenerationBlock,
  AwbMethod,
  AwbShipment,
  GenerateAwbResult,
  ServiceView,
} from './awb.types';
import { AwbBatchStore } from './awb-batch.store';
import { AwbLabelArchive } from './awb-label.archive';
import { AWB_SENDER } from './config/awb-shipment.defaults';
import { AwbShipmentDto } from './dto/awb-shipment.dto';
import { SamedayApiError, SamedayAwbClient } from './sameday/sameday-awb.client';
import { mergePdfBuffers } from './sameday/pdf-merge';
import { assessShipment } from './text/assess-shipment';
import { matchLocker } from './text/match-locker';
import { matchPickupPoint } from './text/match-pickup-point';
import { parseAwbText } from './text/parse-awb-text';
import { selectService } from './text/select-service';

const SHIPMENT_LIMIT = 200;

class RowPrepError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

@Injectable()
export class AwbService {
  constructor(
    private readonly sameday: SamedayAwbClient,
    private readonly batches: AwbBatchStore,
    private readonly labels: AwbLabelArchive,
  ) {}

  parse(text: string): AwbShipment[] {
    const shipments = parseAwbText(text);
    if (shipments.length > SHIPMENT_LIMIT) {
      throw new BadRequestException(`Lista depășește ${SHIPMENT_LIMIT} de expedieri.`);
    }
    return shipments;
  }

  validate(shipments: AwbShipmentDto[]): AwbShipment[] {
    return shipments.map((shipment) =>
      assessShipment({
        ...this.fromDto(shipment),
        awbNumber: '',
        pdfPath: '',
      }),
    );
  }

  async resolveLockers(shipments: AwbShipmentDto[]): Promise<AwbShipment[]> {
    const drafts = shipments.map((shipment) => this.fromDto(shipment));
    const needsLookup = drafts.some((shipment) => shipment.method === 'EASYBOX' && shipment.lockerName.trim());
    if (!needsLookup) {
      return drafts.map((shipment) => assessShipment(shipment));
    }

    let lockers;
    try {
      lockers = await this.sameday.getLockers();
    } catch (error) {
      throw this.asRequestError(error);
    }

    return drafts.map((shipment) => {
      if (shipment.method !== 'EASYBOX') {
        return assessShipment(shipment);
      }
      const match = matchLocker(shipment.lockerName, lockers);
      const street = shipment.street || match.address?.street || '';
      const city = shipment.city || match.address?.city || '';
      const county = shipment.county || match.address?.county || '';
      const postalCode = shipment.postalCode || match.address?.postalCode || '';
      return assessShipment({
        ...shipment,
        street,
        city,
        county,
        postalCode,
        lockerId: match.lockerId,
        lockerSource: match.lockerSource,
        lockerChecked: true,
        lockerCandidates: match.candidates,
      });
    });
  }

  async generate(shipments: AwbShipmentDto[], selectedIds: string[]): Promise<GenerateAwbResult> {
    const selected = new Set(selectedIds);
    const assessed = shipments.map((shipment) => this.present(this.fromDto(shipment)));
    const ready = assessed.filter(
      (shipment) => selected.has(shipment.id) && shipment.status === 'ready' && !shipment.awbNumber,
    );
    if (ready.length === 0) {
      return this.openResult(assessed);
    }

    let pickup: ReturnType<typeof matchPickupPoint>;
    let services: ServiceView[];
    try {
      pickup = matchPickupPoint(await this.sameday.getPickupPoints());
      if (!pickup.ok) {
        return this.blocked(assessed, pickup.code === 'pickup_point_mismatch'
          ? {
              code: 'pickup_point_mismatch',
              message: `Punctul de ridicare ${AWB_SENDER.pickupPointCode} nu corespunde contului Sameday. Nu s-a generat niciun AWB.`,
              pickupPoints: pickup.points,
              contacts: [],
              services: [],
            }
          : {
              code: 'contact_mismatch',
              message: `Persoana de contact ${AWB_SENDER.contactName} nu este unică pe punctul de ridicare. Nu s-a generat niciun AWB.`,
              pickupPoints: [pickup.point],
              contacts: pickup.contacts,
              services: [],
            });
      }
      services = await this.sameday.getServices();
    } catch (error) {
      const requestError = this.asRequestError(error);
      return this.blocked(assessed, {
        code: 'sameday_auth',
        message: requestError.message,
        pickupPoints: [],
        contacts: [],
        services: [],
      });
    }

    const chosen = new Map<AwbMethod, ServiceView>();
    const methods = new Set(ready.map((shipment) => shipment.method));
    for (const method of methods) {
      const match = selectService(services, method);
      if (!match.ok) {
        return this.blocked(assessed, {
          code: 'service_ambiguous',
          message: 'Serviciul Sameday pentru acest tip de livrare nu este unic. Nu s-a generat niciun AWB.',
          pickupPoints: [],
          contacts: [],
          services: match.candidates,
        });
      }
      chosen.set(method, match.service);
    }

    const batchId = randomUUID();
    this.batches.create(batchId);
    const pdfs: Buffer[] = [];
    const results: AwbShipment[] = [];
    for (const shipment of assessed) {
      if (!selected.has(shipment.id) || shipment.status !== 'ready' || shipment.awbNumber) {
        results.push(shipment);
        continue;
      }
      results.push(await this.createOne(shipment, pickup.point.id, pickup.contact.id, chosen, batchId, pdfs));
    }

    let combinedPdfPath: string | null = null;
    let combinedError = '';
    if (pdfs.length > 0) {
      try {
        this.batches.saveCombined(batchId, await mergePdfBuffers(pdfs));
        combinedPdfPath = `/admin/awb/batches/${batchId}/combined`;
      } catch {
        combinedError = 'combined_pdf_failed';
      }
    }

    return {
      blocked: null,
      batchId: pdfs.length > 0 ? batchId : null,
      combinedPdfPath,
      combinedError,
      results,
    };
  }

  private async createOne(
    shipment: AwbShipment,
    pickupPointId: number,
    contactPersonId: number,
    services: Map<AwbMethod, ServiceView>,
    batchId: string,
    pdfs: Buffer[],
  ): Promise<AwbShipment> {
    const service = services.get(shipment.method);
    if (!service) {
      return {
        ...shipment,
        status: 'failed',
        errorCode: 'service_ambiguous',
        error: 'Serviciul Sameday lipsește pentru acest rând.',
      };
    }

    try {
      const destination = await this.resolveDestination(shipment);
      const created = await this.sameday.createAwb(
        shipment,
        pickupPointId,
        contactPersonId,
        service.id,
        destination,
      );
      const generated = {
        ...shipment,
        status: 'generated' as const,
        awbNumber: created.awbNumber,
        postalCode: destination.postalCode || shipment.postalCode,
        issues: [],
        error: '',
        errorCode: '',
        pdfPath: '',
      };
      try {
        const pdf = await this.sameday.downloadLabel(created.awbNumber);
        this.batches.saveLabel(batchId, created.awbNumber, pdf);
        pdfs.push(pdf);
        let pdfPath = `/admin/awb/batches/${batchId}/labels/${created.awbNumber}`;
        let archiveError = '';
        try {
          await this.labels.save({
            awbNumber: created.awbNumber,
            recipientName: shipment.recipientName,
            pdf,
          });
          pdfPath = `/admin/awb/labels/${encodeURIComponent(created.awbNumber)}`;
        } catch {
          archiveError = 'Eticheta a fost creată, dar nu a putut fi păstrată în istoric.';
        }
        return {
          ...generated,
          pdfPath,
          error: archiveError,
          errorCode: archiveError ? 'label_archive' : '',
        };
      } catch (error) {
        const message = error instanceof SamedayApiError ? error.message : 'Eticheta PDF nu a putut fi descărcată.';
        return { ...generated, errorCode: 'label_pdf', error: message };
      }
    } catch (error) {
      if (error instanceof RowPrepError) {
        return { ...shipment, status: 'failed', errorCode: error.code, error: error.message };
      }
      if (error instanceof SamedayApiError) {
        return { ...shipment, status: 'failed', errorCode: 'sameday', error: error.message };
      }
      return { ...shipment, status: 'failed', errorCode: 'sameday', error: 'Generarea AWB a eșuat.' };
    }
  }

  private async resolveDestination(shipment: AwbShipment): Promise<{
    address: string;
    countyId: number | null;
    cityId: number | null;
    countyString: string;
    cityString: string;
    postalCode: string;
  }> {
    let postalCode = shipment.postalCode.trim();
    let countyId: number | null = null;
    let cityId: number | null = null;
    if (shipment.city.trim() && shipment.county.trim()) {
      const city = await this.sameday.findCity(shipment.city, shipment.county);
      if (city) {
        countyId = city.countyId;
        cityId = city.cityId;
        if (!postalCode && city.postalCode) {
          postalCode = city.postalCode;
        }
      } else if (shipment.method === 'ADDRESS' && !postalCode) {
        throw new RowPrepError(
          'city_unresolved',
          'Localitatea nu are o potrivire unică în Sameday și lipsește codul poștal.',
        );
      }
    }

    if (shipment.method === 'ADDRESS' && !postalCode) {
      throw new RowPrepError(
        'postal_code_required',
        'Completează codul poștal. Sameday nu a întors un cod unic pentru localitate.',
      );
    }

    return {
      address: shipment.street.trim() || shipment.lockerName.trim(),
      countyId,
      cityId,
      countyString: shipment.county,
      cityString: shipment.city,
      postalCode,
    };
  }

  private present(shipment: AwbShipment): AwbShipment {
    if (shipment.awbNumber) {
      return { ...shipment, status: 'generated', issues: [], error: '', errorCode: '' };
    }
    return assessShipment(shipment);
  }

  private fromDto(dto: AwbShipmentDto): AwbShipment {
    return {
      id: dto.id,
      sourceIndex: dto.sourceIndex,
      method: dto.method,
      recipientName: dto.recipientName,
      phone: dto.phone,
      email: dto.email,
      street: dto.street,
      city: dto.city,
      county: dto.county,
      postalCode: dto.postalCode,
      lockerName: dto.lockerName,
      lockerId: dto.lockerId ?? null,
      lockerSource: dto.lockerSource ?? null,
      lockerChecked: dto.lockerChecked,
      lockerCandidates: dto.lockerCandidates ?? [],
      cashOnDelivery: dto.cashOnDelivery ?? 0,
      insuredValue: dto.insuredValue ?? 0,
      unparsedLines: dto.unparsedLines ?? [],
      issues: [],
      status: 'review',
      awbNumber: dto.awbNumber?.trim() ?? '',
      error: '',
      errorCode: '',
      pdfPath: '',
    };
  }

  private openResult(results: AwbShipment[]): GenerateAwbResult {
    return {
      blocked: null,
      batchId: null,
      combinedPdfPath: null,
      combinedError: '',
      results,
    };
  }

  private blocked(results: AwbShipment[], blocked: AwbGenerationBlock): GenerateAwbResult {
    return {
      blocked,
      batchId: null,
      combinedPdfPath: null,
      combinedError: '',
      results,
    };
  }

  private asRequestError(error: unknown): BadRequestException {
    if (error instanceof SamedayApiError) {
      return new BadRequestException(error.message);
    }
    return new BadRequestException('Apelul către Sameday a eșuat.');
  }
}
