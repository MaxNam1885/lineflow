import { describe, expect, it } from "vitest";
import { REQUEST_EXAMPLE, parseQuoteRequest } from "./requestParser";

const customers = [
  { id: "c-1", name: "가상넷솔루션" },
  { id: "c-2", name: "푸른데이터랩" },
];

describe("견적 요청 글에서 조건 뽑기", () => {
  it("제목 한 줄 형식에서 고객사, 구간, 규격, 회선 수를 뽑는다", () => {
    const result = parseQuoteRequest(
      "[가상넷솔루션] 서울 가상센터 ~ 판교 샘플IDC 1G*2회선 견적 요청의 건",
      customers,
    );
    expect(result.fields).toEqual({
      customerId: "c-1",
      customerName: "가상넷솔루션",
      productType: "전용회선",
      specification: "1G",
      circuitCount: 2,
      parentAddress: "서울 가상센터",
      childAddress: "판교 샘플IDC",
    });
    expect(result.missing).toEqual(["약정기간"]);
  });

  it("항목을 나눠 적은 본문에서 약정기간까지 뽑는다", () => {
    const result = parseQuoteRequest(
      [
        "안녕하세요. 아래 건 견적 부탁드립니다.",
        "고객사: 푸른데이터랩",
        "상품: 인터넷전용회선",
        "속도: 500Mbps",
        "수량: 3회선",
        "상위국: 서울시 가상구 중심로 10",
        "하위국: 경기도 샘플시 연결로 20 3층",
        "약정: 3년",
      ].join("\n"),
      customers,
    );
    expect(result.fields).toEqual({
      customerId: "c-2",
      customerName: "푸른데이터랩",
      productType: "인터넷전용회선",
      specification: "500M",
      circuitCount: 3,
      contractMonths: 36,
      parentAddress: "서울시 가상구 중심로 10",
      childAddress: "경기도 샘플시 연결로 20 3층",
    });
    expect(result.missing).toEqual([]);
  });

  it("목록에 없는 고객사는 새 고객사 이름으로 돌려준다", () => {
    const result = parseQuoteRequest(
      "[새로운상사] 인터넷전용선 100M 1회선 24개월 견적 요청",
      customers,
    );
    expect(result.fields.customerId).toBeUndefined();
    expect(result.fields.customerName).toBe("새로운상사");
    expect(result.fields.productType).toBe("인터넷전용회선");
    expect(result.fields.contractMonths).toBe(24);
  });

  it("대괄호가 없어도 글 안에 있는 기존 고객사 이름을 찾는다", () => {
    const result = parseQuoteRequest(
      "푸른데이터랩에서 전용회선 10G 문의가 왔습니다.",
      customers,
    );
    expect(result.fields.customerId).toBe("c-2");
    expect(result.fields.specification).toBe("10G");
  });

  it("속도 표기를 한 가지 모양으로 맞춘다", () => {
    const spec = (text: string) =>
      parseQuoteRequest(text, customers).fields.specification;
    expect(spec("전용회선 1Gbps 1회선")).toBe("1G");
    expect(spec("전용회선 100 M 1회선")).toBe("100M");
    expect(spec("전용회선 10g x 2")).toBe("10G");
    expect(spec("전용회선 1000M")).toBe("1G");
    expect(spec("전용회선 2.5G")).toBe("2.5G");
  });

  it("회선 수를 여러 표기에서 읽는다", () => {
    const count = (text: string) =>
      parseQuoteRequest(text, customers).fields.circuitCount;
    expect(count("1G*3회선")).toBe(3);
    expect(count("1G x 4")).toBe(4);
    expect(count("1G 2라인")).toBe(2);
    expect(count("회선 수: 5")).toBe(5);
    expect(count("1G 전용회선 문의")).toBeUndefined();
  });

  it("구간을 화살표나 '에서 ~ 까지'로 적어도 읽는다", () => {
    expect(
      parseQuoteRequest("구간: 부산 가상국사 → 대구 샘플센터, 1G", customers)
        .fields,
    ).toMatchObject({
      parentAddress: "부산 가상국사",
      childAddress: "대구 샘플센터",
    });
    expect(
      parseQuoteRequest(
        "광주 가상빌딩에서 대전 샘플타워까지 100M 전용회선",
        customers,
      ).fields,
    ).toMatchObject({
      parentAddress: "광주 가상빌딩",
      childAddress: "대전 샘플타워",
    });
  });

  it("못 찾은 항목은 채우지 않고 빠진 항목으로 알려 준다", () => {
    const result = parseQuoteRequest("견적 좀 부탁드립니다.", customers);
    expect(result.fields).toEqual({});
    expect(result.missing).toEqual([
      "고객사",
      "상품",
      "회선 규격",
      "회선 수",
      "상위국 주소",
      "하위국 주소",
      "약정기간",
    ]);
  });

  it("빈 글이면 아무것도 찾지 않는다", () => {
    expect(parseQuoteRequest("   ", customers).found).toEqual([]);
  });

  it("예시 글은 모든 항목이 채워진다", () => {
    const result = parseQuoteRequest(REQUEST_EXAMPLE, customers);
    expect(result.missing).toEqual([]);
    expect(result.fields).toMatchObject({
      customerName: "예시네트워크",
      productType: "전용회선",
      specification: "1G",
      circuitCount: 2,
      contractMonths: 36,
    });
  });
});
