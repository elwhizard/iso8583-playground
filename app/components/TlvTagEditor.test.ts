import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import TlvTagEditor from "./TlvTagEditor.vue";
import type { TlvTagDef } from "#shared/utils/iso8583-definitions";

const InputText = defineComponent({
  props: ["modelValue"],
  emits: ["update:modelValue"],
  setup: (p, { emit, attrs }) => () =>
    h("input", { ...attrs, value: p.modelValue, onInput: (e: Event) => emit("update:modelValue", (e.target as HTMLInputElement).value) }),
});
const Select = defineComponent({
  props: ["modelValue"],
  emits: ["update:modelValue"],
  setup: (p, { attrs }) => () => h("select", { class: attrs.class, value: p.modelValue }),
});
const Button = defineComponent({
  props: ["label"],
  setup: (p, { attrs }) => () => h("button", { type: "button", class: attrs.class, onClick: attrs.onClick as never }, p.label),
});

function setup(tags: Record<string, TlvTagDef> = {}) {
  const w = mount(TlvTagEditor, {
    props: { tags },
    global: { components: { InputText, Select, Button } },
  });
  const fill = async (cls: string, v: string) => w.get(cls).setValue(v);
  const lastEmit = () => w.emitted("update")!.at(-1)![0];
  return { w, fill, lastEmit };
}

describe("TlvTagEditor", () => {
  it("adds tag 160 with description", async () => {
    const { w, fill, lastEmit } = setup();
    await fill(".f-tag", "160");
    await fill(".f-name", "Channel Code");
    await fill(".f-length", "3");
    await fill(".f-desc", "Sales channel code");
    await w.get(".submit-btn").trigger("click");
    expect(lastEmit()).toEqual({
      "160": { name: "Channel Code", type: "an", length: 3, description: "Sales channel code" },
    });
  });

  it("left-pads short ids and submits on Enter", async () => {
    const { w, fill, lastEmit } = setup();
    await fill(".f-tag", "17");
    await fill(".f-name", "X");
    await fill(".f-length", "5");
    await w.get(".f-tag").trigger("keydown", { key: "Enter" });
    expect(Object.keys(lastEmit() as object)).toEqual(["017"]);
  });

  it("Enter on a non-input control does not submit the draft", async () => {
    const { w, fill } = setup({ "017": { name: "Old", type: "n", length: 2 } });
    await w.get(".edit-btn").trigger("click");
    await fill(".f-name", "Changed");
    await w.get(".cancel-btn").trigger("keydown", { key: "Enter" });
    expect(w.emitted("update")).toBeUndefined();
  });

  it("edits an existing tag, allowing the id to change", async () => {
    const { w, fill, lastEmit } = setup({ "017": { name: "Old", type: "n", length: 2 } });
    await w.get(".edit-btn").trigger("click");
    expect((w.get(".f-name").element as HTMLInputElement).value).toBe("Old");
    expect(w.get(".submit-btn").text()).toBe("Save Tag");
    await fill(".f-tag", "18");
    await fill(".f-name", "New");
    await w.get(".submit-btn").trigger("click");
    expect(lastEmit()).toEqual({ "018": { name: "New", type: "n", length: 2 } });
  });

  it("saves an edit without changing the id (no self-collision)", async () => {
    const { w, fill, lastEmit } = setup({ "017": { name: "Old", type: "n", length: 2 } });
    await w.get(".edit-btn").trigger("click");
    await fill(".f-name", "Renamed");
    await w.get(".submit-btn").trigger("click");
    expect(lastEmit()).toEqual({ "017": { name: "Renamed", type: "n", length: 2 } });
  });

  it("rejects duplicates, hex-style ids and bad lengths", async () => {
    const { w, fill } = setup({ "017": { name: "A", type: "an", length: 1 } });
    await fill(".f-name", "N");
    await fill(".f-length", "4");
    await fill(".f-tag", "17");
    await w.get(".submit-btn").trigger("click");
    expect(w.get(".error").text()).toMatch(/already exists/);
    await fill(".f-tag", "AB");
    await w.get(".submit-btn").trigger("click");
    expect(w.get(".error").text()).toMatch(/1-3 digits/);
    await fill(".f-tag", "160");
    await fill(".f-length", "1000");
    await w.get(".submit-btn").trigger("click");
    expect(w.get(".error").text()).toMatch(/1 and 999/);
    expect(w.emitted("update")).toBeUndefined();
  });
});
