import { abortWorker } from "../../utils/simulator-registry";

interface StopRequest {
  runId: string;
}

/**
 * Explicitly stop a running simulation by runId. This is the reliable stop path:
 * it does not depend on the SSE connection's `close` event being detected, which
 * is unreliable behind the Vite dev proxy and reverse proxies.
 */
export default defineEventHandler(async (event) => {
  let body: StopRequest;
  try {
    body = await readBody<StopRequest>(event);
  } catch {
    setResponseStatus(event, 400);
    return { error: "Invalid JSON body" };
  }

  const runId = body?.runId;
  if (!runId) {
    setResponseStatus(event, 400);
    return { error: "runId is required" };
  }

  // false simply means the worker already finished/was never registered — not an error.
  const stopped = abortWorker(runId);
  return { stopped };
});
