import { useEffect, useRef, useState } from "react";
import { Dialog } from "./Media";
import { ratios } from "@/lib/contracts";
import type { Draft } from "./Composer";

export function Frame({
  file,
  initial,
  close,
  apply,
}: {
  file: File;
  initial: Draft["ratio"];
  close: () => void;
  apply: (file: File, ratio: Draft["ratio"]) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [photo, load] = useState<HTMLImageElement>();
  const [ratio, choose] = useState(initial);
  const [zoom, scale] = useState(1);
  const [x, left] = useState(50),
    [y, top] = useState(50);
  const [error, warn] = useState("");
  useEffect(() => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      if (img.naturalWidth * img.naturalHeight > 45000000)
        warn("Choose a photo under 45 megapixels.");
      else load(img);
    };
    img.onerror = () =>
      warn("This photo could not be decoded. Try a JPEG or PNG.");
    img.src = url;
    return () => {
      img.onload = img.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);
  useEffect(() => {
    const target = canvas.current;
    if (!photo || !target) return;
    const w = photo.naturalWidth,
      h = photo.naturalHeight;
    const [a, b] = ratio.split(":").map(Number);
    const aspect = ratio === "Auto" ? w / h : a / b;
    const sw = Math.min(w, h * aspect) / zoom,
      sh = sw / aspect;
    const factor = Math.min(1, 2048 / Math.max(sw, sh));
    target.width = Math.max(1, Math.round(sw * factor));
    target.height = Math.max(1, Math.round(sh * factor));
    const ctx = target.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      photo,
      ((w - sw) * x) / 100,
      ((h - sh) * y) / 100,
      sw,
      sh,
      0,
      0,
      target.width,
      target.height,
    );
  }, [photo, ratio, zoom, x, y]);
  function output(save: boolean) {
    canvas.current?.toBlob(
      (blob) => {
        if (!blob) return warn("Export failed. Try a smaller photo.");
        const result = new File(
          [blob],
          "retake-" + ratio.replace(":", "x") + ".jpg",
          { type: "image/jpeg" },
        );
        if (!save) {
          if (result.size > 4000000)
            return warn(
              "This crop exceeds 4 MB. Save it and compress it before attaching.",
            );
          apply(result, ratio);
          return;
        }
        const link = document.createElement("a");
        link.href = URL.createObjectURL(result);
        link.download = result.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      },
      "image/jpeg",
      0.92,
    );
  }
  return (
    <Dialog title="Frame your photo" close={close}>
      <div className="framing">
        <p>Local crop only. Your photo stays on this device.</p>
        <div className="proof">
          <canvas aria-label="Crop preview" ref={canvas} />
        </div>
        <div className="formats">
          {ratios.map((r) => (
            <button
              key={r}
              aria-pressed={ratio === r}
              onClick={() => choose(r)}
            >
              {r}
            </button>
          ))}
        </div>
        <label>
          Zoom
          <input
            type="range"
            min="1"
            max="3"
            step=".01"
            value={zoom}
            onChange={(e) => scale(+e.target.value)}
          />
        </label>
        <label>
          Horizontal
          <input
            type="range"
            value={x}
            onChange={(e) => left(+e.target.value)}
          />
        </label>
        <label>
          Vertical
          <input
            type="range"
            value={y}
            onChange={(e) => top(+e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button disabled={!photo} onClick={() => output(false)}>
            Use crop
          </button>
          <button
            disabled={!photo}
            className="dark"
            onClick={() => output(true)}
          >
            Save JPEG
          </button>
        </div>
      </div>
    </Dialog>
  );
}
