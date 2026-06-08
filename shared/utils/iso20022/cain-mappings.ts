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
import type { XmlInsertion } from "./xml-builder";
import { findElement, getElementText } from "./xml-builder";
import type { FamilyConfig, FieldMapping } from "./families";

export type CainMessageType =
  | "cain.001"
  | "cain.002"
  | "cain.003"
  | "cain.004"
  | "cain.005"
  | "cain.006";

const ALL: CainMessageType[] = [
  "cain.001",
  "cain.002",
  "cain.003",
  "cain.004",
  "cain.005",
  "cain.006",
];

const RESPONSES: CainMessageType[] = ["cain.002", "cain.004", "cain.006"];
const REVERSALS: CainMessageType[] = ["cain.005", "cain.006"];

export const MTI_TO_CAIN: Record<string, CainMessageType> = {
  "0100": "cain.001",
  "0110": "cain.002",
  "0200": "cain.003",
  "0210": "cain.004",
  "0400": "cain.005",
  "0410": "cain.006",
};

export const CAIN_TO_MTI: Record<CainMessageType, string> = {
  "cain.001": "0100",
  "cain.002": "0110",
  "cain.003": "0200",
  "cain.004": "0210",
  "cain.005": "0400",
  "cain.006": "0410",
};

export const CAIN_ROOT_ELEMENTS: Record<CainMessageType, string> = {
  "cain.001": "AcqrAuthstnInitn",
  "cain.002": "AcqrAuthstnRspn",
  "cain.003": "AcqrFinInitn",
  "cain.004": "AcqrFinRspn",
  "cain.005": "AcqrRvslInitn",
  "cain.006": "AcqrRvslRspn",
};

export const CAIN_NAMESPACES: Record<CainMessageType, string> = {
  "cain.001": "urn:iso:std:iso:20022:tech:xsd:cain.001.001.03",
  "cain.002": "urn:iso:std:iso:20022:tech:xsd:cain.002.001.03",
  "cain.003": "urn:iso:std:iso:20022:tech:xsd:cain.003.001.03",
  "cain.004": "urn:iso:std:iso:20022:tech:xsd:cain.004.001.03",
  "cain.005": "urn:iso:std:iso:20022:tech:xsd:cain.005.001.03",
  "cain.006": "urn:iso:std:iso:20022:tech:xsd:cain.006.001.03",
};

export const CAIN_DESCRIPTIONS: Record<CainMessageType, string> = {
  "cain.001": "Acquirer Authorisation Initiation",
  "cain.002": "Acquirer Authorisation Response",
  "cain.003": "Acquirer Financial Initiation",
  "cain.004": "Acquirer Financial Response",
  "cain.005": "Acquirer Reversal Initiation",
  "cain.006": "Acquirer Reversal Response",
};

export type CainFieldMapping = FieldMapping;

export const UNMAPPED_DE_REASONS: Record<number, string> = {
  52: "PIN Data — requires encryption context not available in format conversion",
  60: "Private/network-specific field — no standard cain equivalent",
  61: "Private/network-specific field — no standard cain equivalent",
  62: "Private/network-specific field — no standard cain equivalent",
  63: "Private/network-specific field — no standard cain equivalent",
  70: "Network Management Information Code — handled at protocol layer in ISO 20022",
  120: "Private/network-specific field — no standard cain equivalent",
  123: "Private/network-specific field — no standard cain equivalent",
  125: "Private/network-specific field — no standard cain equivalent",
  126: "Private/network-specific field — no standard cain equivalent",
  127: "Private/network-specific field — no standard cain equivalent",
  128: "Message Authentication Code — handled at transport layer in ISO 20022",
};

