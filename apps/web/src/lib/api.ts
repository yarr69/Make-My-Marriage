const API_URL = process.env.NODE_ENV === "production"
  ? "/api/v1"
  : process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
export async function api<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: "include", cache: "no-store" });
  if (response.status === 204) return undefined as T;
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error?.message ?? "Request failed.");
  return result as T;
}
export const body = (value: unknown) => JSON.stringify(value);
