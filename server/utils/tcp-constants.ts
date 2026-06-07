export const HEADER_SIZE = 4;
export const SOCKET_IDLE_TIMEOUT = parseInt(process.env.SOCKET_IDLE_TIMEOUT_MS || "30000", 10);
export const MAX_RESPONSE_SIZE = parseInt(process.env.MAX_RESPONSE_SIZE_BYTES || "1048576", 10);
export const DEFAULT_RTT_MS = parseInt(process.env.DEFAULT_RTT_MS || "100", 10);
export const WORKER_TERMINATE_GRACE_MS = parseInt(process.env.WORKER_TERMINATE_GRACE_MS || "2000", 10);
