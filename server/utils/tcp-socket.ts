import * as net from "net";
import { performance } from "perf_hooks";
import { HEADER_SIZE, SOCKET_IDLE_TIMEOUT, MAX_RESPONSE_SIZE } from "./tcp-constants";

export interface SendResult {
  raw: string;
  headerLength: number;
  responseTime: number;
}

export function sendTcp(
  host: string,
  port: number,
  message: string,
  rttMs: number
): Promise<SendResult> {
  return new Promise((resolve, reject) => {
    const start = performance.now();

    const headerValue = message.length.toString().padStart(4, "0");
    const payload = Buffer.from(headerValue + message, "ascii");

    const socket = net.createConnection(port, host, () => {
      socket.write(payload);
    });

    let responseData = Buffer.alloc(0);
    let expectedLength: number | null = null;
    let resolved = false;

    socket.setTimeout(SOCKET_IDLE_TIMEOUT);

    const rttTimer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        reject(new Error(`Round trip time exceeded: ${rttMs}ms`));
      }
    }, rttMs);

    const doResolve = (raw: string) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(rttTimer);
      let headerLength = 0;
      if (raw.length >= HEADER_SIZE) {
        const parsed = parseInt(raw.substring(0, HEADER_SIZE), 10);
        if (!isNaN(parsed)) {
          headerLength = parsed;
        }
      }
      resolve({ raw, headerLength, responseTime: Math.round((performance.now() - start) * 10) / 10 });
      socket.destroy();
    };

    const tryResolve = () => {
      if (expectedLength === null && responseData.length >= HEADER_SIZE) {
        const parsed = parseInt(responseData.subarray(0, HEADER_SIZE).toString("ascii"), 10);
        if (!isNaN(parsed) && parsed > 0) expectedLength = parsed;
        else return;
      }
      if (expectedLength !== null && responseData.length >= HEADER_SIZE + expectedLength) {
        doResolve(responseData.toString("ascii"));
      }
    };

    socket.on("data", (chunk: Buffer) => {
      responseData = Buffer.concat([responseData, chunk]);
      if (responseData.length > MAX_RESPONSE_SIZE) {
        if (!resolved) {
          resolved = true;
          clearTimeout(rttTimer);
          socket.destroy();
          reject(new Error("Response exceeded maximum size"));
        }
        return;
      }
      tryResolve();
    });

    socket.on("end", () => {
      doResolve(responseData.toString("ascii"));
    });

    socket.on("timeout", () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(rttTimer);
        socket.destroy();
        reject(new Error("Socket idle timeout"));
      }
    });

    socket.on("error", (err) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(rttTimer);
        reject(err);
      }
    });
  });
}

export function checkConnectivity(host: string, port: number, rttMs: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const socket = net.createConnection(port, host, () => {
      const latency = Date.now() - start;
      socket.destroy();
      resolve(latency);
    });

    socket.setTimeout(rttMs);

    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error(`Connection timed out after ${rttMs}ms`));
    });

    socket.on("error", (err) => {
      socket.destroy();
      reject(err);
    });
  });
}
