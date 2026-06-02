import { describe, it, expect, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useDefinitionStore } from "../definition";
import { DATA_ELEMENTS } from "#shared/utils/iso8583-definitions";

describe("useDefinitionStore", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("initializes with DATA_ELEMENTS and null customTitle", () => {
    const store = useDefinitionStore();
    expect(store.customTitle).toBeNull();
    expect(store.definitions[3]).toEqual(DATA_ELEMENTS[3]);
  });

  it("loadCustomDefinition merges and sets title", () => {
    const store = useDefinitionStore();
    store.loadCustomDefinition({
      title: "Override",
      elements: { "3": { name: "Custom PC", description: "Overridden" } },
    });
    expect(store.customTitle).toBe("Override");
    expect(store.definitions[3].name).toBe("Custom PC");
    expect(store.definitions[3].description).toBe("Overridden");
    expect(store.definitions[3].format).toBe("n");
  });

  it("clearCustomDefinition resets to defaults", () => {
    const store = useDefinitionStore();
    store.loadCustomDefinition({
      title: "Override",
      elements: { "3": { name: "Custom PC" } },
    });
    expect(store.customTitle).toBe("Override");
    expect(store.definitions[3].name).toBe("Custom PC");

    store.clearCustomDefinition();
    expect(store.customTitle).toBeNull();
    expect(store.definitions[3].name).toBe(DATA_ELEMENTS[3].name);
  });

  it("does not mutate DATA_ELEMENTS on load", () => {
    const store = useDefinitionStore();
    store.loadCustomDefinition({
      title: "Test",
      elements: { "3": { name: "Changed" } },
    });
    expect(DATA_ELEMENTS[3].name).not.toBe("Changed");
  });
});
