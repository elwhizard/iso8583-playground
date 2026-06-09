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
import { getElementText, type XmlInsertion } from "./xml-builder";
import {
  amountField,
  currencyFromAmountField,
  simpleField,
  trimmedField,
  type FamilyConfig,
  type FieldMapping,
} from "./families";

// catp: ATM messaging. The withdrawal cycle is the most common ISO-8583-equivalent flow.
// catp.018/.019 (reversal) are pedagogical extrapolations of the withdrawal pattern
// for the 0400/0410 reversal pair; published catp may use different message numbers.
export type CatpMessageType =
  | "catp.014"
  | "catp.015"
  | "catp.016"
  | "catp.017"
  | "catp.018"
  | "catp.019";

const ALL: CatpMessageType[] = ["catp.014", "catp.015", "catp.016", "catp.017", "catp.018", "catp.019"];
const RESPONSES: CatpMessageType[] = ["catp.015", "catp.017", "catp.019"];
const REVERSALS: CatpMessageType[] = ["catp.018", "catp.019"];

const MTI_TO_CATP: Record<string, CatpMessageType> = {
  "0100": "catp.014",
  "0110": "catp.015",
  "0200": "catp.016",
  "0210": "catp.017",
  "0400": "catp.018",
  "0410": "catp.019",
};

const CATP_TO_MTI: Record<CatpMessageType, string> = {
  "catp.014": "0100",
  "catp.015": "0110",
  "catp.016": "0200",
  "catp.017": "0210",
  "catp.018": "0400",
  "catp.019": "0410",
};

const CATP_ROOT_ELEMENTS: Record<CatpMessageType, string> = {
  "catp.014": "ATMWdrwlReq",
  "catp.015": "ATMWdrwlRspn",
  "catp.016": "ATMWdrwlCmpltnAdvc",
  "catp.017": "ATMWdrwlCmpltnAck",
  "catp.018": "ATMWdrwlRvslAdvc",
  "catp.019": "ATMWdrwlRvslAck",
};

const CATP_NAMESPACES: Record<CatpMessageType, string> = {
  "catp.014": "urn:iso:std:iso:20022:tech:xsd:catp.014.001.06",
  "catp.015": "urn:iso:std:iso:20022:tech:xsd:catp.015.001.06",
  "catp.016": "urn:iso:std:iso:20022:tech:xsd:catp.016.001.06",
  "catp.017": "urn:iso:std:iso:20022:tech:xsd:catp.017.001.05",
  "catp.018": "urn:iso:std:iso:20022:tech:xsd:catp.018.001.04",
  "catp.019": "urn:iso:std:iso:20022:tech:xsd:catp.019.001.04",
};

const CATP_DESCRIPTIONS: Record<CatpMessageType, string> = {
  "catp.014": "ATM Withdrawal Request",
  "catp.015": "ATM Withdrawal Response",
  "catp.016": "ATM Withdrawal Completion Advice",
  "catp.017": "ATM Withdrawal Completion Acknowledgement",
  "catp.018": "ATM Withdrawal Reversal Advice",
  "catp.019": "ATM Withdrawal Reversal Acknowledgement",
};

const MSG_FUNCTION: Record<CatpMessageType, string> = {
  "catp.014": "WDRQ",
  "catp.015": "WDRP",
  "catp.016": "WCAV",
  "catp.017": "WCAK",
  "catp.018": "WRAV",
  "catp.019": "WRAK",
};

const CATP_UNMAPPED_REASONS: Record<number, string> = {
  52: "PIN Data — requires encryption context not available in format conversion",
  60: "Private/network-specific field — no standard catp equivalent",
  61: "Private/network-specific field — no standard catp equivalent",
  62: "Private/network-specific field — no standard catp equivalent",
  63: "Private/network-specific field — no standard catp equivalent",
  70: "Network Management Information Code — handled at protocol layer in ISO 20022",
  120: "Private/network-specific field — no standard catp equivalent",
  123: "Private/network-specific field — no standard catp equivalent",
  125: "Private/network-specific field — no standard catp equivalent",
  126: "Private/network-specific field — no standard catp equivalent",
  127: "Private/network-specific field — no standard catp equivalent",
  128: "Message Authentication Code — handled at transport layer in ISO 20022",
};

