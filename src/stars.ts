import { OUT_HEIGHT, OUT_WIDTH, SCALE } from "./config";
import type { Box, Mask, Part, Star } from "./types";

const PART_BY_CATEGORY: (Part | null)[] = [null, "hair", "neck", "face", "body", "body"]; // モデルの番号 → 部位（0 背景、1 髪、2 体の肌、3 顔の肌、4 服、5 その他）
const GRID = 5;
const FACE_GRID = 3; // 顔と首は細かく見る
const SHADOW = 0.35; // これより暗い部分（髪や服）は、小さい星をまばらに置く

// 明るさと部位から星を作る（pixels は写真を描いた canvas のピクセル）
export function generateStars(pixels: Uint8ClampedArray, pixelWidth: number, mask: Mask, photoBox: Box): Star[] {
  const brightnessAt = (x: number, y: number) => {
    const i = (Math.floor(y * SCALE) * pixelWidth + Math.floor(x * SCALE)) * 4;
    return (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) / 255;
  };
  const partAt = (x: number, y: number) => {
    const u = (x - photoBox.x) / photoBox.width;
    const v = (y - photoBox.y) / photoBox.height;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
    return PART_BY_CATEGORY[mask.labels[Math.floor(v * mask.height) * mask.width + Math.floor(u * mask.width)]];
  };

  // 顔の明るさを集めて、暗いほう 5% 〜明るいほう 5% を 0〜1 に引き伸ばす
  const faceValues: number[] = [];
  for (let y = 0; y < OUT_HEIGHT; y += FACE_GRID) {
    for (let x = 0; x < OUT_WIDTH; x += FACE_GRID) {
      if (partAt(x, y) === "face") faceValues.push(brightnessAt(x, y));
    }
  }
  faceValues.sort((a, b) => a - b);
  const low = faceValues[Math.floor(faceValues.length * 0.05)] ?? 0;
  const high = faceValues[Math.floor(faceValues.length * 0.95)] ?? 1;
  const stretch = (b: number) => Math.min(1, Math.max(0, (b - low) / (high - low || 1)));

  const stars: Star[] = [];
  for (let y = 0; y < OUT_HEIGHT; y += FACE_GRID) {
    for (let x = 0; x < OUT_WIDTH; x += FACE_GRID) {
      const part = partAt(x, y);
      if (!part) continue; // 背景なら飛ばす
      const isFace = part === "face" || part === "neck";
      if (!isFace && Math.random() > (FACE_GRID / GRID) ** 2) continue; // 髪と服は GRID 相当の密度まで間引く
      const raw = brightnessAt(x, y);
      const brightness = isFace ? stretch(raw) : raw;
      let size: number;
      if (brightness >= SHADOW) {
        // 明るい部分（肌など）：明るいほど置きやすく、大きくする
        if (Math.random() > Math.min(1, brightness * 0.95)) continue;
        size = Math.max(0.5, (0.25 + 1.5 * brightness ** 2.2) * (isFace ? 0.5 : 1));
      } else {
        // 暗い部分：顔と首（目、眉、鼻の穴、口）は空け、髪や服は小さい星をまばらに置く
        if (isFace) continue;
        if (Math.random() > 0.6) continue;
        size = 0.5 + 0.5 * (1 - brightness / SHADOW) * Math.random();
      }
      const jitter = () => (Math.random() - 0.5) * FACE_GRID * 0.8; // 格子っぽさを消すための小さなずれ
      stars.push({ x: x + jitter(), y: y + jitter(), size, part, rank: Math.random() });
    }
  }
  return stars;
}
