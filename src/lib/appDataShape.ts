import type { AppData } from "../types";

/** 저장 데이터의 기본 모양 검사. 브라우저와 서버가 같은 규칙을 쓴다. */
export function isAppDataShape(value: unknown): value is AppData {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const data = value as Record<string, unknown>;
  const optionalArray = (key: string) =>
    data[key] === undefined || Array.isArray(data[key]);
  return (
    Array.isArray(data.customers) &&
    Array.isArray(data.quotes) &&
    Array.isArray(data.circuits) &&
    optionalArray("settlementReviews") &&
    optionalArray("techRequests") &&
    optionalArray("quoteDocuments")
  );
}

/** 예전 저장 데이터에 없는 항목을 빈 값으로 채운다. */
export function withDefaults(data: AppData): AppData {
  return {
    ...data,
    settlementReviews: data.settlementReviews ?? [],
    techRequests: data.techRequests ?? [],
    quoteDocuments: data.quoteDocuments ?? [],
  };
}
