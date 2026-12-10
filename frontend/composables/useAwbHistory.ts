import type { AwbShipment } from "~/composables/useAwbBatch";

const STORAGE_KEY = "awb-interpretation-history";
const HISTORY_LIMIT = 40;

export interface AwbHistoryEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  sourceText: string;
  shipments: AwbShipment[];
}

function isHistoryEntry(entry: unknown): entry is AwbHistoryEntry {
  if (!entry || typeof entry !== "object") {
    return false;
  }
  const record = entry as AwbHistoryEntry;
  return typeof record.id === "string" && Array.isArray(record.shipments);
}

function readHistory(): AwbHistoryEntry[] {
  if (!import.meta.client) {
    return [];
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isHistoryEntry) : [];
  } catch {
    return [];
  }
}

function writeHistory(entries: AwbHistoryEntry[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, HISTORY_LIMIT)));
}

export function useAwbHistory() {
  const entries = ref<AwbHistoryEntry[]>([]);
  const activeId = ref<string | null>(null);

  function load() {
    entries.value = readHistory();
  }

  function remember(sourceText: string, shipments: AwbShipment[]) {
    const now = new Date().toISOString();
    const entry: AwbHistoryEntry = {
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      sourceText,
      shipments,
    };
    entries.value = [entry, ...entries.value].slice(0, HISTORY_LIMIT);
    writeHistory(entries.value);
    activeId.value = entry.id;
  }

  function updateActive(shipments: AwbShipment[]) {
    if (!activeId.value) {
      return;
    }
    const updatedAt = new Date().toISOString();
    entries.value = entries.value.map((entry) =>
      entry.id === activeId.value ? { ...entry, shipments, updatedAt } : entry,
    );
    writeHistory(entries.value);
  }

  function activate(id: string) {
    activeId.value = id;
  }

  function remove(id: string) {
    entries.value = entries.value.filter((entry) => entry.id !== id);
    writeHistory(entries.value);
    if (activeId.value === id) {
      activeId.value = null;
    }
  }

  return { entries, activeId, load, remember, updateActive, activate, remove };
}
