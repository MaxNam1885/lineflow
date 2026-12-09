import { describe, expect, it } from "vitest";
import { getQuoteValidity } from "./quoteManagement";

describe("견적 유효기간", () => {
  it("견적일로부터 4주(28일) 뒤까지 유효하다", () => {
    expect(getQuoteValidity("2026-12-01", "2026-12-10")).toEqual({
      validUntil: "2026-12-29",
      daysLeft: 19,
      expired: false,
    });
  });

  it("유효기한 당일은 아직 유효하다", () => {
    expect(getQuoteValidity("2026-12-01", "2026-12-29")).toMatchObject({
      daysLeft: 0,
      expired: false,
    });
  });

  it("유효기한 다음 날부터 만료다", () => {
    expect(getQuoteValidity("2026-12-01", "2026-12-30")).toMatchObject({
      daysLeft: -1,
      expired: true,
    });
  });

  it("견적일이 없으면 판단하지 않는다", () => {
    expect(getQuoteValidity("", "2026-12-10")).toBeNull();
  });
});
