import "./style.css";
import { FaceLandmarker, FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";

const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
const faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
  baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task" },
  runningMode: "IMAGE",
  numFaces: 1,
});
const imageSegmenter = await ImageSegmenter.createFromOptions(vision, {
  baseOptions: { modelAssetPath: "/mediapipe/selfie_multiclass_256x256.tflite" },
  runningMode: "IMAGE",
  outputCategoryMask: true,
  outputConfidenceMasks: false,
});
const HAIR = 1;

const NOSE = [
  // 眉間から鼻筋を下りる
  { start: 168, end: 6 },
  { start: 6, end: 197 },
  { start: 197, end: 195 },
  // 鼻先から鼻の下まで
  { start: 195, end: 5 },
  { start: 5, end: 4 },
  { start: 4, end: 1 },
  { start: 1, end: 2 },
  // 小鼻の左右
  { start: 98, end: 97 },
  { start: 97, end: 2 },
  { start: 2, end: 326 },
  { start: 326, end: 327 },
];

const EYEBROWS = [
  { start: 70, end: 63 },
  { start: 63, end: 105 },
  { start: 105, end: 66 },
  { start: 66, end: 107 },
  { start: 300, end: 293 },
  { start: 293, end: 334 },
  { start: 334, end: 296 },
  { start: 296, end: 336 },
];

const PARTS = [
  FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, // 顔の輪郭
  FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, // 左目
  FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, // 右目
  FaceLandmarker.FACE_LANDMARKS_LIPS, // 唇
  NOSE, // 鼻
  EYEBROWS, // 眉
];

const fileInput = document.querySelector<HTMLInputElement>("#photo-input")!;
const canvas = document.querySelector<HTMLCanvasElement>("#editor")!;
const ctx = canvas.getContext("2d")!;
const MAX_SIZE = 600;

type Star = { x: number; y: number; size: number };
const stars: Star[] = [];
const lines: [number, number][] = [];
let photo: ImageBitmap | null = null;
let photoVisible = true;
const photoTab = document.querySelector<HTMLButtonElement>("#tab-photo")!;
const starsTab = document.querySelector<HTMLButtonElement>("#tab-stars")!;

function setPhotoVisible(visible: boolean) {
  photoVisible = visible;
  photoTab.setAttribute("aria-pressed", String(visible));
  starsTab.setAttribute("aria-pressed", String(!visible));
  draw();
}

photoTab.addEventListener("click", () => setPhotoVisible(true));
starsTab.addEventListener("click", () => setPhotoVisible(false));

function draw(showPhoto = photoVisible) {
  if (!photo) return;
  if (showPhoto) {
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.strokeStyle = "rgba(158, 203, 255, 0.6)";
  ctx.lineWidth = 1;
  for (const [a, b] of lines) {
    ctx.beginPath();
    ctx.moveTo(stars[a].x, stars[a].y);
    ctx.lineTo(stars[b].x, stars[b].y);
    ctx.stroke();
  }
  ctx.fillStyle = "#fff";
  for (const star of stars) {
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  photo = await createImageBitmap(file);
  const scale = Math.min(MAX_SIZE / photo.width, MAX_SIZE / photo.height, 1);
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  stars.length = 0;
  lines.length = 0;
  const result = faceLandmarker.detect(photo);
  const face = result.faceLandmarks[0];
  if (!face) {
    draw();
    alert("顔が見つかりませんでした");
    return;
  }
  const starIndex = new Map<number, number>();
  const toStar = (i: number) => {
    const known = starIndex.get(i);
    if (known !== undefined) return known;
    stars.push({ x: face[i].x * canvas.width, y: face[i].y * canvas.height, size: 1.5 });
    starIndex.set(i, stars.length - 1);
    return stars.length - 1;
  };
  for (const part of PARTS) {
    for (const { start, end } of part) {
      lines.push([toStar(start), toStar(end)]);
    }
  }
  const segmentation = imageSegmenter.segment(photo);
  const mask = segmentation.categoryMask;
  if (mask) addTopOutline(mask.getAsUint8Array(), mask.width, mask.height, HAIR);
  segmentation.close();
  draw();
});

const OUT_WIDTH = 300;
const OUT_HEIGHT = 340;
const PADDING = 20;

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

document.querySelector("#download-png")!.addEventListener("click", () => {
  if (stars.length === 0) return;
  draw(false);
  canvas.toBlob((blob) => {
    if (blob) download(blob, "star-portrait.png");
  });
  draw();
});

document.querySelector("#download-json")!.addEventListener("click", () => {
  if (stars.length === 0) return;
  const xs = stars.map((star) => star.x);
  const ys = stars.map((star) => star.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const boxWidth = Math.max(...xs) - minX;
  const boxHeight = Math.max(...ys) - minY;
  const scale = Math.min((OUT_WIDTH - PADDING * 2) / boxWidth, (OUT_HEIGHT - PADDING * 2) / boxHeight);
  const offsetX = (OUT_WIDTH - boxWidth * scale) / 2;
  const offsetY = (OUT_HEIGHT - boxHeight * scale) / 2;
  const round = (value: number) => Math.round(value * 10) / 10;
  const data = {
    width: OUT_WIDTH,
    height: OUT_HEIGHT,
    stars: stars.map((star) => ({
      x: round((star.x - minX) * scale + offsetX),
      y: round((star.y - minY) * scale + offsetY),
      size: star.size,
    })),
    lines,
  };
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  download(blob, "portrait.json");
});
