import { FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";
import type { Mask } from "./types";

const vision = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}mediapipe/wasm`);
const imageSegmenter = await ImageSegmenter.createFromOptions(vision, {
  baseOptions: { modelAssetPath: `${import.meta.env.BASE_URL}mediapipe/selfie_multiclass_256x256.tflite` },
  runningMode: "IMAGE",
  outputCategoryMask: true, // 各ピクセルの種類の番号を出力する
  outputConfidenceMasks: false,
});

// 写真を髪、肌、服などに分け、種類の番号のマスクを返す
export function segmentPhoto(photo: ImageBitmap): Mask | null {
  const segmentation = imageSegmenter.segment(photo);
  const mask = segmentation.categoryMask;
  const result = mask ? { labels: mask.getAsUint8Array(), width: mask.width, height: mask.height } : null;
  segmentation.close();
  return result;
}
