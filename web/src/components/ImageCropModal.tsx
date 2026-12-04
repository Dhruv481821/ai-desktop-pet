"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X, ZoomIn } from "lucide-react";

interface ImageCropModalProps {
  file: File;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

export default function ImageCropModal({
  file,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const imgRef = useRef<HTMLImageElement | null>(null);

  const VIEWPORT = 240;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function handlePointerDown(e: React.PointerEvent) {
    e.preventDefault();
    setDragging(true);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragging) return;
    setOffset({
      x: dragStart.current.ox + (e.clientX - dragStart.current.x),
      y: dragStart.current.oy + (e.clientY - dragStart.current.y),
    });
  }

  function handlePointerUp() {
    setDragging(false);
  }

  function handleCropSave() {
    const img = imgRef.current;
    if (!img) return;
    const outSize = 192;
    const canvas = document.createElement("canvas");
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const baseScale = Math.max(
      VIEWPORT / naturalSize.w,
      VIEWPORT / naturalSize.h
    );
    const totalScale = baseScale * zoom;
    const drawnW = naturalSize.w * totalScale;
    const drawnH = naturalSize.h * totalScale;

    const ratio = outSize / VIEWPORT;
    const dx = (VIEWPORT / 2 - drawnW / 2 + offset.x) * ratio;
    const dy = (VIEWPORT / 2 - drawnH / 2 + offset.y) * ratio;

    ctx.fillStyle = "#090d1a";
    ctx.fillRect(0, 0, outSize, outSize);
    ctx.drawImage(img, dx, dy, drawnW * ratio, drawnH * ratio);
    onConfirm(canvas.toDataURL("image/jpeg", 0.86));
  }

  const baseScale = Math.max(
    VIEWPORT / naturalSize.w,
    VIEWPORT / naturalSize.h
  );
  const drawnW = naturalSize.w * baseScale * zoom;
  const drawnH = naturalSize.h * baseScale * zoom;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-[#11172a] border border-white/15 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Crop Profile Photo</h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[11px] text-slate-400">
          Drag to position and use the slider to zoom inside the circle.
        </p>

        <div
          className="relative mx-auto rounded-full overflow-hidden border-2 border-orange-400 bg-[#090d1a] cursor-grab active:cursor-grabbing touch-none select-none"
          style={{ width: VIEWPORT, height: VIEWPORT }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {imgUrl && (
            <img
              ref={imgRef}
              src={imgUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setNaturalSize({
                  w: el.naturalWidth || 1,
                  h: el.naturalHeight || 1,
                });
              }}
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: `${drawnW}px`,
                height: `${drawnH}px`,
                maxWidth: "none",
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
            />
          )}
        </div>

        <div className="flex items-center gap-3">
          <ZoomIn className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full accent-orange-500 cursor-pointer"
          />
          <span className="text-xs font-mono text-slate-300 w-10 text-right">
            {zoom.toFixed(1)}x
          </span>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCropSave}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Crop &amp; Save
          </button>
        </div>
      </div>
    </div>
  );
}
