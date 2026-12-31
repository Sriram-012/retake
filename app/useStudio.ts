import { useEffect, useRef, useState } from "react";
import {
  history,
  save,
  nextRequest,
  post,
  title,
  type Attachment,
  type Chat,
  type Create,
  type Turn,
  type Answer,
} from "@/lib/studio";
import type { Snapshot } from "@/lib/contracts";
export function useStudio() {
  const [chats, list] = useState<Chat[]>([]),
    [active, choose] = useState(""),
    [working, lock] = useState(false),
    [warning, warn] = useState("");
  const busy = useRef(false);
  const current = chats.find((c) => c.id === active);
  const last = current?.turns.at(-1);
  useEffect(() => {
    history()
      .then((rows) => {
        list(rows);
        choose(localStorage.getItem("retake-current") || "");
      })
      .catch(() => warn("Allow browser storage to save and recover requests."));
  }, []);
  function select(id: string) {
    choose(id);
    localStorage.setItem("retake-current", id);
  }
  async function run(chat: Chat, turn: Turn, check = false) {
    if (busy.current) return;
    busy.current = true;
    lock(true);
    const start = Date.now();
    async function commit(t: Turn) {
      turn = t;
      chat = {
        ...chat,
        turns: [...chat.turns.slice(0, -1), t],
        updated: Date.now(),
      };
      list((rows) => [chat, ...rows.filter((c) => c.id !== chat.id)]);
      await save(chat);
    }
    try {
      await commit({ ...turn, error: undefined });
      if (turn.source instanceof File && !turn.create.ref) {
        const ref = await post<Extract<Create["ref"], { url: string }>>(
          turn.source,
        );
        await commit({ ...turn, source: ref, create: { ...turn.create, ref } });
      }
      for (;;) {
        const command =
          check && turn.response
            ? { op: "read" as const, id: turn.response.id }
            : nextRequest(turn);
        check = false;
        if (!command) break;
        const response = await post<Snapshot>(command);
        await commit({ ...turn, response });
        if (response.replay)
          throw Error("Answer saved. Resume the same request.");
        if (response.phase === "finished" || response.pending.length) break;
        if (Date.now() - start > 300000)
          throw Error(
            "Still running. Resume monitoring without starting another job.",
          );
        await new Promise((resolve) => setTimeout(resolve, 2400));
      }
    } catch (e) {
      const error =
        e instanceof Error && !/fetch|JSON|timeout|aborted/i.test(e.message)
          ? e.message
          : "Connection interrupted. Resume the same request.";
      await commit({ ...turn, error }).catch(() =>
        warn("Storage full or blocked. Free space before resuming."),
      );
    } finally {
      busy.current = false;
      lock(false);
    }
  }
  function create(
    options: Omit<Create, "op" | "key" | "conversation" | "ref">,
    source?: Attachment,
  ) {
    if (busy.current) return;
    const chat = current || {
      id: crypto.randomUUID(),
      title: title(options.prompt),
      turns: [],
      updated: Date.now(),
    };
    const ref =
      source instanceof File
        ? undefined
        : source?.artifact
          ? { artifact: source.artifact }
          : (source as Create["ref"]);
    const conversation = [...chat.turns].reverse().find((t) => t.response)
      ?.response?.conversation;
    const turn: Turn = {
      create: {
        ...options,
        op: "create",
        key: crypto.randomUUID(),
        conversation,
        ref,
      },
      source,
    };
    select(chat.id);
    void run({ ...chat, turns: [...chat.turns, turn] }, turn);
  }
  function answer(action: Answer["answer"], label: string) {
    if (!current || !last?.response) return;
    const r = last.response;
    void run(current, {
      ...last,
      action: {
        op: "answer",
        key: crypto.randomUUID(),
        id: r.id,
        input_request_id: r.pending[0].id,
        answer: action,
      },
      decisions: [...(last.decisions || []), label],
    });
  }
  return {
    chats,
    current,
    last,
    working,
    warning,
    select,
    create,
    answer,
    resume: (check = false) => current && last && run(current, last, check),
  };
}
