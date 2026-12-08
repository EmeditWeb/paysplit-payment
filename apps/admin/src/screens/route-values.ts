import type { Status } from "./admin";
export type Query = Record<string, string | string[] | undefined>;
export function pick<const T extends readonly string[]>(
  query: Query,
  key: string,
  options: T,
  fallback: T[number],
): T[number] {
  const value = query[key];
  return typeof value === "string" && options.includes(value) ? value : fallback;
}
export function status(query: Query): Status {
  return pick(query, "state", ["default", "loading", "empty", "error", "success"], "default");
}
