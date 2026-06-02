import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { validateSimulatorDefinition, saveSimulatorFile, loadSimulatorFile } from "./simulator-file";

function makeValidDefinition() {
  return {
    version: 1 as const,
    name: "Test Simulation",
    createdAt: "2026-01-01T00:00:00.000Z",
    request: {
      mti: "0100",
      elements: [{ id: 3, value: "000000" }],
      messageLengthType: "none" as const,
    },
    responseFlow: {
      enabled: false,
      responseMti: "0110",
      followUp: { mti: "0200", addOrChangeElements: [], autoGenFields: [] },
    },
    autoGenFields: [],
    loadParams: { tps: 10, durationMinutes: 1 },
  };
}

describe("validateSimulatorDefinition", () => {
  it("accepts a valid definition", () => {
    const result = validateSimulatorDefinition(makeValidDefinition());
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.parsed.name).toBe("Test Simulation");
    }
  });

  it("rejects null input", () => {
    const result = validateSimulatorDefinition(null);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("valid JSON object");
  });

  it("rejects non-object input", () => {
    const result = validateSimulatorDefinition("not an object");
    expect(result.valid).toBe(false);
  });

  it("rejects wrong version", () => {
    const def = makeValidDefinition();
    def.version = 2 as never;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("version");
  });

  it("rejects missing version", () => {
    const def = makeValidDefinition();
    delete (def as Record<string, unknown>).version;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("version");
  });

  it("rejects missing name", () => {
    const def = makeValidDefinition();
    (def as Record<string, unknown>).name = "";
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("name");
  });

  it("rejects missing request", () => {
    const def = makeValidDefinition();
    delete (def as Record<string, unknown>).request;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("request");
  });

  it("rejects invalid MTI format", () => {
    const def = makeValidDefinition();
    def.request.mti = "ABCD";
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("MTI");
  });

  it("rejects MTI with wrong length", () => {
    const def = makeValidDefinition();
    def.request.mti = "010";
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("MTI");
  });

  it("rejects missing elements array", () => {
    const def = makeValidDefinition();
    delete (def.request as Record<string, unknown>).elements;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("elements");
  });

  it("rejects missing loadParams", () => {
    const def = makeValidDefinition();
    delete (def as Record<string, unknown>).loadParams;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("load parameters");
  });

  it("rejects TPS < 1", () => {
    const def = makeValidDefinition();
    def.loadParams.tps = 0;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("TPS");
  });

  it("rejects duration < 1", () => {
    const def = makeValidDefinition();
    def.loadParams.durationMinutes = 0;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("Duration");
  });

  it("rejects missing autoGenFields", () => {
    const def = makeValidDefinition();
    delete (def as Record<string, unknown>).autoGenFields;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("autoGenFields");
  });

  it("accepts missing loadProfile (defaults to fixed)", () => {
    const def = makeValidDefinition();
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(true);
  });

  it("accepts explicit fixed loadProfile", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).loadProfile = "fixed";
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(true);
  });

  it("accepts valid rampup loadProfile", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).loadProfile = "rampup";
    (def.loadParams as Record<string, unknown>).rampUpMinutes = 2;
    def.loadParams.durationMinutes = 5;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(true);
  });

  it("rejects invalid loadProfile value", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).loadProfile = "invalid";
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("loadProfile");
  });

  it("rejects rampup without rampUpMinutes", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).loadProfile = "rampup";
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("rampUpMinutes");
  });

  it("rejects non-positive rampUpMinutes", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).loadProfile = "rampup";
    (def.loadParams as Record<string, unknown>).rampUpMinutes = 0;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("rampUpMinutes");
  });

  it("accepts valid rttMs", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).rttMs = 200;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(true);
  });

  it("accepts definition without rttMs (backward compat)", () => {
    const def = makeValidDefinition();
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(true);
  });

  it("rejects non-positive rttMs", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).rttMs = 0;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("rttMs");
  });

  it("rejects non-numeric rttMs", () => {
    const def = makeValidDefinition();
    (def.loadParams as Record<string, unknown>).rttMs = "abc";
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("rttMs");
  });

  it("rejects rampUpMinutes >= durationMinutes", () => {
    const def = makeValidDefinition();
    def.loadParams.durationMinutes = 3;
    (def.loadParams as Record<string, unknown>).loadProfile = "rampup";
    (def.loadParams as Record<string, unknown>).rampUpMinutes = 3;
    const result = validateSimulatorDefinition(def);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("less than");
  });
});

describe("saveSimulatorFile", () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let createElement: ReturnType<typeof vi.fn>;
  let clickSpy: ReturnType<typeof vi.fn>;
  let appendChild: ReturnType<typeof vi.fn>;
  let removeChild: ReturnType<typeof vi.fn>;
  let anchor: HTMLAnchorElement;

  beforeEach(() => {
    createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>().mockReturnValue("blob:test-url");
    revokeObjectURL = vi.fn<(url: string) => void>();
    clickSpy = vi.fn();
    appendChild = vi.fn();
    removeChild = vi.fn();
    anchor = { href: "", download: "", click: clickSpy } as unknown as HTMLAnchorElement;
    createElement = vi.fn().mockReturnValue(anchor);

    globalThis.URL.createObjectURL = createObjectURL as typeof URL.createObjectURL;
    globalThis.URL.revokeObjectURL = revokeObjectURL as typeof URL.revokeObjectURL;
    vi.stubGlobal("Blob", vi.fn());
    vi.stubGlobal("document", {
      createElement,
      body: { appendChild, removeChild },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("triggers a file download for the given definition", () => {
    const def = makeValidDefinition();
    saveSimulatorFile(def);

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(createElement).toHaveBeenCalledWith("a");
    expect(clickSpy).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:test-url");
  });

  it("uses definition name as filename", () => {
    const def = makeValidDefinition();
    saveSimulatorFile(def);

    expect(anchor.download).toContain("Test_Simulation");
    expect(anchor.download).toContain("_simulator.json");
  });

  it("sanitizes special characters in filename", () => {
    const def = makeValidDefinition();
    def.name = "Test/Sim:<>ulation";
    saveSimulatorFile(def);

    expect(anchor.download).toBe("Test_Sim___ulation_simulator.json");
  });

  it("appends and removes the anchor from the document body", () => {
    const def = makeValidDefinition();
    saveSimulatorFile(def);

    expect(appendChild).toHaveBeenCalledWith(anchor);
    expect(removeChild).toHaveBeenCalledWith(anchor);
  });

  it("creates a Blob with JSON content", () => {
    const def = makeValidDefinition();
    saveSimulatorFile(def);

    expect(Blob).toHaveBeenCalledWith(
      [JSON.stringify(def, null, 2)],
      { type: "application/json" }
    );
  });
});

describe("loadSimulatorFile", () => {
  it("parses a valid JSON file into a definition", async () => {
    const def = makeValidDefinition();
    const file = {
      text: vi.fn().mockResolvedValue(JSON.stringify(def)),
    } as unknown as File;

    const result = await loadSimulatorFile(file);
    expect(result.name).toBe("Test Simulation");
    expect(result.version).toBe(1);
  });

  it("throws when file is not valid JSON", async () => {
    const file = {
      text: vi.fn().mockResolvedValue("not json"),
    } as unknown as File;

    await expect(loadSimulatorFile(file)).rejects.toThrow("File is not valid JSON");
  });

  it("throws when file contains invalid definition", async () => {
    const file = {
      text: vi.fn().mockResolvedValue(JSON.stringify({})),
    } as unknown as File;

    await expect(loadSimulatorFile(file)).rejects.toThrow("Unsupported simulator definition version");
  });
});
