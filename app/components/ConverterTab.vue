<template>
  <div class="converter-grid">
    <!-- Input Section -->
    <div class="input-col">
      <div class="card">
        <div class="card-head">
          <label class="card-label">Conversion Direction</label>
        </div>
        <SelectButton
          :model-value="store.direction"
          :options="directionOptions"
          option-label="label"
          option-value="value"
          size="small"
          @update:model-value="store.setDirection($event)"
        />
      </div>

      <div class="card">
        <div class="card-head">
          <label class="card-label">ISO 20022 Family</label>
          <span class="hint family-hint">
            {{ store.direction === 'iso8583-to-cain'
              ? 'Target family for conversion'
              : 'Auto-detected from XML on Convert'
            }}
          </span>
        </div>
        <SelectButton
          :model-value="store.targetFamily"
          :options="familyOptions"
          option-label="label"
          option-value="value"
          size="small"
          @update:model-value="store.setTargetFamily($event)"
        />
        <p class="hint family-desc">{{ familyDescription }}</p>
      </div>

      <!-- ISO 8583 Input -->
      <template v-if="store.direction === 'iso8583-to-cain'">
        <div class="card">
          <div class="card-head">
            <label class="card-label">ISO 8583 Message</label>
            <Button
              size="small"
              severity="secondary"
              text
              label="Load Sample"
              @click="loadIsoSample"
            />
          </div>
          <Textarea
            v-model="store.isoRawInput"
            placeholder="Paste a raw ISO 8583 message (hex-encoded)..."
            :rows="6"
            class="raw-textarea"
          />
          <p class="hint">Hex-encoded bitmap format (MTI + Bitmap + Data Elements)</p>
        </div>

        <div v-if="isoHasFields" class="card">
          <h3 class="section-title">
            Parsed Fields
            <span class="badge">MTI {{ store.isoMti }}</span>
          </h3>
          <DataElementTable
            :elements="isoElementsArray"
            :definitions="definitions"
            mode="readonly"
            accent-color="blue"
            max-height="20rem"
            id-prefix="conv-iso-"
          />
        </div>
      </template>

      <!-- ISO 20022 Input -->
      <template v-else>
        <div class="card">
          <div class="card-head">
            <label class="card-label">ISO 20022 XML</label>
            <Button
              size="small"
              severity="secondary"
              text
              label="Load Sample"
              @click="loadCainSample"
            />
          </div>
          <Textarea
            v-model="store.cainXmlInput"
            placeholder="Paste ISO 20022 cain / caaa / catp XML here..."
            :rows="12"
            class="raw-textarea xml-input"
          />
        </div>
      </template>

      <div class="action-row">
        <Button
          label="Reset"
          size="small"
          severity="secondary"
          outlined
          @click="showResetConfirm = true"
        />
        <Button
          label="Convert"
          size="small"
          icon="pi pi-arrow-right-arrow-left"
          :disabled="!canConvert"
          @click="handleConvert"
        />
      </div>

      <AppConfirmDialog
        :open="showResetConfirm"
        title="Reset Converter"
        message="This will clear all input and output. Are you sure?"
        confirm-label="Reset"
        @confirm="handleReset"
        @cancel="showResetConfirm = false"
      />
    </div>

    <!-- Output Section -->
    <div class="output-col">
      <template v-if="store.lastResult">
        <!-- Errors -->
        <div v-if="resultErrors.length > 0" class="alert alert-error">
          <h3 class="alert-title">Errors</h3>
          <p v-for="(err, i) in resultErrors" :key="i" class="alert-text">{{ err }}</p>
        </div>

        <!-- Warnings -->
        <div v-if="resultWarnings.length > 0" class="alert alert-warning">
          <h3 class="alert-title">Warnings</h3>
          <p v-for="(w, i) in resultWarnings" :key="i" class="alert-text">{{ w }}</p>
        </div>

        <!-- ISO 8583 -> ISO 20022 output -->
        <template v-if="isToCainResult">
          <div class="card">
            <div class="card-head">
              <h3 class="section-title" style="margin: 0">
                {{ toCainResult.messageType }}
                <span class="badge badge-green">{{ toCainResult.messageDescription }}</span>
              </h3>
              <div class="btn-group">
                <Button
                  size="small"
                  severity="secondary"
                  text
                  icon="pi pi-copy"
                  label="Copy"
                  @click="copyOutput(toCainResult.xml)"
                />
                <Button
                  size="small"
                  severity="secondary"
                  text
                  icon="pi pi-download"
                  label="Download"
                  @click="downloadXml(toCainResult)"
                />
              </div>
            </div>
            <pre class="xml-output">{{ toCainResult.xml }}</pre>
          </div>
        </template>

        <!-- ISO 20022 -> ISO 8583 output -->
        <template v-if="isToIsoResult">
          <div class="card">
            <div class="card-head">
              <h3 class="section-title" style="margin: 0">
                MTI {{ toIsoResult.mti }}
                <span v-if="toIsoResult.family" class="badge badge-green">
                  from {{ toIsoResult.family }}
                </span>
              </h3>
              <div class="btn-group">
                <Button
                  size="small"
                  severity="secondary"
                  text
                  icon="pi pi-copy"
                  label="Copy"
                  @click="copyOutput(toIsoResult.raw)"
                />
                <Button
                  size="small"
                  severity="secondary"
                  text
                  icon="pi pi-download"
                  label="Download"
                  @click="downloadRaw(toIsoResult)"
                />
              </div>
            </div>
            <p class="mono raw-output">{{ toIsoResult.raw }}</p>
          </div>

          <div v-if="toIsoElementsArray.length > 0" class="card">
            <h3 class="section-title">Extracted Data Elements</h3>
            <DataElementTable
              :elements="toIsoElementsArray"
              :definitions="definitions"
              mode="readonly"
              accent-color="teal"
              max-height="20rem"
              id-prefix="conv-out-"
            />
          </div>
        </template>

        <!-- Mapping Report -->
        <div class="card">
          <h3 class="section-title">Mapping Report</h3>
          <div v-if="resultMappedFields.length > 0" class="report-section">
            <div class="report-header report-mapped">Mapped ({{ resultMappedFields.length }})</div>
            <div v-for="f in resultMappedFields" :key="f.deId" class="report-item">
              <span class="report-de">DE{{ f.deId }}</span>
              <span class="report-desc">{{ f.description }}</span>
            </div>
          </div>

          <div v-if="resultPartialFields.length > 0" class="report-section">
            <div class="report-header report-partial">Partial ({{ resultPartialFields.length }})</div>
            <div v-for="f in resultPartialFields" :key="f.deId" class="report-item">
              <span class="report-de">DE{{ f.deId }}</span>
              <span class="report-desc">{{ f.description }} — some information may be lost</span>
            </div>
          </div>

          <div v-if="resultUnmappedFields.length > 0" class="report-section">
            <div class="report-header report-unmapped">Unmapped ({{ resultUnmappedFields.length }})</div>
            <div v-for="f in resultUnmappedFields" :key="f.deId" class="report-item">
              <span class="report-de">DE{{ f.deId }}</span>
              <span class="report-desc">{{ f.reason }}</span>
            </div>
          </div>
        </div>
      </template>

      <div v-else class="empty-state">
        <p>Paste a message and click <strong>Convert</strong> to see the result.</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import { useConverterStore } from "@/stores/converter";
