export interface TlvTagDef {
  name: string;
  type: "n" | "an";
  length: number;
  description?: string;
}

export interface DataElementDef {
  id: number;
  name: string;
  format: "n" | "an" | "ans" | "b" | "z";
  lengthType: "fixed" | "llvar" | "lllvar";
  maxLength: number;
  description: string;
  tlv?: boolean;
  tlvTags?: Record<string, TlvTagDef>;
}

// Common ISO 8583:1987 data element definitions
export const DATA_ELEMENTS: Record<number, DataElementDef> = {
  2: { id: 2, name: "Primary Account Number (PAN)", format: "n", lengthType: "llvar", maxLength: 19, description: "Primary account number" },
  3: { id: 3, name: "Processing Code", format: "n", lengthType: "fixed", maxLength: 6, description: "Transaction type code" },
  4: { id: 4, name: "Amount, Transaction", format: "n", lengthType: "fixed", maxLength: 12, description: "Transaction amount" },
  5: { id: 5, name: "Amount, Settlement", format: "n", lengthType: "fixed", maxLength: 12, description: "Settlement amount" },
  6: { id: 6, name: "Amount, Cardholder Billing", format: "n", lengthType: "fixed", maxLength: 12, description: "Cardholder billing amount" },
  7: { id: 7, name: "Transmission Date & Time", format: "n", lengthType: "fixed", maxLength: 10, description: "MMDDhhmmss" },
  9: { id: 9, name: "Conversion Rate, Settlement", format: "n", lengthType: "fixed", maxLength: 8, description: "Settlement conversion rate" },
  10: { id: 10, name: "Conversion Rate, Cardholder Billing", format: "n", lengthType: "fixed", maxLength: 8, description: "Cardholder billing conversion rate" },
  11: { id: 11, name: "System Trace Audit Number (STAN)", format: "n", lengthType: "fixed", maxLength: 6, description: "Unique transaction trace number" },
  12: { id: 12, name: "Time, Local Transaction", format: "n", lengthType: "fixed", maxLength: 6, description: "hhmmss" },
  13: { id: 13, name: "Date, Local Transaction", format: "n", lengthType: "fixed", maxLength: 4, description: "MMDD" },
  14: { id: 14, name: "Date, Expiration", format: "n", lengthType: "fixed", maxLength: 4, description: "YYMM" },
  15: { id: 15, name: "Date, Settlement", format: "n", lengthType: "fixed", maxLength: 4, description: "MMDD" },
  16: { id: 16, name: "Date, Conversion", format: "n", lengthType: "fixed", maxLength: 4, description: "MMDD" },
  18: { id: 18, name: "Merchant Type", format: "n", lengthType: "fixed", maxLength: 4, description: "Merchant category code" },
  22: { id: 22, name: "Point of Service Entry Mode", format: "n", lengthType: "fixed", maxLength: 3, description: "POS entry mode" },
  23: { id: 23, name: "Card Sequence Number", format: "n", lengthType: "fixed", maxLength: 3, description: "Card sequence number" },
  25: { id: 25, name: "Point of Service Condition Code", format: "n", lengthType: "fixed", maxLength: 2, description: "POS condition code" },
  26: { id: 26, name: "Point of Service PIN Capture Code", format: "n", lengthType: "fixed", maxLength: 2, description: "PIN capture code" },
  28: { id: 28, name: "Amount, Transaction Fee", format: "an", lengthType: "fixed", maxLength: 9, description: "Transaction fee amount" },
  32: { id: 32, name: "Acquiring Institution ID Code", format: "n", lengthType: "llvar", maxLength: 11, description: "Acquiring institution ID" },
  33: { id: 33, name: "Forwarding Institution ID Code", format: "n", lengthType: "llvar", maxLength: 11, description: "Forwarding institution ID" },
  35: { id: 35, name: "Track 2 Data", format: "z", lengthType: "llvar", maxLength: 37, description: "Track 2 data" },
  37: { id: 37, name: "Retrieval Reference Number", format: "an", lengthType: "fixed", maxLength: 12, description: "Retrieval reference number" },
  38: { id: 38, name: "Authorization ID Response", format: "an", lengthType: "fixed", maxLength: 6, description: "Authorization code" },
  39: { id: 39, name: "Response Code", format: "an", lengthType: "fixed", maxLength: 2, description: "Response code" },
  41: { id: 41, name: "Card Acceptor Terminal ID", format: "ans", lengthType: "fixed", maxLength: 8, description: "Terminal ID" },
  42: { id: 42, name: "Card Acceptor ID Code", format: "ans", lengthType: "fixed", maxLength: 15, description: "Merchant ID" },
  43: { id: 43, name: "Card Acceptor Name/Location", format: "ans", lengthType: "fixed", maxLength: 40, description: "Merchant name and location" },
  44: { id: 44, name: "Additional Response Data", format: "an", lengthType: "llvar", maxLength: 25, description: "Additional response data" },
  48: { id: 48, name: "Additional Data - Private", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Additional private data" },
  49: { id: 49, name: "Currency Code, Transaction", format: "n", lengthType: "fixed", maxLength: 3, description: "Transaction currency code" },
  50: { id: 50, name: "Currency Code, Settlement", format: "n", lengthType: "fixed", maxLength: 3, description: "Settlement currency code" },
  51: { id: 51, name: "Currency Code, Cardholder Billing", format: "n", lengthType: "fixed", maxLength: 3, description: "Billing currency code" },
  52: { id: 52, name: "PIN Data", format: "b", lengthType: "fixed", maxLength: 16, description: "PIN block (8 bytes hex)" },
  54: { id: 54, name: "Additional Amounts", format: "an", lengthType: "lllvar", maxLength: 120, description: "Additional amounts" },
  55: { id: 55, name: "ICC Data - EMV", format: "ans", lengthType: "lllvar", maxLength: 999, description: "EMV chip data" },
  60: { id: 60, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 60, description: "Private use" },
  61: { id: 61, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 99, description: "Private use" },
  62: { id: 62, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Private use" },
  63: { id: 63, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Private use" },
  70: { id: 70, name: "Network Management Information Code", format: "n", lengthType: "fixed", maxLength: 3, description: "Network management code" },
  90: { id: 90, name: "Original Data Elements", format: "n", lengthType: "fixed", maxLength: 42, description: "Original transaction data" },
  95: { id: 95, name: "Replacement Amounts", format: "an", lengthType: "fixed", maxLength: 42, description: "Replacement amounts" },
  100: { id: 100, name: "Receiving Institution ID Code", format: "n", lengthType: "llvar", maxLength: 11, description: "Receiving institution ID" },
  102: { id: 102, name: "Account ID 1", format: "ans", lengthType: "llvar", maxLength: 28, description: "Account identification 1" },
  103: { id: 103, name: "Account ID 2", format: "ans", lengthType: "llvar", maxLength: 28, description: "Account identification 2" },
  120: { id: 120, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Private use" },
  123: { id: 123, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Private use" },
  125: { id: 125, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Private use" },
  126: { id: 126, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Private use" },
  127: { id: 127, name: "Reserved (Private)", format: "ans", lengthType: "lllvar", maxLength: 999, description: "Private use" },
  128: { id: 128, name: "Message Authentication Code", format: "b", lengthType: "fixed", maxLength: 16, description: "MAC (8 bytes hex)" },
};

export const MTI_VERSIONS: Record<string, string> = {
  "0": "ISO 8583:1987",
  "1": "ISO 8583:1993",
  "2": "ISO 8583:2003",
};

export const MTI_CLASSES: Record<string, string> = {
  "1": "Authorization",
  "2": "Financial",
  "3": "File Actions",
  "4": "Reversal/Chargeback",
  "5": "Reconciliation",
  "6": "Administrative",
  "7": "Fee Collection",
  "8": "Network Management",
};

export const MTI_FUNCTIONS: Record<string, string> = {
  "0": "Request",
  "1": "Request Response",
  "2": "Advice",
  "3": "Advice Response",
  "4": "Notification",
  "5": "Notification Acknowledgement",
  "8": "Response Acknowledgement",
};

export const MTI_ORIGINS: Record<string, string> = {
  "0": "Acquirer",
  "1": "Acquirer Repeat",
  "2": "Issuer",
  "3": "Issuer Repeat",
  "4": "Other",
  "5": "Other Repeat",
};
