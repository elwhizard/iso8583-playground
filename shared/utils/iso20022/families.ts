/// <reference lib="dom" />

import type { XmlInsertion } from "./xml-builder";
import { findElement, getElementText } from "./xml-builder";

export type Iso20022Family = "cain" | "caaa" | "catp";

export interface ConversionContext {
  mti: string;
  family: Iso20022Family;
  messageType: string;
  dataElements: Record<number, string>;
  direction: "to-xml" | "from-xml";
}

export interface FieldMapping {
  deId: number;
  description: string;
  messageTypes: string[];
  dependsOn?: number[];
  isPartial?: boolean;
  toXml(deValue: string, context: ConversionContext): XmlInsertion[];
  fromXml(root: Element, context: ConversionContext): string | null;
}

export interface FamilyConfig {
  family: Iso20022Family;
  label: string;
  description: string;
  messageTypes: readonly string[];
  mtiToMessage: Record<string, string>;
  messageToMti: Record<string, string>;
  rootElement: Record<string, string>;
  namespace: Record<string, string>;
  messageDescription: Record<string, string>;
  fieldMappings: FieldMapping[];
  unmappedDeReasons: Record<number, string>;
  headerBuilder?: (ctx: ConversionContext) => XmlInsertion[];
}

export const FAMILY_LABELS: Record<Iso20022Family, string> = {
  cain: "cain — Acquirer ↔ Issuer",
  caaa: "caaa — Acceptor ↔ Acquirer",
  catp: "catp — ATM",
};

export const FAMILY_DESCRIPTIONS: Record<Iso20022Family, string> = {
  cain: "Card Interchange: messages between acquiring and issuing banks (interbank leg).",
  caaa: "Card Acceptor to Acquirer: POS terminal ↔ acquirer messaging.",
  catp: "Card ATM Transactions: ATM ↔ acquirer/host messaging.",
};

export function simpleField(
  deId: number,
  description: string,
  messageTypes: string[],
  path: string,
): FieldMapping {
  return {
    deId,
    description,
    messageTypes,
    toXml: (v) => [{ path, value: v }],
    fromXml: (root) => getElementText(root, path),
  };
}

export function trimmedField(
  deId: number,
  description: string,
  messageTypes: string[],
  path: string,
): FieldMapping {
  return {
    deId,
    description,
    messageTypes,
    toXml: (v) => [{ path, value: v.trim() }],
    fromXml: (root) => getElementText(root, path),
  };
}

export interface AmountFieldOpts {
  deId: number;
  description: string;
  messageTypes: string[];
  path: string;
  currencyDeId: number;
  amountToXml: (de4: string, deCcy: string) => { amount: string; currency: string };
  xmlToAmount: (amount: string, ccy: string) => { de4: string; de49: string };
}

export function amountField(opts: AmountFieldOpts): FieldMapping {
  const { deId, description, messageTypes, path, currencyDeId, amountToXml, xmlToAmount } = opts;
  return {
    deId,
    description,
    messageTypes,
    dependsOn: [currencyDeId],
    toXml: (v, ctx) => {
      const deCcy = ctx.dataElements[currencyDeId] ?? ctx.dataElements[49] ?? "840";
      const { amount, currency } = amountToXml(v, deCcy);
      return [{ path, value: amount, attributes: { Ccy: currency } }];
    },
    fromXml: (root) => {
      const el = findElement(root, path);
      if (!el) return null;
      const amt = el.textContent?.trim() ?? "";
      const ccy = el.getAttribute("Ccy") ?? "USD";
      return xmlToAmount(amt, ccy).de4;
    },
  };
}

export function currencyFromAmountField(
  deId: number,
  description: string,
  messageTypes: string[],
  amountPath: string,
  xmlToAmount: (amount: string, ccy: string) => { de4: string; de49: string },
): FieldMapping {
  return {
    deId,
    description,
    messageTypes,
    toXml: () => [],
    fromXml: (root) => {
      const el = findElement(root, amountPath);
      if (!el) return null;
      const ccy = el.getAttribute("Ccy");
      return ccy ? xmlToAmount("0", ccy).de49 : null;
    },
  };
}
