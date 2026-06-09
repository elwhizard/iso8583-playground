/// <reference lib="dom" />

import { generateMessage, type DataElementEntry } from "../iso8583";
import { DATA_ELEMENTS, type DataElementDef } from "../iso8583-definitions";
import { CAIN_FAMILY_CONFIG, type CainMessageType } from "./cain-mappings";
import { CAAA_FAMILY_CONFIG } from "./caaa-mappings";
import { CATP_FAMILY_CONFIG } from "./catp-mappings";
import {
  createNode,
  applyInsertions,
  buildCainDocument,
  type XmlInsertion,
} from "./xml-builder";
import type {
  ConversionContext,
  FamilyConfig,
  Iso20022Family,
} from "./families";

export const FAMILY_CONFIGS: Record<Iso20022Family, FamilyConfig> = {
  cain: CAIN_FAMILY_CONFIG,
  caaa: CAAA_FAMILY_CONFIG,
  catp: CATP_FAMILY_CONFIG,
};

export interface MappedField {
  deId: number;
  description: string;
}

export interface UnmappedField {
  deId: number;
  reason: string;
}

export interface Iso8583ToIso20022Result {
  family: Iso20022Family;
  xml: string;
  messageType: string;
  messageDescription: string;
  mappedFields: MappedField[];
  unmappedFields: UnmappedField[];
  partialFields: MappedField[];
  warnings: string[];
  errors: string[];
}

export interface Iso20022ToIso8583Result {
  family: Iso20022Family | null;
  mti: string;
  raw: string;
  dataElements: Record<number, string>;
  mappedFields: MappedField[];
  unmappedPaths: string[];
  warnings: string[];
  errors: string[];
}

// Backward-compat aliases for the cain-only naming.
export type Iso8583ToCainResult = Iso8583ToIso20022Result;
export type CainToIso8583Result = Iso20022ToIso8583Result;

export function iso8583ToIso20022(
  mti: string,
  dataElements: Record<number, string>,
  family: Iso20022Family = "cain",
  definitions: Record<number, DataElementDef> = DATA_ELEMENTS,
): Iso8583ToIso20022Result {
  void definitions;
  const config = FAMILY_CONFIGS[family];
  const errors: string[] = [];
  const warnings: string[] = [];
  const mappedFields: MappedField[] = [];
  const unmappedFields: UnmappedField[] = [];
  const partialFields: MappedField[] = [];

  const messageType = config.mtiToMessage[mti];
  if (!messageType) {
    const supported = Object.keys(config.mtiToMessage).join(", ");
    return {
      family,
      xml: "",
      messageType: "",
      messageDescription: "",
      mappedFields: [],
      unmappedFields: [],
      partialFields: [],
      warnings: [],
      errors: [`Unsupported MTI "${mti}" for ${family}. Supported: ${supported}`],
    };
  }

  const messageDescription = config.messageDescription[messageType] ?? "";
  const context: ConversionContext = { mti, family, messageType, dataElements, direction: "to-xml" };

  const activeDeIds = Object.keys(dataElements)
    .map(Number)
    .sort((a, b) => a - b);
  const allInsertions: XmlInsertion[] = [];
  const mappedDeIds = new Set<number>();

  const sortedMappings = [...config.fieldMappings].sort((a, b) => {
    if (a.dependsOn?.includes(b.deId)) return 1;
    if (b.dependsOn?.includes(a.deId)) return -1;
    return a.deId - b.deId;
  });

  for (const mapping of sortedMappings) {
    if (!activeDeIds.includes(mapping.deId)) continue;
    if (!mapping.messageTypes.includes(messageType)) {
      unmappedFields.push({
        deId: mapping.deId,
        reason: `DE${mapping.deId} not applicable to ${messageType}`,
      });
      mappedDeIds.add(mapping.deId);
      continue;
    }

    const deValue = dataElements[mapping.deId];
    const insertions = mapping.toXml(deValue, context);
    if (insertions.length > 0) {
      allInsertions.push(...insertions);
      mappedFields.push({ deId: mapping.deId, description: mapping.description });
      if (mapping.isPartial) {
        partialFields.push({ deId: mapping.deId, description: mapping.description });
        warnings.push(
          `DE${mapping.deId} (${mapping.description}): Partial mapping — some information may be lost`,
        );
      }
    }
    mappedDeIds.add(mapping.deId);
  }

  for (const deId of activeDeIds) {
    if (mappedDeIds.has(deId)) continue;
    const reason =
      config.unmappedDeReasons[deId] ??
      `DE${deId} (${definitions[deId]?.name ?? "Unknown"}): No standard ${family} equivalent`;
    unmappedFields.push({ deId, reason });
  }

  if (config.headerBuilder) {
    allInsertions.unshift(...config.headerBuilder(context));
  }

  const bodyNode = createNode("body");
  applyInsertions(bodyNode, allInsertions);

  const xml = buildCainDocument(
    config.namespace[messageType],
    config.rootElement[messageType],
    bodyNode,
  );

  return {
    family,
    xml,
    messageType,
    messageDescription,
    mappedFields,
    unmappedFields,
    partialFields,
    warnings,
    errors,
  };
}

