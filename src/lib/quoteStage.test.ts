import { describe, expect, it } from "vitest";
import { quoteStage } from "./quoteStage";
import type { Quote, TechRequest } from "../types";

const quote = (status: Quote["status"]) =>
  ({ id: "q-1", status }) as unknown as Quote;
const request = (extra: Partial<TechRequest> = {}): TechRequest => ({
  id: "t-1",
  quoteId: "q-1",
  requestedAt: "2026-12-06",
  dueDate: "2026-12-09",
  delivery: "미발송",
  status: "요청",
  ...extra,
});
const TODAY = "2026-12-08";

describe("견적이 지금 어느 단계인지", () => {
  it("요청을 아직 안 보냈으면 2단계, 내가 할 일이다", () => {
    expect(quoteStage(quote("기술검토"), request(), TODAY)).toMatchObject({
      current: 1,
      label: "투자비 요청 보내기",
      waiting: false,
    });
    expect(quoteStage(quote("견적요청"), undefined, TODAY).current).toBe(1);
  });

  it("보냈으면 3단계, 기술팀을 기다린다", () => {
    expect(
      quoteStage(quote("기술검토"), request({ delivery: "메일 창" }), TODAY),
    ).toMatchObject({ current: 2, label: "기술팀 회신 대기", waiting: true });
  });

  it("회신 희망일이 지나면 며칠 늦었는지 알려 준다", () => {
    expect(
      quoteStage(
        quote("기술검토"),
        request({ delivery: "메일 창" }),
        "2026-12-11",
      ),
    ).toMatchObject({ current: 2, label: "기술팀 회신 2일 지연", late: true });
  });

  it("회신을 받았으면 4단계, 금액을 정할 차례다", () => {
    expect(
      quoteStage(
        quote("기술검토"),
        request({ status: "회신", result: "가능" }),
        TODAY,
      ),
    ).toMatchObject({ current: 3, label: "금액 정하기", waiting: false });
  });

  it("견적을 냈으면 5단계, 고객을 기다린다", () => {
    expect(quoteStage(quote("견적제출"), undefined, TODAY)).toMatchObject({
      current: 4,
      label: "고객 답변 대기",
      waiting: true,
    });
    expect(quoteStage(quote("협상중"), request(), TODAY).current).toBe(4);
  });

  it("수주는 모든 단계가 끝난 것이고, 실주·보류는 멈춘 것이다", () => {
    expect(quoteStage(quote("수주"), undefined, TODAY)).toMatchObject({
      current: 5,
      label: "수주",
    });
    expect(quoteStage(quote("실주"), request(), TODAY)).toMatchObject({
      current: -1,
      label: "실주",
    });
  });
});
