import { failure, guard } from "../lib/server";
import { test, expect } from "@playwright/test";
import { POST } from "../app/api/agent/route";
import { POST as upload } from "../app/api/upload/route";
import { trusted } from "../lib/contracts";
const host = "127.0.0.1:3100",
  origin = "http://" + host;
function request(body: object) {
  const data = JSON.stringify(body);
  return new Request(origin + "/api/agent", {
    method: "POST",
    headers: {
      origin,
      host,
      "content-length": String(Buffer.byteLength(data)),
      "x-retake": "1",
    },
    body: data,
  });
}
test("protected routes reject cross-origin and invalid inputs", async () => {
  const bad = request({});
  bad.headers.set("origin", "https://other.test");
  expect((await POST(bad)).status).toBe(403);
  expect(trusted("https://fal.media.invalid/a")).toBeFalsy();
  expect(trusted("https://test.fal.media/a")).toBeTruthy();
  expect(trusted("https://fal.media@localhost/x")).toBeFalsy();
  expect(trusted("http://fal.media/x")).toBeFalsy();
});
test("official SDK through Next handlers with simulated HTTP responses", async () => {
  const real = global.fetch,
    previous = process.env.FAL_KEY;
  const calls: Request[] = [];
  process.env.FAL_KEY = "dummy-for-offline-test";
  global.fetch = async (url, init) => {
    calls.push(new Request(url, init));
    return Response.json({
      id: "resp_1",
      status: "completed",
      error: null,
      usage: null,
      output: [
        {
          type: "message",
          id: "msg_1",
          role: "assistant",
          status: "completed",
          content: [
            { type: "output_text", text: "Here it is.", annotations: [] },
          ],
        },
        {
          type: "fal.artifact",
          kind: "media",
          media_type: "image",
          revision: 1,
          id: "art_1",
          files: [
            {
              url: "https://fal.media/a.webp",
              role: "original",
              mime_type: "image/webp",
            },
          ],
        },
      ],
      fal: {
        conversation_id: "conv_1",
        phase: "finished",
        sequence_number: 1,
        pending_input_ids: [],
        final_artifact_ids: [],
      },
    });
  };
  try {
    const key = crypto.randomUUID();
    const create = {
      op: "create",
      mode: "Image",
      prompt: "Make it warmer",
      ratio: "3:4",
      conversation: "conv_1",
      ref: { artifact: "art_0" },
      key,
    };
    const res = await POST(request(create));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      text: "Here it is.",
      assets: [{ artifact: "art_1" }],
    });
    expect(calls[0].headers.get("Idempotency-Key")).toBe(key);
    const payload = await calls[0].json();
    expect(payload.input[0].content[1]).toEqual({
      type: "fal.input_artifact",
      artifact_id: "art_0",
    });
    expect(
      payload.fal.generation_settings_overrides.preferences.aspect_ratio,
    ).toBe("3:4");
    expect(payload.conversation).toBe("conv_1");
    expect((await POST(request({ op: "read", id: "resp_1" }))).status).toBe(
      200,
    );
    expect(calls[1].method).toBe("GET");
    expect(
      (
        await POST(
          request({
            op: "answer",
            id: "resp_1",
            key: crypto.randomUUID(),
            input_request_id: "ask_1",
            answer: { kind: "approval", decision: "approve" },
          }),
        )
      ).status,
    ).toBe(200);
    expect((await calls[2].json()).answer.decision).toBe("approve");
    expect(
      (
        await POST(
          request({
            ...create,
            ref: { url: "https://localhost/a", mime: "image/png" },
          }),
        )
      ).status,
    ).toBe(400);
    const form = new FormData();
    form.append(
      "file",
      new File(["not an image but named like one"], "bad.png", {
        type: "image/png",
      }),
    );
    const req = new Request(origin, {
      method: "POST",
      body: form,
      headers: { host, origin, "content-length": "300", "x-retake": "1" },
    });
    expect((await upload(req)).status).toBe(400);
    expect(calls.length).toBe(3);
  } finally {
    global.fetch = real;
    if (previous === undefined) delete process.env.FAL_KEY;
    else process.env.FAL_KEY = previous;
  }
});

test("storage client uploads validated bytes with a neutral name, simulated network", async () => {
  const real = global.fetch,
    previous = process.env.FAL_KEY;
  process.env.FAL_KEY = "dummy-for-offline-test";
  const captured: Request[] = [];
  global.fetch = async (url, init) => {
    const req = new Request(url, init);
    captured.push(req);
    return req.method === "PUT"
      ? new Response(null, { status: 200 })
      : Response.json({
          upload_url: "https://example.invalid/upload",
          file_url: "https://fal.media/reference.webp",
        });
  };
  try {
    const body = new FormData();
    const { readFileSync } = await import("node:fs");
    const img = readFileSync("public/1.webp");
    body.append(
      "file",
      new File([img], "private-name.webp", { type: "image/webp" }),
    );
    const out = await upload(
      new Request(origin + "/api/upload", {
        method: "POST",
        body,
        headers: {
          origin,
          host,
          "x-retake": "1",
          "content-length": String(img.length + 300),
        },
      }),
    );
    expect(out.status).toBe(200);
    expect((await out.json()).url).toBe("https://fal.media/reference.webp");
    expect(await captured[0].json()).toMatchObject({
      file_name: "reference.webp",
    });
    expect(captured[1].method).toBe("PUT");
    expect((await captured[1].arrayBuffer()).byteLength).toBe(img.length);
  } finally {
    global.fetch = real;
    if (previous === undefined) delete process.env.FAL_KEY;
    else process.env.FAL_KEY = previous;
  }
});
test("incomplete credentials stop before an SDK request", async () => {
  const old = process.env.FAL_KEY;
  try {
    process.env.FAL_KEY = "x";
    const response = guard(request({}));
    expect(response?.status).toBe(401);
    expect(await response?.text()).toContain("incomplete");
  } finally {
    if (old === undefined) delete process.env.FAL_KEY;
    else process.env.FAL_KEY = old;
  }
});
test("wrapped fal failures explain recovery without leaking provider messages", async () => {
  for (const [cause, status, word] of [
    [{ status: 401 }, 401, "permissions"],
    [{ status: 402 }, 402, "credits"],
    [{ code: "ENOTFOUND" }, 502, "network"],
    [{ code: "ETIMEDOUT" }, 504, "in time"],
    [{}, 502, "did not confirm"],
  ] as const) {
    const response = failure(new Error("private-value", { cause }));
    expect(response.status).toBe(status);
    const body = await response.text();
    expect(body).toContain(word);
    expect(body).not.toContain("private-value");
  }
});
