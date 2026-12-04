import { z } from "zod";

export * from "./errors";

export const REGIONS = ["south", "volga", "northwest", "ural", "siberia", "center"] as const;
export type Region = (typeof REGIONS)[number];

export const REGION_LABELS: Record<Region, string> = {
  south: "Юг",
  volga: "Поволжье",
  northwest: "Северо-Запад",
  ural: "Урал",
  siberia: "Сибирь",
  center: "Центр",
};

export const regionSchema = z.enum(REGIONS);

export function isRegion(value: unknown): value is Region {
  return typeof value === "string" && REGIONS.includes(value as Region);
}
