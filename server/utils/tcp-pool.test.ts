import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventEmitter } from "events";
import * as net from "net";

vi.mock("net", () => {
  return {
    createConnection: vi.fn(),
  };
});

// eslint-disable-next-line import/first
import { TcpConnectionPool } from "./tcp-pool";
// eslint-disable-next-line import/first
import { SOCKET_IDLE_TIMEOUT } from "./tcp-constants";

function createMockSocket() {
  const socket = new EventEmitter() as EventEmitter & {
    writable: boolean;
    destroyed: boolean;
    write: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    setTimeout: ReturnType<typeof vi.fn>;
    setKeepAlive: ReturnType<typeof vi.fn>;
  };
  socket.writable = true;
  socket.destroyed = false;
  socket.write = vi.fn();
  socket.destroy = vi.fn(() => { socket.destroyed = true; });
  socket.setTimeout = vi.fn();
  socket.setKeepAlive = vi.fn();
  return socket;
}

type MockSocket = ReturnType<typeof createMockSocket>;

let sockets: MockSocket[];

beforeEach(() => {
  sockets = [];
  vi.clearAllMocks();
  (net.createConnection as ReturnType<typeof vi.fn>).mockImplementation(
    (...args: unknown[]) => {
      const s = createMockSocket();
      sockets.push(s);
      const cb = args[2] as (() => void) | undefined;
      if (typeof cb === "function") {
        process.nextTick(cb);
      }
      return s;
    }
  );
});

