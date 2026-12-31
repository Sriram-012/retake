import { z } from "zod";
import type { AgentInputRequest } from "@fal-ai/client";
const id = z.string().regex(/^[\w.:-]{1,200}$/);
export const ratios = ["Auto", "1:1", "3:4", "16:9", "9:16"] as const;
export function trusted(s: string) {
  try {
    const u = new URL(s);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      [
        "fal.media",
        "images.unsplash.com",
        "images.pexels.com",
        "videos.pexels.com",
      ].some((h) => u.hostname === h || u.hostname.endsWith("." + h))
    );
  } catch {
    return false;
  }
}
const reference = z.union([
  z.object({ artifact: id }),
  z.object({
    url: z.string().max(4096).refine(trusted),
    mime: z.enum([
      "image/jpeg",
      "image/png",
      "image/webp",
      "video/mp4",
      "video/webm",
    ]),
  }),
]);
export type Reference = z.infer<typeof reference>;
const answer = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("approval"),
    decision: z.enum(["approve", "reject"]),
  }),
  z.object({
    kind: z.literal("answers"),
    answers: z
      .array(
        z
          .object({
            question_id: id,
            selected_option_ids: z.array(id).max(20),
            text: z.string().trim().max(2000).optional(),
          })
          .refine((a) => a.text || a.selected_option_ids.length),
      )
      .min(1)
      .max(20),
  }),
]);
export const request = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("create"),
    key: z.uuid(),
    conversation: id.optional(),
    prompt: z.string().trim().min(1).max(5000),
    mode: z.enum(["Image", "Video"]),
    ratio: z.enum(ratios),
    ref: reference.optional(),
  }),
  z.object({ op: z.literal("read"), id }),
  z.object({
    op: z.literal("answer"),
    key: z.uuid(),
    id,
    input_request_id: id,
    answer,
  }),
  z.object({ op: z.literal("refresh"), id }),
]);
export type Command = z.infer<typeof request>;
export type Asset = { artifact: string; url: string; mime: string };
export type Snapshot = {
  id: string;
  conversation: string;
  phase: string;
  activity?: string;
  status: string;
  text: string;
  assets: Asset[];
  pending: AgentInputRequest[];
  error?: string;
  replay?: boolean;
};
