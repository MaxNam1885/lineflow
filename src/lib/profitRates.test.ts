import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROFIT_RATES,
  PROFIT_RATES_KEY,
  loadProfitRates,
  saveProfitRates,
} from "./profitRates";

function memory(initial?: string) {
  const items = new Map<string, string>();
  if (initial !== undefined) items.set(PROFIT_RATES_KEY, initial);
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("수익률 기준값 저장 (이 브라우저에만)", () => {
  it("저장된 것이 없으면 임의 기본값을 쓴다", () => {
    expect(loadProfitRates(memory())).toEqual(DEFAULT_PROFIT_RATES);
    expect(DEFAULT_PROFIT_RATES.indirectRates).toHaveLength(6);
  });

  it("저장한 값을 그대로 다시 읽는다", () => {
    const storage = memory();
    const mine = {
      ...DEFAULT_PROFIT_RATES,
      interestRate: 0.07,
      indirectRates: [0.01, 0.02, 0.03, 0.04, 0.05, 0.06],
    };
    saveProfitRates(storage, mine);
    expect(loadProfitRates(storage)).toEqual(mine);
  });

  it("깨졌거나 모양이 다른 저장값은 버리고 기본값을 쓴다", () => {
    for (const broken of [
      "{not json",
      "null",
      JSON.stringify({ ...DEFAULT_PROFIT_RATES, indirectRates: [0.1] }),
      JSON.stringify({ ...DEFAULT_PROFIT_RATES, interestRate: "5%" }),
      JSON.stringify({ ...DEFAULT_PROFIT_RATES, obstaclePerKm: -1 }),
      JSON.stringify({ ...DEFAULT_PROFIT_RATES, polePerUnit: null }),
    ])
      expect(loadProfitRates(memory(broken))).toEqual(DEFAULT_PROFIT_RATES);
  });
});
