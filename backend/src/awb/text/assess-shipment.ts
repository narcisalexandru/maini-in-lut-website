import { AwbIssue, AwbShipment } from '../awb.types';
import { matchCounty } from './romanian-counties';
import { clipText } from './text-fold';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizePhone(value: string): string | null {
  const compact = value.replace(/[\s.\-()]/g, '');
  if (!/^\+?\d+$/.test(compact)) {
    return null;
  }

  let digits = compact.startsWith('+') ? compact.slice(1) : compact;
  if (digits.startsWith('0040')) {
    digits = `0${digits.slice(4)}`;
  } else if (digits.startsWith('40') && digits.length === 11) {
    digits = `0${digits.slice(2)}`;
  }

  return /^07\d{8}$/.test(digits) ? digits : null;
}

export function assessShipment(draft: AwbShipment): AwbShipment {
  const issues: AwbIssue[] = [];
  const recipientName = clipText(draft.recipientName, 150);
  const email = clipText(draft.email, 200);
  const phoneInput = draft.phone.trim();
  const normalizedPhone = normalizePhone(phoneInput);
  const phone = normalizedPhone ?? clipText(phoneInput, 30);
  const street = clipText(draft.street, 300);
  const city = clipText(draft.city, 120);
  let county = clipText(draft.county, 120);
  const countyMatch = matchCounty(county);

  if (!recipientName) {
    issues.push({ code: 'missing_name' });
  } else if (recipientName.split(/\s+/).length < 2) {
    issues.push({ code: 'name_uncertain' });
  }

  if (!phoneInput) {
    issues.push({ code: 'missing_phone' });
  } else if (!normalizedPhone) {
    issues.push({ code: 'invalid_phone' });
  }

  if (!email) {
    issues.push({ code: 'missing_email' });
  } else if (!EMAIL_PATTERN.test(email)) {
    issues.push({ code: 'invalid_email' });
  }

  if (countyMatch.status === 'match') {
    county = countyMatch.name;
  } else if (countyMatch.status === 'ambiguous') {
    issues.push({ code: 'ambiguous_county', detail: county });
  } else if (draft.method === 'ADDRESS' || countyMatch.status === 'none') {
    if (draft.method === 'ADDRESS' || county) {
      issues.push({ code: 'missing_county' });
    }
  }

  if (draft.method === 'ADDRESS') {
    if (!street) {
      issues.push({ code: 'missing_street' });
    }
    if (!city) {
      issues.push({ code: 'missing_city' });
    }
  } else if (!draft.lockerName.trim()) {
    issues.push({ code: 'locker_not_found' });
  } else if (draft.lockerId === null || !Number.isInteger(draft.lockerId) || draft.lockerId <= 0) {
    if (draft.lockerChecked && draft.lockerCandidates.length > 1) {
      issues.push({ code: 'locker_ambiguous' });
    } else if (draft.lockerChecked) {
      issues.push({ code: 'locker_not_found' });
    } else {
      issues.push({ code: 'locker_unmapped' });
    }
  }

  draft.unparsedLines.forEach((line) => {
    issues.push({ code: 'unparsed_line', detail: line });
  });

  const cashOnDelivery = Number.isFinite(draft.cashOnDelivery) ? draft.cashOnDelivery : 0;
  const insuredValue = Number.isFinite(draft.insuredValue) ? draft.insuredValue : 0;
  if (cashOnDelivery < 0 || insuredValue < 0) {
    issues.push({ code: 'unparsed_line', detail: 'cash-or-insured' });
  }

  return {
    ...draft,
    recipientName,
    phone,
    email,
    street,
    city,
    county,
    postalCode: clipText(draft.postalCode, 20),
    lockerName: clipText(draft.lockerName, 200),
    cashOnDelivery,
    insuredValue,
    issues,
    status: issues.length === 0 ? 'ready' : 'review',
    error: '',
    errorCode: '',
    pdfPath: '',
  };
}
