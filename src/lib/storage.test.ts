import { describe, expect, it } from "vitest";
import { loadData } from "./storage";

it("깨진 저장 데이터는 샘플 데이터로 복구하고 안내한다", () => {
  const storage = { getItem: () => "{broken", setItem: () => undefined };
  const result = loadData(storage, "2026-11-05");
  expect(result.recovered).toBe(true);
  expect(result.data.customers.length).toBeGreaterThan(0);
});
