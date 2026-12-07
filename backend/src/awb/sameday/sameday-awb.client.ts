import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AWB_PARCEL } from '../config/awb-shipment.defaults';
import { AwbShipment, PickupPointView, ServiceView } from '../awb.types';
import { LockerRecord } from '../text/match-locker';
import { foldText } from '../text/text-fold';
import { encodeSamedayForm } from './sameday-form';

const PAGE_SIZE = 500;
const MAX_PAGES = 40;
const LOCKER_CACHE_MS = 15 * 60 * 1000;

export class SamedayApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface SamedayCredentials {
  username: string;
  password: string;
  baseUrl: string;
}

export interface ResolvedCity {
  cityId: number;
  countyId: number;
  postalCode: string;
}

export interface CreatedAwb {
  awbNumber: string;
}

interface TokenCache {
  value: string;
  expiresAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readPlace(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (isRecord(value)) {
    return readString(value.name);
  }
  return '';
}

function readData(payload: unknown): unknown[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    return [];
  }
  return payload.data;
}

function readPages(payload: unknown): number | null {
  if (!isRecord(payload)) {
    return null;
  }
  return readNumber(payload.pages);
}

function collectMessages(value: unknown, path: string, into: string[]): void {
  if (into.length >= 8) {
    return;
  }
  if (typeof value === 'string' && value.trim()) {
    into.push(path ? `${path}: ${value.trim()}` : value.trim());
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectMessages(item, path, into));
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  if (typeof value.message === 'string') {
    collectMessages(value.message, path, into);
  }
  if (Array.isArray(value.errors) || isRecord(value.errors)) {
    collectMessages(value.errors, path, into);
  }
  if (isRecord(value.children)) {
    Object.entries(value.children).forEach(([key, child]) => {
      collectMessages(child, path ? `${path}.${key}` : key, into);
    });
  }
}

export function samedayErrorMessage(body: unknown, status: number): string {
  const messages: string[] = [];
  collectMessages(body, '', messages);
  const unique = [...new Set(messages)].slice(0, 8);
  const specific = unique.filter((message) => message !== 'Validation Failed');
  const chosen = specific.length > 0 ? specific : unique;
  if (chosen.length === 0) {
    return `Sameday a răspuns cu status ${status}.`;
  }
  return chosen.join('; ').slice(0, 800);
}

@Injectable()
export class SamedayAwbClient {
  private token: TokenCache | null = null;
  private lockerCache: { key: string; expiresAt: number; lockers: LockerRecord[] } | null = null;

  constructor(private readonly configService: ConfigService) {}

  readCredentials(): SamedayCredentials | null {
    const username = this.readEnv('SAMEDAY_AWB_USERNAME', 'SAMEDAY_API_USERNAME');
    const password = this.readEnv('SAMEDAY_AWB_PASSWORD', 'SAMEDAY_API_PASSWORD');
    const baseUrl = (this.readEnv('SAMEDAY_AWB_BASE_URL') || 'https://api.sameday.ro').replace(/\/+$/, '');
    if (!username || !password) {
      return null;
    }
    return { username, password, baseUrl };
  }

  private readEnv(name: string, fallbackName?: string): string {
    const primary = this.configService.get<string>(name)?.trim() ?? '';
    if (primary) {
      return primary;
    }
    return fallbackName ? this.configService.get<string>(fallbackName)?.trim() ?? '' : '';
  }

  async getPickupPoints(): Promise<PickupPointView[]> {
    return this.listPages('/api/client/pickup-points', (item) => this.readPickupPoint(item));
  }

  async getServices(): Promise<ServiceView[]> {
    return this.listPages('/api/client/services', (item) => this.readService(item));
  }

  async getLockers(): Promise<LockerRecord[]> {
    const credentials = this.requireCredentials();
    const key = `${credentials.baseUrl}|${credentials.username}`;
    if (this.lockerCache && this.lockerCache.key === key && this.lockerCache.expiresAt > Date.now()) {
      return this.lockerCache.lockers;
    }

    const lockers = await this.listPages('/api/client/lockers', (item) => this.readLocker(item));
    let ooh: LockerRecord[] = [];
    try {
      ooh = await this.listPages('/api/client/ooh-locations', (item) => this.readOoh(item));
    } catch (error) {
      if (!(error instanceof SamedayApiError) || error.status !== 404) {
        throw error;
      }
    }

    const merged = [...lockers, ...ooh];
    this.lockerCache = { key, expiresAt: Date.now() + LOCKER_CACHE_MS, lockers: merged };
    return merged;
  }