import { useDefinitionStore } from "@/stores/definition";
import { parseMessage, generateMessage, type DataElementEntry } from "~~/shared/utils/iso8583";
import {
  iso8583ToIso20022,
  iso20022ToIso8583,
  type Iso8583ToIso20022Result,
  type Iso20022ToIso8583Result,
  type MappedField,
  type UnmappedField,
} from "~~/shared/utils/iso20022/converter";
import { FAMILY_DESCRIPTIONS, type Iso20022Family } from "~~/shared/utils/iso20022/families";

const store = useConverterStore();
const defStore = useDefinitionStore();

const showResetConfirm = ref(false);

const definitions = computed(() => defStore.definitions);

const directionOptions = [
  { label: "ISO 8583 → ISO 20022", value: "iso8583-to-cain" as const },
  { label: "ISO 20022 → ISO 8583", value: "cain-to-iso8583" as const },
];

const familyOptions = [
  { label: "cain (Acquirer ↔ Issuer)", value: "cain" as Iso20022Family },
  { label: "caaa (Acceptor ↔ Acquirer)", value: "caaa" as Iso20022Family },
  { label: "catp (ATM)", value: "catp" as Iso20022Family },
];

const familyDescription = computed(() => FAMILY_DESCRIPTIONS[store.targetFamily]);