const CATP_FIELD_MAPPINGS: FieldMapping[] = [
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
    description: "Transaction Amount (Requested)",
    messageTypes: ALL,
    path: "Body.Tx.ReqdAmt.Amt",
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
    toXml: (v) => [{ path: "Body.Tx.TxDtTm", value: transmissionDateTimeToIso(v) }],
    fromXml: (root) => {
      const dt = getElementText(root, "Body.Tx.TxDtTm");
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
  simpleField(18, "Merchant Category Code", ALL, "Body.Envt.MrchntCtgyCd"),
  {
    deId: 22,
    description: "POS Entry Mode",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => {
      const { panEntry, pinEntry } = posEntryModeToCapability(v);
      return [
        { path: "Body.ATMId.Cpblties.CardRdngCpblty", value: panEntry },
        { path: "Body.ATMId.Cpblties.PINLngthCpblty", value: pinEntry },
      ];
    },
    fromXml: (root) => {
      const pan = getElementText(root, "Body.ATMId.Cpblties.CardRdngCpblty");
      if (!pan) return null;
      const pin = getElementText(root, "Body.ATMId.Cpblties.PINLngthCpblty") ?? "UNKN";
      return capabilityToPosEntryMode(pan, pin);
    },
  },
  simpleField(23, "Card Sequence Number", ALL, "Body.Envt.Card.PlainCardData.CardSeqNb"),
  {
    deId: 25,
    description: "POS Condition Code",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => [{ path: "Body.Cntxt.SsnCntxt.AttnddnceCntxt", value: posConditionToAttendance(v) }],
    fromXml: (root) => {
      const val = getElementText(root, "Body.Cntxt.SsnCntxt.AttnddnceCntxt");
      return val ? attendanceToPosCondition(val) : null;
    },
  },
  simpleField(32, "Acquiring Institution ID", ALL, "Body.Envt.Acqrr.Id"),
  simpleField(37, "Retrieval Reference Number", ALL, "Body.Tx.TxId.RtrvlRefNb"),
  simpleField(38, "Authorization Code", RESPONSES, "Body.Tx.TxRspn.AuthstnCd"),
  {
    deId: 39,
    description: "Response Code",
    messageTypes: RESPONSES,
    isPartial: true,
    toXml: (v) => [{ path: "Body.Tx.TxRspn.RspnCd", value: responseCodeToIso20022(v) }],
    fromXml: (root) => {
      const val = getElementText(root, "Body.Tx.TxRspn.RspnCd");
      return val ? iso20022ToResponseCode(val) : null;
    },
  },
  trimmedField(41, "ATM Terminal ID", ALL, "Body.ATMId.Id"),
  trimmedField(42, "ATM Owner ID", ALL, "Body.ATMId.OwnrId"),
  {
    deId: 43,
    description: "ATM Location",
    messageTypes: ALL,
    isPartial: true,
    toXml: (v) => {
      const { name, city, country } = merchantNameToStructured(v);
      const ins: XmlInsertion[] = [];
      if (name) ins.push({ path: "Body.ATMId.Lctn.Nm", value: name });
      if (city) ins.push({ path: "Body.ATMId.Lctn.Adr.TwnNm", value: city });
      if (country) ins.push({ path: "Body.ATMId.Lctn.Adr.Ctry", value: country });
      return ins;
    },
    fromXml: (root) => {
      const name = getElementText(root, "Body.ATMId.Lctn.Nm");
      const city = getElementText(root, "Body.ATMId.Lctn.Adr.TwnNm");
      const country = getElementText(root, "Body.ATMId.Lctn.Adr.Ctry");
      if (!name && !city && !country) return null;
      return structuredToMerchantName(name ?? "", city ?? "", country ?? "");
    },
  },
  currencyFromAmountField(49, "Transaction Currency Code", ALL, "Body.Tx.ReqdAmt.Amt", xmlToAmount),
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

export const CATP_FAMILY_CONFIG: FamilyConfig = {
  family: "catp",
  label: "catp — ATM",
  description: "Card ATM Transactions: ATM ↔ acquirer/host messaging.",
  messageTypes: ALL,
  mtiToMessage: MTI_TO_CATP,
  messageToMti: CATP_TO_MTI,
  rootElement: CATP_ROOT_ELEMENTS,
  namespace: CATP_NAMESPACES,
  messageDescription: CATP_DESCRIPTIONS,
  fieldMappings: CATP_FIELD_MAPPINGS,
  unmappedDeReasons: CATP_UNMAPPED_REASONS,
  headerBuilder: (ctx) => {
    const messageType = ctx.messageType as CatpMessageType;
    const ins: XmlInsertion[] = [
      { path: "Hdr.MsgFctn", value: MSG_FUNCTION[messageType] ?? "WDRQ" },
      { path: "Hdr.PrtcolVrsn", value: "06" },
    ];
    const stan = ctx.dataElements[11];
    if (stan) ins.push({ path: "Hdr.XchgId", value: stan });
    const de7 = ctx.dataElements[7];
    if (de7) ins.push({ path: "Hdr.CreDtTm", value: transmissionDateTimeToIso(de7) });
    const atm = ctx.dataElements[41]?.trim();
    if (atm) ins.push({ path: "Hdr.InitgPty.Id", value: atm });
    return ins;
  },
};
