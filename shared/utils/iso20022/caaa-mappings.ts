/// <reference lib="dom" />

import {
  amountToXml,
  xmlToAmount,
  transmissionDateTimeToIso,
  isoToTransmissionDateTime,
  localDateTimeToIso,
  isoToLocalDateTime,
  expiryToIso,
  isoToExpiry,
  processingCodeToTxType,
  txTypeToProcessingCode,
  responseCodeToIso20022,
  iso20022ToResponseCode,
  posEntryModeToCapability,
  capabilityToPosEntryMode,
  posConditionToAttendance,
  attendanceToPosCondition,
  merchantNameToStructured,
  structuredToMerchantName,
} from "./value-transforms";
import { findElement, getElementText, type XmlInsertion } from "./xml-builder";
import {
  amountField,
  currencyFromAmountField,
  simpleField,
  trimmedField,
  type FamilyConfig,
  type FieldMapping,
} from "./families";

export type CaaaMessageType =
  | "caaa.001"
  | "caaa.002"
  | "caaa.003"
  | "caaa.004"
  | "caaa.009"
  | "caaa.010";

const ALL: CaaaMessageType[] = ["caaa.001", "caaa.002", "caaa.003", "caaa.004", "caaa.009", "caaa.010"];
const RESPONSES: CaaaMessageType[] = ["caaa.002", "caaa.004", "caaa.010"];
const REVERSALS: CaaaMessageType[] = ["caaa.009", "caaa.010"];

const MTI_TO_CAAA: Record<string, CaaaMessageType> = {
  "0100": "caaa.001",
  "0110": "caaa.002",
  "0200": "caaa.003",
  "0210": "caaa.004",
  "0400": "caaa.009",
  "0410": "caaa.010",
};

const CAAA_TO_MTI: Record<CaaaMessageType, string> = {
  "caaa.001": "0100",
  "caaa.002": "0110",
  "caaa.003": "0200",
  "caaa.004": "0210",
  "caaa.009": "0400",
  "caaa.010": "0410",
};

const CAAA_ROOT_ELEMENTS: Record<CaaaMessageType, string> = {
  "caaa.001": "AccptrAuthstnReq",
  "caaa.002": "AccptrAuthstnRspn",
  "caaa.003": "AccptrCmpltnAdvc",
  "caaa.004": "AccptrCmpltnAdvcRspn",
  "caaa.009": "AccptrRvslAdvc",
  "caaa.010": "AccptrRvslAdvcRspn",
};

const CAAA_NAMESPACES: Record<CaaaMessageType, string> = {
  "caaa.001": "urn:iso:std:iso:20022:tech:xsd:caaa.001.001.11",
  "caaa.002": "urn:iso:std:iso:20022:tech:xsd:caaa.002.001.11",
  "caaa.003": "urn:iso:std:iso:20022:tech:xsd:caaa.003.001.11",
  "caaa.004": "urn:iso:std:iso:20022:tech:xsd:caaa.004.001.11",
  "caaa.009": "urn:iso:std:iso:20022:tech:xsd:caaa.009.001.10",
  "caaa.010": "urn:iso:std:iso:20022:tech:xsd:caaa.010.001.10",
};

const CAAA_DESCRIPTIONS: Record<CaaaMessageType, string> = {
  "caaa.001": "Acceptor Authorisation Request",
  "caaa.002": "Acceptor Authorisation Response",
  "caaa.003": "Acceptor Completion Advice",
  "caaa.004": "Acceptor Completion Advice Response",
  "caaa.009": "Acceptor Reversal Advice",
  "caaa.010": "Acceptor Reversal Advice Response",
};

const MSG_FUNCTION: Record<CaaaMessageType, string> = {
  "caaa.001": "AUTQ",
  "caaa.002": "AUTP",
  "caaa.003": "CMPV",
  "caaa.004": "CMPK",
  "caaa.009": "RVRA",
  "caaa.010": "RVRK",
};

const CAAA_UNMAPPED_REASONS: Record<number, string> = {
  52: "PIN Data — requires encryption context not available in format conversion",
  60: "Private/network-specific field — no standard caaa equivalent",
  61: "Private/network-specific field — no standard caaa equivalent",
  62: "Private/network-specific field — no standard caaa equivalent",
  63: "Private/network-specific field — no standard caaa equivalent",
  70: "Network Management Information Code — handled at protocol layer in ISO 20022",
  120: "Private/network-specific field — no standard caaa equivalent",
  123: "Private/network-specific field — no standard caaa equivalent",
  125: "Private/network-specific field — no standard caaa equivalent",
  126: "Private/network-specific field — no standard caaa equivalent",
  127: "Private/network-specific field — no standard caaa equivalent",
  128: "Message Authentication Code — handled at transport layer in ISO 20022",
};

