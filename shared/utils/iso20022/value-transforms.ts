import { code as lookupByCode, number as lookupByNumber } from "currency-codes";

export function numericCurrencyToAlpha(numeric: string): string {
  return lookupByNumber(numeric)?.code ?? numeric;
}

export function alphaCurrencyToNumeric(alpha: string): string {
  return lookupByCode(alpha)?.number ?? alpha;
}

export function getCurrencyDecimals(code: string): number {
  return (lookupByNumber(code) ?? lookupByCode(code))?.digits ?? 2;
}

export function amountToXml(de4: string, de49: string): { amount: string; currency: string } {
  const decimals = getCurrencyDecimals(de49);
  const currency = numericCurrencyToAlpha(de49);
  const raw = parseInt(de4, 10);
  if (isNaN(raw)) return { amount: de4, currency };
  if (decimals === 0) return { amount: raw.toString(), currency };
  const factor = Math.pow(10, decimals);
  return { amount: (raw / factor).toFixed(decimals), currency };
}

export function xmlToAmount(amountStr: string, currencyAlpha: string): { de4: string; de49: string } {
  const de49 = alphaCurrencyToNumeric(currencyAlpha);
  const decimals = getCurrencyDecimals(de49);
  const parsed = parseFloat(amountStr);
  if (isNaN(parsed)) return { de4: amountStr.padStart(12, "0"), de49 };
  const raw = Math.round(parsed * Math.pow(10, decimals));
  return { de4: raw.toString().padStart(12, "0"), de49 };
}

// DE7: MMDDhhmmss -> ISO 8601 (year defaults to current year since DE7 doesn't carry it)
export function transmissionDateTimeToIso(de7: string): string {
  if (de7.length !== 10) return de7;
  const MM = de7.substring(0, 2);
  const DD = de7.substring(2, 4);
  const hh = de7.substring(4, 6);
  const mm = de7.substring(6, 8);
  const ss = de7.substring(8, 10);
  return `2025-${MM}-${DD}T${hh}:${mm}:${ss}`;
}

export function isoToTransmissionDateTime(iso: string): string {
  const match = iso.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!match) return iso;
  return match[2] + match[3] + match[4] + match[5] + match[6];
}

// DE12 (hhmmss) + DE13 (MMDD) -> ISO 8601
export function localDateTimeToIso(de12: string, de13: string): string {
  if (de12.length !== 6 || de13.length !== 4) return `${de13}${de12}`;
  const MM = de13.substring(0, 2);
  const DD = de13.substring(2, 4);
  const hh = de12.substring(0, 2);
  const mm = de12.substring(2, 4);
  const ss = de12.substring(4, 6);
  return `2025-${MM}-${DD}T${hh}:${mm}:${ss}`;
}

export function isoToLocalDateTime(iso: string): { de12: string; de13: string } {
  const match = iso.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!match) return { de12: iso, de13: "" };
  return { de12: match[4] + match[5] + match[6], de13: match[2] + match[3] };
}

// DE14: YYMM -> YYYY-MM
export function expiryToIso(de14: string): string {
  if (de14.length !== 4) return de14;
  const yy = parseInt(de14.substring(0, 2), 10);
  const mm = de14.substring(2, 4);
  const yyyy = yy >= 80 ? 1900 + yy : 2000 + yy;
  return `${yyyy}-${mm}`;
}

export function isoToExpiry(iso: string): string {
  const match = iso.match(/(\d{4})-(\d{2})/);
  if (!match) return iso;
  const yy = (parseInt(match[1], 10) % 100).toString().padStart(2, "0");
  return yy + match[2];
}

const TX_TYPE_TO_ISO20022: Record<string, string> = {
  "00": "CRDP",
  "01": "CSHW",
  "09": "CRDP",
  "20": "RFND",
  "30": "BALC",
  "31": "BALC",
};

const TX_TYPE_FROM_ISO20022: Record<string, string> = {
  CRDP: "00",
  CSHW: "01",
  RFND: "20",
  BALC: "30",
};

const ACCT_TYPE_TO_ISO20022: Record<string, string> = {
  "00": "DFLT",
  "10": "SVGS",
  "20": "CHCK",
  "30": "CRDT",
};

const ACCT_TYPE_FROM_ISO20022: Record<string, string> = {
  DFLT: "00",
  SVGS: "10",
  CHCK: "20",
  CRDT: "30",
};

