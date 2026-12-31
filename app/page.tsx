"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  Clock3,
  HardDrive,
  Image as Photo,
  LoaderCircle,
  MessageSquare,
  PanelLeft,
  Plus,
  Video,
  X,
} from "lucide-react";
import { Composer, initial, type Draft } from "./Composer";
import { Dialog, Media, Thumb } from "./Media";
import { Questions } from "./Questions";
import { starters } from "./starters";
import { useStudio } from "./useStudio";
import { nextRequest } from "@/lib/studio";

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 40 40" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          d="M19 2 14 12"
          stroke="currentColor"
          strokeWidth="4.2"
          strokeLinecap="round"
          transform={"rotate(" + i * 30 + " 20 20)"}
        />
      ))}
    </svg>
  );
}
export default function Home() {
  const {
    chats,
    current,
    last,
    working,
    warning,
    select,
    create,
    answer,
    resume,
  } = useStudio();
  const [draft, set] = useState<Draft>(initial);
  const [collapsed, collapse] = useState(false),
    [mobile, open] = useState(false),
    [help, show] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const pending = last?.response?.pending[0];
  const interrupted = !!(last && !working && (last.error || nextRequest(last)));
  const blocked = !!pending || interrupted;
  useEffect(() => {
    const query = matchMedia("(max-width: 760px)");
    function reset() {
      open(false);
    }
    query.addEventListener("change", reset);
    return () => query.removeEventListener("change", reset);
  }, []);
  useEffect(() => {
    const box = scroll.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [
    current?.id,
    current?.turns.length,
    last?.response?.phase,
    last?.error,
    last?.response?.assets.length,
  ]);
  function focus() {
    requestAnimationFrame(() => document.getElementById("prompt")?.focus());
  }
  function go(id = "") {
    select(id);
    open(false);
    set(initial);
    focus();
  }
  function toggle() {
    if (matchMedia("(max-width: 760px)").matches) open(!mobile);
    else collapse(!collapsed);
  }
  function submit() {
    if (!draft.prompt.trim() || working || blocked) return;
    const { source, ...options } = draft;
    create(options, source);
    set({ ...draft, prompt: "", source: undefined });
  }
  const composer = (
    <Composer draft={draft} set={set} busy={working} submit={submit} />
  );
  return (
    <div
      className={
        "shell " + (collapsed ? "collapsed " : "") + (mobile ? "mobile" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") open(false);
      }}
    >
      {mobile && (
        <button
          className="scrim"
          aria-label="Dismiss menu"
          onClick={() => open(false)}
        />
      )}
      <aside>
        <div className="brand">
          <Mark />
          Retake
          <button aria-label="Collapse sidebar" onClick={toggle}>
            <PanelLeft />
          </button>
        </div>
        <button className="dark new" onClick={() => go()} disabled={working}>
          <Plus />
          New creation
        </button>
        <div className="recent">
          <Clock3 />
          Recent
        </div>
        <nav aria-label="Recent conversations">
          {chats.length === 0 && <p>Your conversations will appear here.</p>}
          {chats.map((c) => {
            const source =
              c.turns.flatMap((t) => t.response?.assets || []).at(-1) ||
              c.turns[0].source;
            return (
              <button
                key={c.id}
                disabled={working}
                aria-current={c.id === current?.id}
                onClick={() => go(c.id)}
              >
                {source ? <Thumb source={source} /> : <MessageSquare />}
                <span>{c.title}</span>
              </button>
            );
          })}
        </nav>
        <div className="foot">
          <HardDrive />
          History on this device
        </div>
      </aside>
      <main inert={mobile}>
        <header>
          <button aria-label="Open sidebar" className="opener" onClick={toggle}>
            <PanelLeft />
          </button>
          <span className="desktop">Workspace</span>
          <ChevronRight className="desktop" />
          <strong className={current ? "" : "desktop"}>
            {current?.title || "New creation"}
          </strong>
          {!current && (
            <div className="miniBrand">
              <Mark />
              Retake
            </div>
          )}
          <button
            aria-label="Help"
            title="How Retake works"
            onClick={() => show(true)}
          >
            <CircleHelp />
          </button>
        </header>
        {warning && <p role="alert">{warning}</p>}
        {!current ? (
          <div className="welcome">
            <div className="wrap">
              <div className="intro">
                <h1>
                  What are we shooting <em>today?</em>
                </h1>
                <p>Describe your idea or start with a product photo.</p>
              </div>
              {composer}
              <h2>Try a starting point</h2>
              <div className="starters">
                {starters.map((s, i) => (
                  <button
                    key={s.name}
                    onClick={() => {
                      set({ ...draft, prompt: s.prompt, mode: s.mode });
                      focus();
                    }}
                  >
                    <div className="tile">
                      <img alt="" src={"/" + i + ".webp"} />
                      <span>{i === 2 ? <Video /> : <Photo />}</span>
                    </div>
                    <div className="caption">
                      {s.name}
                      <ArrowUpRight />
                    </div>
                    <small>{s.caption}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="stream" ref={scroll}>
              <div className="wrap">
                {current.turns.map((t) => {
                  const r = t.response;
                  return (
                    <article key={t.create.key}>
                      <div className="user">
                        {t.source && <Thumb source={t.source} />}
                        <p>{t.create.prompt}</p>
                        <small>
                          {t.create.mode} · {t.create.ratio}
                        </small>
                      </div>
                      <div className="agent">
                        <b>
                          <Mark />
                          Retake
                        </b>
                        {t.decisions?.map((d, i) => (
                          <small key={i}>You chose {d}</small>
                        ))}
                        {r?.text && <p>{r.text}</p>}
                        {r?.assets.map((a) => (
                          <Media
                            asset={a}
                            key={a.artifact + a.url}
                            reuse={(source) => {
                              set({ ...draft, source });
                              focus();
                            }}
                          />
                        ))}
                        {t === last && working && (
                          <div className="status" role="status">
                            <LoaderCircle className="animate-spin" />
                            {!r
                              ? t.source instanceof File
                                ? "Uploading reference…"
                                : "Sending request…"
                              : r.phase === "waiting_for_input"
                                ? "Submitting answer…"
                                : r.activity || r.phase}
                          </div>
                        )}
                        {r?.error && <p role="alert">{r.error}</p>}
                        {r?.phase === "finished" &&
                          !r.text &&
                          !r.assets.length &&
                          !r.error && (
                            <p>Request {r.status}. No media returned.</p>
                          )}
                        {t.error && <p role="alert">{t.error}</p>}
                        {t === last &&
                          r?.phase === "finished" &&
                          (r.error || r.status !== "completed") && (
                            <button
                              className="dark"
                              onClick={() => {
                                set({
                                  prompt: t.create.prompt,
                                  mode: t.create.mode,
                                  ratio: t.create.ratio,
                                  source: t.source,
                                });
                                focus();
                              }}
                            >
                              Edit prompt
                            </button>
                          )}
                        {t === last && interrupted && (
                          <div className="actions">
                            <button className="dark" onClick={() => resume()}>
                              Resume request
                            </button>
                            {r && (
                              <button onClick={() => resume(true)}>
                                Check status
                              </button>
                            )}
                            <button
                              onClick={() => {
                                go();
                                set({
                                  prompt: t.create.prompt,
                                  mode: t.create.mode,
                                  ratio: t.create.ratio,
                                  source: t.source,
                                });
                              }}
                            >
                              Copy to new draft
                            </button>
                          </div>
                        )}
                        {t === last && pending && !working && !interrupted && (
                          <Questions
                            key={pending.id}
                            input={pending}
                            send={answer}
                          />
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
            {!blocked && <div className="bottom wrap">{composer}</div>}
          </>
        )}
      </main>
      {help && (
        <Dialog title="How to use Retake" close={() => show(false)}>
          <div className="help">
            <strong>One product. Multiple campaigns.</strong>
            <p>
              Attach a photo or a short video up to 4 MB. Describe the setting,
              lighting and what to keep. Starters only fill your draft.
            </p>
            <strong>Build on a shot</strong>
            <p>
              Choose Use as reference under a result, then describe the change.
              Switch to Video for motion. Ratios and identity preservation
              depend on the model.
            </p>
            <strong>Keep your originals</strong>
            <p>
              Sending shares your request and reference with fal and can use
              paid credits. History stays in this browser. Download results
              before links expire.
            </p>
            <p>
              When AI is off, Enter saves a text brief locally. With fal
              configured, Enter sends. Shift + Enter adds a line. Resume checks
              an existing job or repeats its original request key.
            </p>
          </div>
        </Dialog>
      )}
    </div>
  );
}
