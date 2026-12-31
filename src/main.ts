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
const RAY_COUNT = 120;
const SIMPLIFY_EPSILON = 6;
const MIN_CHAIN = 5;
type Point = { x: number; y: number };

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

function traceOutline(labels: Uint8Array, maskWidth: number, maskHeight: number, category: number, center: Point) {
  const chains: Point[][] = [];
  let chain: Point[] = [];
  const maxRadius = Math.hypot(canvas.width, canvas.height);
  for (let i = 0; i < RAY_COUNT; i++) {
    const angle = Math.PI / 2 + (i / RAY_COUNT) * Math.PI * 2;
    let farthest: Point | null = null;
    for (let r = 0; r < maxRadius; r++) {
      const x = center.x + Math.cos(angle) * r;
      const y = center.y + Math.sin(angle) * r;
      if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) break;
      const maskX = Math.floor((x / canvas.width) * maskWidth);
      const maskY = Math.floor((y / canvas.height) * maskHeight);
      if (labels[maskY * maskWidth + maskX] === category) farthest = { x, y };
    }
    if (farthest) {
      chain.push(farthest);
    } else if (chain.length > 0) {
      chains.push(chain);
      chain = [];
    }
  }
  if (chain.length > 0) chains.push(chain);
  return chains.filter((points) => points.length >= MIN_CHAIN);
}

function distanceToLine(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  return Math.abs(dx * (a.y - point.y) - dy * (a.x - point.x)) / length;
}

function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let maxDistance = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = distanceToLine(points[i], first, last);
    if (distance > maxDistance) {
      maxDistance = distance;
      index = i;
    }
  }
  if (maxDistance <= epsilon) return [first, last];
  const left = simplify(points.slice(0, index + 1), epsilon);
  const right = simplify(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

function addChain(points: Point[]) {
  let previous: number | null = null;
  for (const point of points) {
    stars.push({ x: point.x, y: point.y, size: 1.5 });
    const current = stars.length - 1;
    if (previous !== null) lines.push([previous, current]);
    previous = current;
  }
}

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
  if (mask) {
    const center = { x: face[168].x * canvas.width, y: face[168].y * canvas.height };
    const chains = traceOutline(mask.getAsUint8Array(), mask.width, mask.height, HAIR, center);
    for (const chain of chains) addChain(simplify(chain, SIMPLIFY_EPSILON));
  }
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
