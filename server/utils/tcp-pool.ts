import * as net from "net";
import { performance } from "perf_hooks";
import { HEADER_SIZE, SOCKET_IDLE_TIMEOUT, MAX_RESPONSE_SIZE } from "./tcp-constants";

interface PooledSocket {
  socket: net.Socket;
  busy: boolean;
  index: number;
}

export class TcpConnectionPool {
  private host: string;
  private port: number;
  private rttMs: number;
  private connections: PooledSocket[] = [];
  private freeIndices: number[] = [];
  private destroyed = false;

  constructor(host: string, port: number, size: number, rttMs: number) {
    this.host = host;
    this.port = port;
    this.rttMs = rttMs;

    for (let i = 0; i < size; i++) {
      this.connections.push({ socket: this.createSocket(), busy: false, index: i });
      this.freeIndices.push(i);
    }
  }

  private createSocket(): net.Socket {
    const socket = net.createConnection(this.port, this.host);
    socket.setTimeout(SOCKET_IDLE_TIMEOUT);
    socket.setKeepAlive(true);
    return socket;
  }

  private getAvailable(): PooledSocket | null {
    const idx = this.freeIndices.shift();
    if (idx === undefined) return null;
    return this.connections[idx];
  }

  private releaseConnection(conn: PooledSocket): void {
    conn.busy = false;
    if (!this.destroyed) {
      this.freeIndices.push(conn.index);
    }
  }

  async sendAndReceive(payload: Buffer): Promise<{ raw: string; responseTime: number }> {
    if (this.destroyed) throw new Error("Pool is destroyed");

    const conn = this.getAvailable();
    if (!conn) {
      return this.sendOnNewSocket(payload);
    }

    conn.busy = true;
    try {
      return await this.doSendReceive(conn.socket, payload, conn);
    } catch {
      conn.socket.destroy();
      conn.socket = this.createSocket();
      try {
        return await this.doSendReceive(conn.socket, payload, conn);
      } catch (retryErr) {
        this.releaseConnection(conn);
        throw retryErr;
      }
    }
  }

  private sendOnNewSocket(payload: Buffer): Promise<{ raw: string; responseTime: number }> {
    return new Promise((resolve, reject) => {
      const start = performance.now();
      const socket = net.createConnection(this.port, this.host, () => {
        socket.write(payload);
      });
      socket.setTimeout(SOCKET_IDLE_TIMEOUT);

      let responseData = Buffer.alloc(0);
      let expectedLength: number | null = null;
      let resolved = false;

      const finish = (cb: () => void) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(rttTimer);
        socket.removeAllListeners();
        cb();
        socket.destroy();
      };

      const rttTimer = setTimeout(() => {
        finish(() => reject(new Error(`RTT exceeded: ${this.rttMs}ms`)));
      }, this.rttMs);

      const tryResolve = () => {
        if (expectedLength === null && responseData.length >= HEADER_SIZE) {
          const parsed = parseInt(responseData.subarray(0, HEADER_SIZE).toString("ascii"), 10);
          if (!isNaN(parsed) && parsed > 0) expectedLength = parsed;
          else return;
        }
        if (expectedLength !== null && responseData.length >= HEADER_SIZE + expectedLength) {
          finish(() => resolve({ raw: responseData.toString("ascii"), responseTime: Math.round((performance.now() - start) * 10) / 10 }));
        }
      };

      socket.on("data", (chunk: Buffer) => {
        responseData = Buffer.concat([responseData, chunk]);
        if (responseData.length > MAX_RESPONSE_SIZE) {
          finish(() => reject(new Error("Response exceeded maximum size")));
          return;
        }
        tryResolve();
      });

      socket.once("end", () => {
        finish(() => resolve({ raw: responseData.toString("ascii"), responseTime: Math.round((performance.now() - start) * 10) / 10 }));
      });

      socket.once("timeout", () => {
        finish(() => reject(new Error("Socket idle timeout")));
      });

      socket.once("error", (err) => {
        finish(() => reject(err));
      });
    });
  }

  private doSendReceive(
    socket: net.Socket,
    payload: Buffer,
    conn: PooledSocket
  ): Promise<{ raw: string; responseTime: number }> {
    return new Promise((resolve, reject) => {
      const start = performance.now();
      let responseData = Buffer.alloc(0);
      let expectedLength: number | null = null;
      let settled = false;

      const cleanup = () => {
        socket.removeAllListeners("data");
        socket.removeAllListeners("end");
        socket.removeAllListeners("error");
        socket.removeAllListeners("timeout");
        this.releaseConnection(conn);
      };

      const rttTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error(`RTT exceeded: ${this.rttMs}ms`));
        }
      }, this.rttMs);

      const tryResolve = () => {
        if (expectedLength === null && responseData.length >= HEADER_SIZE) {
          const parsed = parseInt(responseData.subarray(0, HEADER_SIZE).toString("ascii"), 10);
          if (!isNaN(parsed) && parsed > 0) expectedLength = parsed;
          else return;
        }
        if (expectedLength !== null && responseData.length >= HEADER_SIZE + expectedLength) {
          if (settled) return;
          settled = true;
          clearTimeout(rttTimer);
          cleanup();
          resolve({ raw: responseData.toString("ascii"), responseTime: Math.round((performance.now() - start) * 10) / 10 });
        }
      };

      socket.removeAllListeners("data");
      socket.removeAllListeners("end");
      socket.removeAllListeners("timeout");
      socket.removeAllListeners("error");

      socket.on("data", (chunk: Buffer) => {
        responseData = Buffer.concat([responseData, chunk]);
        if (responseData.length > MAX_RESPONSE_SIZE) {
          if (!settled) {
            settled = true;
            clearTimeout(rttTimer);
            cleanup();
            reject(new Error("Response exceeded maximum size"));
          }
          return;
        }
        tryResolve();
      });

      socket.once("end", () => {
        if (!settled) {
          settled = true;
          clearTimeout(rttTimer);
          cleanup();
          resolve({ raw: responseData.toString("ascii"), responseTime: Math.round((performance.now() - start) * 10) / 10 });
        }
      });

      socket.once("timeout", () => {
        if (!settled) {
          settled = true;
          clearTimeout(rttTimer);
          cleanup();
          reject(new Error("Socket idle timeout"));
        }
      });

      socket.once("error", (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(rttTimer);
          cleanup();
          reject(err);
        }
      });

      if (socket.writable) {
        socket.write(payload);
      } else {
        settled = true;
        clearTimeout(rttTimer);
        cleanup();
        reject(new Error("Socket not writable"));
      }
    });
  }

  destroy(): void {
    this.destroyed = true;
    for (const conn of this.connections) {
      conn.socket.removeAllListeners();
      conn.socket.destroy();
    }
    this.connections = [];
  }
}