const isoElementsArray = computed(() =>
  Object.entries(store.isoDataElements).map(([id, value]) => ({
    id: parseInt(id, 10),
    value,
  })),
);

const isoHasFields = computed(() => Object.keys(store.isoDataElements).length > 0);

const canConvert = computed(() => {
  if (store.direction === "iso8583-to-cain") {
    return store.isoRawInput.trim().length > 0 || isoHasFields.value;
  }
  return store.cainXmlInput.trim().length > 0;
});

const isToCainResult = computed(
  () => store.lastResult !== null && "xml" in store.lastResult,
);
const isToIsoResult = computed(
  () => store.lastResult !== null && "raw" in store.lastResult && !("xml" in store.lastResult),
);

const toCainResult = computed(() => store.lastResult as Iso8583ToIso20022Result);
const toIsoResult = computed(() => store.lastResult as Iso20022ToIso8583Result);

const toIsoElementsArray = computed(() => {
  if (!isToIsoResult.value) return [];
  const des = (store.lastResult as Iso20022ToIso8583Result).dataElements;
  return Object.entries(des).map(([id, value]) => ({ id: parseInt(id, 10), value }));
});

const resultErrors = computed(() => store.lastResult?.errors ?? []);
const resultWarnings = computed(() => store.lastResult?.warnings ?? []);
const resultMappedFields = computed((): MappedField[] => {
  if (!store.lastResult) return [];
  return store.lastResult.mappedFields ?? [];
});
const resultPartialFields = computed((): MappedField[] => {
  if (!store.lastResult || !("partialFields" in store.lastResult)) return [];
  return (store.lastResult as Iso8583ToIso20022Result).partialFields;
});
const resultUnmappedFields = computed((): UnmappedField[] => {
  if (!store.lastResult) return [];
  if ("unmappedFields" in store.lastResult) {
    return (store.lastResult as Iso8583ToIso20022Result).unmappedFields;
  }
  return [];
});

function handleConvert() {
  if (store.direction === "iso8583-to-cain") {
    if (store.isoRawInput.trim()) {
      const parsed = parseMessage(store.isoRawInput.trim());
      store.isoMti = parsed.mti;
      store.isoDataElements = { ...parsed.dataElements };
    }
    store.lastResult = iso8583ToIso20022(
      store.isoMti,
      store.isoDataElements,
      store.targetFamily,
      definitions.value,
    );
  } else {
    store.lastResult = iso20022ToIso8583(store.cainXmlInput.trim(), definitions.value);
  }
}

function handleReset() {
  store.reset();
  showResetConfirm.value = false;
}

function copyOutput(text: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    navigator.clipboard.writeText(text);
  }
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadXml(result: Iso8583ToIso20022Result) {
  triggerDownload(`${result.messageType || result.family}.xml`, result.xml, "application/xml");
}

function downloadRaw(result: Iso20022ToIso8583Result) {
  const family = result.family ?? "iso8583";
  triggerDownload(`iso8583-${family}-${result.mti}.txt`, result.raw, "text/plain");
}

// Realistic ISO 8583 samples by family. Each builds a correct message via generateMessage.
function buildIsoRaw(entries: DataElementEntry[], mti: string): { raw: string; mti: string } {
  const out = generateMessage(mti, entries, "none");
  return { raw: out.raw, mti };
}

const CAIN_SAMPLE: DataElementEntry[] = [
  { id: 2, value: "4111111111111111" },
  { id: 3, value: "000000" },
  { id: 4, value: "000000004299" },
  { id: 7, value: "0607113022" },
  { id: 11, value: "845772" },
  { id: 12, value: "113022" },
  { id: 13, value: "0607" },
  { id: 14, value: "2812" },
  { id: 18, value: "5814" },
  { id: 22, value: "051" },
  { id: 25, value: "00" },
  { id: 32, value: "044567" },
  { id: 37, value: "613409845772" },
  { id: 41, value: "T0245001" },
  { id: 42, value: "BLUEBOTTLE00045" },
  { id: 43, value: "Blue Bottle Coffee       Brooklyn      US" },
  { id: 49, value: "840" },
];

