import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "events";
import * as net from "net";

vi.mock("net", () => ({
  createConnection: vi.fn(),
}));

// eslint-disable-next-line import/first
import { sendTcp, checkConnectivity } from "./tcp-socket";

function createMockSocket() {
  const socket = new EventEmitter() as EventEmitter & {
    writable: boolean;
    destroyed: boolean;
    write: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    setTimeout: ReturnType<typeof vi.fn>;
  };
  socket.writable = true;
  socket.destroyed = false;
  socket.write = vi.fn();
  socket.destroy = vi.fn(() => { socket.destroyed = true; });
  socket.setTimeout = vi.fn();
  return socket;
}

type MockSocket = ReturnType<typeof createMockSocket>;

let currentSocket: MockSocket;
let connectCallback: (() => void) | undefined;

function mockCreateConnection(socket: MockSocket) {
  (net.createConnection as ReturnType<typeof vi.fn>).mockImplementation(
    (...args: unknown[]) => {
      const cb = args.length >= 3 ? (args[2] as (() => void) | undefined) : undefined;
      connectCallback = cb;
      return socket;
    }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  currentSocket = createMockSocket();
  connectCallback = undefined;
  mockCreateConnection(currentSocket);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("sendTcp", () => {
  function simulateResponse(raw: string) {
    // Simulate response arriving: header (first 4 bytes) + body may come in chunks
    const header = Buffer.from(raw.substring(0, 4), "ascii");
    const body = Buffer.from(raw.substring(4), "ascii");
    // Fire the connect callback first
    if (connectCallback) connectCallback();
    // Send full message in one chunk
    currentSocket.emit("data", Buffer.concat([header, body]));
  }

  function simulateFragmentedResponse(raw: string) {
    if (connectCallback) connectCallback();
    const header = Buffer.from(raw.substring(0, 4), "ascii");
    const body = Buffer.from(raw.substring(4), "ascii");
    currentSocket.emit("data", header);
    currentSocket.emit("data", body);
  }

  it("resolves with raw response, headerLength, and responseTime on complete message", async () => {
    const response = "00120110000000000200000000"; // header "0012" = 18 bytes body
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    simulateResponse(response);
    const result = await promise;
    expect(result.raw).toBe(response);
    expect(result.headerLength).toBe(12);
    expect(typeof result.responseTime).toBe("number");
    expect(result.responseTime).toBeGreaterThanOrEqual(0);
  });

  it("reassembles fragmented TCP chunks", async () => {
    const response = "0008011000000000";
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    simulateFragmentedResponse(response);
    const result = await promise;
    expect(result.raw).toBe(response);
    expect(result.headerLength).toBe(8);
  });

  it("handles header and body in single data event", async () => {
    const response = "000601100000";
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    if (connectCallback) connectCallback();
    const full = Buffer.from(response, "ascii");
    currentSocket.emit("data", full);
    const result = await promise;
    expect(result.raw).toBe(response);
  });

  it("rejects on RTT timeout", async () => {
    vi.useFakeTimers();
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 100);
    if (connectCallback) connectCallback();
    vi.advanceTimersByTime(100);
    await expect(promise).rejects.toThrow("Round trip time exceeded: 100ms");
  });

  it("rejects on socket idle timeout", async () => {
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    if (connectCallback) connectCallback();
    currentSocket.emit("timeout");
    await expect(promise).rejects.toThrow("Socket idle timeout");
  });

  it("rejects on socket error", async () => {
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    if (connectCallback) connectCallback();
    currentSocket.emit("error", new Error("ECONNREFUSED"));
    await expect(promise).rejects.toThrow("ECONNREFUSED");
  });

  it("resolves on socket end with available data (forced resolve)", async () => {
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    if (connectCallback) connectCallback();
    // Send partial data then end
    const partial = Buffer.from("0004DATA", "ascii");
    currentSocket.emit("data", partial);
    currentSocket.emit("end");
    const result = await promise;
    expect(result.raw).toBe("0004DATA");
    expect(result.headerLength).toBe(4);
  });

  it("parses header length correctly when response arrives on end", async () => {
    const response = "000601100000";
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    if (connectCallback) connectCallback();
    currentSocket.emit("data", Buffer.from(response, "ascii"));
    currentSocket.emit("end");
    const result = await promise;
    expect(result.headerLength).toBe(6);
  });

  it("ignores invalid header and does not resolve prematurely", async () => {
    vi.useFakeTimers();
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 100);
    if (connectCallback) connectCallback();
    // Send garbage first (NaN header) — tryResolve returns early (covered line 62)
    currentSocket.emit("data", Buffer.from("xxxx", "ascii"));
    // Advance past RTT timeout
    vi.advanceTimersByTime(100);
    await expect(promise).rejects.toThrow("Round trip time exceeded");
  });

  it("only resolves once even with multiple data events after completion", async () => {
    const response = "000401100000";
    const promise = sendTcp("127.0.0.1", 4634, "testmsg", 5000);
    simulateResponse(response);
    const result = await promise;
    expect(result.raw).toBe(response);
    // Additional data after resolve shouldn't throw
    currentSocket.emit("data", Buffer.from("extradata", "ascii"));
    // No assertion needed — test passes if no unhandled rejection
  });
});

describe("checkConnectivity", () => {
  it("resolves with latency on successful connection", async () => {
    const promise = checkConnectivity("127.0.0.1", 4634, 5000);
    if (connectCallback) connectCallback();
    const latency = await promise;
    expect(typeof latency).toBe("number");
    expect(latency).toBeGreaterThanOrEqual(0);
  });

  it("rejects on timeout", async () => {
    const promise = checkConnectivity("127.0.0.1", 4634, 100);
    // Don't call connectCallback — timeout fires
    currentSocket.emit("timeout");
    await expect(promise).rejects.toThrow("Connection timed out after 100ms");
  });

  it("rejects on socket error", async () => {
    const promise = checkConnectivity("127.0.0.1", 4634, 5000);
    currentSocket.emit("error", new Error("ECONNREFUSED"));
    await expect(promise).rejects.toThrow("ECONNREFUSED");
  });
});
