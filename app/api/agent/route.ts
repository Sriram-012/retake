import { client, guard, fail, failure } from "@/lib/server";
import { request, type Snapshot } from "@/lib/contracts";
import type {
  AgentArtifact,
  AgentInputContent,
  AgentResponseView,
} from "@fal-ai/client";
function media(a: AgentArtifact) {
  const files = a.files?.filter(
    (f) => /^https:\/\//.test(f.url) && /^(image|video)\//.test(f.mime_type),
  );
  const file =
    files?.find(
      (f) =>
        f.mime_type.startsWith(a.media_type + "/") &&
        !/preview|thumb|poster/i.test(f.role),
    ) ?? files?.[0];
  return file ? [{ artifact: a.id, url: file.url, mime: file.mime_type }] : [];
}
function snapshot(r: AgentResponseView): Snapshot {
  const issue =
    r.error ||
    r.fal.pending_submission?.error ||
    r.output.find(
      (x) => x.type === "fal.operation" && x.status === "failed" && x.error,
    );
  const active = r.output.find(
    (x) =>
      x.type === "fal.operation" &&
      (x.status === "queued" || x.status === "in_progress"),
  );
  const activity =
    active?.type === "fal.operation"
      ? active.progress?.message || active.name
      : undefined;
  return {
    id: r.id,
    activity,
    conversation: r.fal.conversation_id,
    status: r.status,
    phase: r.fal.phase,
    text: r.output_text,
    assets: r.artifacts.flatMap(media),
    pending: r.pending_inputs.filter((p) => p.status === "pending"),
    replay: !!r.fal.pending_submission,
    error: issue
      ? /credit|balance|payment/i.test(JSON.stringify(issue))
        ? "Insufficient fal credits."
        : "An operation failed. Review the result before trying again."
      : undefined,
  };
}
export async function POST(req: Request) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const parsed = request.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return fail("Invalid instruction, response ID or reference.");
  const c = parsed.data,
    agent = client().agent,
    opts = { timeoutMs: 22000 };
  try {
    if (c.op === "refresh")
      return Response.json(media(await agent.artifacts.retrieve(c.id, opts)));
    if (c.op === "read")
      return Response.json(
        snapshot(await agent.responses.retrieve(c.id, opts)),
      );
    if (c.op === "answer")
      return Response.json(
        snapshot(
          await agent.responses.answer(
            c.id,
            { input_request_id: c.input_request_id, answer: c.answer },
            { ...opts, idempotencyKey: c.key },
          ),
        ),
      );
    const content: AgentInputContent[] = [
      {
        type: "input_text",
        text: [
          c.prompt,
          "Requested output: one " +
            c.mode +
            (c.ratio === "Auto"
              ? ""
              : ", aspect ratio " + c.ratio + " if supported") +
            ".",
          "For edits, retain the reference subject, geometry, exact branding, label, face, natural skin detail and camera angle unless the user asks to change them. Ask if essential details are missing.",
        ].join("\n"),
      },
    ];
    const ref = c.ref;
    if (ref)
      content.push(
        "artifact" in ref
          ? { type: "fal.input_artifact", artifact_id: ref.artifact }
          : ref.mime.startsWith("video")
            ? { type: "input_file", file_url: ref.url, mime_type: ref.mime }
            : { type: "input_image", image_url: ref.url },
      );
    const response = await agent.responses.create(
      {
        input: [{ role: "user", content }],
        conversation: c.conversation,
        fal: {
          on_ambiguity: "ask",
          ...(c.ratio === "Auto"
            ? {}
            : {
                generation_settings_overrides: {
                  preferences: { aspect_ratio: c.ratio },
                },
              }),
        },
      },
      { ...opts, idempotencyKey: c.key },
    );
    return Response.json(snapshot(response));
  } catch (e) {
    return failure(e);
  }
}