const CAAA_SAMPLE: DataElementEntry[] = [
  { id: 2, value: "5555555555554444" },
  { id: 3, value: "000000" },
  { id: 4, value: "000000008950" },
  { id: 7, value: "0607143015" },
  { id: 11, value: "124589" },
  { id: 12, value: "143015" },
  { id: 13, value: "0607" },
  { id: 14, value: "2706" },
  { id: 18, value: "5251" },
  { id: 22, value: "071" },
  { id: 25, value: "00" },
  { id: 32, value: "045123" },
  { id: 37, value: "614014124589" },
  { id: 41, value: "POSA1201" },
  { id: 42, value: "HARDWARE001A045" },
  { id: 43, value: "Sunset Hardware Co       Los Angeles  US" },
  { id: 49, value: "840" },
];

const CATP_SAMPLE: DataElementEntry[] = [
  { id: 2, value: "4012888888881881" },
  { id: 3, value: "011000" },
  { id: 4, value: "000000020000" },
  { id: 7, value: "0607183045" },
  { id: 11, value: "778234" },
  { id: 12, value: "183045" },
  { id: 13, value: "0607" },
  { id: 14, value: "2911" },
  { id: 18, value: "6011" },
  { id: 22, value: "051" },
  { id: 25, value: "02" },
  { id: 32, value: "044901" },
  { id: 37, value: "615818778234" },
  { id: 41, value: "ATMNYC23" },
  { id: 42, value: "CHASE-NYC-3RDAV" },
  { id: 43, value: "Chase Branch ATM         New York     US" },
  { id: 49, value: "840" },
];

const SAMPLES_BY_FAMILY: Record<Iso20022Family, { entries: DataElementEntry[]; mti: string }> = {
  cain: { entries: CAIN_SAMPLE, mti: "0100" },
  caaa: { entries: CAAA_SAMPLE, mti: "0100" },
  catp: { entries: CATP_SAMPLE, mti: "0200" },
};

function loadIsoSample() {
  const sample = SAMPLES_BY_FAMILY[store.targetFamily];
  const { raw, mti } = buildIsoRaw(sample.entries, sample.mti);
  store.isoRawInput = raw;
  store.isoMti = mti;
  store.isoDataElements = Object.fromEntries(sample.entries.map((e) => [e.id, e.value]));
}

function loadCainSample() {
  store.cainXmlInput = CAIN_SAMPLE_XML[store.targetFamily];
}

