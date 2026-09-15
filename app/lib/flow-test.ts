/**
 * Flow Test engine — the pure half of the flow.
 *
 * A flow is a chain of exchanges: an authorization, a financial transaction,
 * and optionally a reversal. Each exchange sends a request derived from the
 * previous one, optionally rewritten by rules that read the previous response,
 * and is judged against an expected response MTI and response code.
 *
 * Everything here is I/O-free so it can be tested without a socket; the
 * component owns connectivity, timing, and presentation.
 */

import type { DataElementEntry, ParsedMessage } from "#shared/utils/iso8583";

/** Rewrite applied to an exchange's request before it is sent. */
export interface FlowRule {
  id: string;
  // WHEN (condition)
  when: "always" | "match";
  sourceKind: "mti" | "de";
  sourceDE: number; // used when sourceKind === "de"
  operator: "equals" | "not-equals";
  sourceValue: string;
  // SET (action)
  targetKind: "mti" | "de";
  targetDE: number; // used when targetKind === "de"
  /** "copy" takes the source field's value from the previous response. */
  action: "copy" | "set";
  value: string; // used when action === "set"
}

export type ExchangeKey = "auth" | "financial" | "reversal";

/**
 * When the reversal fires.
 *
 * "on-timeout" and "on-decline" are the cases that matter in practice: an
 * acquirer reverses a transaction it never got an answer for, or one the issuer
 * declined after the funds were already held.
 */
export type ReversalTrigger = "always" | "on-timeout" | "on-decline" | "never";

export type ExchangeVerdict = "ok" | "declined" | "mti-mismatch" | "no-response";

export interface ExchangeOutcome {
  parsed: ParsedMessage | null;
  verdict: ExchangeVerdict;
  /** DE39, when the response carried one. */
  responseCode?: string;
}

/** Where a data element's value in a built request came from. */
export type FieldSource = "inherited" | "rule" | "de90";

export interface BuiltExchange {
  elements: DataElementEntry[];
  mti: string;
  /** Human-readable log of the rules that fired, for the results pane. */
  applied: string[];
  provenance: Map<number, FieldSource>;
}

/**
 * Shortest body that can hold an MTI (4) plus a 16-char bitmap. Anything below
 * this is a truncated or empty reply, not a message.
 */
export const MIN_PARSEABLE_LENGTH = 20;

/** Default DE39 treated as an approval. */
export const DEFAULT_APPROVED_CODE = "00";

/** DE90 is a fixed 42-char concatenation of five original-message fields. */
const DE90_WIDTHS = { mti: 4, stan: 6, dateTime: 10, acquirer: 11, forwarder: 11 } as const;

export function fieldLabel(kind: "mti" | "de", de: number): string {
  return kind === "mti" ? "MTI" : `DE${de}`;
}

/**
 * The wire carries a 4-digit ASCII length header; the body follows it.
 * Kept here so every exchange strips it the same way.
 */
export function stripLengthHeader(raw: string): string {
  return raw.length > 4 ? raw.substring(4) : raw;
}

/**
 * Builds an exchange's request from the previous exchange's request plus rules
 * read against the previous response.
 *
 * Inheriting the previous request is what makes a chained reversal work without
 * a dedicated echo mechanism: DE11, DE37 and DE4 carry over untouched, which is
 * exactly what a reversal must reference. Rules then override what should
 * differ.
 *
 * `response` may be null when the previous exchange never answered. Conditional
 * rules cannot be evaluated in that case and are skipped, but unconditional
 * ones still apply — a reversal for a timed-out transaction is the main reason
 * this function must still produce a message with no response in hand.
 */
