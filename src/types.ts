export type Part = "face" | "neck" | "hair" | "body"; // 星の部位（顔、首、髪、上半身）

export type Star = { x: number; y: number; size: number; part: Part; rank: number };

export type Box = { x: number; y: number; width: number; height: number };

export type Settings = { count: number; brightness: number; size: number };

export type Mask = { labels: Uint8Array; width: number; height: number };