describe("TcpConnectionPool", () => {
  it("creates pool with requested size", () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 3, 100);
    expect(net.createConnection).toHaveBeenCalledTimes(3);
    expect(sockets).toHaveLength(3);
    pool.destroy();
  });

  it("sets idle timeout and keepAlive on each socket", () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 2, 100);
    for (const s of sockets) {
      expect(s.setTimeout).toHaveBeenCalledWith(SOCKET_IDLE_TIMEOUT);
      expect(s.setKeepAlive).toHaveBeenCalledWith(true);
    }
    pool.destroy();
  });

  it("sendAndReceive writes payload and resolves on socket end", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];
    const payload = Buffer.from("test", "ascii");

    const promise = pool.sendAndReceive(payload);
    expect(poolSocket.write).toHaveBeenCalledWith(payload);

    poolSocket.emit("end");
    const result = await promise;
    expect(result.raw).toBe("");
    expect(typeof result.responseTime).toBe("number");
    pool.destroy();
  });

  it("resolves with accumulated data chunks on end", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    poolSocket.emit("data", Buffer.from("hello"));
    poolSocket.emit("data", Buffer.from(" world"));
    poolSocket.emit("end");

    const result = await promise;
    expect(result.raw).toBe("hello world");
    pool.destroy();
  });

  it("rejects on socket idle timeout", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    // First attempt times out → pool destroys socket and creates new one to retry
    poolSocket.emit("timeout");

    // Wait a tick for the retry socket to be created and registered
    await new Promise((r) => process.nextTick(r));

    // Retry socket also times out
    const retrySocket = sockets[sockets.length - 1];
    retrySocket.emit("timeout");

    await expect(promise).rejects.toThrow("Socket idle timeout");
    pool.destroy();
  });

  it("retries with new socket on first failure, resolves on retry success", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    // First socket errors → pool destroys it and creates a new one
    poolSocket.emit("error", new Error("ECONNRESET"));

    // Wait for retry socket to be created
    await new Promise((r) => process.nextTick(r));

    // The retry socket should be the latest one
    const retrySocket = sockets[sockets.length - 1];
    retrySocket.emit("end");

    const result = await promise;
    expect(result.raw).toBe("");
    pool.destroy();
  });

  it("throws when pool is destroyed", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    pool.destroy();
    await expect(pool.sendAndReceive(Buffer.from("test"))).rejects.toThrow("Pool is destroyed");
  });

  it("sendOnNewSocket rejects on RTT exceeded", async () => {
    vi.useFakeTimers();
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const initialSocket = sockets[0];

    // First request consumes the pool slot
    const p1 = pool.sendAndReceive(Buffer.from("first"));
    initialSocket.emit("connect");

    // Second request overflows → sendOnNewSocket
    const p2 = pool.sendAndReceive(Buffer.from("second"));

    // Advance past rttMs to trigger RTT exceeded
    vi.advanceTimersByTime(101);

    await expect(p2).rejects.toThrow("RTT exceeded: 100ms");
    vi.useRealTimers();
    pool.destroy();
  });

  it("sendOnNewSocket rejects on socket idle timeout via overflow", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const initialSocket = sockets[0];

    // First request consumes the pool slot
    const p1 = pool.sendAndReceive(Buffer.from("first"));
    initialSocket.emit("connect");

    // Second request overflows → sendOnNewSocket
    const p2 = pool.sendAndReceive(Buffer.from("second"));

    // The overflow socket is the latest one
    const overflowSocket = sockets[sockets.length - 1];
    overflowSocket.emit("connect");
    overflowSocket.emit("timeout");

    await expect(p2).rejects.toThrow("Socket idle timeout");
    pool.destroy();
  });

  it("sendOnNewSocket resolves with data via tryResolve when full message arrives", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const initialSocket = sockets[0];

    // First request consumes the pool slot
    const p1 = pool.sendAndReceive(Buffer.from("first"));
    initialSocket.emit("connect");

    // Second request overflows → sendOnNewSocket
    const p2 = pool.sendAndReceive(Buffer.from("second"));

    const overflowSocket = sockets[sockets.length - 1];
    overflowSocket.emit("connect");

    const responseBody = "hello world";
    const header = Buffer.from(String(responseBody.length).padStart(4, "0"), "ascii");
    overflowSocket.emit("data", Buffer.concat([header, Buffer.from(responseBody, "ascii")]));

    const result = await p2;
    // sendOnNewSocket resolves with the full raw response including 4-byte header
    expect(result.raw).toBe("0011hello world");
    pool.destroy();
  });

  it("sendOnNewSocket ignores invalid header and eventually hits RTT timeout", async () => {
    vi.useFakeTimers();
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const initialSocket = sockets[0];

    const p1 = pool.sendAndReceive(Buffer.from("first"));
    initialSocket.emit("connect");

    const p2 = pool.sendAndReceive(Buffer.from("second"));
    const overflowSocket = sockets[sockets.length - 1];
    overflowSocket.emit("connect");

    // Send garbage header that is NaN — tryResolve returns early (covered line 104)
    overflowSocket.emit("data", Buffer.from("xxxx", "ascii"));

    // Advance past rttMs to trigger RTT timeout
    vi.advanceTimersByTime(101);

    await expect(p2).rejects.toThrow("RTT exceeded: 100ms");
    vi.useRealTimers();
    pool.destroy();
  });

  it("destroy cleans up all sockets", () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 3, 100);
    pool.destroy();
    for (const s of sockets) {
      expect(s.destroy).toHaveBeenCalled();
    }
  });

  it("falls back to new socket when pool is exhausted", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    // First call uses pooled socket
    const p1 = pool.sendAndReceive(Buffer.from("first"));

    // Second call — pool exhausted, falls back to sendOnNewSocket
    const p2 = pool.sendAndReceive(Buffer.from("second"));

    // Resolve first (pooled socket)
    poolSocket.emit("end");
    await p1;

    // The overflow socket — resolve it
    const overflowSocket = sockets[sockets.length - 1];
    overflowSocket.emit("end");
    await p2;

    expect(sockets.length).toBeGreaterThanOrEqual(2);
    pool.destroy();
  });

  it("rejects non-writable socket", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];
    poolSocket.writable = false;

    const promise = pool.sendAndReceive(Buffer.from("test"));

    // First attempt fails (not writable) → pool creates new socket and retries
    await new Promise((r) => process.nextTick(r));

    const retrySocket = sockets[sockets.length - 1];
    retrySocket.emit("end");

    const result = await promise;
    expect(result.raw).toBe("");
    pool.destroy();
  });

  it("resolves immediately when full length-framed response arrives", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    poolSocket.emit("data", Buffer.from("0005hello"));

    const result = await promise;
    expect(result.raw).toBe("0005hello");
    pool.destroy();
  });

  it("resolves when framed response arrives across multiple chunks", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    poolSocket.emit("data", Buffer.from("0011"));
    poolSocket.emit("data", Buffer.from("hello world"));

    const result = await promise;
    expect(result.raw).toBe("0011hello world");
    pool.destroy();
  });

  it("resolves when header is split across chunks", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    poolSocket.emit("data", Buffer.from("00"));
    poolSocket.emit("data", Buffer.from("05hello"));

    const result = await promise;
    expect(result.raw).toBe("0005hello");
    pool.destroy();
  });

  it("falls back to end handler when header is invalid", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    poolSocket.emit("data", Buffer.from("XXXXsome data"));
    poolSocket.emit("end");

    const result = await promise;
    expect(result.raw).toBe("XXXXsome data");
    pool.destroy();
  });

  it("overflow socket resolves via length framing without end", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    const p1 = pool.sendAndReceive(Buffer.from("first"));
    const p2 = pool.sendAndReceive(Buffer.from("second"));

    poolSocket.emit("end");
    await p1;

    const overflowSocket = sockets[sockets.length - 1];
    overflowSocket.emit("data", Buffer.from("0002OK"));

    const result = await p2;
    expect(result.raw).toBe("0002OK");
    pool.destroy();
  });

  it("rejects when RTT is exceeded", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 50);
    const poolSocket = sockets[0];

    const promise = pool.sendAndReceive(Buffer.from("test"));

    // Send partial data — not enough for length framing to resolve
    poolSocket.emit("data", Buffer.from("00"));

    // RTT timer fires after 50ms — no complete response arrived
    await expect(promise).rejects.toThrow("RTT exceeded: 50ms");
    pool.destroy();
  });

  it("rejects on socket error in sendOnNewSocket fallback", async () => {
    const pool = new TcpConnectionPool("127.0.0.1", 4634, 1, 100);
    const poolSocket = sockets[0];

    // First call uses the pooled socket
    const p1 = pool.sendAndReceive(Buffer.from("first"));

    // Second call — pool exhausted, falls back to sendOnNewSocket
    const p2 = pool.sendAndReceive(Buffer.from("second"));

    // Resolve first
    poolSocket.emit("end");
    await p1;

    // The overflow socket errors
    const overflowSocket = sockets[sockets.length - 1];
    overflowSocket.emit("error", new Error("ECONNREFUSED"));

    await expect(p2).rejects.toThrow("ECONNREFUSED");
    pool.destroy();
  });
});
