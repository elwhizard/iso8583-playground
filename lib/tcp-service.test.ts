import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkConnectivity, sendTcpMessage } from "./tcp-service";

describe("checkConnectivity", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns ok result on success", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ ok: true, latency: 5 }),
    } as Response);

    const result = await checkConnectivity("127.0.0.1", 4634, 100);
    expect(result.ok).toBe(true);
    expect(result.latency).toBe(5);
    expect(mockFetch).toHaveBeenCalledWith("/api/connectivity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ host: "127.0.0.1", port: 4634, rttMs: 100 }),
    });
  });

  it("uses default rttMs of 100 when not provided", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ ok: true, latency: 3 }),
    } as Response);

    const result = await checkConnectivity("127.0.0.1", 4634);
    expect(result.ok).toBe(true);
  });

  it("returns error result on failure", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ ok: false, error: "Connection refused" }),
    } as Response);

    const result = await checkConnectivity("127.0.0.1", 4634);
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Connection refused");
  });
});

describe("sendTcpMessage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns send result on success", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ raw: "0200response", headerLength: 10, responseTime: 5.2 }),
    } as Response);

    const result = await sendTcpMessage("127.0.0.1", 4634, "0200test", 100);
    expect(result.raw).toBe("0200response");
    expect(result.headerLength).toBe(10);
    expect(result.responseTime).toBe(5.2);
  });

  it("throws on HTTP error", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ error: "Bad request" }),
    } as Response);

    await expect(sendTcpMessage("127.0.0.1", 4634, "bad", 100)).rejects.toThrow("Bad request");
  });

  it("throws with generic error when no error field", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: () => Promise.resolve({}),
    } as Response);

    await expect(sendTcpMessage("127.0.0.1", 4634, "bad", 100)).rejects.toThrow("Server returned 502");
  });
});