  async findCity(city: string, county: string): Promise<ResolvedCity | null> {
    const params = new URLSearchParams({
      name: city,
      page: '1',
      countPerPage: '50',
    });
    const payload = await this.getJson(`/api/geolocation/city?${params.toString()}`);
    const expected = foldText(city);
    const expectedCounty = foldText(county);
    const matches = readData(payload).flatMap((item) => {
      if (!isRecord(item) || foldText(readString(item.name)) !== expected) {
        return [];
      }
      if (expectedCounty && foldText(readPlace(item.county)) !== expectedCounty) {
        return [];
      }
      const cityId = readNumber(item.id);
      const countyId = isRecord(item.county) ? readNumber(item.county.id) : null;
      if (cityId === null || countyId === null) {
        return [];
      }
      return [
        {
          cityId,
          countyId,
          postalCode: readString(item.postalCode),
        },
      ];
    });
    return matches.length === 1 ? matches[0] : null;
  }

  async createAwb(
    shipment: AwbShipment,
    pickupPointId: number,
    contactPersonId: number,
    serviceId: number,
    destination: {
      address: string;
      countyId: number | null;
      cityId: number | null;
      countyString: string;
      cityString: string;
      postalCode: string;
    },
  ): Promise<CreatedAwb> {
    const recipient: Record<string, string | number> = {
      name: shipment.recipientName,
      phoneNumber: shipment.phone,
      email: shipment.email,
      personType: 0,
      address: destination.address,
    };
    if (destination.countyId !== null && destination.cityId !== null) {
      recipient.county = destination.countyId;
      recipient.city = destination.cityId;
    } else {
      recipient.countyString = destination.countyString;
      recipient.cityString = destination.cityString;
    }
    if (destination.postalCode) {
      recipient.postalCode = destination.postalCode;
    }

    const fields: Record<string, unknown> = {
      pickupPoint: pickupPointId,
      contactPerson: contactPersonId,
      packageType: AWB_PARCEL.packageType,
      packageNumber: AWB_PARCEL.count,
      packageWeight: AWB_PARCEL.weightKg,
      service: serviceId,
      awbPayment: 1,
      cashOnDelivery: shipment.cashOnDelivery,
      insuredValue: shipment.insuredValue,
      thirdPartyPickup: 0,
      awbRecipient: recipient,
      parcels: [
        {
          weight: AWB_PARCEL.weightKg,
          width: AWB_PARCEL.widthCm,
          length: AWB_PARCEL.lengthCm,
          height: AWB_PARCEL.heightCm,
        },
      ],
    };
    if (shipment.cashOnDelivery > 0) {
      fields.cashOnDeliveryReturns = 1;
    }
    if (shipment.method === 'EASYBOX' && shipment.lockerId !== null) {
      if (shipment.lockerSource === 'ooh') {
        fields.oohLastMile = shipment.lockerId;
      } else {
        fields.lockerLastMile = shipment.lockerId;
      }
    }

    const payload = await this.postForm('/api/awb', fields);
    const awbNumber = isRecord(payload) ? readString(payload.awbNumber) : '';
    if (!awbNumber) {
      throw new SamedayApiError(200, 'Sameday nu a întors un număr de AWB.');
    }
    return { awbNumber };
  }

  async downloadLabel(awbNumber: string): Promise<Buffer> {
    try {
      return await this.getPdf(`/api/awb/download/${encodeURIComponent(awbNumber)}/A6`);
    } catch (error) {
      if (error instanceof SamedayApiError && (error.status === 404 || error.status === 400)) {
        return this.getPdf(`/api/awb/download/${encodeURIComponent(awbNumber)}/A4`);
      }
      throw error;
    }
  }

  private requireCredentials(): SamedayCredentials {
    const credentials = this.readCredentials();
    if (!credentials) {
      throw new SamedayApiError(0, 'Credențialele AWB Sameday nu sunt configurate.');
    }
    return credentials;
  }

  private async listPages<T>(path: string, mapItem: (item: unknown) => T | null): Promise<T[]> {
    const collected: T[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const separator = path.includes('?') ? '&' : '?';
      const payload = await this.getJson(`${path}${separator}page=${page}&countPerPage=${PAGE_SIZE}`);
      const data = readData(payload);
      data.forEach((item) => {
        const mapped = mapItem(item);
        if (mapped) {
          collected.push(mapped);
        }
      });
      const pages = readPages(payload);
      if ((pages !== null && page >= pages) || data.length < PAGE_SIZE) {
        return collected;
      }
      if (page === MAX_PAGES) {
        throw new SamedayApiError(0, 'Lista Sameday este prea mare pentru o potrivire sigură.');
      }
    }
    return collected;
  }

