import { createFalClient } from "@fal-ai/client";
const attempts: number[] = [];
export const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export function guard(req: Request, upload = false) {
  const origin = req.headers.get("origin") || "";
  const host = req.headers.get("host");
  const local =
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) &&
    origin === "http://" + host &&
    !process.env.VERCEL &&
    !process.env.RETAKE_ORIGIN;
  const secret = process.env.RETAKE_PROXY_SECRET;
  const privateHost =
    secret &&
    secret.length >= 32 &&
    origin === process.env.RETAKE_ORIGIN &&
    origin.startsWith("https://") &&
    req.headers.get("x-retake-proxy") === secret;
  if (!(local || privateHost) || req.headers.get("x-retake") !== "1")
    return fail("Open Retake locally or through your protected host.", 403);
  const size = Number(req.headers.get("content-length") || -1);
  if (size < 1 || size > (upload ? 4200000 : 32000))
    return fail("Invalid size. Upload files under 4 MB.", 413);
  if (!process.env.FAL_KEY?.trim())
    return fail(
      "Generation is off. Add FAL_KEY to .env.local on the server and restart Retake.",
      503,
    );
  while (attempts.length && attempts[0] < Date.now() - 60000) attempts.shift();
  if (attempts.length >= 90)
    return fail("Too many requests. Wait a minute, then resume.", 429);
  attempts.push(Date.now());
}
export const client = () =>
  createFalClient({ credentials: process.env.FAL_KEY });
export function failure(e: unknown) {
  const s = (e as { status?: number })?.status;
  return fail(
    s === 402 ||
      /insufficient (balance|credits)/i.test(
        e instanceof Error ? e.message : "",
      )
      ? "Insufficient fal credits. Check your balance."
      : s === 403 || s === 401
        ? "Check your fal key and permissions. If using a ratio, try Auto."
        : s === 404
          ? "This item is unavailable or expired."
          : s === 429
            ? "Rate limited. Wait a minute before resuming."
            : s === 409
              ? "The response changed. Check its current state."
              : s === 400 || s === 422
                ? "fal rejected this request. Check the prompt and reference."
                : "Connection interrupted. Resume to check this request safely.",
    s && s >= 400 && s < 600 ? s : 502,
  );
}