export function processingCodeToTxType(de3: string): { txType: string; fromAcct: string; toAcct: string } {
  const tt = de3.substring(0, 2);
  const ff = de3.substring(2, 4);
  const ta = de3.substring(4, 6);
  return {
    txType: TX_TYPE_TO_ISO20022[tt] ?? "OTHN",
    fromAcct: ACCT_TYPE_TO_ISO20022[ff] ?? "DFLT",
    toAcct: ACCT_TYPE_TO_ISO20022[ta] ?? "DFLT",
  };
}

export function txTypeToProcessingCode(txType: string, fromAcct: string, toAcct: string): string {
  const tt = TX_TYPE_FROM_ISO20022[txType] ?? "00";
  const ff = ACCT_TYPE_FROM_ISO20022[fromAcct] ?? "00";
  const ta = ACCT_TYPE_FROM_ISO20022[toAcct] ?? "00";
  return tt + ff + ta;
}

const RESPONSE_TO_ISO20022: Record<string, string> = {
  "00": "APPR",
  "01": "DECL",
  "03": "DECL",
  "05": "DECL",
  "12": "DECL",
  "13": "DECL",
  "14": "DECL",
  "30": "TECH",
  "41": "DECL",
  "43": "DECL",
  "51": "DECL",
  "54": "DECL",
  "55": "DECL",
  "57": "DECL",
  "61": "DECL",
  "65": "DECL",
  "75": "DECL",
  "91": "TECH",
  "96": "TECH",
};

const RESPONSE_FROM_ISO20022: Record<string, string> = {
  APPR: "00",
  DECL: "05",
  TECH: "96",
  PRTS: "00",
};

export function responseCodeToIso20022(de39: string): string {
  return RESPONSE_TO_ISO20022[de39] ?? "TECH";
}

export function iso20022ToResponseCode(code: string): string {
  return RESPONSE_FROM_ISO20022[code] ?? "96";
}

const PAN_ENTRY_TO_ISO20022: Record<string, string> = {
  "01": "MNUL",
  "02": "MGST",
  "05": "CICC",
  "07": "CTLS",
  "09": "DFLE",
  "80": "MGST",
  "90": "MGST",
  "91": "CTLS",
};

const PAN_ENTRY_FROM_ISO20022: Record<string, string> = {
  MNUL: "01",
  MGST: "02",
  CICC: "05",
  CTLS: "07",
  DFLE: "09",
};

const PIN_CAP_TO_ISO20022: Record<string, string> = {
  "0": "UNKN",
  "1": "PINP",
  "2": "NPIN",
  "8": "NPIN",
};

const PIN_CAP_FROM_ISO20022: Record<string, string> = {
  UNKN: "0",
  PINP: "1",
  NPIN: "2",
};

export function posEntryModeToCapability(de22: string): { panEntry: string; pinEntry: string } {
  const pp = de22.substring(0, 2);
  const c = de22.substring(2, 3);
  return {
    panEntry: PAN_ENTRY_TO_ISO20022[pp] ?? "UNKN",
    pinEntry: PIN_CAP_TO_ISO20022[c] ?? "UNKN",
  };
}

export function capabilityToPosEntryMode(panEntry: string, pinEntry: string): string {
  const pp = PAN_ENTRY_FROM_ISO20022[panEntry] ?? "00";
  const c = PIN_CAP_FROM_ISO20022[pinEntry] ?? "0";
  return pp + c;
}

const POS_CONDITION_TO_ISO20022: Record<string, string> = {
  "00": "ATTD",
  "01": "UATT",
  "02": "UATT",
  "05": "ATTD",
  "06": "ATTD",
  "08": "UATT",
  "59": "UATT",
};

const POS_CONDITION_FROM_ISO20022: Record<string, string> = {
  ATTD: "00",
  UATT: "02",
};

export function posConditionToAttendance(de25: string): string {
  return POS_CONDITION_TO_ISO20022[de25] ?? "ATTD";
}

export function attendanceToPosCondition(attendance: string): string {
  return POS_CONDITION_FROM_ISO20022[attendance] ?? "00";
}

// DE43: fixed 40-char field -> structured name/city/country
export function merchantNameToStructured(de43: string): { name: string; city: string; country: string } {
  const padded = de43.padEnd(40, " ");
  return {
    name: padded.substring(0, 25).trim(),
    city: padded.substring(25, 38).trim(),
    country: padded.substring(38, 40).trim(),
  };
}

export function structuredToMerchantName(name: string, city: string, country: string): string {
  return name.padEnd(25, " ") + city.padEnd(13, " ") + country.padEnd(2, " ");
}
