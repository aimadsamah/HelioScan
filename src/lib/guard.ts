import { NextResponse } from "next/server";
import { AppError } from "./gemini";

const hits = new Map<string, number[]>();
const WINDOW = 10 * 60_000, LIMIT = 30;

export const accessRequired = () => Boolean(process.env.ACCESS_CODE);

/** Optional shared access code + in-memory per-IP throttle (best-effort on serverless: resets per instance). */
export function guard(req: Request) {
  const code = process.env.ACCESS_CODE;
  if (code && req.headers.get("x-access-code") !== code) throw new AppError(401, "access_denied", "A valid access code is required.");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) throw new AppError(429, "throttled", "Too many requests. Try again in a few minutes.");
  recent.push(now); hits.set(ip, recent);
}

export function fail(e: unknown) {
  const err = e instanceof AppError ? e : new AppError(500, "internal", "Unexpected server error.");
  return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
}