const CAAA_FIELD_MAPPINGS: FieldMapping[] = [
  simpleField(2, "Primary Account Number", ALL, "Body.Envt.Card.PlainCardData.PAN"),
  {
    deId: 3,
    description: "Processing Code",
    messageTypes: ALL,
    toXml: (v) => {
      const { txType, fromAcct, toAcct } = processingCodeToTxType(v);
      const ins: XmlInsertion[] = [{ path: "Body.Tx.TxTp", value: txType }];
      if (fromAcct !== "DFLT") ins.push({ path: "Body.Tx.AddtlSvc.FrAcctTp", value: fromAcct });
      if (toAcct !== "DFLT") ins.push({ path: "Body.Tx.AddtlSvc.ToAcctTp", value: toAcct });
      return ins;
    },
    fromXml: (root) => {
      const txType = getElementText(root, "Body.Tx.TxTp");
      if (!txType) return null;
      const fromAcct = getElementText(root, "Body.Tx.AddtlSvc.FrAcctTp") ?? "DFLT";
      const toAcct = getElementText(root, "Body.Tx.AddtlSvc.ToAcctTp") ?? "DFLT";
      return txTypeToProcessingCode(txType, fromAcct, toAcct);
    },
  },
  amountField({
    deId: 4,
    description: "Transaction Amount",
    messageTypes: ALL,
    path: "Body.Tx.TtlAmt",
    currencyDeId: 49,
    amountToXml,
    xmlToAmount,
  }),
  amountField({
    deId: 5,
    description: "Settlement Amount",
    messageTypes: ALL,
    path: "Body.Tx.SttlmAmt",
    currencyDeId: 50,
    amountToXml,
    xmlToAmount,
  }),
  {
    deId: 7,
    description: "Transmission Date & Time",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Body.Tx.InitrTxDtTm", value: transmissionDateTimeToIso(v) }],
    fromXml: (root) => {
      const dt = getElementText(root, "Body.Tx.InitrTxDtTm");
      return dt ? isoToTransmissionDateTime(dt) : null;
    },
  },
  simpleField(11, "System Trace Audit Number", ALL, "Body.Tx.TxId.SysTracAudtNb"),
  {
    deId: 12,
    description: "Local Transaction Time",
    messageTypes: ALL,
    dependsOn: [13],
    toXml: (v, ctx) => {
      const de13 = ctx.dataElements[13];
      if (!de13) return [];
      return [{ path: "Body.Tx.LclDtTm", value: localDateTimeToIso(v, de13) }];
    },
    fromXml: (root) => {
      const dt = getElementText(root, "Body.Tx.LclDtTm");
      return dt ? isoToLocalDateTime(dt).de12 : null;
    },
  },
  {
    deId: 13,
    description: "Local Transaction Date",
    messageTypes: ALL,
    toXml: () => [],
    fromXml: (root) => {
      const dt = getElementText(root, "Body.Tx.LclDtTm");
      return dt ? isoToLocalDateTime(dt).de13 : null;
    },
  },
  {
    deId: 14,
    description: "Card Expiration Date",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Body.Envt.Card.PlainCardData.XpryDt", value: expiryToIso(v) }],
    fromXml: (root) => {
      const dt = getElementText(root, "Body.Envt.Card.PlainCardData.XpryDt");
      return dt ? isoToExpiry(dt) : null;
    },
  },
  simpleField(18, "Merchant Category Code", ALL, "Body.Envt.Mrchnt.MrchntCtgyCd"),
  {
    deId: 22,
    description: "POS Entry Mode",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => {
      const { panEntry, pinEntry } = posEntryModeToCapability(v);
      return [
        { path: "Body.Envt.POI.Cpblties.CardRdngCpblties.CardRdngCpblty", value: panEntry },
        { path: "Body.Envt.POI.Cpblties.PINLngthCpblty", value: pinEntry },
      ];
    },
    fromXml: (root) => {
      const pan = getElementText(root, "Body.Envt.POI.Cpblties.CardRdngCpblties.CardRdngCpblty");
      if (!pan) return null;
      const pin = getElementText(root, "Body.Envt.POI.Cpblties.PINLngthCpblty") ?? "UNKN";
      return capabilityToPosEntryMode(pan, pin);
    },
  },
  simpleField(23, "Card Sequence Number", ALL, "Body.Envt.Card.PlainCardData.CardSeqNb"),
  {
    deId: 25,
    description: "POS Condition Code",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => [{ path: "Body.Cntxt.PmtCntxt.AttnddnceCntxt", value: posConditionToAttendance(v) }],
    fromXml: (root) => {
      const val = getElementText(root, "Body.Cntxt.PmtCntxt.AttnddnceCntxt");
      return val ? attendanceToPosCondition(val) : null;
    },
  },
  simpleField(32, "Acquiring Institution ID", ALL, "Body.Envt.Acqrr.Id.Id"),
  simpleField(37, "Retrieval Reference Number", ALL, "Body.Tx.TxId.RtrvlRefNb"),
  simpleField(38, "Authorization Code", RESPONSES, "Body.Tx.AuthstnRslt.AuthstnCd"),
  {
    deId: 39,
    description: "Response Code",
    messageTypes: RESPONSES,
    isPartial: true,
    toXml: (v) => [{ path: "Body.Tx.AuthstnRslt.RspnToAuthstn.Rslt", value: responseCodeToIso20022(v) }],
    fromXml: (root) => {
      const val = getElementText(root, "Body.Tx.AuthstnRslt.RspnToAuthstn.Rslt");
      return val ? iso20022ToResponseCode(val) : null;
    },
  },
  trimmedField(41, "Card Acceptor Terminal ID", ALL, "Body.Envt.POI.Id.Id"),
  trimmedField(42, "Card Acceptor ID", ALL, "Body.Envt.Mrchnt.Id.Id"),
  {
    deId: 43,
    description: "Merchant Name/Location",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => {
      const { name, city, country } = merchantNameToStructured(v);
      const ins: XmlInsertion[] = [];
      if (name) ins.push({ path: "Body.Envt.Mrchnt.CmonNm", value: name });
      if (city) ins.push({ path: "Body.Envt.Mrchnt.Lctn.Adr.TwnNm", value: city });
      if (country) ins.push({ path: "Body.Envt.Mrchnt.Lctn.Adr.Ctry", value: country });
      return ins;
    },
    fromXml: (root) => {
      const name = getElementText(root, "Body.Envt.Mrchnt.CmonNm");
      const city = getElementText(root, "Body.Envt.Mrchnt.Lctn.Adr.TwnNm");
      const country = getElementText(root, "Body.Envt.Mrchnt.Lctn.Adr.Ctry");
      if (!name && !city && !country) return null;
      return structuredToMerchantName(name ?? "", city ?? "", country ?? "");
    },
  },
  currencyFromAmountField(49, "Transaction Currency Code", ALL, "Body.Tx.TtlAmt", xmlToAmount),
  currencyFromAmountField(50, "Settlement Currency Code", ALL, "Body.Tx.SttlmAmt", xmlToAmount),
  {
    deId: 55,
    description: "ICC/EMV Data",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => [{ path: "Body.Tx.ICCRltdData.Content", value: v }],
    fromXml: (root) => getElementText(root, "Body.Tx.ICCRltdData.Content"),
  },
  simpleField(90, "Original Data Elements", REVERSALS, "Body.Tx.OrgnlTx.OrgnlTxData"),
  {
    deId: 95,
    description: "Replacement Amounts",
    messageTypes: REVERSALS,
    isPartial: true,
    toXml: (v) => [{ path: "Body.Tx.OrgnlTx.RplcmntAmts", value: v }],
    fromXml: (root) => getElementText(root, "Body.Tx.OrgnlTx.RplcmntAmts"),
  },
];

