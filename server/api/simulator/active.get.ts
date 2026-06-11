import type { ActiveSimulationsResponse } from "#shared/utils/simulator-types";
import { listActive, getMaxConcurrent } from "../../utils/simulator-registry";

/**
 * Lists simulations currently running in this server process, plus the
 * concurrency limit. Powers the simulator page's "running simulations" panel
 * and the sidebar badge. Per-process (in-memory registry).
 */
export default defineEventHandler((): ActiveSimulationsResponse => {
  return {
    max: getMaxConcurrent(),
    active: listActive(Date.now()),
  };
});
