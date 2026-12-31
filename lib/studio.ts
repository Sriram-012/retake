import { openDB } from "idb";
import type { Asset, Command, Snapshot } from "./contracts";
export type Create = Extract<Command, { op: "create" }>;
export type Answer = Extract<Command, { op: "answer" }>;
export type Attachment =
  Asset | { url: string; mime: string; artifact?: undefined } | File;
export type Turn = {
  create: Create;
  source?: Attachment;
  response?: Snapshot;
  action?: Answer;
  decisions?: string[];
  error?: string;
};
export type Chat = {
  id: string;
  title: string;
  updated: number;
  turns: Turn[];
};
const database = () =>
  openDB("retake", 1, {
    upgrade(db) {
      db.createObjectStore("chats", { keyPath: "id" });
    },
  });
export async function history(): Promise<Chat[]> {
  return (await (await database()).getAll("chats")).sort(
    (a, b) => b.updated - a.updated,
  );
}
export async function save(chat: Chat) {
  await (await database()).put("chats", chat);
}
export async function post<T>(command: Command | File): Promise<T> {
  const upload = command instanceof File;
  const form = new FormData();
  if (upload) form.append("file", command);
  const res = await fetch(upload ? "/api/upload" : "/api/agent", {
    method: "POST",
    body: upload ? form : JSON.stringify(command),
    headers: upload
      ? { "x-retake": "1" }
      : { "Content-Type": "application/json", "x-retake": "1" },
    signal: AbortSignal.timeout(35000),
  });
  const data = await res.json();
  if (!res.ok)
    throw new Error(
      data.error || "Request interrupted. Resume to retry safely.",
    );
  return data;
}
export function nextRequest(turn: Turn): Command | null {
  const r = turn.response;
  if (!r) return turn.create;
  if (
    turn.action &&
    (r.replay || r.pending.some((p) => p.id === turn.action?.input_request_id))
  )
    return turn.action;
  if (r.phase === "finished" || r.pending.length || r.replay) return null;
  return { op: "read", id: r.id };
}
export function title(prompt: string) {
  return (
    prompt
      .replace(
        /^(please )?(create|make|generate|shoot|photograph) (a |an )?/i,
        "",
      )
      .replace(/^./, (c) => c.toUpperCase())
      .slice(0, 56) || "New creation"
  );
}
