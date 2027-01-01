# Star Portrait

Turn a photo into a portrait made of stars.

Stars are placed by brightness, and each body part (face, neck, hair, body) gets its own color.
You can download the result as PNG or as JSON (star positions, sizes and parts).

**Your photo never leaves your device.** Everything runs in your browser.

## Usage

1. Choose a photo (upper body works best).
2. Adjust **Stars**, **Brightness** and **Size**.
3. Download PNG or JSON.

## Development

```bash
npm install
npm run setup   # copies MediaPipe wasm and downloads the segmentation model
npm run dev
```

## Credits

- [MediaPipe](https://ai.google.dev/edge/mediapipe) Image Segmenter with the selfie multiclass model, licensed under the Apache License 2.0.
