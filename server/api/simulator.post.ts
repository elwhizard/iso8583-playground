import { Worker } from "node:worker_threads";
import path from "node:path";
import type { SimulatorDefinition, WorkerOutMessage } from "#shared/utils/simulator-types";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";
import { buildWorkerConfig } from "#shared/utils/sse-utils";
import { checkLoadLimits } from "#shared/utils/simulator-limits";
import {
  registerWorker,
  unregisterWorker,
  updateProgress,
  abortWorker,
  activeCount,
  getMaxConcurrent,
} from "../utils/simulator-registry";

interface SimulatorRequest {
  runId: string;
  host: string;
  port: number;
  rttMs?: number;
  definition: SimulatorDefinition;
  customDefinitions?: Record<string, DataElementDef>;
}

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

  const { maxTps, maxDurationMinutes, maxPoolSize } = useRuntimeConfig(event).public;
  const limitError = checkLoadLimits(definition.loadParams, { maxTps, maxDurationMinutes });
  if (limitError) {
    setResponseStatus(event, 400);
    return { error: limitError };
  }

  const { config } = buildWorkerConfig({
    runId,
    host,
    port,
    rttMs: body.rttMs,
    maxPoolSize,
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

  const max = getMaxConcurrent();
  if (activeCount() >= max) {
    setResponseStatus(event, 503);
    return {
      error: `Concurrent simulation limit reached (${max}). Stop a running simulation and try again.`,
      active: activeCount(),
      max,
    };
  }

  let worker: Worker;
  try {
    worker = new Worker(workerPath);
    registerWorker(runId, worker, {
      runId,
      name: definition.name,
      host,
      port,
      tps: definition.loadParams.tps,
      durationMinutes: definition.loadParams.durationMinutes,
      startedAt: Date.now(),
    });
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
    if (msg.type === "progress") updateProgress(runId, msg.data);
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
