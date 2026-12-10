import { apiRequest } from "~/utils/api-request";

export type AwbMethod = "EASYBOX" | "ADDRESS";
export type AwbRowStatus = "review" | "ready" | "generated" | "failed";

export interface AwbIssue {
  code: string;
  detail?: string;
}

export interface LockerCandidate {
  id: number;
  name: string;
  city: string;
  county: string;
  source: "locker" | "ooh";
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
  lockerSource: "locker" | "ooh" | null;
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

export interface PickupPointView {
  id: number;
  alias: string;
  address: string;
  city: string;
  county: string;
  contacts: { id: number; name: string; phone: string }[];
}

export interface ServiceView {
  id: number;
  name: string;
  code: string;
}

export interface AwbGenerationBlock {
  code: string;
  message: string;
  pickupPoints: PickupPointView[];
  contacts: { id: number; name: string; phone: string }[];
  services: ServiceView[];
}

export interface GenerateAwbResult {
  blocked: AwbGenerationBlock | null;
  batchId: string | null;
  combinedPdfPath: string | null;
  combinedError: string;
  results: AwbShipment[];
}

export interface SavedAwbLabel {
  awbNumber: string;
  recipientName: string;
  createdAt: string;
}

export function toAwbPayload(row: AwbShipment) {
  return {
    id: row.id,
    sourceIndex: row.sourceIndex,
    method: row.method,
    recipientName: row.recipientName,
    phone: row.phone,
    email: row.email,
    street: row.street,
    city: row.city,
    county: row.county,
    postalCode: row.postalCode,
    lockerName: row.lockerName,
    lockerId: row.lockerId,
    lockerSource: row.lockerSource,
    lockerChecked: row.lockerChecked,
    lockerCandidates: row.lockerCandidates,
    cashOnDelivery: row.cashOnDelivery,
    insuredValue: row.insuredValue,
    unparsedLines: row.unparsedLines,
    awbNumber: row.awbNumber,
  };
}

export function useAwbBatch() {
  const { apiFetch } = useApi();

  const parseText = (text: string) =>
    apiFetch<{ shipments: AwbShipment[] }>("/admin/awb/parse", {
      method: "POST",
      body: JSON.stringify({ text }),
    });

  const validateShipments = (shipments: AwbShipment[]) =>
    apiFetch<{ shipments: AwbShipment[] }>("/admin/awb/validate", {
      method: "POST",
      body: JSON.stringify({ shipments: shipments.map(toAwbPayload) }),
    });

  const resolveLockers = (shipments: AwbShipment[]) =>
    apiFetch<{ shipments: AwbShipment[] }>("/admin/awb/resolve-lockers", {
      method: "POST",
      body: JSON.stringify({ shipments: shipments.map(toAwbPayload) }),
    });

  const generateAwbs = (shipments: AwbShipment[], selectedIds: string[]) =>
    apiFetch<GenerateAwbResult>("/admin/awb/generate", {
      method: "POST",
      body: JSON.stringify({
        shipments: shipments.map(toAwbPayload),
        selectedIds,
      }),
    });

  const downloadPdf = async (path: string, filename: string) => {
    const response = await apiRequest(path);
    if (!response.ok) {
      throw new Error("download_failed");
    }
    await savePdfResponse(response, filename);
  };

  const listSavedLabels = () =>
    apiFetch<{ labels: SavedAwbLabel[] }>("/admin/awb/labels");

  const deleteSavedLabel = async (awbNumber: string) => {
    const response = await apiRequest(`/admin/awb/labels/${encodeURIComponent(awbNumber)}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error("delete_failed");
    }
  };

  const downloadCombinedUploads = async (files: File[], filename: string) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    const response = await apiRequest("/admin/awb/pdf/combine", {
      method: "POST",
      body: form,
    });
    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }
    await savePdfResponse(response, filename);
  };

  const downloadCombinedLabels = async (awbNumbers: string[], filename: string) => {
    const response = await apiRequest("/admin/awb/labels/combine", {
      method: "POST",
      body: JSON.stringify({ awbNumbers }),
    });
    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }
    await savePdfResponse(response, filename);
  };

  return {
    parseText,
    validateShipments,
    resolveLockers,
    generateAwbs,
    downloadPdf,
    listSavedLabels,
    deleteSavedLabel,
    downloadCombinedLabels,
    downloadCombinedUploads,
  };
}

async function savePdfResponse(response: Response, filename: string) {
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) {
      return body.message.join(" ");
    }
    if (typeof body.message === "string" && body.message.trim()) {
      return body.message;
    }
  } catch {
    return "download_failed";
  }
  return "download_failed";
}
