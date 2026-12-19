import { LIMITS } from "@/lib/letter/model";

/** A phone photo is plenty at 15 MB; it is re-encoded before travelling. */
const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** Tried in order until the encoded photo fits the letter's cap. */
const ATTEMPTS: { side: number; quality: number }[] = [
  { side: 1280, quality: 0.85 },
  { side: 1080, quality: 0.82 },
  { side: 920, quality: 0.8 },
  { side: 760, quality: 0.76 },
  { side: 620, quality: 0.72 },
];

/** Paper colour behind transparent pixels: the photo is shown on an ivory card. */
const BACKDROP = "#fbf8f2";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("这张图片打不开，换一张试试"));
    img.src = src;
  });
}

/**
 * Turn a picked photo into the data URL an easter egg carries: long side
 * capped at 1280 px, re-encoded as JPEG, stepping down until it fits
 * LIMITS.eggPhotoDataUrl so the letter stays light.
 */
export async function prepareEggPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("请选择一张图片");
  if (file.size > MAX_FILE_BYTES) throw new Error("图片不能超过 15MB");

  const url = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  if (!img.naturalWidth || !img.naturalHeight) throw new Error("这张图片打不开，换一张试试");

  for (const attempt of ATTEMPTS) {
    const scale = Math.min(1, attempt.side / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("浏览器不支持图片处理");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = BACKDROP;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const src = canvas.toDataURL("image/jpeg", attempt.quality);
    if (src.startsWith("data:image/") && src.length <= LIMITS.eggPhotoDataUrl) return src;
  }
  throw new Error("这张照片太大了，换一张小一点的试试");
}
