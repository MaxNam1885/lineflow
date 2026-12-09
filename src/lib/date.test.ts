import { describe, expect, it } from "vitest";
import {
  getContractEndDate,
  getContractStatus,
  isOverdueFollowUp,
} from "./date";

const today = "2026-11-05";

describe("getContractStatus", () => {
  it.each([
    ["2026-11-05", "30일 이내"],
    ["2026-12-05", "30일 이내"],
    ["2026-12-06", "90일 이내"],
    ["2027-02-03", "90일 이내"],
    ["2027-02-04", "180일 이내"],
    ["2027-05-04", "180일 이내"],
    ["2027-05-05", "정상"],
    ["2026-11-04", "만료"],
    ["", "무약정"],
  ] as const)("종료일 %s를 %s으로 판정한다", (endDate, expected) => {
    expect(getContractStatus(endDate, today, "사용중").label).toBe(expected);
  });

  it("해지 회선은 모든 만료 집계에서 제외한다", () => {
    expect(getContractStatus("2026-11-05", today, "해지").included).toBe(false);
  });
});

describe("isOverdueFollowUp", () => {
  it("오늘 예정은 지연이 아니다", () =>
    expect(isOverdueFollowUp("견적요청", today, today)).toBe(false));
  it("어제 예정 진행 중 견적은 지연이다", () =>
    expect(isOverdueFollowUp("견적요청", "2026-11-04", today)).toBe(true));
});

describe("getContractEndDate", () => {
  it("약정 시작일과 개월 수로 전날 종료일을 계산한다", () => {
    expect(getContractEndDate("2026-01-15", 12)).toBe("2027-01-14");
  });

  it("월말 시작일은 다음 달의 마지막 날을 넘기지 않는다", () => {
    expect(getContractEndDate("2026-01-31", 1)).toBe("2026-02-27");
  });
});
