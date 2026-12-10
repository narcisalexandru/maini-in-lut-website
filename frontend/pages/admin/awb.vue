<template>
  <section>
    <h1 class="mb-2 text-2xl font-bold h-color-lunar-green">{{ t("title") }}</h1>
    <p class="mb-6 max-w-3xl text-sm h-color-lunar-green">{{ t("subtitle") }}</p>

    <label class="mb-2 block text-sm font-medium" for="awb-source">{{ t("sourceLabel") }}</label>
    <Textarea
      id="awb-source"
      v-model="sourceText"
      class="awb-source mb-4 w-full font-mono"
      rows="14"
      :placeholder="t('sourcePlaceholder')"
    />
    <div class="mb-6 flex flex-wrap gap-2">
      <Button
        :label="t('interpret')"
        icon="ph ph-text-aa"
        :loading="loading === 'parse'"
        :disabled="!sourceText.trim() || loading !== null"
        @click="interpret"
      />
      <Button
        severity="secondary"
        :label="t('resolveLockers')"
        icon="ph ph-map-pin"
        :loading="loading === 'lockers'"
        :disabled="!hasEasybox || loading !== null"
        @click="resolve"
      />
    </div>

    <div
      v-if="blocked"
      class="mb-6 rounded-xl border border-amber-600 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <p class="font-medium">{{ blockMessage }}</p>
      <ul v-if="blocked.pickupPoints.length" class="mt-3 space-y-2">
        <li v-for="point in blocked.pickupPoints" :key="point.id">
          <span class="font-medium">#{{ point.id }} {{ point.alias }}</span>
          — {{ point.address }}, {{ point.city }}, {{ point.county }}
          <span v-if="point.contacts.length">
            ({{ point.contacts.map((contact) => contact.name).join(", ") }})
          </span>
        </li>
      </ul>
      <ul v-if="blocked.contacts.length" class="mt-3 space-y-1">
        <li v-for="contact in blocked.contacts" :key="contact.id">
          #{{ contact.id }} {{ contact.name }} {{ contact.phone }}
        </li>
      </ul>
      <ul v-if="blocked.services.length" class="mt-3 space-y-1">
        <li v-for="service in blocked.services" :key="service.id">
          #{{ service.id }} {{ service.name }} ({{ service.code }})
        </li>
      </ul>
    </div>

    <div v-if="shipments.length" class="mb-4 flex flex-wrap items-center gap-2">
      <Button
        :label="t('generate', { count: selectedIds.length })"
        icon="ph ph-file-arrow-down"
        :loading="loading === 'generate'"
        :disabled="selectedIds.length === 0 || loading !== null"
        @click="generate"
      />
      <Button
        severity="secondary"
        outlined
        :label="t('selectReady')"
        :disabled="readyIds.length === 0 || loading !== null"
        @click="selectReady"
      />
      <Button
        v-if="combinedPdfPath"
        severity="secondary"
        :label="t('downloadCombined')"
        icon="ph ph-files"
        @click="download(combinedPdfPath, 'awb-sameday.pdf')"
      />
      <p v-if="combinedError" class="text-sm text-amber-800">{{ t("combinedFailed") }}</p>
    </div>

    <DataTable
      v-if="shipments.length"
      :value="shipments"
      data-key="id"
      striped-rows
      class="text-sm"
      scrollable
    >
      <Column :style="{ width: '3rem' }">
        <template #header>
          <Checkbox
            binary
            :model-value="allReadySelected"
            :disabled="readyIds.length === 0"
            :aria-label="t('selectReady')"
            @update:model-value="toggleReady($event)"
          />
        </template>
        <template #body="{ data }">
          <Checkbox
            binary
            :model-value="selectedIds.includes(data.id)"
            :disabled="data.status !== 'ready'"
            :aria-label="t('selectRow', { index: rowNumber(data.id) })"
            @update:model-value="toggleRow(data.id, $event)"
          />
        </template>
      </Column>
      <Column header="#" :style="{ width: '4rem' }">
        <template #body="{ data }">{{ rowNumber(data.id) }}</template>
      </Column>
      <Column :header="t('recipient')">
        <template #body="{ data }">{{ data.recipientName }}</template>
      </Column>
      <Column field="phone" :header="t('phone')" />
      <Column field="email" :header="t('email')" />
      <Column :header="t('method')">
        <template #body="{ data }">{{ t(`methodValue.${data.method}`) }}</template>
      </Column>
      <Column :header="t('destination')">
        <template #body="{ data }">
          <span>{{ destination(data) }}</span>
          <ul v-if="data.lockerCandidates.length > 1" class="mt-1 text-xs text-amber-800">
            <li v-for="candidate in data.lockerCandidates" :key="`${candidate.source}-${candidate.id}`">
              <button
                type="button"
                class="text-left underline"
                @click="useLocker(data, candidate)"
              >
                #{{ candidate.id }} {{ candidate.name }} ({{ candidate.city }}, {{ candidate.county }})
              </button>
            </li>
          </ul>
        </template>
      </Column>
      <Column :header="t('status')">
        <template #body="{ data }">
          <Tag :value="t(`statusValue.${data.status}`)" :severity="statusSeverity(data.status)" />
          <ul v-if="data.issues.length" class="mt-1 max-w-xs text-xs text-amber-900">
            <li v-for="issue in data.issues" :key="`${issue.code}-${issue.detail ?? ''}`">
              {{ issueLabel(issue) }}
            </li>
          </ul>
          <p v-if="rowError(data)" class="mt-1 max-w-xs text-xs text-red-700">
            {{ rowError(data) }}
          </p>
        </template>
      </Column>
      <Column field="awbNumber" :header="t('awbNumber')" />
      <Column :header="t('actions')">
        <template #body="{ data }">
          <div class="flex flex-wrap gap-2">
            <Button
              size="small"
              severity="secondary"
              outlined
              :label="t('edit')"
              @click.stop="openEdit(data)"
            />
            <Button
              v-if="data.pdfPath"
              size="small"
              severity="secondary"
              :label="t('download')"
              @click="download(data.pdfPath, `awb-${data.awbNumber}.pdf`)"
            />
            <Button
              size="small"
              severity="danger"
              text
              :label="t('deleteRow')"
              @click.stop="removeRow(data.id)"
            />
          </div>
        </template>
      </Column>
    </DataTable>
    <p v-else-if="interpreted" class="text-sm h-color-lunar-green">{{ t("empty") }}</p>

    <section class="mt-8">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <h2 class="text-lg font-semibold h-color-lunar-green">{{ t("savedPdfs") }}</h2>
        <Button
          severity="secondary"
          icon="ph ph-files"
          :label="t('combinePdfs', { count: selectedLabels.length })"
          :disabled="selectedLabels.length < 2 || combining"
          :loading="combining"
          @click="combineSaved"
        />
      </div>
      <p v-if="savedLabels.length === 0" class="text-sm h-color-lunar-green">{{ t("savedPdfsEmpty") }}</p>
      <ul v-else class="divide-y divide-stone-200 rounded-xl border border-stone-200">
        <li
          v-for="label in savedLabels"
          :key="label.awbNumber"
          class="flex flex-wrap items-center gap-3 px-3 py-2"
        >
          <Checkbox
            binary
            :model-value="selectedLabels.includes(label.awbNumber)"
            :aria-label="t('selectSaved', { awb: label.awbNumber })"
            @update:model-value="toggleSaved(label.awbNumber, $event)"
          />
          <div class="min-w-0 flex-1">
            <span class="font-medium">{{ label.awbNumber }}</span>
            <span class="ml-2 text-sm">{{ label.recipientName }}</span>
            <span class="mt-0.5 block text-sm text-stone-600">{{ formatWhen(label.createdAt) }}</span>
          </div>
          <Button
            size="small"
            severity="secondary"
            :label="t('download')"
            @click="download(savedLabelPath(label.awbNumber), `awb-${label.awbNumber}.pdf`)"
          />
          <Button
            size="small"
            severity="danger"
            text
            :label="t('deleteHistory')"
            @click="deleteSaved(label.awbNumber)"
          />
        </li>
      </ul>
    </section>

    <section class="mt-8">
      <h2 class="mb-2 text-lg font-semibold h-color-lunar-green">{{ t("uploadPdfs") }}</h2>
      <p class="mb-3 max-w-3xl text-sm h-color-lunar-green">{{ t("uploadPdfsHint") }}</p>
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <input
          ref="uploadInput"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          class="sr-only"
          @change="addUploads"
        />
        <Button
          severity="secondary"
          icon="ph ph-upload-simple"
          :label="t('choosePdfs')"
          @click="uploadInput?.click()"
        />
        <Button
          icon="ph ph-files"
          :label="t('combineUploads', { count: uploadFiles.length })"
          :disabled="uploadFiles.length < 2 || combiningUploads"
          :loading="combiningUploads"
          @click="combineUploads"
        />
      </div>
      <p v-if="uploadFiles.length === 0" class="text-sm h-color-lunar-green">{{ t("uploadPdfsEmpty") }}</p>
      <ul v-else class="divide-y divide-stone-200 rounded-xl border border-stone-200">
        <li
          v-for="(file, index) in uploadFiles"
          :key="`${file.name}-${file.size}-${index}`"
          class="flex flex-wrap items-center gap-3 px-3 py-2"
        >
          <span class="w-6 text-sm text-stone-500">{{ index + 1 }}</span>
          <span class="min-w-0 flex-1 truncate">{{ file.name }}</span>
          <Button
            size="small"
            severity="secondary"
            text
            :label="t('moveUp')"
            :disabled="index === 0"
            @click="moveUpload(index, -1)"
          />
          <Button
            size="small"
            severity="secondary"
            text
            :label="t('moveDown')"
            :disabled="index === uploadFiles.length - 1"
            @click="moveUpload(index, 1)"
          />
          <Button
            size="small"
            severity="danger"
            text
            :label="t('deleteHistory')"
            @click="removeUpload(index)"
          />
        </li>
      </ul>
    </section>

    <section v-if="history.length" class="mt-8">
      <h2 class="mb-3 text-lg font-semibold h-color-lunar-green">{{ t("history") }}</h2>
      <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200">
        <li
          v-for="entry in history"
          :key="entry.id"
          class="flex items-center justify-between gap-3 px-3 py-2"
          :class="{ 'bg-stone-50': entry.id === activeHistoryId }"
        >
          <button type="button" class="min-w-0 flex-1 text-left" @click="openHistory(entry)">
            <span class="font-medium">{{ formatWhen(entry.updatedAt) }}</span>
            <span class="ml-2 text-sm text-stone-600">{{ t("historyCount", { count: entry.shipments.length }) }}</span>
            <span class="mt-0.5 block truncate text-sm text-stone-700">{{ historyPreview(entry) }}</span>
          </button>
          <Button
            size="small"
            severity="danger"
            text
            icon="ph ph-trash"
            :label="t('deleteHistory')"
            @click="deleteHistory(entry.id)"
          />
        </li>
      </ul>
    </section>

    <Dialog
      v-model:visible="dialogVisible"
      modal
      append-to="body"
      :header="t('editTitle', { index: draft ? rowNumber(draft.id) : '' })"
      :style="{ width: '40rem' }"
    >
      <div v-if="draft" class="grid gap-3 md:grid-cols-2">
        <label class="block text-sm md:col-span-2">
          {{ t("recipient") }}
          <InputText v-model="draft.recipientName" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("phone") }}
          <InputText v-model="draft.phone" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("email") }}
          <InputText v-model="draft.email" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("method") }}
          <Select
            v-model="draft.method"
            class="mt-1 w-full"
            :options="methodOptions"
            option-label="label"
            option-value="value"
          />
        </label>
        <label class="block text-sm">
          {{ t("lockerName") }}
          <InputText v-model="draft.lockerName" class="mt-1 w-full" />
        </label>
        <label class="block text-sm md:col-span-2">
          {{ t("street") }}
          <InputText v-model="draft.street" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("city") }}
          <InputText v-model="draft.city" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("county") }}
          <InputText v-model="draft.county" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("postalCode") }}
          <InputText v-model="draft.postalCode" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("lockerId") }}
          <InputText v-model="lockerIdText" class="mt-1 w-full" />
        </label>
        <label class="block text-sm">
          {{ t("cashOnDelivery") }}
          <InputNumber
            v-model="draft.cashOnDelivery"
            class="mt-1 w-full"
            :min="0"
            :max-fraction-digits="2"
            :min-fraction-digits="0"
          />
        </label>
        <label class="block text-sm">
          {{ t("insuredValue") }}
          <InputNumber
            v-model="draft.insuredValue"
            class="mt-1 w-full"
            :min="0"
            :max-fraction-digits="2"
            :min-fraction-digits="0"
          />
        </label>
        <div v-if="draft.unparsedLines.length" class="md:col-span-2 text-sm text-amber-900">
          <p class="font-medium">{{ t("unparsedHint") }}</p>
          <ul class="mt-1 list-disc pl-5">
            <li v-for="line in draft.unparsedLines" :key="line">{{ line }}</li>
          </ul>
        </div>
      </div>
      <template #footer>
        <Button severity="secondary" :label="t('cancel')" @click="dialogVisible = false" />
        <Button :label="t('save')" :loading="loading === 'save'" @click="saveEdit" />
      </template>
    </Dialog>
  </section>
