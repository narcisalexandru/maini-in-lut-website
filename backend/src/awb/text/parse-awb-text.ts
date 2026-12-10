import { randomUUID } from 'crypto';
import { AwbShipment } from '../awb.types';
import { assessShipment, normalizePhone } from './assess-shipment';
import { matchCountyExact } from './romanian-counties';
import { clipText, foldText } from './text-fold';

const STREET_PART =
  /^(strada|str|bd|bulevardul|bulevard|calea|aleea|ale|intrarea|intr|piata|soseaua|splaiul|splai|drumul|dr|sos|bl|bloc|sc|scara|ap|et|etaj|nr)\b/;
const PERSON_NAME = /^[\p{L}][\p{L}'’.-]*(?:\s+[\p{L}][\p{L}'’.-]*)+$/u;

interface ParsedLines {
  email: string;
  phone: string;
  phoneInvalid: boolean;
  lockerName: string;
  street: string;
  city: string;
  county: string;
  recipientName: string;
  hasEasybox: boolean;
  unparsedLines: string[];
}

function emptyParsed(): ParsedLines {
  return {
    email: '',
    phone: '',
    phoneInvalid: false,
    lockerName: '',
    street: '',
    city: '',
    county: '',
    recipientName: '',
    hasEasybox: false,
    unparsedLines: [],
  };
}

function stripBullet(line: string): string {
  return line.replace(/^[\u2022\u2023\u25E6\u2043\u2219•*\-]+\s*/, '').trim();
}

function looksLikePhoneAttempt(line: string): boolean {
  return /^[+\d][\d\s.\-()]+$/.test(line) && line.replace(/\D/g, '').length >= 9;
}

function isStreetPart(part: string): boolean {
  const folded = foldText(part);
  if (!folded || /^sector(?:ul)?\s+\d+$/.test(folded)) {
    return false;
  }
  return STREET_PART.test(folded) || /\bnr\b|\bnumar\b/.test(folded);
}

function countyFromPart(part: string): string | null {
  const folded = foldText(part);
  const stripped = folded.replace(/^(judetul|judet|jud)\s+/, '');
  const match = matchCountyExact(stripped);
  return match.status === 'match' ? match.name : null;
}

function sectorCity(part: string): string | null {
  const match = foldText(part).match(/^sector(?:ul)?\s+(\d+)$/);
  return match ? `Sectorul ${match[1]}` : null;
}

