import "./style.css"; // 画面のスタイル
import { FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision"; // wasm の読み込みと、髪や服を見分けるクラス

const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm"); // 推論エンジンを読み込む
const imageSegmenter = await ImageSegmenter.createFromOptions(vision, {
  // 髪や服を見分ける準備をする
  baseOptions: { modelAssetPath: "/mediapipe/selfie_multiclass_256x256.tflite" }, // 使うモデル
  runningMode: "IMAGE",
  outputCategoryMask: true, // 各ピクセルの種類の番号を出力する
  outputConfidenceMasks: false,
});

type Part = "face" | "neck" | "hair" | "body"; // 星の部位（顔、首、髪、上半身）
const PART_BY_CATEGORY: (Part | null)[] = [null, "hair", "neck", "face", "body", "body"]; // モデルの番号 → 部位（0 背景、1 髪、2 体の肌、3 顔の肌、4 服、5 その他）
const PALETTE: Record<Part, string> = { face: "#eef5ff", neck: "#c8e0ff", hair: "#9ecbff", body: "#6f8fe0" }; // 部位ごとの色

const OUT_WIDTH = 300;
const OUT_HEIGHT = 340;
const SCALE = 2;
const GRID = 5;
const FACE_GRID = 3;
const SHADOW = 0.35; // これより暗い部分（髪や服）は、小さい星をまばらに置く

const fileInput = document.querySelector<HTMLInputElement>("#photo-input")!; // ファイル選択
const canvas = document.querySelector<HTMLCanvasElement>("#editor")!; // 描画する canvas
const ctx = canvas.getContext("2d", { willReadFrequently: true })!; // 2D の描画道具（ピクセルを読むので willReadFrequently を付ける）
canvas.width = OUT_WIDTH * SCALE; // 実際のピクセル数は出力の 2 倍
canvas.height = OUT_HEIGHT * SCALE; // 高さも 2 倍
ctx.scale(SCALE, SCALE); // 以後は 300×340 の座標で描けば、自動で 2 倍になる

type Star = { x: number; y: number; size: number; part: Part; rank: number };
const stars: Star[] = []; // 星の一覧
let photo: ImageBitmap | null = null; // 読み込んだ写真
let photoBox = { x: 0, y: 0, width: 0, height: 0 }; // 写真を canvas のどこに描くか
let photoVisible = false; // 写真を表示するか
const photoTab = document.querySelector<HTMLButtonElement>("#tab-photo")!; // Photo タブ
const starsTab = document.querySelector<HTMLButtonElement>("#tab-stars")!; // Stars only タブ

function setPhotoVisible(visible: boolean) {
  // 表示を切り替える
  photoVisible = visible; // 状態を保存する
  photoTab.setAttribute("aria-pressed", String(visible)); // Photo タブの選択状態
  starsTab.setAttribute("aria-pressed", String(!visible)); // Stars only タブの選択状態
  draw(); // 描き直す
}

photoTab.addEventListener("click", () => setPhotoVisible(true)); // Photo を押したとき
starsTab.addEventListener("click", () => setPhotoVisible(false)); // Stars only を押したとき

function generateStars(labels: Uint8Array, maskWidth: number, maskHeight: number) {
  // 明るさと部位から星を作る
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data; // canvas の全ピクセルの色（RGBA が 4 つずつ並ぶ）
  const brightnessAt = (x: number, y: number) => {
    const i = (Math.floor(y * SCALE) * canvas.width + Math.floor(x * SCALE)) * 4;
    return (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) / 255;
  };
  const partAt = (x: number, y: number) => {
    const u = (x - photoBox.x) / photoBox.width;
    const v = (y - photoBox.y) / photoBox.height;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
    return PART_BY_CATEGORY[labels[Math.floor(v * maskHeight) * maskWidth + Math.floor(u * maskWidth)]];
  };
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
  for (let y = 0; y < OUT_HEIGHT; y += FACE_GRID) {
    // 上から GRID px ごとに見る
    for (let x = 0; x < OUT_WIDTH; x += FACE_GRID) {
      // 左から GRID px ごとに見る
      const part = partAt(x, y);
      if (!part) continue; // 背景なら飛ばす
      const isFace = part === "face" || part === "neck";
      if (!isFace && Math.random() > (FACE_GRID / GRID) ** 2) continue;
      const raw = brightnessAt(x, y);
      const brightness = isFace ? stretch(raw) : raw;
      let size: number; // 星の大きさ
      if (brightness >= SHADOW) {
        // 明るい部分（肌など）
        if (Math.random() > Math.min(1, brightness * 0.95)) continue; // 明るいほど星を置きやすくする
        size = Math.max(0.5, (0.25 + 1.5 * brightness ** 2.2) * (isFace ? 0.5 : 1)); // 明るいほど大きくする
      } else {
        // 暗い部分（髪や服）
        if (isFace) continue; // 顔と首の暗い部分（目、眉、鼻の穴、口）は星を置かずに空ける
        if (Math.random() > 0.6) continue; // 半分弱の確率で置く
        size = 0.5 + 0.5 * (1 - brightness / SHADOW) * Math.random(); // 小さめの星にする
      }
      const jitter = () => (Math.random() - 0.5) * FACE_GRID * 0.8; // 格子っぽさを消すための小さなずれ
      stars.push({ x: x + jitter(), y: y + jitter(), size, part, rank: Math.random() });
    }
  }
}

const settings = { count: 1, brightness: 1, size: 1 };

function bindSlider(key: keyof typeof settings) {
  const input = document.querySelector<HTMLInputElement>(`#${key}`)!;
  input.addEventListener("input", () => {
    settings[key] = Number(input.value);
    draw();
  });
}
bindSlider("count");
bindSlider("brightness");
bindSlider("size");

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

function visibleStars() {
  return stars.filter((star) => star.rank <= settings.count);
}

function draw(showPhoto = photoVisible) {
  // 写真と星を描く
  ctx.fillStyle = "#000"; // 背景の色
  ctx.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT); // 全体を黒で塗る
  if (!photo) return; // 写真がまだ無ければ終わり
  if (showPhoto) ctx.drawImage(photo, photoBox.x, photoBox.y, photoBox.width, photoBox.height); // 写真を描く
  for (const star of visibleStars()) {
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

fileInput.addEventListener("change", async () => {
  // 写真が選ばれたとき
  const file = fileInput.files?.[0]; // 選ばれたファイル
  if (!file) return; // 無ければ終わり
  photo = await createImageBitmap(file); // 写真を読み込む
  const scale = Math.min(OUT_WIDTH / photo.width, OUT_HEIGHT / photo.height); // 300×340 に収まる倍率
  const width = photo.width * scale;
  const height = photo.height * scale;
  photoBox = { x: (OUT_WIDTH - width) / 2, y: OUT_HEIGHT - height, width, height }; // 左右は中央、下はそろえる（肩を下端に）
  stars.length = 0; // 星をリセットする
  ctx.fillStyle = "#000"; // 背景の色
  ctx.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT);
  ctx.drawImage(photo, photoBox.x, photoBox.y, photoBox.width, photoBox.height);
  const segmentation = imageSegmenter.segment(photo); // 写真を髪、肌、服などに分ける
  const mask = segmentation.categoryMask; // 種類の番号のマスク
  if (mask) generateStars(mask.getAsUint8Array(), mask.width, mask.height); // 星を作る
  segmentation.close();
  if (stars.length === 0) alert("人物が見つかりませんでした");
  draw();
});

function download(blob: Blob, filename: string) {
  // データをファイルとして保存させる
  const url = URL.createObjectURL(blob); // 一時的な URL
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

document.querySelector("#download-png")!.addEventListener("click", () => {
  // PNG ボタン
  if (stars.length === 0) return; // 星が無ければ何もしない
  draw(false); // 写真なしで描く
  canvas.toBlob((blob) => {
    if (blob) download(blob, "star-portrait.png");
  });
  draw();
});

document.querySelector("#download-json")!.addEventListener("click", () => {
  // JSON ボタン
  if (stars.length === 0) return; // 星が無ければ何もしない
  const round = (value: number) => Math.round(value * 10) / 10; // 小数点以下 1 桁に丸める
  const data = {
    width: OUT_WIDTH, // 幅
    height: OUT_HEIGHT, // 高さ
    palette: PALETTE, // 部位ごとの色
    stars: visibleStars().map((star) => ({
      x: round(star.x),
      y: round(star.y),
      size: Math.round(star.size * settings.size * 100) / 100,
      part: star.part,
    })), // 星（座標はもう 300×340 なので変換不要）
  };
  download(new Blob([JSON.stringify(data)], { type: "application/json" }), "portrait.json");
});
