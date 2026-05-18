import { checkConnectivity } from "../utils/tcp-socket";

interface ConnectivityRequest {
  host: string;
  port: number;
  rttMs?: number;
}

export default defineEventHandler(async (event) => {
  let body: ConnectivityRequest;
  try {
    body = await readBody<ConnectivityRequest>(event);
  } catch {
    setResponseStatus(event, 400);
    return { error: "Invalid JSON body" };
  }

  const { host, port, rttMs = 100 } = body ?? ({} as ConnectivityRequest);

  if (!host || !port) {
    setResponseStatus(event, 400);
    return { error: "host and port are required" };
  }

  try {
    const latency = await checkConnectivity(host, port, rttMs);
    return { ok: true, latency };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
});
