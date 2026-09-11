import { ref, watch, onScopeDispose } from "vue";
import type {
  SimulatorProgress,
  SimulatorResult,
  SimulatorDefinition,
  TransactionRecord,
} from "#shared/utils/simulator-types";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";
import { apiPath } from "~/lib/api-path";

export type SimulatorStatus =
  | "idle"
  | "running"
  | "draining"
  | "complete"
  | "error"
  | "stopped";

export function useSimulatorStream() {
  const status = ref<SimulatorStatus>("idle");
  const progress = ref<SimulatorProgress | null>(null);
  const result = ref<SimulatorResult | null>(null);
  const recentTransactions = ref<TransactionRecord[]>([]);
  const tpsHistory = ref<number[]>([]);
  const responseCodeCounts = ref<Record<string, number>>({});
  const errorCounts = ref<Record<string, number>>({});
  const errorMessage = ref<string | null>(null);
  const warningMessage = ref<string | null>(null);
  const debugInfo = ref<Record<string, unknown> | null>(null);

  let abortController: AbortController | null = null;
  const currentRunId = ref<string | null>(null);
  let pageHideHandler: (() => void) | null = null;
  const txBuffer: TransactionRecord[] = [];
  const responseTimes: number[] = [];
  let rafId: number | null = null;

  function flushTxBuffer() {
    if (txBuffer.length > 0) {
      const buffered = txBuffer.splice(0);
      const next = [...recentTransactions.value, ...buffered];
      recentTransactions.value = next.length > 400 ? next.slice(-400) : next;
    }
    rafId = requestAnimationFrame(flushTxBuffer);
  }

  function cancelFlush() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  watch(status, (current) => {
    if (typeof window === "undefined") return;
    if (current === "running" || current === "draining") {
      cancelFlush();
      rafId = requestAnimationFrame(flushTxBuffer);
    } else {
      cancelFlush();
      if (txBuffer.length > 0) {
        const remaining = txBuffer.splice(0);
        const next = [...recentTransactions.value, ...remaining];
        recentTransactions.value = next.length > 400 ? next.slice(-400) : next;
      }
    }
  });

  function reset() {
    status.value = "idle";
    progress.value = null;
    result.value = null;
    recentTransactions.value = [];
    tpsHistory.value = [];
    responseCodeCounts.value = {};
    errorCounts.value = {};
    errorMessage.value = null;
    warningMessage.value = null;
    debugInfo.value = null;
    txBuffer.length = 0;
    responseTimes.length = 0;
  }

  async function start(
    host: string,
    port: number,
    definition: SimulatorDefinition,
    customDefinitions?: Record<number, DataElementDef>,
  ) {
    reset();
    status.value = "running";

    const runId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    currentRunId.value = runId;
    registerPageHide(runId);

    abortController = new AbortController();
    const signal = abortController.signal;

    function handleEvent(event: string, data: unknown) {
      switch (event) {
        case "progress": {
          const p = data as SimulatorProgress;
          progress.value = p;
          responseCodeCounts.value = p.responseCodeCounts;
          errorCounts.value = p.errorCounts;
          tpsHistory.value = p.tpsHistory;
          if (p.draining) status.value = "draining";
          break;
        }
        case "transaction": {
          const tx = data as TransactionRecord;
          txBuffer.push(tx);
          responseTimes.push(tx.responseTime);
          break;
        }
        case "complete": {
          const r = data as SimulatorResult;
          result.value = r;
          tpsHistory.value = r.tpsHistory;
          responseCodeCounts.value = r.responseCodeCounts;
          errorCounts.value = r.errorCounts;
          status.value = "complete";
          break;
        }
        case "debug": {
          debugInfo.value = data as Record<string, unknown>;
          break;
        }
        case "warning": {
          warningMessage.value = (data as { message: string }).message;
          break;
        }
        case "error": {
          const e = data as { message: string; fatal: boolean };
          errorMessage.value = e.message;
          if (e.fatal) status.value = "error";
          break;
        }
      }
    }

    try {
      const response = await fetch(apiPath("/api/simulator"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId, host, port, definition, customDefinitions }),
        signal,
      });

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: `HTTP ${response.status}` }));
        errorMessage.value = errorData.error || `HTTP ${response.status}`;
        status.value = "error";
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        errorMessage.value = "No response stream";
        status.value = "error";
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        let currentEvent = "";
        for (const line of lines) {
          if (line.startsWith("event: ")) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith("data: ") && currentEvent) {
            try {
              const data = JSON.parse(line.slice(6));
              handleEvent(currentEvent, data);
            } catch {
              // skip malformed JSON
            }
            currentEvent = "";
          }
        }
      }

      if (status.value === "running" || status.value === "draining") {
        status.value = "complete";
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        status.value = "stopped";
      } else {
        errorMessage.value = err instanceof Error ? err.message : String(err);
        status.value = "error";
      }
    }
  }

  // Tell the server to abort the worker explicitly. Aborting the fetch alone is
  // not enough: the server only learns of a client disconnect via the SSE socket
  // closing, which is unreliable behind the dev proxy / reverse proxies, so the
  // worker can keep sending. This signal does not depend on disconnect detection.
  function requestServerStop(runId: string | null) {
    if (!runId) return;
    fetch(apiPath("/api/simulator/stop"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ runId }),
      keepalive: true,
    }).catch(() => {
      // best-effort; the abort + server-side fallback still apply
    });
  }

  // Closing the tab does not run Vue lifecycle hooks, so onScopeDispose can't
  // fire the stop. `pagehide` does fire during unload; sendBeacon is built to
  // deliver a request as the page is torn down (with a keepalive fetch fallback),
  // bypassing the unreliable server-side disconnect detection.
  function registerPageHide(runId: string) {
    if (typeof window === "undefined") return;
    unregisterPageHide();
    pageHideHandler = () => {
      const url = apiPath("/api/simulator/stop");
      const payload = JSON.stringify({ runId });
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([payload], { type: "application/json" }));
      } else {
        fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    };
    window.addEventListener("pagehide", pageHideHandler);
  }

  function unregisterPageHide() {
    if (pageHideHandler && typeof window !== "undefined") {
      window.removeEventListener("pagehide", pageHideHandler);
    }
    pageHideHandler = null;
  }

  function stop() {
    requestServerStop(currentRunId.value);
    currentRunId.value = null;
    unregisterPageHide();
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
    status.value = "stopped";
  }

  onScopeDispose(() => {
    cancelFlush();
    requestServerStop(currentRunId.value);
    currentRunId.value = null;
    unregisterPageHide();
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
  });

  return {
    status,
    progress,
    result,
    recentTransactions,
    tpsHistory,
    responseCodeCounts,
    responseTimes,
    errorCounts,
    errorMessage,
    warningMessage,
    debugInfo,
    currentRunId,
    start,
    stop,
    reset,
  };
}
