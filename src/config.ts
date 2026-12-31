import type { Part } from "./types";

export const OUT_WIDTH = 300;
export const OUT_HEIGHT = 340;
export const SCALE = 2; // canvas を出力の何倍の解像度で描くか

export const PALETTE: Record<Part, string> = { face: "#eef5ff", neck: "#c8e0ff", hair: "#9ecbff", body: "#6f8fe0" }; // 部位ごとの色
