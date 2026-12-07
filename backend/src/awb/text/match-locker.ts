import { LockerCandidate, LockerSource } from '../awb.types';
import { foldText } from './text-fold';

export interface LockerRecord {
  id: number;
  name: string;
  city: string;
  county: string;
  address: string;
  postalCode: string;
  source: LockerSource;
}

export interface LockerMatch {
  lockerId: number | null;
  lockerSource: LockerSource | null;
  candidates: LockerCandidate[];
  address: {
    street: string;
    city: string;
    county: string;
    postalCode: string;
  } | null;
}

const LOCKER_STOP_WORDS = new Set([
  'str',
  'strada',
  'nr',
  'numar',
  'bl',
  'bloc',
  'sc',
  'scara',
  'ap',
  'et',
  'etaj',
  'sf',
  'sfantul',
  'easybox',
  'judet',
  'judetul',
  'jud',
  'de',
  'la',
  'si',
]);

function significantTokens(query: string): string[] {
  return foldText(query)
    .split(' ')
    .filter((token) => token.length > 1 && !LOCKER_STOP_WORDS.has(token));
}

function lockerText(locker: LockerRecord): string {
  return foldText(`${locker.name} ${locker.city} ${locker.county} ${locker.address}`);
}

function tokenFound(token: string, text: string): boolean {
  return text.split(' ').includes(token);
}

function toCandidate(locker: LockerRecord): LockerCandidate {
  return {
    id: locker.id,
    name: locker.name,
    city: locker.city,
    county: locker.county,
    source: locker.source,
  };
}

export function matchLocker(query: string, lockers: LockerRecord[]): LockerMatch {
  const foldedQuery = foldText(query);
  const tokens = significantTokens(query);
  const none: LockerMatch = {
    lockerId: null,
    lockerSource: null,
    candidates: [],
    address: null,
  };
  if (!foldedQuery || tokens.length === 0) {
    return none;
  }

  const exact = lockers.filter((locker) => foldText(locker.name) === foldedQuery);
  const pool =
    exact.length > 0
      ? exact
      : lockers.filter((locker) => {
          const text = lockerText(locker);
          return tokens.every((token) => tokenFound(token, text));
        });

  const unique: LockerRecord[] = [];
  pool.forEach((locker) => {
    const existing = unique.findIndex(
      (item) => item.id === locker.id && foldText(item.name) === foldText(locker.name),
    );
    if (existing === -1) {
      unique.push(locker);
      return;
    }
    if (locker.source === 'locker') {
      unique[existing] = locker;
    }
  });

  if (unique.length !== 1) {
    return {
      ...none,
      candidates: unique.slice(0, 8).map(toCandidate),
    };
  }

  const locker = unique[0];
  return {
    lockerId: locker.id,
    lockerSource: locker.source,
    candidates: [toCandidate(locker)],
    address: {
      street: locker.address,
      city: locker.city,
      county: locker.county,
      postalCode: locker.postalCode,
    },
  };
}