  private readPickupPoint(item: unknown): PickupPointView | null {
    if (!isRecord(item)) {
      return null;
    }
    const id = readNumber(item.id);
    if (id === null) {
      return null;
    }
    const contacts = Array.isArray(item.pickupPointContactPerson)
      ? item.pickupPointContactPerson.flatMap((entry) => {
          if (!isRecord(entry)) {
            return [];
          }
          const contactId = readNumber(entry.id);
          if (contactId === null) {
            return [];
          }
          return [
            {
              id: contactId,
              name: readString(entry.name),
              phone: readString(entry.phoneNumber),
            },
          ];
        })
      : [];
    return {
      id,
      alias: readString(item.alias),
      address: readString(item.address),
      city: readPlace(item.city),
      county: readPlace(item.county),
      contacts,
    };
  }

  private readService(item: unknown): ServiceView | null {
    if (!isRecord(item)) {
      return null;
    }
    const id = readNumber(item.id);
    if (id === null) {
      return null;
    }
    return {
      id,
      name: readString(item.name),
      code: readString(item.serviceCode),
      deliveryTypeName: isRecord(item.deliveryType) ? readString(item.deliveryType.name) : '',
      isDefault: item.defaultServices === true,
    };
  }

  private readLocker(item: unknown): LockerRecord | null {
    if (!isRecord(item)) {
      return null;
    }
    const id = readNumber(item.lockerId);
    if (id === null || !readString(item.name)) {
      return null;
    }
    return {
      id,
      name: readString(item.name),
      city: readPlace(item.city),
      county: readPlace(item.county),
      address: readString(item.address),
      postalCode: readString(item.postalCode),
      source: 'locker',
    };
  }

  private readOoh(item: unknown): LockerRecord | null {
    if (!isRecord(item)) {
      return null;
    }
    const oohType = readNumber(item.oohType);
    if (oohType !== null && oohType !== 0 && oohType !== 1) {
      return null;
    }
    const id = readNumber(item.oohId);
    if (id === null || !readString(item.name)) {
      return null;
    }
    return {
      id,
      name: readString(item.name),
      city: readPlace(item.city),
      county: readPlace(item.county),
      address: readString(item.address),
      postalCode: readString(item.postalCode),
      source: 'ooh',
    };
  }

  private async getJson(path: string): Promise<unknown> {
    return this.request(path, { method: 'GET' });
  }

  private async postForm(path: string, fields: Record<string, unknown>): Promise<unknown> {
    return this.request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: encodeSamedayForm(fields),
    });
  }

  private async getPdf(path: string): Promise<Buffer> {
    const response = await this.authorizedFetch(path, {
      method: 'GET',
      headers: { Accept: 'application/pdf' },
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || contentType.includes('json') || contentType.includes('text')) {
      const body = await this.readBody(response);
      throw new SamedayApiError(response.status, samedayErrorMessage(body, response.status));
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.subarray(0, 4).toString() !== '%PDF') {
      throw new SamedayApiError(response.status, 'Răspunsul Sameday nu este un PDF.');
    }
    return bytes;
  }

  private async request(path: string, init: RequestInit): Promise<unknown> {
    const response = await this.authorizedFetch(path, init);
    const body = await this.readBody(response);
    if (!response.ok) {
      throw new SamedayApiError(response.status, samedayErrorMessage(body, response.status));
    }
    return body;
  }

  private async authorizedFetch(path: string, init: RequestInit, retry = true): Promise<Response> {
    const credentials = this.requireCredentials();
    const token = await this.getToken(credentials);
    const response = await fetch(`${credentials.baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'X-AUTH-TOKEN': token,
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 401 && retry) {
      this.token = null;
      return this.authorizedFetch(path, init, false);
    }
    return response;
  }

  private async getToken(credentials: SamedayCredentials): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) {
      return this.token.value;
    }
    const response = await fetch(`${credentials.baseUrl}/api/authenticate`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-AUTH-USERNAME': credentials.username,
        'X-AUTH-PASSWORD': credentials.password,
      },
      body: encodeSamedayForm({ remember_me: 1 }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = await this.readBody(response);
    if (!response.ok || !isRecord(body) || !readString(body.token)) {
      throw new SamedayApiError(response.status, samedayErrorMessage(body, response.status));
    }
    const expireAt = readString(body.expire_at);
    const parsed = Date.parse(expireAt.includes('T') ? expireAt : expireAt.replace(' ', 'T'));
    this.token = {
      value: readString(body.token),
      expiresAt: Number.isNaN(parsed) ? Date.now() + 11 * 60 * 60 * 1000 : parsed,
    };
    return this.token.value;
  }

  private async readBody(response: Response): Promise<unknown> {
    const text = await response.text();
    if (!text) {
      return null;
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text.slice(0, 500);
    }
  }
}