export const CAIN_FIELD_MAPPINGS: FieldMapping[] = [
  {
    deId: 2,
    description: "Primary Account Number",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Envt.Card.PlainCardData.PAN", value: v }],
    fromXml: (root) => getElementText(root, "Envt.Card.PlainCardData.PAN"),
  },
  {
    deId: 3,
    description: "Processing Code",
    messageTypes: ALL,
    toXml: (v) => {
      const { txType, fromAcct, toAcct } = processingCodeToTxType(v);
      const ins: XmlInsertion[] = [{ path: "Tx.TxTp", value: txType }];
      if (fromAcct !== "DFLT") ins.push({ path: "Tx.AddtlSvc.FrAcctTp", value: fromAcct });
      if (toAcct !== "DFLT") ins.push({ path: "Tx.AddtlSvc.ToAcctTp", value: toAcct });
      return ins;
    },
    fromXml: (root) => {
      const txType = getElementText(root, "Tx.TxTp");
      if (!txType) return null;
      const fromAcct = getElementText(root, "Tx.AddtlSvc.FrAcctTp") ?? "DFLT";
      const toAcct = getElementText(root, "Tx.AddtlSvc.ToAcctTp") ?? "DFLT";
      return txTypeToProcessingCode(txType, fromAcct, toAcct);
    },
  },
  {
    deId: 4,
    description: "Transaction Amount",
    messageTypes: ALL,
    dependsOn: [49],
    toXml: (v, ctx) => {
      const de49 = ctx.dataElements[49] ?? "840";
      const { amount, currency } = amountToXml(v, de49);
      return [{ path: "Tx.TxAmts.TtlAmt", value: amount, attributes: { Ccy: currency } }];
    },
    fromXml: (root) => {
      const el = findElement(root, "Tx.TxAmts.TtlAmt");
      if (!el) return null;
      const amt = el.textContent?.trim() ?? "";
      const ccy = el.getAttribute("Ccy") ?? "USD";
      return xmlToAmount(amt, ccy).de4;
    },
  },
  {
    deId: 5,
    description: "Settlement Amount",
    messageTypes: ALL,
    dependsOn: [50],
    toXml: (v, ctx) => {
      const de50 = ctx.dataElements[50] ?? ctx.dataElements[49] ?? "840";
      const { amount, currency } = amountToXml(v, de50);
      return [{ path: "Tx.TxAmts.SttlmAmt", value: amount, attributes: { Ccy: currency } }];
    },
    fromXml: (root) => {
      const el = findElement(root, "Tx.TxAmts.SttlmAmt");
      if (!el) return null;
      const amt = el.textContent?.trim() ?? "";
      const ccy = el.getAttribute("Ccy") ?? "USD";
      return xmlToAmount(amt, ccy).de4;
    },
  },
  {
    deId: 7,
    description: "Transmission Date & Time",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Tx.InitrTxDtTm", value: transmissionDateTimeToIso(v) }],
    fromXml: (root) => {
      const dt = getElementText(root, "Tx.InitrTxDtTm");
      return dt ? isoToTransmissionDateTime(dt) : null;
    },
  },
  {
    deId: 11,
    description: "System Trace Audit Number",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Tx.TxId.SysTracAudtNb", value: v }],
    fromXml: (root) => getElementText(root, "Tx.TxId.SysTracAudtNb"),
  },
  {
    deId: 12,
    description: "Local Transaction Time",
    messageTypes: ALL,
    dependsOn: [13],
    toXml: (v, ctx) => {
      const de13 = ctx.dataElements[13];
      if (!de13) return [];
      return [{ path: "Tx.LclDtTm", value: localDateTimeToIso(v, de13) }];
    },
    fromXml: (root) => {
      const dt = getElementText(root, "Tx.LclDtTm");
      if (!dt) return null;
      return isoToLocalDateTime(dt).de12;
    },
  },
  {
    deId: 13,
    description: "Local Transaction Date",
    messageTypes: ALL,
    toXml: () => [],
    fromXml: (root) => {
      const dt = getElementText(root, "Tx.LclDtTm");
      if (!dt) return null;
      return isoToLocalDateTime(dt).de13;
    },
  },
  {
    deId: 14,
    description: "Card Expiration Date",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Envt.Card.PlainCardData.XpryDt", value: expiryToIso(v) }],
    fromXml: (root) => {
      const dt = getElementText(root, "Envt.Card.PlainCardData.XpryDt");
      return dt ? isoToExpiry(dt) : null;
    },
  },
  {
    deId: 18,
    description: "Merchant Category Code",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Envt.Mrchnt.MrchntCtgyCd", value: v }],
    fromXml: (root) => getElementText(root, "Envt.Mrchnt.MrchntCtgyCd"),
  },
  {
    deId: 22,
    description: "POS Entry Mode",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => {
      const { panEntry, pinEntry } = posEntryModeToCapability(v);
      return [
        { path: "Envt.POI.Cpblty.CardRdngCpblty", value: panEntry },
        { path: "Envt.POI.Cpblty.PINLngthCpblty", value: pinEntry },
      ];
    },
    fromXml: (root) => {
      const pan = getElementText(root, "Envt.POI.Cpblty.CardRdngCpblty");
      if (!pan) return null;
      const pin = getElementText(root, "Envt.POI.Cpblty.PINLngthCpblty") ?? "UNKN";
      return capabilityToPosEntryMode(pan, pin);
    },
  },
  {
    deId: 23,
    description: "Card Sequence Number",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Envt.Card.CardSeqNb", value: v }],
    fromXml: (root) => getElementText(root, "Envt.Card.CardSeqNb"),
  },
  {
    deId: 25,
    description: "POS Condition Code",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => [{ path: "Cntxt.TxCntxt.AttndncCntxt", value: posConditionToAttendance(v) }],
    fromXml: (root) => {
      const val = getElementText(root, "Cntxt.TxCntxt.AttndncCntxt");
      return val ? attendanceToPosCondition(val) : null;
    },
  },
  {
    deId: 32,
    description: "Acquiring Institution ID",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Envt.Acqrr.Id", value: v }],
    fromXml: (root) => getElementText(root, "Envt.Acqrr.Id"),
  },
  {
    deId: 37,
    description: "Retrieval Reference Number",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Tx.TxId.RtrvlRefNb", value: v }],
    fromXml: (root) => getElementText(root, "Tx.TxId.RtrvlRefNb"),
  },
  {
    deId: 38,
    description: "Authorization Code",
    messageTypes: RESPONSES,
    toXml: (v) => [{ path: "Tx.AuthstnRslt.AuthstnCd", value: v }],
    fromXml: (root) => getElementText(root, "Tx.AuthstnRslt.AuthstnCd"),
  },
  {
    deId: 39,
    description: "Response Code",
    messageTypes: RESPONSES,
    isPartial: true,
    toXml: (v) => [{ path: "Tx.AuthstnRslt.RspnToAuthstn.Rslt", value: responseCodeToIso20022(v) }],
    fromXml: (root) => {
      const val = getElementText(root, "Tx.AuthstnRslt.RspnToAuthstn.Rslt");
      return val ? iso20022ToResponseCode(val) : null;
    },
  },
  {
    deId: 41,
    description: "Card Acceptor Terminal ID",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Envt.POI.Id.Id", value: v.trim() }],
    fromXml: (root) => getElementText(root, "Envt.POI.Id.Id"),
  },
  {
    deId: 42,
    description: "Card Acceptor ID",
    messageTypes: ALL,
    toXml: (v) => [{ path: "Envt.Mrchnt.Id", value: v.trim() }],
    fromXml: (root) => getElementText(root, "Envt.Mrchnt.Id"),
  },
  {
    deId: 43,
    description: "Merchant Name/Location",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => {
      const { name, city, country } = merchantNameToStructured(v);
      const ins: XmlInsertion[] = [];
      if (name) ins.push({ path: "Envt.Mrchnt.CmonNm", value: name });
      if (city) ins.push({ path: "Envt.Mrchnt.Adr.TwnNm", value: city });
      if (country) ins.push({ path: "Envt.Mrchnt.Adr.Ctry", value: country });
      return ins;
    },
    fromXml: (root) => {
      const name = getElementText(root, "Envt.Mrchnt.CmonNm");
      const city = getElementText(root, "Envt.Mrchnt.Adr.TwnNm");
      const country = getElementText(root, "Envt.Mrchnt.Adr.Ctry");
      if (!name && !city && !country) return null;
      return structuredToMerchantName(name ?? "", city ?? "", country ?? "");
    },
  },
  {
    deId: 49,
    description: "Transaction Currency Code",
    messageTypes: ALL,
    toXml: () => [],
    fromXml: (root) => {
      const el = findElement(root, "Tx.TxAmts.TtlAmt");
      if (!el) return null;
      const ccy = el.getAttribute("Ccy");
      return ccy ? xmlToAmount("0", ccy).de49 : null;
    },
  },
  {
    deId: 50,
    description: "Settlement Currency Code",
    messageTypes: ALL,
    toXml: () => [],
    fromXml: (root) => {
      const el = findElement(root, "Tx.TxAmts.SttlmAmt");
      if (!el) return null;
      const ccy = el.getAttribute("Ccy");
      return ccy ? xmlToAmount("0", ccy).de49 : null;
    },
  },
  {
    deId: 55,
    description: "ICC/EMV Data",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => [{ path: "Tx.ICCRltdData.Content", value: v }],
    fromXml: (root) => getElementText(root, "Tx.ICCRltdData.Content"),
  },
  {
    deId: 90,
    description: "Original Data Elements",
    messageTypes: REVERSALS,
    toXml: (v) => [{ path: "Tx.OrgnlTx.OrgnlTxData", value: v }],
    fromXml: (root) => getElementText(root, "Tx.OrgnlTx.OrgnlTxData"),
  },
  {
    deId: 95,
    description: "Replacement Amounts",
    messageTypes: REVERSALS,
    isPartial: true,
    toXml: (v) => [{ path: "Tx.OrgnlTx.RplcmntAmts", value: v }],
    fromXml: (root) => getElementText(root, "Tx.OrgnlTx.RplcmntAmts"),
  },
];

export const CAIN_FAMILY_CONFIG: FamilyConfig = {
  family: "cain",
  label: "cain — Acquirer ↔ Issuer",
  description: "Card Interchange: messages between acquiring and issuing banks (interbank leg).",
  messageTypes: ALL,
  mtiToMessage: MTI_TO_CAIN,
  messageToMti: CAIN_TO_MTI,
  rootElement: CAIN_ROOT_ELEMENTS,
  namespace: CAIN_NAMESPACES,
  messageDescription: CAIN_DESCRIPTIONS,
  fieldMappings: CAIN_FIELD_MAPPINGS,
  unmappedDeReasons: UNMAPPED_DE_REASONS,
};
