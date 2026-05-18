/**
 * Robustly resolves a feature flag value coming from runtimeConfig.public.
 * Accepts string ("true"/"false") or boolean, case-insensitive.
 * Defaults to enabled (true) when the value is null/undefined.
 */
export function isEnabled(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "boolean") return value;
  return String(value).trim().toLowerCase() === "true";
}
