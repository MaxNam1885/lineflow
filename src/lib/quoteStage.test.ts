import { describe, expect, it } from "vitest";
import { quoteStage } from "./quoteStage";
import type { Quote, TechRequest } from "../types";

const quote = (status: Quote["status"], extra: Partial<Quote> = {}) =>
  ({ id: "q-1", status, nextFollowUpDate: "", ...extra }) as unknown as Quote;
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
      dueState: null,
    });
    expect(quoteStage(quote("견적요청"), undefined, TODAY).current).toBe(1);
  });

  it("보냈으면 3단계, 기술팀 회신기한을 기준으로 기다린다", () => {
    expect(
      quoteStage(quote("기술검토"), request({ delivery: "메일 창" }), TODAY),
    ).toMatchObject({
      current: 2,
      label: "기술팀 회신 대기",
      waiting: true,
      dueDate: "2026-12-09",
      dueState: "예정",
    });
  });

  it("회신 희망일이 지나면 며칠 늦었는지 알려 준다", () => {
    expect(
      quoteStage(
        quote("기술검토"),
        request({ delivery: "메일 창" }),
        "2026-12-11",
      ),
    ).toMatchObject({
      current: 2,
      label: "기술팀 회신 2일 지연",
      late: true,
      dueState: "기한 초과",
    });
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

  it("금액을 정했으면 5단계, 견적서를 보낼 차례다", () => {
    expect(
      quoteStage(
        quote("기술검토", { priceDecidedAt: "2026-12-08" }),
        request({ status: "회신", result: "가능" }),
        TODAY,
      ),
    ).toMatchObject({ current: 4, label: "견적서 보내기", waiting: false });
  });

  it("견적을 냈으면 6단계, 다음 연락일을 기준으로 고객을 기다린다", () => {
    expect(
      quoteStage(
        quote("견적제출", { nextFollowUpDate: "2026-12-15" }),
        undefined,
        TODAY,
      ),
    ).toMatchObject({
      current: 5,
      label: "고객 답변 대기",
      waiting: true,
      dueState: "예정",
    });
    expect(quoteStage(quote("협상중"), request(), TODAY).current).toBe(5);
  });

  it("다음 연락일 당일과 지난 날을 구분한다", () => {
    expect(
      quoteStage(
        quote("견적제출", { nextFollowUpDate: TODAY }),
        undefined,
        TODAY,
      ),
    ).toMatchObject({ label: "오늘 고객 연락", dueState: "오늘", late: false });
    expect(
      quoteStage(
        quote("견적제출", { nextFollowUpDate: "2026-12-05" }),
        undefined,
        TODAY,
      ),
    ).toMatchObject({
      label: "고객 연락 3일 지남",
      dueState: "기한 초과",
      late: true,
    });
  });

  it("다음 연락일을 안 넣었으면 기한 미지정이다", () => {
    expect(quoteStage(quote("견적제출"), undefined, TODAY)).toMatchObject({
      dueState: "기한 미지정",
      late: false,
    });
  });

  it("수주는 모든 단계가 끝난 것이고, 실주는 멈춘 것이다", () => {
    expect(quoteStage(quote("수주"), undefined, TODAY)).toMatchObject({
      current: 6,
      label: "수주",
    });
    expect(quoteStage(quote("실주"), request(), TODAY)).toMatchObject({
      current: -1,
      label: "실주",
      followUp: false,
    });
  });

  it("보류는 다시 연락할 날이 되면 후속 조치 대상이 된다", () => {
    expect(
      quoteStage(
        quote("보류", { nextFollowUpDate: "2026-12-20" }),
        undefined,
        TODAY,
      ),
    ).toMatchObject({ current: -1, label: "보류", followUp: false });
    expect(
      quoteStage(quote("보류", { nextFollowUpDate: TODAY }), undefined, TODAY),
    ).toMatchObject({
      current: -1,
      label: "보류 · 다시 연락할 날",
      followUp: true,
      dueState: "오늘",
    });
    expect(
      quoteStage(
        quote("보류", { nextFollowUpDate: "2026-12-01" }),
        undefined,
        TODAY,
      ),
    ).toMatchObject({ followUp: true, dueState: "기한 초과", late: true });
  });
});
