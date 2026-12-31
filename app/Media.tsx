import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, Scan, RefreshCcw, X } from "lucide-react";
import type { Asset } from "@/lib/contracts";
import { post, type Attachment } from "@/lib/studio";
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = el.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={el}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close();
      }}
    >
      <div>
        <div className="flex items-center justify-between mb-4">
          <strong>{title}</strong>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Thumb({ source }: { source: Attachment }) {
  const img = useRef<HTMLImageElement>(null),
    video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = img.current || video.current;
    if (!el) return;
    if (source instanceof File) {
      const url = URL.createObjectURL(source);
      el.src = url;
      return () => URL.revokeObjectURL(url);
    }
    el.src = source.url;
  }, [source]);
  return (source instanceof File ? source.type : source.mime).startsWith(
    "video",
  ) ? (
    <video ref={video} className="thumb" muted />
  ) : (
    <img ref={img} className="thumb" alt="Reference" />
  );
}
export function Media({
  asset,
  reuse,
}: {
  asset: Asset;
  reuse: (a: Asset) => void;
}) {
  const [item, set] = useState(asset),
    [full, open] = useState(false),
    [failed, fail] = useState(false),
    [note, say] = useState("");
  async function refresh() {
    try {
      const [fresh] = await post<Asset[]>({ op: "refresh", id: item.artifact });
      if (!fresh) throw Error();
      set(fresh);
      fail(false);
      say("");
    } catch {
      say("Unavailable. The original may have expired.");
    }
  }
  async function download() {
    try {
      const res = await fetch(item.url);
      if (!res.ok) throw Error();
      const href = URL.createObjectURL(await res.blob()),
        a = document.createElement("a");
      a.href = href;
      a.download = "retake-" + item.artifact + "." + item.mime.split("/")[1];
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    } catch {
      say("Open the original and use Save As to download.");
    }
  }
  return (
    <figure>
      {failed ? (
        <button onClick={refresh}>
          <RefreshCcw />
          Media unavailable · Refresh link
        </button>
      ) : item.mime.startsWith("video") ? (
        <video src={item.url} controls playsInline onError={() => fail(true)} />
      ) : (
        <button
          className="preview"
          aria-label="View full size"
          onClick={() => open(true)}
        >
          <img
            src={item.url}
            alt="Generated result"
            onError={() => fail(true)}
          />
        </button>
      )}
      <div className="actions">
        <button onClick={() => reuse(item)}>
          <Scan />
          Use as reference
        </button>
        <a target="_blank" rel="noreferrer" href={item.url}>
          <ExternalLink />
          Original
        </a>
        <button aria-label="Download" onClick={download}>
          <Download />
        </button>
      </div>
      {note && <small role="status">{note}</small>}
      {full && (
        <Dialog title="Full size" close={() => open(false)}>
          <img className="enlarged" src={item.url} alt="Generated result" />
        </Dialog>
      )}
    </figure>
  );
}
