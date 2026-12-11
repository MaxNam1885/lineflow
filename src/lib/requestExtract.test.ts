import { describe, expect, it } from "vitest";
import { extractRequest } from "./requestExtract";
import { REQUEST_EXAMPLE } from "./requestParser";

const customers = [
  { id: "c-1", name: "가상넷솔루션" },
  { id: "c-2", name: "푸른데이터랩" },
  { id: "c-3", name: "푸른데이터랩 부산지사" },
  { id: "c-4", name: "(주)한빛유통" },
];

describe("고객 요청 글을 양식 값으로 바꾸기", () => {
  it("예시 글에서 여섯 항목이 양식의 선택값으로 들어간다", () => {
    const result = extractRequest(REQUEST_EXAMPLE, customers);
    expect(result.values).toEqual({
      productType: "전용회선",
      specification: "1G",
      circuitCount: 2,
      contractMonths: 36,
      parentAddress: "서울시 가상구 중심로 100 예시데이터센터",
      childAddress: "경기도 샘플시 연결로 200 예시캠퍼스",
    });
    expect(result.customer).toEqual({
      readName: "예시네트워크",
      exact: undefined,
      candidates: [],
    });
    expect(result.uncertain).toEqual([]);
    expect(result.missing).toEqual([]);
  });

  it("흔한 표기를 앱의 선택값으로 맞춘다", () => {
    expect(
      extractRequest("전용회선 1 Gbps, 약정 3년", customers).values,
    ).toMatchObject({ specification: "1G", contractMonths: 36 });
    expect(
      extractRequest("인터넷전용 100메가 1회선 계약기간 5년", customers).values,
    ).toMatchObject({
      productType: "인터넷전용회선",
      specification: "100M",
      contractMonths: 60,
    });
    expect(
      extractRequest("전용선 1000Mbps 24개월", customers).values,
    ).toMatchObject({ specification: "1G", contractMonths: 24 });
  });

  it("선택 목록에 없는 규격과 약정은 채우지 않고 확인 항목으로 알린다", () => {
    const result = extractRequest("전용회선 2.5G 1회선 약정 18개월", customers);
    expect(result.values.specification).toBeUndefined();
    expect(result.values.contractMonths).toBeUndefined();
    expect(result.uncertain.map((item) => item.label)).toEqual([
      "회선 규격",
      "약정기간",
    ]);
  });
});

describe("고객사 고르기", () => {
  it("이름이 정확히 하나와 같으면 그 고객사를 고른다", () => {
    const result = extractRequest("[가상넷솔루션] 전용회선 1G 견적", customers);
    expect(result.customer.exact).toEqual({ id: "c-1", name: "가상넷솔루션" });
    expect(result.uncertain).toEqual([]);
  });

  it("(주) 같은 표기 차이는 같은 회사로 본다", () => {
    expect(
      extractRequest("고객사: 주식회사 한빛유통", customers).customer.exact?.id,
    ).toBe("c-4");
  });

  it("비슷한 이름이 여럿이면 고르지 않고 후보로 돌려준다", () => {
    const result = extractRequest("[푸른데이터] 전용회선 1G 견적", customers);
    expect(result.customer.exact).toBeUndefined();
    expect(result.customer.candidates.map((c) => c.id)).toEqual(["c-2", "c-3"]);
    expect(result.uncertain.map((item) => item.label)).toContain("고객사");
  });

  it("정확히 같은 이름이 있어도 비슷한 이름은 다른 후보로 함께 보여 준다", () => {
    const result = extractRequest("[푸른데이터랩] 전용회선 견적", customers);
    expect(result.customer.exact?.id).toBe("c-2");
    expect(result.customer.candidates.map((c) => c.id)).toEqual(["c-3"]);
  });

  it("글에 기존 고객사가 둘 이상 나오면 고르지 않는다", () => {
    const result = extractRequest(
      "가상넷솔루션 건으로 푸른데이터랩 센터까지 전용회선 1G",
      customers,
    );
    expect(result.customer.exact).toBeUndefined();
    expect(result.customer.candidates.length).toBeGreaterThan(1);
  });

  it("고객사를 못 읽으면 아무도 고르지 않는다", () => {
    const result = extractRequest("전용회선 1G 2회선 36개월", customers);
    expect(result.customer).toEqual({
      readName: undefined,
      exact: undefined,
      candidates: [],
    });
    expect(result.missing).toContain("고객사");
  });
});

describe("설치 주소의 방향", () => {
  it("상위국·하위국이라고 적혀 있으면 각각 채운다", () => {
    const result = extractRequest(
      "상위국: 서울시 가상구 1\n하위국: 경기도 샘플시 2",
      customers,
    );
    expect(result.values).toMatchObject({
      parentAddress: "서울시 가상구 1",
      childAddress: "경기도 샘플시 2",
    });
    expect(result.looseAddresses).toEqual([]);
  });

  it("주소가 하나뿐이면 채우지 않고 어디에 넣을지 고르게 한다", () => {
    const result = extractRequest(
      "전용회선 1G 1회선\n설치 주소: 부산시 예시구 바다로 3",
      customers,
    );
    expect(result.values.parentAddress).toBeUndefined();
    expect(result.values.childAddress).toBeUndefined();
    expect(result.looseAddresses).toEqual(["부산시 예시구 바다로 3"]);
    expect(result.uncertain.map((item) => item.label)).toContain("설치 주소");
  });

  it("'A ~ B' 구간은 순서대로 넣되 방향을 확인하라고 알린다", () => {
    const result = extractRequest(
      "서울 가상센터 ~ 판교 샘플IDC 전용회선 1G",
      customers,
    );
    expect(result.values).toMatchObject({
      parentAddress: "서울 가상센터",
      childAddress: "판교 샘플IDC",
    });
    expect(result.uncertain.map((item) => item.label)).toContain(
      "상위국·하위국 방향",
    );
  });
});

describe("모호한 약정", () => {
  it("약정이 두 가지로 적혀 있으면 채우지 않고 후보를 준다", () => {
    const result = extractRequest(
      "[가상넷솔루션] 전용회선 1G 1회선, 약정 3년 또는 5년으로 각각 견적 부탁드립니다.",
      customers,
    );
    expect(result.values.contractMonths).toBeUndefined();
    expect(result.contractCandidates).toEqual([36, 60]);
    expect(result.uncertain.map((item) => item.label)).toContain("약정기간");
  });
});
