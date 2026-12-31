import "./style.css";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
const faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
  baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task" },
  runningMode: "IMAGE",
  numFaces: 1,
});

const fileInput = document.querySelector<HTMLInputElement>("#photo-input")!;
const canvas = document.querySelector<HTMLCanvasElement>("#editor")!;
const ctx = canvas.getContext("2d")!;
const MAX_SIZE = 600;

type Star = { x: number; y: number; size: number };
const stars: Star[] = [];
let photo: ImageBitmap | null = null;

function draw() {
  if (!photo) return;
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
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
  const result = faceLandmarker.detect(photo);
  const face = result.faceLandmarks[0];
  if (!face) {
    draw();
    alert("顔が見つかりませんでした");
    return;
  }
  for (const point of face) {
    stars.push({ x: point.x * canvas.width, y: point.y * canvas.height, size: 1.5 });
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
