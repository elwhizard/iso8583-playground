import { defineStore } from "pinia";
import { parseMessage } from "~~/shared/utils/iso8583";
import type {
  Iso8583ToIso20022Result,
  Iso20022ToIso8583Result,
} from "~~/shared/utils/iso20022/converter";
import type { Iso20022Family } from "~~/shared/utils/iso20022/families";

export type ConversionDirection = "iso8583-to-cain" | "cain-to-iso8583";

export const useConverterStore = defineStore("converter", {
  state: () => ({
    direction: "iso8583-to-cain" as ConversionDirection,
    targetFamily: "cain" as Iso20022Family,
    isoRawInput: "",
    isoMti: "0100",
    isoDataElements: {} as Record<number, string>,
    cainXmlInput: "",
    lastResult: null as Iso8583ToIso20022Result | Iso20022ToIso8583Result | null,
  }),
  actions: {
    setDirection(dir: ConversionDirection) {
      this.direction = dir;
      this.lastResult = null;
    },
    setTargetFamily(family: Iso20022Family) {
      this.targetFamily = family;
      this.lastResult = null;
    },
    loadIsoRaw(raw: string) {
      this.isoRawInput = raw;
      const parsed = parseMessage(raw);
      this.isoMti = parsed.mti;
      this.isoDataElements = { ...parsed.dataElements };
    },
    loadFromParsedMessage(mti: string, elements: Record<number, string>) {
      this.isoMti = mti;
      this.isoDataElements = { ...elements };
      this.isoRawInput = "";
      this.direction = "iso8583-to-cain";
      this.lastResult = null;
    },
    reset() {
      this.isoRawInput = "";
      this.isoMti = "0100";
      this.isoDataElements = {};
      this.cainXmlInput = "";
      this.lastResult = null;
    },
  },
});
