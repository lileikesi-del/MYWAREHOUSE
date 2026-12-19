"use client";

import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import type { LetterEgg } from "@/lib/letter/model";
import { prepareEggPhoto } from "@/lib/letter/eggPhoto";
import { MusicUpload } from "./MusicUpload";

interface Props {
  /** null/undefined: this letter is an ordinary one. */
  egg: LetterEgg | null | undefined;
  /** Whether the sender has written a signature name (the egg's secret trigger). */
  hasSignature: boolean;
  onChange(egg: LetterEgg | null): void;
}

const EMPTY_EGG: LetterEgg = { photoSrc: "", audioUrl: "", audioName: null };

/**
 * Per-letter easter egg: off by default. When switched on, the sender picks
 * one photo (shown in the popped-out card) and a second song (played once
 * the photo appears). Only the writer sees this; recipients only notice if
 * they tap the sender's name five times.
 */
export function EggPanel({ egg, hasSignature, onChange }: Props) {
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement | null>(null);
  const current = egg ?? null;
  const enabled = current !== null;

  const pickPhoto = async (file: File) => {
    if (!current) return;
    setUploadingPhoto(true);
    setPhotoError(null);
    try {
      const src = await prepareEggPhoto(file);
      onChange({ ...current, photoSrc: src });
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : "照片处理失败，换一张试试");
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={() => {
          setPhotoError(null);
          onChange(enabled ? null : { ...EMPTY_EGG });
        }}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5 text-left transition hover:border-stone-300"
      >
        <span>
          <span className="block text-xs font-medium text-stone-800">在这封信里藏一个小彩蛋</span>
          <span className="mt-0.5 block text-[11px] text-stone-400">只有打开这个开关的信才有</span>
        </span>
        <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${enabled ? "bg-stone-900" : "bg-stone-300"}`}>
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${enabled ? "left-[18px]" : "left-0.5"}`}
          />
        </span>
      </button>

      {!enabled ? (
        <p className="mt-3 text-[11px] leading-relaxed text-stone-400">
          打开后，收信人连点五下落款的名字，名字上会裂开一条小缝；点开那条缝，会弹出你准备的一张照片，并开始播放另一段音乐。不打开，这封信就是普通贺卡。
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-stone-500">裂缝里的照片</span>
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploadingPhoto}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void pickPhoto(f);
                e.target.value = "";
              }}
            />
            {current.photoSrc ? (
              <div className="relative overflow-hidden rounded-xl bg-stone-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={current.photoSrc} alt="彩蛋照片预览" className="h-32 w-full object-contain" />
                <div className="absolute right-2 top-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => photoInput.current?.click()}
                    disabled={uploadingPhoto}
                    className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] text-stone-700 shadow-sm hover:bg-white disabled:opacity-60"
                  >
                    {uploadingPhoto ? "处理中…" : "换一张"}
                  </button>
                  <button
                    type="button"
                    aria-label="移除照片"
                    onClick={() => onChange({ ...current, photoSrc: "" })}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-stone-600 shadow-sm hover:text-red-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                disabled={uploadingPhoto}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-stone-200 px-3 py-6 text-[11px] text-stone-500 transition hover:border-stone-300 hover:bg-stone-50 disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4 text-stone-400" />
                {uploadingPhoto ? "正在处理照片…" : "选择一张照片（会显示在弹出的小卡片上）"}
              </button>
            )}
            {photoError && <p className="text-[11px] text-red-600">{photoError}</p>}
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-stone-500">裂缝里的另一段音乐</span>
            <MusicUpload
              audioName={current.audioName}
              audioUrl={current.audioUrl || null}
              onChange={(audio) => onChange({ ...current, audioUrl: audio?.url ?? "", audioName: audio?.name ?? null })}
              hint="点开裂缝弹出照片时开始播放。MP3、WAV、M4A 等，15MB 以内。"
              pickLabel="选择彩蛋音乐"
            />
          </div>

          {(!hasSignature || !current.photoSrc || !current.audioUrl) && (
            <div className="space-y-1 rounded-xl bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
              {!hasSignature && <p>还没写落款名字：彩蛋要点名字才触发，先到「文字」里写上落款。</p>}
              {(!current.photoSrc || !current.audioUrl) && (
                <p>
                  还差：
                  {[current.photoSrc ? "" : "一张照片", current.audioUrl ? "" : "另一段音乐"].filter(Boolean).join("、")}
                  ，补齐后才能寄出。
                </p>
              )}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-stone-400">
            收信人连点 5 下落款名字 → 原音乐停止、名字处裂开一条小缝 → 点裂缝弹出照片并播放这段音乐。其他贺卡不受影响。
          </p>
        </div>
      )}
    </div>
  );
}
