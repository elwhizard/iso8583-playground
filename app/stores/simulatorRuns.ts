import { defineStore } from "pinia";
import { apiPath } from "~/lib/api-path";
import type {
  ActiveSimulation,
  ActiveSimulationsResponse,
} from "#shared/utils/simulator-types";

// Module-level so they are not reactive and are shared across all consumers
// (sidebar badge + run-tab panel poll a single loop).
let pollTimer: ReturnType<typeof setInterval> | null = null;
let consumers = 0;
let visibilityBound = false;

const POLL_MS = 3000;

export const useSimulatorRunsStore = defineStore("simulatorRuns", {
  state: () => ({
    runs: [] as ActiveSimulation[],
    max: 0,
    loaded: false,
  }),
  getters: {
    count: (s) => s.runs.length,
    atCapacity: (s) => s.max > 0 && s.runs.length >= s.max,
  },
  actions: {
    async refresh() {
      try {
        const res = await fetch(apiPath("/api/simulator/active"));
        if (!res.ok) return;
        const data = (await res.json()) as ActiveSimulationsResponse;
        this.runs = data.active;
        this.max = data.max;
        this.loaded = true;
      } catch {
        // ignore transient errors; next poll retries
      }
    },

    async forceStop(runId: string) {
      try {
        await fetch(apiPath("/api/simulator/stop"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ runId }),
        });
      } catch {
        // best-effort
      }
      await this.refresh();
    },

    startPolling() {
      consumers++;
      if (typeof window === "undefined") return;
      if (!visibilityBound) {
        document.addEventListener("visibilitychange", this.onVisibility);
        visibilityBound = true;
      }
      this.ensureTimer();
      this.refresh();
    },

    stopPolling() {
      consumers = Math.max(0, consumers - 1);
      if (consumers === 0) this.clearTimer();
    },

    ensureTimer() {
      if (typeof window === "undefined" || pollTimer || consumers === 0) return;
      if (document.hidden) return;
      pollTimer = setInterval(() => this.refresh(), POLL_MS);
    },

    clearTimer() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    },

    onVisibility() {
      if (document.hidden) {
        this.clearTimer();
      } else {
        this.ensureTimer();
        this.refresh();
      }
    },
  },
});
