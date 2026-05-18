import { defineStore } from "pinia";
import {
  DATA_ELEMENTS,
  mergeDefinitions,
  type CustomDefinitionFile,
  type DataElementDef,
} from "@/lib/definition-spec";

export const useDefinitionStore = defineStore("definition", {
  state: () => ({
    definitions: { ...DATA_ELEMENTS } as Record<number, DataElementDef>,
    customTitle: null as string | null,
  }),
  actions: {
    loadCustomDefinition(json: CustomDefinitionFile) {
      this.definitions = mergeDefinitions(DATA_ELEMENTS, json);
      this.customTitle = json.title;
    },
    clearCustomDefinition() {
      this.definitions = { ...DATA_ELEMENTS };
      this.customTitle = null;
    },
  },
});
