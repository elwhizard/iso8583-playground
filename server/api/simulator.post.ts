import { Worker } from "node:worker_threads";
import path from "node:path";
import type { SimulatorDefinition, WorkerOutMessage } from "#shared/utils/simulator-types";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";
import { buildWorkerConfig } from "#shared/utils/sse-utils";

interface SimulatorRequest {
  host: string;
  port: number;
  rttMs?: number;
  definition: SimulatorDefinition;
  customDefinitions?: Record<string, DataElementDef>;
}

const TERMINATE_GRACE_MS = 2000;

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

  const { host, port, definition, customDefinitions } = body ?? ({} as SimulatorRequest);

  if (!host || !port || !definition) {
    setResponseStatus(event, 400);
    return { error: "host, port, and definition are required" };
  }

  const { config } = buildWorkerConfig({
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

  let worker: Worker;
  try {
    worker = new Worker(workerPath);
  } catch (err) {
    sendEvent("error", {
      message: `Failed to start worker: ${err instanceof Error ? err.message : String(err)}`,
      fatal: true,
    });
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
    sendEvent("error", { message: `Worker error: ${err.message}`, fatal: true });
    endResponse();
  });

  worker.on("exit", (code) => {
    if (workerExited) return;
    workerExited = true;
    if (code !== 0) {
      sendEvent("error", { message: `Worker exited with code ${code}`, fatal: true });
    }
    endResponse();
  });

  worker.postMessage({ type: "start", config });

  req.on("close", () => {
    if (workerExited) return;
    worker.postMessage({ type: "abort" });
    setTimeout(() => {
      if (!workerExited) {
        workerExited = true;
        worker.terminate();
        endResponse();
      }
    }, TERMINATE_GRACE_MS);
  });

  await new Promise<void>((resolve) => {
    res.on("close", () => resolve());
    res.on("finish", () => resolve());
  });
});