</template>

<script setup lang="ts">
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import type {
  AwbIssue,
  AwbShipment,
  AwbGenerationBlock,
  LockerCandidate,
  SavedAwbLabel,
} from "~/composables/useAwbBatch";

definePageMeta({
  layout: "admin",
  middleware: ["auth", "admin", "super-admin"],
});

const { t, locale } = useI18n({ useScope: "local" });
const toast = useToast();
const { parseText, validateShipments, resolveLockers, generateAwbs, downloadPdf, listSavedLabels, deleteSavedLabel, downloadCombinedLabels, downloadCombinedUploads } = useAwbBatch();
const { entries: history, activeId: activeHistoryId, load: loadHistory, remember, updateActive, activate, remove } = useAwbHistory();

useHead({ title: computed(() => t("title")) });

const sourceText = ref("");
const shipments = ref<AwbShipment[]>([]);
const selectedIds = ref<string[]>([]);
const blocked = ref<AwbGenerationBlock | null>(null);
const combinedPdfPath = ref<string | null>(null);
const combinedError = ref("");
const interpreted = ref(false);
const loading = ref<"parse" | "lockers" | "generate" | "save" | null>(null);
const dialogVisible = ref(false);
const draft = ref<AwbShipment | null>(null);
const lockerIdText = ref("");
const savedLabels = ref<SavedAwbLabel[]>([]);
const selectedLabels = ref<string[]>([]);
const combining = ref(false);
const uploadFiles = ref<File[]>([]);
const combiningUploads = ref(false);
const uploadInput = ref<HTMLInputElement | null>(null);

