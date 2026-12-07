export type AwbMethod = 'EASYBOX' | 'ADDRESS';

export type AwbRowStatus = 'review' | 'ready' | 'generated' | 'failed';

export type AwbIssueCode =
  | 'missing_name'
  | 'name_uncertain'
  | 'missing_phone'
  | 'invalid_phone'
  | 'missing_email'
  | 'invalid_email'
  | 'missing_street'
  | 'missing_city'
  | 'missing_county'
  | 'ambiguous_county'
  | 'locker_unmapped'
  | 'locker_not_found'
  | 'locker_ambiguous'
  | 'unparsed_line';

export interface AwbIssue {
  code: AwbIssueCode;
  detail?: string;
}

export type LockerSource = 'locker' | 'ooh';

export interface LockerCandidate {
  id: number;
  name: string;
  city: string;
  county: string;
  source: LockerSource;
}

export interface AwbShipment {
  id: string;
  sourceIndex: number;
  method: AwbMethod;
  recipientName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  county: string;
  postalCode: string;
  lockerName: string;
  lockerId: number | null;
  lockerSource: LockerSource | null;
  lockerChecked: boolean;
  lockerCandidates: LockerCandidate[];
  cashOnDelivery: number;
  insuredValue: number;
  unparsedLines: string[];
  issues: AwbIssue[];
  status: AwbRowStatus;
  awbNumber: string;
  error: string;
  errorCode: string;
  pdfPath: string;
}

export interface PickupContactView {
  id: number;
  name: string;
  phone: string;
}

export interface PickupPointView {
  id: number;
  alias: string;
  address: string;
  city: string;
  county: string;
  contacts: PickupContactView[];
}

export interface ServiceView {
  id: number;
  name: string;
  code: string;
  deliveryTypeName: string;
  isDefault: boolean;
}

export type AwbBlockCode =
  | 'pickup_point_mismatch'
  | 'contact_mismatch'
  | 'service_ambiguous'
  | 'sameday_auth';

export interface AwbGenerationBlock {
  code: AwbBlockCode;
  message: string;
  pickupPoints: PickupPointView[];
  contacts: PickupContactView[];
  services: ServiceView[];
}

export interface GenerateAwbResult {
  blocked: AwbGenerationBlock | null;
  batchId: string | null;
  combinedPdfPath: string | null;
  combinedError: string;
  results: AwbShipment[];
}