/** A checkout export glues the street number to the city: `18Borlesti`, `Nr12Gătaia`. */
function unglueCity(part: string): { head: string; place: string } | null {
  const match = part.match(/^(.*?)(?:\b(?:nr|numar)\.?\s*)?(\d+)\s*([\p{L}][\p{L}\s.'’-]+)$/iu);
  if (!match) {
    return null;
  }
  const place = match[3].trim();
  if (place.length < 2) {
    return null;
  }
  const head = match[1].trim().replace(/[,\s]+$/u, '');
  const streetBit = head ? `${head} nr ${match[2]}` : `nr ${match[2]}`;
  return { head: streetBit, place };
}

function splitCountyAnywhere(parts: string[]): { street: string; city: string; county: string } | null {
  let county = '';
  const countyHits = parts.flatMap((part, index) => {
    const name = countyFromPart(part);
    return name ? [{ index, name }] : [];
  });
  const consumed = new Set<number>();
  if (countyHits.length === 1) {
    county = countyHits[0].name;
    consumed.add(countyHits[0].index);
  } else if (countyHits.length >= 2) {
    const sameCounty = new Set(countyHits.map((hit) => hit.name)).size === 1;
    const lastIsCounty = countyHits.some((hit) => hit.index === parts.length - 1);
    if (!sameCounty || !lastIsCounty) {
      return null;
    }
    county = countyHits[countyHits.length - 1].name;
    consumed.add(parts.length - 1);
  }

  const streetParts = parts.filter((part, index) => !consumed.has(index) && isStreetPart(part));
  parts.forEach((part, index) => {
    if (!consumed.has(index) && isStreetPart(part)) {
      consumed.add(index);
    }
  });
  const street = streetParts.join(', ');
  const city = parts.filter((_, index) => !consumed.has(index)).join(', ');
  if (!street && !county) {
    return null;
  }
  return { street, city, county };
}

function splitCountyLast(
  parts: string[],
  county: string,
): { street: string; city: string; county: string } {
  const countyIndex = parts.length - 1;
  const sector = parts.map((part) => sectorCity(part)).find((city): city is string => city !== null);
  if (foldText(county) === 'bucuresti' && sector) {
    const street = parts.flatMap((part, index) => {
      if (index === countyIndex || sectorCity(part)) {
        return [];
      }
      const unglue = unglueCity(part);
      if (unglue && foldText(unglue.place) === 'bucuresti') {
        return unglue.head ? [unglue.head] : [];
      }
      return [part];
    });
    return { street: street.join(', '), city: sector, county };
  }

  const cityPart = parts[countyIndex - 1] ?? '';
  const unglue = unglueCity(cityPart);
  if (!unglue) {
    return {
      street: parts.slice(0, countyIndex - 1).join(', '),
      city: cityPart,
      county,
    };
  }
  return {
    street: [...parts.slice(0, countyIndex - 1), unglue.head].filter(Boolean).join(', '),
    city: unglue.place,
    county,
  };
}

function splitBucharest(parts: string[]): { street: string; city: string; county: string } | null {
  const sector = parts.map((part) => sectorCity(part)).find((city): city is string => city !== null);
  const hasBucharest = parts.some((part) => {
    if (countyFromPart(part) === 'București') {
      return true;
    }
    const unglue = unglueCity(part);
    return unglue !== null && foldText(unglue.place) === 'bucuresti';
  });
  if (!sector || !hasBucharest) {
    return null;
  }
  const street = parts.flatMap((part) => {
    if (countyFromPart(part) === 'București' || sectorCity(part)) {
      return [];
    }
    const unglue = unglueCity(part);
    if (unglue && foldText(unglue.place) === 'bucuresti') {
      return unglue.head ? [unglue.head] : [];
    }
    return [part];
  });
  return { street: street.join(', '), city: sector, county: 'București' };
}

function splitSatAfterCounty(parts: string[]): { street: string; city: string; county: string } | null {
  const sat = parts[parts.length - 1]?.match(/^sat\s+(.+)$/i);
  if (!sat) {
    return null;
  }
  const countyHits = parts.flatMap((part, index) => {
    const name = countyFromPart(part);
    return name ? [{ index, name }] : [];
  });
  if (countyHits.length !== 1) {
    return null;
  }
  const county = countyHits[0];
  const street = parts.flatMap((part, index) => {
    if (index === county.index || index === parts.length - 1) {
      return [];
    }
    const unglue = unglueCity(part);
    if (unglue && foldText(unglue.place) === foldText(county.name)) {
      return unglue.head ? [unglue.head] : [];
    }
    return [part];
  });
  return { street: street.join(', '), city: sat[1].trim(), county: county.name };
}

function applyAddress(parsed: ParsedLines, line: string): boolean {
  const parts = line
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2 && !isStreetPart(line)) {
    return false;
  }

  const countyAtEnd = parts.length >= 2 ? countyFromPart(parts[parts.length - 1]) : null;
  const split = parts.length < 2
    ? { street: line, city: '', county: '' }
    : splitBucharest(parts) ?? splitSatAfterCounty(parts) ?? (countyAtEnd
      ? splitCountyLast(parts, countyAtEnd)
      : splitCountyAnywhere(parts));
  if (!split) {
    return false;
  }
  const { street, city, county } = split;

  if (parsed.street || parsed.city || parsed.county) {
    parsed.unparsedLines.push(line);
    return true;
  }

  parsed.street = street;
  parsed.city = city;
  parsed.county = county;
  return true;
}

const FIELD_LABELS: Record<string, 'name' | 'email' | 'phone' | 'address' | 'easybox'> = {
  nume: 'name',
  numele: 'name',
  name: 'name',
  email: 'email',
  'e mail': 'email',
  'adresa de email': 'email',
  'adresa email': 'email',
  telefon: 'phone',
  tel: 'phone',
  phone: 'phone',
  'numar de telefon': 'phone',
  'numarul de telefon': 'phone',
  'numar telefon': 'phone',
  'nr de telefon': 'phone',
  'nr telefon': 'phone',
  adresa: 'address',
  address: 'address',
  easybox: 'easybox',
  'easy box': 'easybox',
};

function takeLabeled(line: string): { kind: 'name' | 'email' | 'phone' | 'address' | 'easybox'; value: string } | null {
  const match = line.match(/^([^:]{1,40}):\s*(.*)$/);
  if (match) {
    const kind = FIELD_LABELS[foldText(match[1])];
    if (!kind) {
      return null;
    }
    return { kind, value: match[2].trim() };
  }

  const folded = foldText(line);
  if (folded.startsWith('adresa de email ') || folded.startsWith('adresa email ')) {
    return { kind: 'email', value: line.replace(/^adres[aă]\s+(?:de\s+)?email\s+/i, '').trim() };
  }
  if (folded.startsWith('adresa ') || folded.startsWith('address ')) {
    return { kind: 'address', value: line.replace(/^(?:adres[aă]|address)\s+/i, '').trim() };
  }
  return null;
}

function consumeAddressNote(parsed: ParsedLines, line: string): boolean {
  const folded = foldText(line);
  if (!/^(la|pe|livrare la|livrare pe) adresa\b/.test(folded)) {
    return false;
  }
  const rest = line
    .replace(/^(?:livrare\s+)?(?:la|pe)\s+adresa(?:\s+transport(?:ului|atorului))?\s*[:\-–]?\s*/i, '')
    .trim();
  if (!rest || foldText(rest) === 'transportului' || foldText(rest) === 'transportatorului') {
    return true;
  }
  return applyAddress(parsed, rest);
}

function consumeLine(parsed: ParsedLines, line: string): void {
  const labeled = takeLabeled(line);
  const easybox = line.match(/^easybox\b[:\s-]*(.*)$/i);
  if (labeled?.kind === 'easybox' || easybox) {
    parsed.hasEasybox = true;
    if (parsed.lockerName) {
      parsed.unparsedLines.push(line);
      return;
    }
    const lockerName = labeled?.kind === 'easybox' ? labeled.value : (easybox?.[1] ?? '');
    parsed.lockerName = clipText(lockerName, 200);
    return;
  }

  const value = labeled?.value ?? line;
  const kind = labeled?.kind ?? null;
  if (!value) {
    parsed.unparsedLines.push(line);
    return;
  }

  if (kind === 'email' || (kind === null && value.includes('@'))) {
    if (parsed.email) {
      parsed.unparsedLines.push(line);
      return;
    }
    parsed.email = clipText(value, 200);
    return;
  }

  if (kind === 'phone' || (kind === null && (looksLikePhoneAttempt(value) || normalizePhone(value)))) {
    if (parsed.phone || parsed.phoneInvalid) {
      parsed.unparsedLines.push(line);
      return;
    }
    const phone = normalizePhone(value);
    if (phone) {
      parsed.phone = phone;
    } else {
      parsed.phoneInvalid = true;
      parsed.phone = clipText(value, 30);
    }
    return;
  }

  if (kind === 'name') {
    if (parsed.recipientName) {
      parsed.unparsedLines.push(line);
      return;
    }
    parsed.recipientName = clipText(value, 150);
    return;
  }

  if (kind === 'address') {
    if (!applyAddress(parsed, value)) {
      parsed.unparsedLines.push(line);
    }
    return;
  }

  if (consumeAddressNote(parsed, value) || applyAddress(parsed, value)) {
    return;
  }

  if (PERSON_NAME.test(value)) {
    if (parsed.recipientName) {
      parsed.unparsedLines.push(line);
      return;
    }
    parsed.recipientName = clipText(value, 150);
    return;
  }

  parsed.unparsedLines.push(clipText(line, 300));
}

function shipmentFromEntry(sourceIndex: number, lines: string[], createId: () => string): AwbShipment {
  const parsed = emptyParsed();
  lines.forEach((line) => consumeLine(parsed, line));

  return assessShipment({
    id: createId(),
    sourceIndex,
    method: parsed.hasEasybox ? 'EASYBOX' : 'ADDRESS',
    recipientName: parsed.recipientName,
    phone: parsed.phone,
    email: parsed.email,
    street: parsed.street,
    city: parsed.city,
    county: parsed.county,
    postalCode: '',
    lockerName: parsed.lockerName,
    lockerId: null,
    lockerSource: null,
    lockerChecked: false,
    lockerCandidates: [],
    cashOnDelivery: 0,
    insuredValue: 0,
    unparsedLines: parsed.unparsedLines,
    issues: [],
    status: 'review',
    awbNumber: '',
    error: '',
    errorCode: '',
    pdfPath: '',
  });
}

export function parseAwbText(text: string, createId: () => string = randomUUID): AwbShipment[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const shipments: AwbShipment[] = [];
  let sourceIndex: number | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (sourceIndex === null || buffer.length === 0) {
      sourceIndex = null;
      buffer = [];
      return;
    }
    shipments.push(shipmentFromEntry(sourceIndex, buffer, createId));
    sourceIndex = null;
    buffer = [];
  };

  lines.forEach((raw) => {
    const trimmed = raw.trim();
    const inline = trimmed.match(/^(\d{1,4})\.\s*(.*)$/);
    const bare = trimmed.match(/^(\d{1,4})$/);
    if (inline || bare) {
      flush();
      sourceIndex = Number((inline ?? bare)?.[1]);
      buffer = [];
      const rest = inline?.[2]?.trim() ?? '';
      if (rest) {
        buffer.push(stripBullet(rest));
      }
      return;
    }
    if (sourceIndex === null || !trimmed) {
      return;
    }
    buffer.push(stripBullet(trimmed));
  });
  flush();

  return shipments;
}
