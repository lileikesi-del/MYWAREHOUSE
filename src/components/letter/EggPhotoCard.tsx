"use client";

import { useEffect, type CSSProperties } from "react";
import { X } from "lucide-react";
import { EGG_PHOTO_REVEAL_MS } from "@/lib/letter/eggTimeline";

interface Props {
  photoSrc: string;
  /** Put the photo away (the egg's song keeps playing). */
  onClose(): void;
}

/**
 * The picture hidden behind the crack: pops out over the dimmed letter on a
 * small ivory mount. Tapping the dark area or the × (or Esc) tucks it away.
 */
export function EggPhotoCard({ photoSrc, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="egg-photo-backdrop"
      style={{ "--egg-reveal": `${EGG_PHOTO_REVEAL_MS}ms` } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="彩蛋照片"
      onClick={onClose}
    >
      <div className="egg-photo-frame" onClick={(e) => e.stopPropagation()}>
        <figure className="egg-photo-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoSrc} alt="彩蛋照片" draggable={false} />
        </figure>
        <button type="button" className="egg-photo-close" aria-label="收起照片" onClick={onClose}>
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
