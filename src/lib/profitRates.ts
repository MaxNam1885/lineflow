import type { ProfitRates } from "./profitModel";

/**
 * 수익률 계산의 회사 기준값(배부율·단가)은 내부 수치다.
 * 서버로 보내지 않고 이 브라우저에만 저장한다. 앱 데이터(lineflow-data-v1)와 따로 둔다.
 */
export const PROFIT_RATES_KEY = "lineflow-profit-rates-v1";

/** 임의로 정한 기본값. 실제 회사 기준이 아니다. 쓰는 사람이 설정에서 바꾼다. */
export const DEFAULT_PROFIT_RATES: ProfitRates = {
  indirectRates: [0.01, 0.01, 0.01, 0.01, 0.01, 0.01],
  interestRate: 0.04,
  obstaclePerKm: 100_000,
  removalPerCircuit: 200_000,
  polePerUnit: 10_000,
};

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

function isProfitRates(value: unknown): value is ProfitRates {
  if (typeof value !== "object" || value === null) return false;
  const rates = value as Record<string, unknown>;
  return (
    Array.isArray(rates.indirectRates) &&
    rates.indirectRates.length === 6 &&
    rates.indirectRates.every(isAmount) &&
    isAmount(rates.interestRate) &&
    isAmount(rates.obstaclePerKm) &&
    isAmount(rates.removalPerCircuit) &&
    isAmount(rates.polePerUnit)
  );
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadProfitRates(storage: StorageLike): ProfitRates {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PROFIT_RATES_KEY) ?? "");
    if (isProfitRates(parsed)) return parsed;
  } catch {
    // 저장값이 없거나 깨졌으면 기본값으로 간다.
  }
  return DEFAULT_PROFIT_RATES;
}

export function saveProfitRates(storage: StorageLike, rates: ProfitRates) {
  storage.setItem(PROFIT_RATES_KEY, JSON.stringify(rates));
}
