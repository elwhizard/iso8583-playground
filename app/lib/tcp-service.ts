import { apiPath } from "./api-path";

export interface TcpSendResult {
  raw: string;
  headerLength: number;
  responseTime: number;
}

export interface ConnectivityResult {
  ok: boolean;
  latency?: number;
  error?: string;
}

export async function checkConnectivity(
  host: string,
  port: number,
  rttMs: number = 100,
): Promise<ConnectivityResult> {
  const res = await fetch(apiPath("/api/connectivity"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ host, port, rttMs }),
  });

  const data = await res.json();
  return data as ConnectivityResult;
}

export async function sendTcpMessage(
  host: string,
  port: number,
  message: string,
  rttMs: number,
): Promise<TcpSendResult> {
  const res = await fetch(apiPath("/api/send"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ host, port, message, rttMs }),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || `Server returned ${res.status}`);
  }

  return data;
}