function detectFamily(
  rootName: string,
  namespaceUri: string,
): { family: Iso20022Family; messageType: string } | null {
  for (const family of Object.keys(FAMILY_CONFIGS) as Iso20022Family[]) {
    const config = FAMILY_CONFIGS[family];
    for (const [mt, name] of Object.entries(config.rootElement)) {
      if (name === rootName) return { family, messageType: mt };
    }
  }
  if (namespaceUri) {
    for (const family of Object.keys(FAMILY_CONFIGS) as Iso20022Family[]) {
      const config = FAMILY_CONFIGS[family];
      for (const [mt, ns] of Object.entries(config.namespace)) {
        if (ns === namespaceUri) return { family, messageType: mt };
      }
    }
  }
  return null;
}

export function iso20022ToIso8583(
  xml: string,
  definitions: Record<number, DataElementDef> = DATA_ELEMENTS,
): Iso20022ToIso8583Result {
  const errors: string[] = [];
  const warnings: string[] = [];
  const mappedFields: MappedField[] = [];
  const unmappedPaths: string[] = [];
  const dataElements: Record<number, string> = {};
  const empty = (): Iso20022ToIso8583Result => ({
    family: null,
    mti: "",
    raw: "",
    dataElements: {},
    mappedFields: [],
    unmappedPaths: [],
    warnings: [],
    errors,
  });

  let doc: Document;
  try {
    const parser = new DOMParser();
    doc = parser.parseFromString(xml, "text/xml");
    const parseError = doc.querySelector("parsererror");
    if (parseError) {
      errors.push(`XML parse error: ${parseError.textContent}`);
      return empty();
    }
  } catch (e) {
    errors.push(`Failed to parse XML: ${e instanceof Error ? e.message : String(e)}`);
    return empty();
  }

  const documentEl = doc.documentElement;
  if (!documentEl || (documentEl.localName !== "Document" && documentEl.tagName !== "Document")) {
    errors.push(`Expected root element <Document>, found <${documentEl?.localName ?? "none"}>`);
    return empty();
  }

  const rootChild = documentEl.children[0];
  if (!rootChild) {
    errors.push("No message element found inside <Document>");
    return empty();
  }

  const ns = documentEl.namespaceURI ?? documentEl.getAttribute("xmlns") ?? "";
  const detected = detectFamily(rootChild.localName, ns);
  if (!detected) {
    errors.push(`Unrecognized ISO 20022 message: root element "${rootChild.localName}"`);
    return empty();
  }

  const { family, messageType } = detected;
  const config = FAMILY_CONFIGS[family];
  const mti = config.messageToMti[messageType];
  const context: ConversionContext = {
    mti,
    family,
    messageType,
    dataElements,
    direction: "from-xml",
  };

  for (const mapping of config.fieldMappings) {
    if (!mapping.messageTypes.includes(messageType)) continue;
    const value = mapping.fromXml(rootChild, context);
    if (value !== null && value !== "") {
      dataElements[mapping.deId] = value;
      mappedFields.push({ deId: mapping.deId, description: mapping.description });
      if (mapping.isPartial) {
        warnings.push(
          `DE${mapping.deId} (${mapping.description}): Partial mapping — some information may be lost`,
        );
      }
    }
  }

  const elements: DataElementEntry[] = Object.entries(dataElements).map(([id, value]) => ({
    id: parseInt(id, 10),
    value,
  }));

  const generated = generateMessage(mti, elements, "none", definitions);
  if (generated.errors.length > 0) {
    warnings.push(...generated.errors.map((e) => `ISO 8583 generation: ${e}`));
  }

  return { family, mti, raw: generated.raw, dataElements, mappedFields, unmappedPaths, warnings, errors };
}

// Backward-compat wrappers that default to the cain family.
export function iso8583ToCain(
  mti: string,
  dataElements: Record<number, string>,
  definitions: Record<number, DataElementDef> = DATA_ELEMENTS,
): Iso8583ToCainResult {
  const result = iso8583ToIso20022(mti, dataElements, "cain", definitions);
  if (!result.messageType) {
    return { ...result, messageType: "cain.001" as CainMessageType };
  }
  return result;
}

export function cainToIso8583(
  xml: string,
  definitions: Record<number, DataElementDef> = DATA_ELEMENTS,
): CainToIso8583Result {
  return iso20022ToIso8583(xml, definitions);
}
