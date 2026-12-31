import "./style.css";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
const faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
  baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task" },
  runningMode: "IMAGE",
  numFaces: 1,
});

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

const EYEBROW_ENDS = [
  { start: 46, end: 70 },
  { start: 55, end: 107 },
  { start: 276, end: 300 },
  { start: 285, end: 336 },
];

const PARTS = [
  FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, // 顔の輪郭
  FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, // 左目
  FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, // 右目
  FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW, // 左眉
  FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW, // 右眉
  FaceLandmarker.FACE_LANDMARKS_LIPS, // 唇
  NOSE, // 鼻
  EYEBROW_ENDS, // 眉
];

const fileInput = document.querySelector<HTMLInputElement>("#photo-input")!;
const canvas = document.querySelector<HTMLCanvasElement>("#editor")!;
const ctx = canvas.getContext("2d")!;
const MAX_SIZE = 600;

type Star = { x: number; y: number; size: number };
const stars: Star[] = [];
const lines: [number, number][] = [];
let photo: ImageBitmap | null = null;

function draw() {
  if (!photo) return;
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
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
  draw();
});

canvas.addEventListener("click", (event) => {
  if (!photo) return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  stars.push({ x, y, size: 2 });
  draw();
});