const CAIN_SAMPLE_XML: Record<Iso20022Family, string> = {
  cain: `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:cain.001.001.03">
  <AcqrAuthstnInitn>
    <Envt>
      <Acqrr>
        <Id>044567</Id>
      </Acqrr>
      <Mrchnt>
        <Id>BLUEBOTTLE00045</Id>
        <CmonNm>Blue Bottle Coffee</CmonNm>
        <MrchntCtgyCd>5814</MrchntCtgyCd>
        <Adr>
          <TwnNm>Brooklyn</TwnNm>
          <Ctry>US</Ctry>
        </Adr>
      </Mrchnt>
      <POI>
        <Id>
          <Id>T0245001</Id>
        </Id>
        <Cpblty>
          <CardRdngCpblty>CICC</CardRdngCpblty>
          <PINLngthCpblty>PINP</PINLngthCpblty>
        </Cpblty>
      </POI>
      <Card>
        <PlainCardData>
          <PAN>4111111111111111</PAN>
          <XpryDt>2028-12</XpryDt>
        </PlainCardData>
      </Card>
    </Envt>
    <Cntxt>
      <TxCntxt>
        <AttndncCntxt>ATTD</AttndncCntxt>
      </TxCntxt>
    </Cntxt>
    <Tx>
      <TxTp>CRDP</TxTp>
      <TxId>
        <SysTracAudtNb>845772</SysTracAudtNb>
        <RtrvlRefNb>613409845772</RtrvlRefNb>
      </TxId>
      <InitrTxDtTm>2025-06-07T11:30:22</InitrTxDtTm>
      <LclDtTm>2025-06-07T11:30:22</LclDtTm>
      <TxAmts>
        <TtlAmt Ccy="USD">42.99</TtlAmt>
      </TxAmts>
    </Tx>
  </AcqrAuthstnInitn>
</Document>`,
  caaa: `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:caaa.001.001.11">
  <AccptrAuthstnReq>
    <Hdr>
      <MsgFctn>AUTQ</MsgFctn>
      <PrtcolVrsn>11</PrtcolVrsn>
      <XchgId>124589</XchgId>
      <CreDtTm>2025-06-07T14:30:15</CreDtTm>
      <InitgPty>
        <Id>POSA1201</Id>
      </InitgPty>
    </Hdr>
    <Body>
      <Envt>
        <Acqrr>
          <Id>
            <Id>045123</Id>
          </Id>
        </Acqrr>
        <Mrchnt>
          <Id>
            <Id>HARDWARE001A045</Id>
          </Id>
          <CmonNm>Sunset Hardware Co</CmonNm>
          <MrchntCtgyCd>5251</MrchntCtgyCd>
          <Lctn>
            <Adr>
              <TwnNm>Los Angeles</TwnNm>
              <Ctry>US</Ctry>
            </Adr>
          </Lctn>
        </Mrchnt>
        <POI>
          <Id>
            <Id>POSA1201</Id>
          </Id>
          <Cpblties>
            <CardRdngCpblties>
              <CardRdngCpblty>CTLS</CardRdngCpblty>
            </CardRdngCpblties>
            <PINLngthCpblty>UNKN</PINLngthCpblty>
          </Cpblties>
        </POI>
        <Card>
          <PlainCardData>
            <PAN>5555555555554444</PAN>
            <XpryDt>2027-06</XpryDt>
          </PlainCardData>
        </Card>
      </Envt>
      <Cntxt>
        <PmtCntxt>
          <AttnddnceCntxt>ATTD</AttnddnceCntxt>
        </PmtCntxt>
      </Cntxt>
      <Tx>
        <TxTp>CRDP</TxTp>
        <TxId>
          <SysTracAudtNb>124589</SysTracAudtNb>
          <RtrvlRefNb>614014124589</RtrvlRefNb>
        </TxId>
        <InitrTxDtTm>2025-06-07T14:30:15</InitrTxDtTm>
        <LclDtTm>2025-06-07T14:30:15</LclDtTm>
        <TtlAmt Ccy="USD">89.50</TtlAmt>
      </Tx>
    </Body>
  </AccptrAuthstnReq>
</Document>`,
  catp: `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:catp.016.001.06">
  <ATMWdrwlCmpltnAdvc>
    <Hdr>
      <MsgFctn>WCAV</MsgFctn>
      <PrtcolVrsn>06</PrtcolVrsn>
      <XchgId>778234</XchgId>
      <CreDtTm>2025-06-07T18:30:45</CreDtTm>
      <InitgPty>
        <Id>ATMNYC23</Id>
      </InitgPty>
    </Hdr>
    <Body>
      <ATMId>
        <Id>ATMNYC23</Id>
        <OwnrId>CHASE-NYC-3RDAV</OwnrId>
        <Cpblties>
          <CardRdngCpblty>CICC</CardRdngCpblty>
          <PINLngthCpblty>PINP</PINLngthCpblty>
        </Cpblties>
        <Lctn>
          <Nm>Chase Branch ATM</Nm>
          <Adr>
            <TwnNm>New York</TwnNm>
            <Ctry>US</Ctry>
          </Adr>
        </Lctn>
      </ATMId>
      <Envt>
        <Acqrr>
          <Id>044901</Id>
        </Acqrr>
        <MrchntCtgyCd>6011</MrchntCtgyCd>
        <Card>
          <PlainCardData>
            <PAN>4012888888881881</PAN>
            <XpryDt>2029-11</XpryDt>
          </PlainCardData>
        </Card>
      </Envt>
      <Cntxt>
        <SsnCntxt>
          <AttnddnceCntxt>UATT</AttnddnceCntxt>
        </SsnCntxt>
      </Cntxt>
      <Tx>
        <TxTp>CSHW</TxTp>
        <AddtlSvc>
          <FrAcctTp>SVGS</FrAcctTp>
        </AddtlSvc>
        <TxId>
          <SysTracAudtNb>778234</SysTracAudtNb>
          <RtrvlRefNb>615818778234</RtrvlRefNb>
        </TxId>
        <TxDtTm>2025-06-07T18:30:45</TxDtTm>
        <LclDtTm>2025-06-07T18:30:45</LclDtTm>
        <ReqdAmt>
          <Amt Ccy="USD">200.00</Amt>
        </ReqdAmt>
      </Tx>
    </Body>
  </ATMWdrwlCmpltnAdvc>
</Document>`,
};
</script>

