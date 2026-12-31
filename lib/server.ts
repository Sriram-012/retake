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
  if (
    process.env.FAL_KEY.trim().length < 10 ||
    /[\x00-\x20\x7f]/.test(process.env.FAL_KEY.trim())
  )
    return fail(
      "FAL_KEY looks incomplete. Check the full AGENT key in .env.local and restart Retake.",
      401,
    );
  while (attempts.length && attempts[0] < Date.now() - 60000) attempts.shift();
  if (attempts.length >= 90)
    return fail("Too many requests. Wait a minute, then resume.", 429);
  attempts.push(Date.now());
}
export const client = () =>
  createFalClient({ credentials: process.env.FAL_KEY });
export function failure(e: unknown) {
  let status: number | undefined;
  let details = "";
  let current = e;
  for (let i = 0; i < 4 && current instanceof Object; i++) {
    const err = current as {
      status?: number;
      code?: string;
      message?: string;
      cause?: unknown;
    };
    if (err.status && err.status >= 400 && err.status < 600)
      status ??= err.status;
    details += " " + (err.code ?? "") + " " + (err.message ?? "");
    current = err.cause;
  }
  // Never return upstream messages, which can include request details.
  if (
    status === 402 ||
    /insufficient (balance|credits)|exhausted balance/i.test(details)
  )
    return fail("Insufficient fal credits. Check your balance.", 402);
  if (
    status === 401 ||
    status === 403 ||
    /invalid (api )?key|unauthorized/i.test(details)
  )
    return fail(
      "Check the full fal key and AGENT permissions, then restart Retake.",
      status === 403 ? 403 : 401,
    );
  const messages: Record<number, string> = {
    400: "fal rejected this request. Check the prompt and reference.",
    404: "This item is unavailable or expired.",
    409: "The response changed. Check its current state.",
    422: "fal rejected this request. Check the prompt and reference.",
    429: "Rate limited. Wait a minute before resuming.",
  };
  if (status && messages[status]) return fail(messages[status], status);
  if (
    /ETIMEDOUT|timeout|aborted/i.test(details) ||
    status === 504 ||
    status === 408
  )
    return fail(
      "fal did not respond in time. Check activity before resuming this request.",
      504,
    );
  if (/ENOTFOUND|EAI_AGAIN|ECONN|CERT_|fetch failed/i.test(details))
    return fail(
      "The server lost contact with fal. Check the network and fal activity before resuming.",
      502,
    );
  return fail(
    "fal did not confirm this request. Check fal activity before resuming. Avoid sending a new prompt.",
    status ?? 502,
  );
}
