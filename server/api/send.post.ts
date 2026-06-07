import { sendTcp } from "../utils/tcp-socket";
import { DEFAULT_RTT_MS } from "../utils/tcp-constants";

interface SendRequest {
  host: string;
  port: number;
  message: string;
  rttMs?: number;
}

export default defineEventHandler(async (event) => {
  let body: SendRequest;
  try {
    body = await readBody<SendRequest>(event);
  } catch {
    setResponseStatus(event, 400);
    return { error: "Invalid JSON body" };
  }

  const { host, port, message, rttMs = DEFAULT_RTT_MS } = body ?? ({} as SendRequest);

  if (!host || !port || !message) {
    setResponseStatus(event, 400);
    return { error: "host, port, and message are required" };
  }

  if (port < 1 || port > 65535) {
    setResponseStatus(event, 400);
    return { error: "port must be between 1 and 65535" };
  }

  try {
    const result = await sendTcp(host, port, message, rttMs);
    return result;
  } catch (err: unknown) {
    const msg =
      process.env.NODE_ENV === "prod"
        ? "Connection failed"
        : err instanceof Error
          ? err.message
          : String(err);
    setResponseStatus(event, 502);
    return { error: msg };
  }
});