const methodOptions = computed(() => [
  { label: t("methodValue.EASYBOX"), value: "EASYBOX" as const },
  { label: t("methodValue.ADDRESS"), value: "ADDRESS" as const },
]);

const hasEasybox = computed(() =>
  shipments.value.some((row) => row.method === "EASYBOX" && row.lockerName.trim()),
);
const readyIds = computed(() =>
  shipments.value.filter((row) => row.status === "ready").map((row) => row.id),
);
const allReadySelected = computed(
  () => readyIds.value.length > 0 && readyIds.value.every((id) => selectedIds.value.includes(id)),
);
const blockMessage = computed(() => {
  if (!blocked.value) {
    return "";
  }
  const key = `block.${blocked.value.code}`;
  const translated = t(key);
  return translated === key ? blocked.value.message : translated;
});

watch(shipments, (rows) => {
  const ready = new Set(rows.filter((row) => row.status === "ready").map((row) => row.id));
  selectedIds.value = selectedIds.value.filter((id) => ready.has(id));
});

function destination(row: AwbShipment): string {
  if (row.method === "EASYBOX") {
    return row.lockerId ? `${row.lockerName} #${row.lockerId}` : row.lockerName;
  }
  return [row.street, row.city, row.county, row.postalCode].filter(Boolean).join(", ");
}

