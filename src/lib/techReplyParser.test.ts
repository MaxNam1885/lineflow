import { describe, expect, it } from "vitest";
import { parseTechReply, TECH_REPLY_EXAMPLE } from "./techReplyParser";

describe("기술팀 회신 글 읽기", () => {
  it("예시 글에서 결과, 세 금액, 선로구분을 읽는다", () => {
    const parsed = parseTechReply(TECH_REPLY_EXAMPLE);
    expect(parsed.result).toBe("가능");
    expect(parsed.breakdown).toEqual({
      transmission: 4000000,
      ip: 2000000,
      line: 30000000,
    });
    expect(parsed.lineType).toBe("가공");
    expect(parsed.missing).toEqual([]);
  });

  it("만·천만·억 단위로 적은 금액을 원으로 바꾼다", () => {
    const parsed = parseTechReply(
      "전송: 400만원\nIP 투자비 0.02억\n선로 3천만 원",
    );
    expect(parsed.breakdown).toEqual({
      transmission: 4000000,
      ip: 2000000,
      line: 30000000,
    });
  });

  it("금액 앞의 수량 같은 작은 숫자는 금액으로 보지 않는다", () => {
    const parsed = parseTechReply("전송 장비 2식 4,000,000원");
    expect(parsed.breakdown.transmission).toBe(4000000);
  });

  it("없는 항목은 채우지 않고 못 찾은 항목으로 알려 준다", () => {
    const parsed = parseTechReply("구성 가능합니다. 선로 투자비 12,000,000원");
    expect(parsed.breakdown).toEqual({ line: 12000000 });
    expect(parsed.missing).toEqual(["전송 투자비", "IP 투자비", "선로구분"]);
  });

  it("선로구분 줄의 글자를 선로 금액으로 잘못 읽지 않는다", () => {
    const parsed = parseTechReply("선로구분: 포설\n전송 1,000,000원");
    expect(parsed.breakdown).toEqual({ transmission: 1000000 });
    expect(parsed.lineType).toBe("포설");
  });

  it("조건부 가능, 불가(불가능)를 가능과 구분한다", () => {
    expect(parseTechReply("조건부 가능 (관로 신설 필요)").result).toBe(
      "조건부가능",
    );
    expect(parseTechReply("해당 구간은 구성 불가능합니다.").result).toBe(
      "불가",
    );
    expect(parseTechReply("검토 중입니다.").result).toBeUndefined();
  });
});
