import { Worker } from "node:worker_threads";
import path from "node:path";
import type { SimulatorDefinition, WorkerOutMessage } from "#shared/utils/simulator-types";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";
import { buildWorkerConfig } from "#shared/utils/sse-utils";
import { registerWorker, unregisterWorker, abortWorker } from "../utils/simulator-registry";

interface SimulatorRequest {
  runId: string;
  host: string;
  port: number;
  rttMs?: number;
  definition: SimulatorDefinition;
  customDefinitions?: Record<string, DataElementDef>;
}

const MAX_CONCURRENT_WORKERS = parseInt(process.env.MAX_CONCURRENT_WORKERS || "20", 10);
let activeWorkers = 0;

function resolveWorkerPath(): string {
  return path.resolve(process.cwd(), "server/workers/dist/simulator-worker.mjs");
}

export default defineEventHandler(async (event) => {
  let body: SimulatorRequest;
  try {
    body = await readBody<SimulatorRequest>(event);
  } catch {
    setResponseStatus(event, 400);
    return { error: "Invalid JSON body" };
  }

  const { runId, host, port, definition, customDefinitions } = body ?? ({} as SimulatorRequest);

  if (!runId || !host || !port || !definition) {
    setResponseStatus(event, 400);
    return { error: "runId, host, port, and definition are required" };
  }

  const { config } = buildWorkerConfig({
    runId,
    host,
    port,
    rttMs: body.rttMs,
    definition,
    customDefinitions,
  });

  const workerPath = resolveWorkerPath();
  const res = event.node.res;
  const req = event.node.req;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let workerExited = false;
  let closed = false;

  function sendEvent(name: string, data: unknown) {
    if (workerExited || closed) return;
    try {
      res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // socket closed
    }
  }

  function endResponse() {
    if (closed) return;
    closed = true;
    try {
      res.end();
    } catch {
      // already ended
    }
  }

  if (activeWorkers >= MAX_CONCURRENT_WORKERS) {
    setResponseStatus(event, 503);
    return { error: "Too many concurrent simulations. Try again later." };
  }

  let worker: Worker;
  try {
    worker = new Worker(workerPath);
    activeWorkers++;
    registerWorker(runId, worker);
  } catch (err) {
    const detail =
      process.env.NODE_ENV === "prod"
        ? "Internal error"
        : `Failed to start worker: ${err instanceof Error ? err.message : String(err)}`;
    sendEvent("error", { message: detail, fatal: true });
    endResponse();
    return;
  }

  worker.on("message", (msg: WorkerOutMessage) => {
    sendEvent(msg.type, msg.data);
    if (msg.type === "complete" || (msg.type === "error" && msg.data.fatal)) {
      workerExited = true;
      worker.terminate();
      endResponse();
    }
  });

  worker.on("error", (err: Error) => {
    if (workerExited) return;
    workerExited = true;
    const workerMsg =
      process.env.NODE_ENV === "prod"
        ? "Simulation failed"
        : `Worker error: ${err.message}`;
    sendEvent("error", { message: workerMsg, fatal: true });
    endResponse();
  });

  worker.on("exit", (code) => {
    activeWorkers--;
    unregisterWorker(runId);
    if (workerExited) return;
    workerExited = true;
    if (code !== 0) {
      sendEvent("error", { message: `Worker exited with code ${code}`, fatal: true });
    }
    endResponse();
  });

  worker.postMessage({ type: "start", config });

  // Best-effort fallback: if the SSE socket close is detected (e.g. tab closed
  // without an explicit stop), abort via the registry. The reliable stop path is
  // POST /api/simulator/stop, which does not depend on this event firing.
  req.on("close", () => {
    if (workerExited) return;
    abortWorker(runId);
  });

  await new Promise<void>((resolve) => {
    res.on("close", () => resolve());
    res.on("finish", () => resolve());
  });
});
