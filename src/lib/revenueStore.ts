/** 올린 매출 파일의 결과를 화면을 옮겨 다녀도 유지한다. 저장하지 않으므로 새로고침하면 사라진다. */
import { useSyncExternalStore } from "react";
import type { RevenueParseResult } from "./revenueLedger";

export interface LoadedRevenue {
  fileName: string;
  synthetic: boolean;
  result: RevenueParseResult;
}

let current: LoadedRevenue | null = null;
const listeners = new Set<() => void>();

export function setLoadedRevenue(next: LoadedRevenue | null) {
  current = next;
  listeners.forEach((listener) => listener());
}

export function useLoadedRevenue() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