export function buildExchange(
  base: DataElementEntry[],
  rules: FlowRule[],
  mti: string,
  response: ParsedMessage | null,
): BuiltExchange {
  const map = new Map<number, string>();
  const provenance = new Map<number, FieldSource>();
  for (const el of base) {
    map.set(el.id, el.value);
    provenance.set(el.id, "inherited");
  }

  let resultMti = mti;
  const applied: string[] = [];

  for (const rule of rules) {
    const srcVal =
      rule.sourceKind === "mti"
        ? response?.mti
        : response?.dataElements[rule.sourceDE];

    let matches = rule.when === "always";
    if (rule.when === "match") {
      if (srcVal === undefined) continue;
      matches =
        rule.operator === "equals"
          ? srcVal === rule.sourceValue
          : srcVal !== rule.sourceValue;
    }
    if (!matches) continue;

    // "copy" reads the source field out of the previous response regardless of
    // whether the rule is conditional. Copying from a response that never
    // arrived would write an empty value silently, so skip instead.
    let setVal: string;
    if (rule.action === "copy") {
      if (srcVal === undefined) continue;
      setVal = srcVal;
    } else {
      setVal = rule.value;
    }

    if (rule.targetKind === "mti") {
      resultMti = setVal;
    } else {
      map.set(rule.targetDE, setVal);
      provenance.set(rule.targetDE, "rule");
    }

    const target = fieldLabel(rule.targetKind, rule.targetDE);
    const source = fieldLabel(rule.sourceKind, rule.sourceDE);
    const assignment =
      rule.action === "copy" ? `copy ${source} ("${setVal}")` : `"${setVal}"`;
    if (rule.when === "always") {
      applied.push(`Always → Set ${target} = ${assignment}`);
    } else {
      const op = rule.operator === "equals" ? "==" : "!=";
      applied.push(
        `${source} ${op} "${rule.sourceValue}" → Set ${target} = ${assignment}`,
      );
    }
  }

  const elements = Array.from(map.entries())
    .map(([id, value]) => ({ id, value }))
    .sort((a, b) => a.id - b.id);

  return { elements, mti: resultMti, applied, provenance };
}

/**
 * Original Data Elements — the field that identifies which transaction a
 * reversal reverses. 42 characters: original MTI, STAN (DE11), transmission
 * date/time (DE7), acquiring institution ID (DE32), forwarding institution ID
 * (DE33). Numeric subfields are right-justified and zero-filled; absent ones
 * become zeroes rather than being omitted, since the field is fixed-width.
 */
export function buildDe90(origMti: string, origElements: DataElementEntry[]): string {
  const de = (id: number) => origElements.find((e) => e.id === id)?.value ?? "";
  const pad = (value: string, width: number) =>
    value.replace(/\D/g, "").slice(-width).padStart(width, "0");

  return (
    origMti.slice(0, DE90_WIDTHS.mti).padStart(DE90_WIDTHS.mti, "0") +
    pad(de(11), DE90_WIDTHS.stan) +
    pad(de(7), DE90_WIDTHS.dateTime) +
    pad(de(32), DE90_WIDTHS.acquirer) +
    pad(de(33), DE90_WIDTHS.forwarder)
  );
}

/**
 * Judges an exchange's reply.
 *
 * A body too short to parse is reported as "no-response" rather than being
 * dropped: it is indistinguishable from a timeout to the operator, and it is
 * the condition an on-timeout reversal fires on, so it has to be a verdict and
 * not a silent null.
 */
export function evaluateResponse(
  body: string,
  parse: (body: string) => ParsedMessage,
  opts: { expectedResponseMti?: string; approvedCode?: string } = {},
): ExchangeOutcome {
  if (body.length < MIN_PARSEABLE_LENGTH) {
    return { parsed: null, verdict: "no-response" };
  }

  const parsed = parse(body);
  if (!parsed.mti) return { parsed: null, verdict: "no-response" };

  const responseCode = parsed.dataElements[39];
  const expected = opts.expectedResponseMti?.trim();
  if (expected && parsed.mti !== expected) {
    return { parsed, verdict: "mti-mismatch", responseCode };
  }

  const approved = opts.approvedCode?.trim() || DEFAULT_APPROVED_CODE;
  if (responseCode !== undefined && responseCode !== approved) {
    return { parsed, verdict: "declined", responseCode };
  }

  return { parsed, verdict: "ok", responseCode };
}

/** Whether the reversal should run, given how the financial exchange ended. */
export function shouldRunReversal(
  trigger: ReversalTrigger,
  financial: ExchangeOutcome,
): boolean {
  switch (trigger) {
    case "always":
      return true;
    case "on-timeout":
      return financial.verdict === "no-response";
    case "on-decline":
      // An MTI mismatch is a protocol fault, not a decline — a reversal would
      // reference a transaction the host never acknowledged in the first place.
      return financial.verdict === "declined";
    case "never":
      return false;
  }
}

/** Why a reversal did not run, for the results pane. */
export function reversalSkipReason(
  trigger: ReversalTrigger,
  financial: ExchangeOutcome,
): string {
  switch (trigger) {
    case "never":
      return "Reversal trigger is set to Never.";
    case "on-timeout":
      return `Trigger is On timeout, but the response arrived (${financial.verdict}).`;
    case "on-decline":
      return financial.responseCode !== undefined
        ? `Trigger is On decline, but DE39 was "${financial.responseCode}".`
        : "Trigger is On decline, but the response was not a decline.";
    default:
      return "Reversal did not run.";
  }
}
