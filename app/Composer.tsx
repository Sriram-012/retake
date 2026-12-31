import { Frame } from "./Frame";
import { useEffect, useState } from "react";
import {
  ArrowUp,
  Download,
  Crop,
  ChevronDown,
  Image as Photo,
  Link2,
  Paperclip,
  Ratio,
  Video,
  X,
  LoaderCircle,
} from "lucide-react";
import { trusted, ratios } from "@/lib/contracts";
import type { Attachment, Create } from "@/lib/studio";
import { Dialog, Thumb } from "./Media";
export type Draft = {
  prompt: string;
  mode: Create["mode"];
  ratio: Create["ratio"];
  source?: Attachment;
};
export const initial: Draft = { prompt: "", mode: "Image", ratio: "Auto" };
export function Composer({
  draft,
  set,
  submit,
  busy,
}: {
  draft: Draft;
  set: (v: Draft) => void;
  submit: () => void;
  busy: boolean;
}) {
  const [link, show] = useState(false),
    [error, warn] = useState("");
  const { mode, prompt, ratio, source } = draft;
  const [configured, status] = useState<boolean | null>(null);
  const [framing, frame] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/availability", { signal: controller.signal, cache: "no-store" })
      .then((r) => r.json())
      .then((data) => status(data.configured === true))
      .catch(() => {
        if (!controller.signal.aborted) status(false);
      });
    return () => controller.abort();
  }, []);
  function sendOrSave() {
    if (configured === null || busy || !prompt.trim()) return;
    if (configured) {
      submit();
      return;
    }
    const note = [
      "Retake • " + mode + " / " + ratio,
      prompt.trim(),
      source ? "Reattach the original reference before generating." : "",
    ].join("\n\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([note], { type: "text/plain;charset=utf-8" }),
    );
    link.download = "retake-brief.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  function attach(file?: File) {
    if (!file) return;
    if (
      ![
        "image/jpeg",
        "image/png",
        "image/webp",
        "video/mp4",
        "video/webm",
      ].includes(file.type) ||
      file.size > 4000000 ||
      !file.size
    )
      return warn("Choose a JPEG, PNG, WebP, MP4 or WebM file up to 4 MB.");
    warn("");
    set({ ...draft, source: file });
  }
  return (
    <>
      <div
        className="composer"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          attach(e.dataTransfer.files[0]);
        }}
      >
        {source && (
          <div className="attached">
            <Thumb source={source} />
            <span>
              {source instanceof File
                ? source.name
                : source.artifact
                  ? "Generated reference"
                  : "Linked reference"}
            </span>
            {source instanceof File && source.type.startsWith("image/") && (
              <button className="cropControl" onClick={() => frame(true)}>
                <Crop />
                Frame
              </button>
            )}
            <button
              aria-label="Remove reference"
              onClick={() => set({ ...draft, source: undefined })}
            >
              <X />
            </button>
          </div>
        )}
        <textarea
          id="prompt"
          aria-label="Creative prompt"
          rows={3}
          maxLength={5000}
          value={prompt}
          placeholder="Describe a shot, or drop a reference here…"
          onChange={(e) => set({ ...draft, prompt: e.target.value })}
          onPaste={(e) => {
            if (e.clipboardData.files[0]) {
              e.preventDefault();
              attach(e.clipboardData.files[0]);
            }
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              sendOrSave();
            }
          }}
        />
        <div className="toolbar">
          <button
            aria-label="Attach image or video"
            title="Upload a photo or video · 4 MB max"
            onClick={() => document.getElementById("file")?.click()}
          >
            <Paperclip />
          </button>
          <input
            hidden
            type="file"
            id="file"
            accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
            onChange={(e) => {
              attach(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            aria-label="Link reference"
            title="Link reference"
            onClick={() => {
              warn("");
              show(true);
            }}
          >
            <Link2 />
          </button>
          <i />
          <div className="switch">
            {(["Image", "Video"] as const).map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => set({ ...draft, mode: m })}
              >
                {m === "Image" ? <Photo /> : <Video />}
                {m}
              </button>
            ))}
          </div>
          <label className="ratio" title="Preferred aspect ratio">
            <Ratio />
            {ratio}
            <ChevronDown />
            <select
              aria-label="Aspect ratio"
              value={ratio}
              onChange={(e) =>
                set({ ...draft, ratio: e.target.value as Draft["ratio"] })
              }
            >
              {ratios.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <button
            className="send"
            aria-label={configured === false ? "Save brief" : "Send prompt"}
            title={
              configured === false
                ? "Download prompt as a text file"
                : "Send prompt to fal"
            }
            disabled={!prompt.trim() || busy || configured === null}
            onClick={sendOrSave}
          >
            {busy ? (
              <LoaderCircle className="animate-spin" />
            ) : configured === false ? (
              <Download />
            ) : (
              <ArrowUp />
            )}
          </button>
        </div>
      </div>
      {configured === false && (
        <div className="offline">
          AI generation is off. Attach a photo to crop it, or download your
          brief.
        </div>
      )}
      {framing && source instanceof File && (
        <Frame
          file={source}
          initial={ratio}
          close={() => frame(false)}
          apply={(file, r) => {
            set({ ...draft, source: file, ratio: r });
            frame(false);
          }}
        />
      )}
      {error && !link && <p role="alert">{error}</p>}
      {link && (
        <Dialog
          title="Link a reference"
          close={() => {
            show(false);
            warn("");
          }}
        >
          <form
            className="linkform"
            onSubmit={(e) => {
              e.preventDefault();
              const url = String(
                new FormData(e.currentTarget).get("url"),
              ).trim();
              if (!trusted(url))
                return warn("Use a direct HTTPS link from a supported host.");
              const ext = new URL(url).pathname.split(".").pop()?.toLowerCase();
              const mime =
                ext === "mp4" || ext === "webm"
                  ? "video/" + ext
                  : ext === "png" || ext === "webp"
                    ? "image/" + ext
                    : "image/jpeg";
              set({ ...draft, source: { url, mime } });
              warn("");
              show(false);
            }}
          >
            <p>
              Use a public image or video from fal.media, images.unsplash.com,
              images.pexels.com or videos.pexels.com. Video links must end in
              .mp4 or .webm.
            </p>
            <input
              required
              type="url"
              aria-label="Reference URL"
              name="url"
              placeholder="https://…"
            />
            {error && <p role="alert">{error}</p>}
            <button className="dark">Add reference</button>
          </form>
        </Dialog>
      )}
    </>
  );
}
