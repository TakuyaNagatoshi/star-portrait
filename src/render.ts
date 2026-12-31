import { OUT_HEIGHT, OUT_WIDTH, PALETTE } from "./config";
import type { Box, Part, Settings, Star } from "./types";

// ぼんやり光る丸の画像（星ごとに毎回作ると重いので、部位ごとに 1 回だけ作って使い回す）
function createGlow(color: string) {
  const glow = document.createElement("canvas");
  glow.width = glow.height = 32;
  const glowCtx = glow.getContext("2d")!;
  const gradient = glowCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "transparent");
  glowCtx.fillStyle = gradient;
  glowCtx.fillRect(0, 0, 32, 32);
  return glow;
}

const GLOWS: Record<Part, HTMLCanvasElement> = {
  face: createGlow(PALETTE.face),
  neck: createGlow(PALETTE.neck),
  hair: createGlow(PALETTE.hair),
  body: createGlow(PALETTE.body),
};

// 星の数のスライダーで残る星だけを返す
export function visibleStars(stars: Star[], settings: Settings) {
  return stars.filter((star) => star.rank <= settings.count);
}

export function clear(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT);
}

export function drawPhoto(ctx: CanvasRenderingContext2D, photo: ImageBitmap, box: Box) {
  ctx.drawImage(photo, box.x, box.y, box.width, box.height);
}

export function drawStars(ctx: CanvasRenderingContext2D, stars: Star[], settings: Settings) {
  for (const star of visibleStars(stars, settings)) {
    const radius = star.size * settings.size;
    if (settings.brightness > 1) {
      ctx.globalAlpha = (settings.brightness - 1) * 0.6;
      ctx.drawImage(GLOWS[star.part], star.x - radius * 4, star.y - radius * 4, radius * 8, radius * 8);
    }
    ctx.globalAlpha = Math.min(1, settings.brightness);
    ctx.fillStyle = PALETTE[star.part];
    ctx.beginPath();
    ctx.arc(star.x, star.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