<style scoped>
.converter-grid {
  display: grid;
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .converter-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.input-col,
.output-col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 1rem;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  flex-wrap: wrap;
}

.btn-group {
  display: flex;
  gap: 0.25rem;
}

.card-label {
  font-weight: 600;
  font-size: 1rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0 0 0.5rem;
}

.raw-textarea {
  width: 100%;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.9375rem;
  resize: vertical;
}

.xml-input {
  font-size: 0.8125rem;
  line-height: 1.5;
}

.hint {
  font-size: 0.78125rem;
  opacity: 0.75;
  margin: 0.25rem 0 0;
  color: var(--p-text-muted-color);
}

.family-hint {
  font-weight: 400;
}

.family-desc {
  margin-top: 0.5rem;
}

.action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.badge {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.125rem 0.5rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-primary-color) 15%, transparent);
  color: var(--p-primary-color);
  vertical-align: middle;
  margin-left: 0.5rem;
}

.badge-green {
  background: color-mix(in srgb, var(--p-green-500) 15%, transparent);
  color: var(--p-green-500);
}

.xml-output {
  margin: 0;
  padding: 0.75rem;
  background: color-mix(in srgb, var(--p-content-background) 95%, var(--p-text-color) 5%);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.8125rem;
  line-height: 1.6;
  overflow-x: auto;
  white-space: pre;
  max-height: 30rem;
  overflow-y: auto;
}

.raw-output {
  word-break: break-all;
  font-size: 0.9375rem;
  margin: 0;
  padding: 0.5rem;
  background: color-mix(in srgb, var(--p-content-background) 95%, var(--p-text-color) 5%);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
}

.alert {
  padding: 0.75rem 1rem;
  border-radius: var(--p-border-radius-md);
}

.alert-warning {
  background: color-mix(in srgb, var(--p-yellow-500) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-yellow-500) 35%, transparent);
}

.alert-error {
  background: color-mix(in srgb, var(--p-red-500) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-red-500) 35%, transparent);
}

.alert-title {
  margin: 0 0 0.25rem;
  font-weight: 600;
  font-size: 1rem;
}

.alert-text {
  margin: 0.125rem 0;
  font-size: 0.875rem;
}

.report-section {
  margin-bottom: 0.75rem;
}

.report-section:last-child {
  margin-bottom: 0;
}

.report-header {
  font-size: 0.8125rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: var(--p-border-radius-sm);
  margin-bottom: 0.25rem;
}

.report-mapped {
  background: color-mix(in srgb, var(--p-green-500) 12%, transparent);
  color: var(--p-green-500);
}

.report-partial {
  background: color-mix(in srgb, var(--p-yellow-500) 12%, transparent);
  color: var(--p-yellow-500);
}

.report-unmapped {
  background: color-mix(in srgb, var(--p-surface-400) 20%, transparent);
  color: var(--p-text-muted-color);
}

.report-item {
  display: flex;
  gap: 0.5rem;
  padding: 0.1875rem 0.5rem;
  font-size: 0.8125rem;
}

.report-de {
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-weight: 600;
  min-width: 3.5rem;
  flex-shrink: 0;
}

.report-desc {
  color: var(--p-text-muted-color);
}

.empty-state {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 2rem;
  text-align: center;
  opacity: 0.5;
}
</style>
