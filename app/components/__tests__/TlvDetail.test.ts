import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import TlvDetail from "../TlvDetail.vue";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";

const def = {
  id: 114, name: "x", format: "ans", lengthType: "lllvar", maxLength: 999, description: "", tlv: true,
  tlvTags: {
    "059": { name: "B", type: "an", length: 20 },
    "160": { name: "Channel Code", type: "an", length: 3 },
  },
} as DataElementDef;
const raw = "160003WEB";

describe("TlvDetail editing", () => {
  it("emits re-encoded value on input, pads on blur", async () => {
    const w = mount(TlvDetail, { props: { value: raw, def, editable: true } });
    const input = w.find("input");
    await input.setValue("AB");
    expect(w.emitted("update")![0]).toEqual(["160002AB"]);
    await w.setProps({ value: "160002AB" });
    await input.trigger("blur");
    expect(w.emitted("update")![1]).toEqual(["160003AB "]);
  });

  it("removes and adds tags", async () => {
    const w = mount(TlvDetail, { props: { value: raw, def, editable: true } });
    await w.find("button.remove").trigger("click");
    expect(w.emitted("update")![0]).toEqual([""]);
    await w.find("select").setValue("059");
    expect(w.emitted("update")![1]).toEqual(["160003WEB059000"]);
    await w.setProps({ value: "160003WEB059000" });
    await w.findAll("input")[1]!.trigger("blur");
    expect(w.emitted("update")).toHaveLength(2); // blur on an empty new tag does not pad
  });

  it("hides inputs on malformed data and when not editable", () => {
    expect(mount(TlvDetail, { props: { value: "160009WEB", def, editable: true } }).find("input").exists()).toBe(false);
    expect(mount(TlvDetail, { props: { value: raw, def } }).find("input").exists()).toBe(false);
  });

  it("rejects edits that overflow the DE max length and restores the input", async () => {
    const small = { ...def, maxLength: 11 } as DataElementDef;
    const w = mount(TlvDetail, { props: { value: raw, def: small, editable: true } });
    const input = w.find("input");
    await input.setValue("ABCDEF");
    expect(w.emitted("update")).toBeUndefined();
    expect((input.element as HTMLInputElement).value).toBe("WEB");
  });

  it("does not throw when blur fires for a removed row", async () => {
    const w = mount(TlvDetail, { props: { value: raw, def, editable: true } });
    const input = w.find("input");
    await w.setProps({ value: "" });
    await input.trigger("blur");
  });
});
