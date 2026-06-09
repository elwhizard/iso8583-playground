export function apiPath(path: string): string {
  const base = useRuntimeConfig().app.baseURL || "/";
  const joined = base.replace(/\/+$/, "") + "/" + path.replace(/^\/+/, "");
  return joined || "/";
}