export const CAAA_FAMILY_CONFIG: FamilyConfig = {
  family: "caaa",
  label: "caaa — Acceptor ↔ Acquirer",
  description: "Card Acceptor to Acquirer: POS terminal ↔ acquirer messaging.",
  messageTypes: ALL,
  mtiToMessage: MTI_TO_CAAA,
  messageToMti: CAAA_TO_MTI,
  rootElement: CAAA_ROOT_ELEMENTS,
  namespace: CAAA_NAMESPACES,
  messageDescription: CAAA_DESCRIPTIONS,
  fieldMappings: CAAA_FIELD_MAPPINGS,
  unmappedDeReasons: CAAA_UNMAPPED_REASONS,
  headerBuilder: (ctx) => {
    const messageType = ctx.messageType as CaaaMessageType;
    const ins: XmlInsertion[] = [
      { path: "Hdr.MsgFctn", value: MSG_FUNCTION[messageType] ?? "AUTQ" },
      { path: "Hdr.PrtcolVrsn", value: "11" },
    ];
    const stan = ctx.dataElements[11];
    if (stan) ins.push({ path: "Hdr.XchgId", value: stan });
    const de7 = ctx.dataElements[7];
    if (de7) ins.push({ path: "Hdr.CreDtTm", value: transmissionDateTimeToIso(de7) });
    const term = ctx.dataElements[41]?.trim();
    if (term) ins.push({ path: "Hdr.InitgPty.Id", value: term });
    return ins;
  },
};
