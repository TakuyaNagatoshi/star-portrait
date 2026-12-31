import { OUT_HEIGHT, OUT_WIDTH, PALETTE } from "./config";
import { visibleStars } from "./render";
import type { Settings, Star } from "./types";

// メモリ上のデータを、一時的な blob: URL 経由でファイルとして保存させる（通信はしない）
function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadPng(canvas: HTMLCanvasElement) {
  canvas.toBlob((blob) => {
    if (blob) download(blob, "star-portrait.png");
  });
}

export function downloadJson(stars: Star[], settings: Settings) {
  const round = (value: number) => Math.round(value * 10) / 10;
  const data = {
    width: OUT_WIDTH,
    height: OUT_HEIGHT,
    palette: PALETTE,
    brightness: settings.brightness,
    stars: visibleStars(stars, settings).map((star) => ({
      x: round(star.x),
      y: round(star.y),
      size: Math.round(star.size * settings.size * 100) / 100,
      part: star.part,
    })),
  };
  download(new Blob([JSON.stringify(data)], { type: "application/json" }), "portrait.json");
}
