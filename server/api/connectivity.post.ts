import { checkConnectivity } from "../utils/tcp-socket";
import { DEFAULT_RTT_MS } from "../utils/tcp-constants";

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

  const { host, port, rttMs = DEFAULT_RTT_MS } = body ?? ({} as ConnectivityRequest);

  if (!host || !port) {
    setResponseStatus(event, 400);
    return { error: "host and port are required" };
  }

  if (port < 1 || port > 65535) {
    setResponseStatus(event, 400);
    return { error: "port must be between 1 and 65535" };
  }

  try {
    const latency = await checkConnectivity(host, port, rttMs);
    return { ok: true, latency };
  } catch (err: unknown) {
    const msg =
      process.env.NODE_ENV === "prod"
        ? "Connection failed"
        : err instanceof Error
          ? err.message
          : String(err);
    return { ok: false, error: msg };
  }
});
