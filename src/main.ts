import "./style.css";

const fileInput = document.querySelector<HTMLInputElement>("#photo-input")!;
const canvas = document.querySelector<HTMLCanvasElement>("#editor")!;
const ctx = canvas.getContext("2d")!;
const MAX_SIZE = 600;

fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;

  const image = await createImageBitmap(file);
  const scale = Math.min(MAX_SIZE / image.width, MAX_SIZE / image.height, 1);
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
});
