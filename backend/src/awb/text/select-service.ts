import { AwbMethod, ServiceView } from '../awb.types';
import { foldText } from './text-fold';

export type ServiceMatch =
  | { ok: true; service: ServiceView }
  | { ok: false; candidates: ServiceView[] };

function describe(service: ServiceView): string {
  return foldText(`${service.name} ${service.code} ${service.deliveryTypeName}`);
}

function isCrossBorder(service: ServiceView): boolean {
  return /\bxb\b|crossborder|cross border/.test(describe(service));
}

/** Sameday shows this as NextDay / Locker NextDay. */
function isLockerNextDay(service: ServiceView): boolean {
  if (isCrossBorder(service)) {
    return false;
  }
  const label = describe(service);
  if (/retur|return|c2c|home to|pudo/.test(label)) {
    return false;
  }
  return foldText(service.code) === 'ln' || /\blocker nextday\b|\blocker next day\b/.test(label);
}

function isStandard24H(service: ServiceView): boolean {
  const label = describe(service);
  if (/c2c|schimb|exchange|international|crossborder|retur|return|export|import|locker|easybox|ooh|pudo/.test(label)) {
    return false;
  }
  const name = foldText(service.name);
  const code = foldText(service.code);
  return name === '24h' || name === '24 h' || code === '24';
}

export function selectService(services: ServiceView[], method: AwbMethod): ServiceMatch {
  if (method === 'EASYBOX') {
    const lockerNextDay = services.filter(isLockerNextDay);
    if (lockerNextDay.length === 1) {
      return { ok: true, service: lockerNextDay[0] };
    }
    return { ok: false, candidates: lockerNextDay.length > 0 ? lockerNextDay : services };
  }

  const standard = services.filter(isStandard24H);
  if (standard.length === 1) {
    return { ok: true, service: standard[0] };
  }
  return { ok: false, candidates: standard.length > 0 ? standard : services };
}
