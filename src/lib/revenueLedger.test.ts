import { describe, expect, it } from "vitest";
import {
  filterRevenue,
  parseRevenueTable,
  summarizeRevenue,
} from "./revenueLedger";
import { createSampleRevenueTable } from "./revenueSample";

const HEADER = [
  "선택",
  "매출월",
  "본부",
  "수정부서",
  "부서",
  "영업담당자",
  "고객사",
  "회선매출",
  "매출구분",
  "고객구분",
  "납부자번호",
  "회선번호",
  "금액",
  "상위국",
  "하위국",
  "회선규격",
  "임차구분",
  "임차비",
];
const row = (over: Record<string, unknown> = {}) => {
  const base: Record<string, unknown> = {
    매출월: "2026-11",
    본부: "가상영업부문",
    수정부서: "기업",
    부서: "가상1그룹",
    영업담당자: "담당자A",
    고객사: "가상넷솔루션",
    회선매출: 1000000,
    매출구분: "전용회선",
    고객구분: "일반기업",
    납부자번호: 50000001,
    회선번호: "T-0001",
    금액: 1000000,
    상위국: "가상국사A",
    하위국: "가상고객A",
    회선규격: "1G",
    임차구분: "자가망",
    임차비: 0,
    ...over,
  };
  return HEADER.map((name) => base[name] ?? null);
};

describe("매출 파일 읽기", () => {
  it("전용회선과 인터넷전용선만 남기고 나머지는 종류별로 센다", () => {
    const result = parseRevenueTable([
      HEADER,
      row(),
      row({ 매출구분: "인터넷전용선", 회선번호: "T-0002" }),
      row({ 매출구분: "AMI", 회선번호: "T-0003" }),
      row({ 매출구분: "배전지능화", 회선번호: "T-0004" }),
      row({ 매출구분: "배전지능화", 회선번호: "T-0005" }),
    ]);
    expect(result.missingColumns).toEqual([]);
    expect(result.totalRows).toBe(5);
    expect(result.lines.map((line) => line.kind)).toEqual([
      "전용회선",
      "인터넷전용선",
    ]);
    expect(result.excluded).toEqual({ AMI: 1, 배전지능화: 2 });
  });

  it("머리글 위에 빈 행이나 제목 행이 있어도 머리글을 찾는다", () => {
    const result = parseRevenueTable([[], ["11월 매출 자료"], HEADER, row()]);
    expect(result.lines).toHaveLength(1);
  });

  it("필수 항목이 없으면 빠진 항목 이름을 알려 주고 줄은 만들지 않는다", () => {
    const result = parseRevenueTable([
      ["매출구분", "고객사"],
      ["전용회선", "가상넷솔루션"],
    ]);
    expect(result.lines).toEqual([]);
    expect(result.missingColumns).toEqual(["회선번호", "금액"]);
  });

  it("매출월을 엑셀 날짜 숫자, 날짜, 글자 어느 쪽이든 YYYY-MM으로 바꾼다", () => {
    const result = parseRevenueTable([
      HEADER,
      row({ 매출월: 46327 }), // 2026-11-01
      row({ 매출월: new Date(Date.UTC(2026, 10, 1)) }),
      row({ 매출월: "2026-11-01" }),
      row({ 매출월: "202611" }),
    ]);
    expect(result.lines.map((line) => line.month)).toEqual([
      "2026-11",
      "2026-11",
      "2026-11",
      "2026-11",
    ]);
  });

  it("부서는 수정부서를 먼저 쓰고, 비어 있으면 부서를 쓴다", () => {
    const result = parseRevenueTable([
      HEADER,
      row({ 수정부서: "글로벌", 부서: "가상2그룹" }),
      row({ 수정부서: null, 부서: "가상2그룹" }),
    ]);
    expect(result.lines.map((line) => line.department)).toEqual([
      "글로벌",
      "가상2그룹",
    ]);
  });

  it("임차망은 금액에서 임차비를 뺀 값이 마진이다", () => {
    const [line] = parseRevenueTable([
      HEADER,
      row({ 임차구분: "임차망", 임차비: 400000 }),
    ]).lines;
    expect(line.leaseType).toBe("임차망");
    expect(line.margin).toBe(600000);
    expect(line.issues).toEqual([]);
  });

  it("쉼표가 들어간 글자 금액도 숫자로 읽는다", () => {
    const [line] = parseRevenueTable([
      HEADER,
      row({ 금액: "1,250,000", 회선매출: "1,250,000" }),
    ]).lines;
    expect(line.amount).toBe(1250000);
    expect(line.issues).toEqual([]);
  });

  it("확인이 필요한 줄에 사유를 붙인다", () => {
    const lines = parseRevenueTable([
      HEADER,
      row({ 금액: "미정" }),
      row({ 금액: -300000, 회선매출: -300000 }),
      row({ 금액: 900000, 회선매출: 1000000 }),
      row({ 임차구분: null }),
      row({ 임차구분: "임차망", 임차비: 0 }),
      row({ 임차구분: "임차망", 임차비: 1500000 }),
    ]).lines;
    expect(lines.map((line) => line.issues)).toEqual([
      ["금액 확인 필요"],
      ["음수 금액"],
      ["회선매출과 금액 불일치"],
      ["임차구분 미기재"],
      ["임차망인데 임차비 없음"],
      ["임차비가 금액보다 큼"],
    ]);
  });
});