function statusSeverity(status: AwbShipment["status"]): "warn" | "info" | "success" | "danger" {
  if (status === "review") return "warn";
  if (status === "ready") return "info";
  if (status === "generated") return "success";
  return "danger";
}

function issueLabel(issue: AwbIssue): string {
  return t(`issue.${issue.code}`, { detail: issue.detail ?? "" });
}

function rowError(row: AwbShipment): string {
  if (row.errorCode && row.errorCode !== "sameday") {
    const key = `errorCode.${row.errorCode}`;
    const translated = t(key);
    return translated === key ? row.error : translated;
  }
  return row.error;
}

function toggleRow(id: string, checked: boolean) {
  selectedIds.value = checked
    ? [...selectedIds.value, id]
    : selectedIds.value.filter((item) => item !== id);
}

function toggleReady(checked: boolean) {
  selectedIds.value = checked ? [...readyIds.value] : [];
}

function selectReady() {
  selectedIds.value = [...readyIds.value];
}

onMounted(() => {
  loadHistory();
  void loadSaved();
});

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function historyPreview(entry: { shipments: AwbShipment[] }): string {
  const names = entry.shipments.map((row) => row.recipientName).filter(Boolean);
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown}…` : shown;
}

function savedLabelPath(awbNumber: string): string {
  return `/admin/awb/labels/${encodeURIComponent(awbNumber)}`;
}

async function loadSaved() {
  try {
    const response = await listSavedLabels();
    savedLabels.value = response.labels;
    const known = new Set(response.labels.map((label) => label.awbNumber));
    selectedLabels.value = selectedLabels.value.filter((awbNumber) => known.has(awbNumber));
  } catch (error) {
    notifyError(error);
  }
}

function toggleSaved(awbNumber: string, checked: boolean) {
  selectedLabels.value = checked
    ? [...selectedLabels.value, awbNumber]
    : selectedLabels.value.filter((item) => item !== awbNumber);
}

async function deleteSaved(awbNumber: string) {
  try {
    await deleteSavedLabel(awbNumber);
    savedLabels.value = savedLabels.value.filter((label) => label.awbNumber !== awbNumber);
    selectedLabels.value = selectedLabels.value.filter((item) => item !== awbNumber);
  } catch (error) {
    notifyError(error);
  }
}

async function combineSaved() {
  if (selectedLabels.value.length < 2) {
    return;
  }
  combining.value = true;
  try {
    await downloadCombinedLabels(selectedLabels.value, "awb-combinat.pdf");
  } catch (error) {
    notifyError(error);
  } finally {
    combining.value = false;
  }
}

function addUploads(event: Event) {
  const input = event.target as HTMLInputElement;
  const picked = Array.from(input.files ?? []).filter((file) => file.size > 0);
  uploadFiles.value = [...uploadFiles.value, ...picked].slice(0, 20);
  input.value = "";
}

function removeUpload(index: number) {
  uploadFiles.value = uploadFiles.value.filter((_, item) => item !== index);
}

function moveUpload(index: number, direction: -1 | 1) {
  const next = index + direction;
  if (next < 0 || next >= uploadFiles.value.length) {
    return;
  }
  const files = [...uploadFiles.value];
  const [moved] = files.splice(index, 1);
  if (!moved) {
    return;
  }
  files.splice(next, 0, moved);
  uploadFiles.value = files;
}

async function combineUploads() {
  if (uploadFiles.value.length < 2) {
    return;
  }
  combiningUploads.value = true;
  try {
    await downloadCombinedUploads(uploadFiles.value, "pdf-combinat.pdf");
  } catch (error) {
    notifyError(error);
  } finally {
    combiningUploads.value = false;
  }
}

function syncHistory() {
  updateActive(shipments.value);
}

function openHistory(entry: { id: string; sourceText: string; shipments: AwbShipment[] }) {
  activate(entry.id);
  sourceText.value = entry.sourceText;
  shipments.value = entry.shipments.map((row) => ({ ...row }));
  interpreted.value = true;
  selectedIds.value = [];
  blocked.value = null;
  combinedPdfPath.value = null;
  combinedError.value = "";
}

function deleteHistory(id: string) {
  const active = activeHistoryId.value === id;
  remove(id);
  if (!active) {
    return;
  }
  shipments.value = [];
  selectedIds.value = [];
  interpreted.value = false;
  blocked.value = null;
  combinedPdfPath.value = null;
  combinedError.value = "";
}

function removeRow(id: string) {
  shipments.value = shipments.value.filter((row) => row.id !== id);
  if (shipments.value.length === 0 && activeHistoryId.value) {
    deleteHistory(activeHistoryId.value);
    return;
  }
  syncHistory();
}

function notifyError(error: unknown) {
  const message = error instanceof Error ? error.message : t("requestFailed");
  toast.add({ severity: "error", summary: t("requestFailed"), detail: message, life: 5000 });
}

async function interpret() {
  loading.value = "parse";
  blocked.value = null;
  combinedPdfPath.value = null;
  combinedError.value = "";
  try {
    const response = await parseText(sourceText.value);
    shipments.value = response.shipments;
    interpreted.value = true;
    if (response.shipments.length > 0) {
      remember(sourceText.value, response.shipments);
    }
  } catch (error) {
    notifyError(error);
  } finally {
    loading.value = null;
  }
}

async function resolve() {
  loading.value = "lockers";
  try {
    const response = await resolveLockers(shipments.value);
    shipments.value = response.shipments;
    syncHistory();
  } catch (error) {
    notifyError(error);
  } finally {
    loading.value = null;
  }
}

async function generate() {
  loading.value = "generate";
  blocked.value = null;
  try {
    const response = await generateAwbs(shipments.value, selectedIds.value);
    shipments.value = response.results;
    blocked.value = response.blocked;
    combinedPdfPath.value = response.combinedPdfPath;
    combinedError.value = response.combinedError;
    syncHistory();
    await loadSaved();
  } catch (error) {
    notifyError(error);
  } finally {
    loading.value = null;
  }
}

async function useLocker(row: AwbShipment, candidate: LockerCandidate) {
  const source = toRaw(row);
  loading.value = "save";
  try {
    const response = await validateShipments([
      {
        ...source,
        lockerId: candidate.id,
        lockerSource: candidate.source,
        lockerChecked: true,
        lockerCandidates: [candidate],
        city: source.city || candidate.city,
        county: source.county || candidate.county,
        unparsedLines: [],
        awbNumber: "",
        pdfPath: "",
        error: "",
        errorCode: "",
      },
    ]);
    const saved = response.shipments[0];
    if (saved) {
      shipments.value = shipments.value.map((item) => (item.id === saved.id ? saved : item));
      syncHistory();
    }
  } catch (error) {
    notifyError(error);
  } finally {
    loading.value = null;
  }
}

function rowNumber(id: string): number {
  return shipments.value.findIndex((row) => row.id === id) + 1;
}

function openEdit(row: AwbShipment) {
  const source = toRaw(row);
  draft.value = {
    ...source,
    issues: source.issues.map((issue) => ({ ...issue })),
    lockerCandidates: source.lockerCandidates.map((candidate) => ({ ...candidate })),
    unparsedLines: [...source.unparsedLines],
  };
  lockerIdText.value = source.lockerId === null ? "" : String(source.lockerId);
  dialogVisible.value = true;
}

async function saveEdit() {
  if (!draft.value) {
    return;
  }
  const lockerId = lockerIdText.value.trim();
  if (lockerId && !/^\d+$/.test(lockerId)) {
    toast.add({ severity: "warn", summary: t("issue.locker_unmapped"), life: 4000 });
    return;
  }
  loading.value = "save";
  const payload: AwbShipment = {
    ...draft.value,
    lockerId: lockerId ? Number(lockerId) : null,
    lockerSource: lockerId ? draft.value.lockerSource ?? "locker" : null,
    cashOnDelivery: draft.value.cashOnDelivery ?? 0,
    insuredValue: draft.value.insuredValue ?? 0,
    unparsedLines: [],
    awbNumber: "",
    pdfPath: "",
    error: "",
    errorCode: "",
  };
  try {
    const response = await validateShipments([payload]);
    const saved = response.shipments[0];
    if (saved) {
      shipments.value = shipments.value.map((row) => (row.id === saved.id ? saved : row));
      syncHistory();
    }
    dialogVisible.value = false;
  } catch (error) {
    notifyError(error);
  } finally {
    loading.value = null;
  }
}

async function download(path: string, filename: string) {
  try {
    await downloadPdf(path, filename);
  } catch (error) {
    notifyError(error);
  }
}
</script>

<i18n lang="json">
{
  "ro": {
    "title": "Generare AWB Sameday",
    "subtitle": "Lipește lista din Notepad, interpreteaz-o și corectează rândurile. AWB-urile se creează doar când apeși Generează AWB.",
    "sourceLabel": "Listă brută",
    "sourcePlaceholder": "1.\nNume Prenume\nStrada Exemplu nr 1, Oraș, Județ\n07xxxxxxxx\nemail{'@'}exemplu.ro",
    "interpret": "Interpretează",
    "history": "Istoric",
    "historyCount": "{count} expedieri",
    "deleteHistory": "Șterge",
    "deleteRow": "Șterge",
    "savedPdfs": "PDF-uri salvate",
    "savedPdfsEmpty": "Încă nu există etichete salvate. Apar aici după ce generezi AWB-uri.",
    "combinePdfs": "Combină PDF ({count})",
    "selectSaved": "Selectează {awb}",
    "uploadPdfs": "Combină PDF-uri încărcate",
    "uploadPdfsHint": "Încarcă PDF-uri de pe calculator. Fișierul rezultat le pune în ordinea din listă.",
    "uploadPdfsEmpty": "Niciun PDF încărcat.",
    "choosePdfs": "Alege PDF-uri",
    "combineUploads": "Unește ({count})",
    "moveUp": "Sus",
    "moveDown": "Jos",
    "resolveLockers": "Caută lockere",
    "generate": "Generează AWB ({count})",
    "selectReady": "Selectează rândurile gata",
    "selectRow": "Selectează rândul {index}",
    "downloadCombined": "Descarcă PDF combinat",
    "combinedFailed": "AWB-urile reușite au etichete individuale. PDF-ul combinat nu a putut fi creat.",
    "recipient": "Destinatar",
    "phone": "Telefon",
    "email": "Email",
    "method": "Metodă",
    "destination": "Adresă sau locker",
    "status": "Stare",
    "awbNumber": "Număr AWB",
    "actions": "Acțiuni",
    "edit": "Editează",
    "download": "Descarcă PDF",
    "empty": "Nu am găsit expedieri în text.",
    "editTitle": "Corectează rândul {index}",
    "street": "Stradă",
    "city": "Localitate",
    "county": "Județ",
    "postalCode": "Cod poștal",
    "lockerName": "Nume locker",
    "lockerId": "ID locker",
    "cashOnDelivery": "Ramburs (RON)",
    "insuredValue": "Valoare asigurată (RON)",
    "unparsedHint": "Aceste linii nu au fost mapate. La salvare sunt ignorate; verifică câmpurile înainte.",
    "cancel": "Renunță",
    "save": "Salvează",
    "requestFailed": "Cererea a eșuat",
    "methodValue": { "EASYBOX": "Easybox", "ADDRESS": "Adresă" },
    "statusValue": {
      "review": "De revizuit",
      "ready": "Gata",
      "generated": "Generat",
      "failed": "Eșuat"
    },
    "issue": {
      "missing_name": "Lipsește numele",
      "name_uncertain": "Numele nu pare complet",
      "missing_phone": "Lipsește telefonul",
      "invalid_phone": "Telefon invalid",
      "missing_email": "Lipsește emailul",
      "invalid_email": "Email invalid",
      "missing_street": "Lipsește strada",
      "missing_city": "Lipsește localitatea",
      "missing_county": "Lipsește județul sau nu este recunoscut",
      "ambiguous_county": "Județ ambiguu: {detail}",
      "locker_unmapped": "Lockerul e recunoscut. Apasă Caută lockere ca să fie căutat în Sameday.",
      "locker_not_found": "Lockerul nu a fost găsit",
      "locker_ambiguous": "Există mai multe lockere posibile",
      "unparsed_line": "Linie nemapată: {detail}"
    },
    "errorCode": {
      "city_unresolved": "Localitatea nu are o potrivire unică și lipsește codul poștal.",
      "postal_code_required": "Completează codul poștal. Sameday nu a întors un cod unic.",
      "service_ambiguous": "Serviciul Sameday nu este unic pentru acest rând.",
      "label_pdf": "AWB-ul a fost creat, dar eticheta PDF nu a putut fi descărcată.",
      "label_archive": "Eticheta a fost creată, dar nu a putut fi păstrată în istoric."
    },
    "block": {
      "pickup_point_mismatch": "Punctul de ridicare 54003138 nu corespunde contului. Generarea a fost oprită.",
      "contact_mismatch": "Persoana de contact Cazacu Narcis nu este unică pe punctul de ridicare. Generarea a fost oprită.",
      "service_ambiguous": "Serviciul Sameday nu este unic. Generarea a fost oprită.",
      "sameday_auth": "Autentificarea Sameday a eșuat. Nu s-a generat niciun AWB."
    }
  },
  "en": {
    "title": "Sameday AWB batch",
    "subtitle": "Paste the Notepad list, interpret it, and correct the rows. AWBs are created only when you press Generate AWB.",
    "sourceLabel": "Raw list",
    "sourcePlaceholder": "1.\nFirst Last\nExample street 1, City, County\n07xxxxxxxx\nemail{'@'}example.com",
    "interpret": "Interpret",
    "history": "History",
    "historyCount": "{count} shipments",
    "deleteHistory": "Delete",
    "deleteRow": "Delete",
    "savedPdfs": "Saved PDFs",
    "savedPdfsEmpty": "No saved labels yet. They appear here after you generate AWBs.",
    "combinePdfs": "Combine PDF ({count})",
    "selectSaved": "Select {awb}",
    "uploadPdfs": "Combine uploaded PDFs",
    "uploadPdfsHint": "Upload PDFs from your computer. The result follows the list order.",
    "uploadPdfsEmpty": "No PDFs uploaded yet.",
    "choosePdfs": "Choose PDFs",
    "combineUploads": "Merge ({count})",
    "moveUp": "Up",
    "moveDown": "Down",
    "resolveLockers": "Find lockers",
    "generate": "Generate AWB ({count})",
    "selectReady": "Select ready rows",
    "selectRow": "Select row {index}",
    "downloadCombined": "Download combined PDF",
    "combinedFailed": "Successful AWBs still have individual labels. The combined PDF could not be created.",
    "recipient": "Recipient",
    "phone": "Phone",
    "email": "Email",
    "method": "Method",
    "destination": "Address or locker",
    "status": "Status",
    "awbNumber": "AWB number",
    "actions": "Actions",
    "edit": "Edit",
    "download": "Download PDF",
    "empty": "No shipments were found in the text.",
    "editTitle": "Correct row {index}",
    "street": "Street",
    "city": "City",
    "county": "County",
    "postalCode": "Postal code",
    "lockerName": "Locker name",
    "lockerId": "Locker ID",
    "cashOnDelivery": "Cash on delivery (RON)",
    "insuredValue": "Insured value (RON)",
    "unparsedHint": "These lines were not mapped. Saving ignores them; check the fields first.",
    "cancel": "Cancel",
    "save": "Save",
    "requestFailed": "Request failed",
    "methodValue": { "EASYBOX": "Easybox", "ADDRESS": "Address" },
    "statusValue": {
      "review": "Needs review",
      "ready": "Ready",
      "generated": "Generated",
      "failed": "Failed"
    },
    "issue": {
      "missing_name": "Name is missing",
      "name_uncertain": "The name does not look complete",
      "missing_phone": "Phone is missing",
      "invalid_phone": "Invalid phone",
      "missing_email": "Email is missing",
      "invalid_email": "Invalid email",
      "missing_street": "Street is missing",
      "missing_city": "City is missing",
      "missing_county": "County is missing or not recognized",
      "ambiguous_county": "Ambiguous county: {detail}",
      "locker_unmapped": "The locker was recognized. Press Find lockers to look it up in Sameday.",
      "locker_not_found": "Locker was not found",
      "locker_ambiguous": "Several lockers match",
      "unparsed_line": "Unmapped line: {detail}"
    },
    "errorCode": {
      "city_unresolved": "The city has no unique match and the postal code is missing.",
      "postal_code_required": "Fill in the postal code. Sameday did not return a unique one.",
      "service_ambiguous": "The Sameday service is not unique for this row.",
      "label_pdf": "The AWB was created, but the PDF label could not be downloaded.",
      "label_archive": "The label was created, but it could not be kept in the history."
    },
    "block": {
      "pickup_point_mismatch": "Pickup point 54003138 does not match the account. Generation was stopped.",
      "contact_mismatch": "Contact Cazacu Narcis is not unique on the pickup point. Generation was stopped.",
      "service_ambiguous": "The Sameday service is not unique. Generation was stopped.",
      "sameday_auth": "Sameday authentication failed. No AWB was created."
    }
  }
}
</i18n>

<style scoped>
.awb-source {
  display: block;
  height: 22rem;
  min-height: 22rem;
  max-height: 22rem;
  overflow-y: auto;
  resize: none;
}
</style>
