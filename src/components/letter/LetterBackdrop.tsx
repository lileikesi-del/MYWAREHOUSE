"use client";

import type { CSSProperties } from "react";
import { backdropMotes, hexToRgba } from "@/lib/letter/backdrop";
import { TEMPLATE_MAP } from "@/lib/templates";
import type { CardTemplateId } from "@/lib/types";

/** Laid out once: deterministic, so it is identical on server and client. */
const MOTES = backdropMotes();

interface Props {
  templateId: CardTemplateId;
  /** The card has drawn: let the backdrop bloom in behind it. */
  on: boolean;
}

/**
 * Scene behind a received card, so the opened letter is not a blank studio:
 * ① a wash of the card's own template colour creeping in from the edges,
 * ② a warm paper vignette with a little grain, ③ a sparse fall of fine snow
 * and rising gold dust. Purely decorative and pointer-transparent; sits above
 * the WebGL canvas (which paints an opaque studio sweep) but below the
 * envelope, the mailbox and the controls.
 */
export function LetterBackdrop({ templateId, on }: Props) {
  const accent = TEMPLATE_MAP[templateId].accentColor;
  const style = {
    "--lb-wash-1": hexToRgba(accent, 0.17),
    "--lb-wash-2": hexToRgba(accent, 0.34),
    "--lb-wash-3": hexToRgba(accent, 0.14),
  } as CSSProperties;

  return (
    <div className="lb-stage" data-on={on ? "true" : "false"} style={style} aria-hidden="true">
      {/* ① template-colour wash: clear over the card, deepening to the edges */}
      <div className="lb-wash" />
      {/* ② warm paper falloff towards the corners */}
      <div className="lb-vignette" />
      {/* ② a whisper of paper tooth */}
      <div className="lb-grain" />
      {/* ③ fine snow drifting down and gold dust rising */}
      <div className="lb-motes">
        {MOTES.map((m, i) => (
          <span
            key={i}
            className={m.kind === "snow" ? "lb-snow" : "lb-dust"}
            style={
              {
                left: `${m.left}%`,
                width: `${m.size}px`,
                height: `${m.size}px`,
                "--lb-dur": `${m.duration}s`,
                "--lb-delay": `${m.delay}s`,
                "--lb-drift": `${m.drift}px`,
                "--lb-op": m.opacity,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