describe("매출 합산", () => {
  const lines = parseRevenueTable([
    HEADER,
    row({ 고객사: "가상넷솔루션", 금액: 1000000, 회선매출: 1000000 }),
    row({
      고객사: "가상넷솔루션",
      금액: 500000,
      회선매출: 500000,
      임차구분: "임차망",
      임차비: 200000,
    }),
    row({
      고객사: "푸른데이터랩",
      매출구분: "인터넷전용선",
      금액: 300000,
      회선매출: 300000,
      영업담당자: "담당자B",
    }),
    row({ 고객사: "푸른데이터랩", 금액: "미정" }),
  ]).lines;

  it("금액을 읽지 못한 줄은 합계에서 빼고 확인 필요로 센다", () => {
    const summary = summarizeRevenue(lines);
    expect(summary.total).toEqual({
      key: "전체",
      count: 3,
      revenue: 1800000,
      leaseCost: 200000,
      margin: 1600000,
      marginRate: 88.9,
    });
    expect(summary.lineCount).toBe(4);
    expect(summary.issueCount).toBe(1);
  });

  it("고객사별 합계를 매출이 큰 순서로 돌려준다", () => {
    const summary = summarizeRevenue(lines);
    expect(summary.byCustomer.map((g) => [g.key, g.count, g.revenue])).toEqual([
      ["가상넷솔루션", 2, 1500000],
      ["푸른데이터랩", 1, 300000],
    ]);
    expect(summary.byKind.map((g) => [g.key, g.revenue])).toEqual([
      ["전용회선", 1500000],
      ["인터넷전용선", 300000],
    ]);
  });

  it("매출이 0 이하면 마진율은 비운다", () => {
    const summary = summarizeRevenue(
      parseRevenueTable([HEADER, row({ 금액: 0, 회선매출: 0 })]).lines,
    );
    expect(summary.total.marginRate).toBeNull();
  });

  it("담당자, 부서, 상품, 확인 필요, 검색어로 거른다", () => {
    expect(filterRevenue(lines, { owner: "담당자B" })).toHaveLength(1);
    expect(filterRevenue(lines, { kind: "전용회선" })).toHaveLength(3);
    expect(filterRevenue(lines, { issuesOnly: true })).toHaveLength(1);
    expect(filterRevenue(lines, { search: "푸른" })).toHaveLength(2);
    expect(filterRevenue(lines, { department: "없는부서" })).toHaveLength(0);
  });
});

describe("가상 매출 파일", () => {
  it("실제 파일과 같은 머리글이고, 제외 대상과 확인 필요 줄을 포함한다", () => {
    const result = parseRevenueTable(createSampleRevenueTable("2026-11"));
    expect(result.missingColumns).toEqual([]);
    expect(result.lines.length).toBeGreaterThanOrEqual(40);
    expect(result.excluded.AMI).toBeGreaterThan(0);
    expect(result.excluded.배전지능화).toBeGreaterThan(0);
    expect(result.lines.every((line) => line.month === "2026-11")).toBe(true);
    expect(summarizeRevenue(result.lines).issueCount).toBeGreaterThanOrEqual(4);
  });

  it("같은 달이면 항상 같은 내용을 만든다", () => {
    expect(createSampleRevenueTable("2026-11")).toEqual(
      createSampleRevenueTable("2026-11"),
    );
  });
});
