import "./style.css";
import { OUT_HEIGHT, OUT_WIDTH, SCALE } from "./config";
import { downloadJson, downloadPng } from "./export";
import { clear, drawPhoto, drawStars } from "./render";
import { segmentPhoto } from "./segmenter";
import { generateStars } from "./stars";
import type { Box, Settings, Star } from "./types";

const fileInput = document.querySelector<HTMLInputElement>("#photo-input")!;
const canvas = document.querySelector<HTMLCanvasElement>("#editor")!;
const ctx = canvas.getContext("2d", { willReadFrequently: true })!; // ピクセルを読むので willReadFrequently を付ける
const photoTab = document.querySelector<HTMLButtonElement>("#tab-photo")!;
const starsTab = document.querySelector<HTMLButtonElement>("#tab-stars")!;
const pngButton = document.querySelector<HTMLButtonElement>("#download-png")!;
const jsonButton = document.querySelector<HTMLButtonElement>("#download-json")!;
const statusText = document.querySelector<HTMLParagraphElement>("#status")!;

fileInput.disabled = false;
statusText.hidden = true;

canvas.width = OUT_WIDTH * SCALE;
canvas.height = OUT_HEIGHT * SCALE;
ctx.scale(SCALE, SCALE); // 以後は 300×340 の座標で描けば、自動で 2 倍になる

let stars: Star[] = [];
let photo: ImageBitmap | null = null;
let photoBox: Box = { x: 0, y: 0, width: 0, height: 0 }; // 写真を canvas のどこに描くか
let photoVisible = false;
const settings: Settings = { count: 1, brightness: 1, size: 1 };

function draw(showPhoto = photoVisible) {
  clear(ctx);
  if (!photo) return;
  if (showPhoto) drawPhoto(ctx, photo, photoBox);
  drawStars(ctx, stars, settings);
}

function setPhotoVisible(visible: boolean) {
  photoVisible = visible;
  photoTab.setAttribute("aria-pressed", String(visible));
  starsTab.setAttribute("aria-pressed", String(!visible));
  draw();
}

// スライダー（id が settings のキーと同じ）を settings につなぐ
function bindSlider(key: keyof Settings) {
  const input = document.querySelector<HTMLInputElement>(`#${key}`)!;
  input.addEventListener("input", () => {
    settings[key] = Number(input.value);
    draw();
  });
}

photoTab.addEventListener("click", () => setPhotoVisible(true));
starsTab.addEventListener("click", () => setPhotoVisible(false));
bindSlider("count");
bindSlider("brightness");
bindSlider("size");

fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  photo = await createImageBitmap(file);
  const scale = Math.min(OUT_WIDTH / photo.width, OUT_HEIGHT / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  photoBox = { x: (OUT_WIDTH - width) / 2, y: OUT_HEIGHT - height, width, height }; // 左右は中央、下はそろえる（肩を下端に）

  clear(ctx);
  drawPhoto(ctx, photo, photoBox); // 明るさを読むために、いったん写真だけを描く
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const mask = segmentPhoto(photo);
  stars = mask ? generateStars(pixels, canvas.width, mask, photoBox) : [];
  if (stars.length === 0) alert("人物が見つかりませんでした");
  draw();
});

pngButton.addEventListener("click", () => {
  if (stars.length === 0) return;
  draw(false); // 写真なしで描いてから書き出す
  downloadPng(canvas);
  draw();
});

jsonButton.addEventListener("click", () => {
  if (stars.length === 0) return;
  downloadJson(stars, settings);
});
