import { describe, expect, it } from "vitest";
import {
  answerRequirement,
  applyAmendment,
  awardContracts,
  compareOptions,
  customerSnapshot,
  defaultSelection,
  diffRfp,
  expectedContractCount,
  leadTimeText,
  recordAward,
  requirementsFor,
  selectionProblems,
  selectionTotal,
  setDeliverable,
  setSegmentStatus,
  syncQuoteFromRfp,
} from "./rfp";
import {
  ctapSample,
  darkFibreSample,
  macsecOffSample,
  macsecThroughSample,
  nttSample,
  threeSegmentSample,
  trafficSample,
} from "./rfpSamples";
import { reducer } from "./appReducer";
import type { AppData, Quote, Rfp } from "../types";

const today = "2026-12-11";
const quoteOf = (rfp: Rfp, id = "q-rfp"): Quote =>
  syncQuoteFromRfp({
    id,
    quoteNumber: "Q-2026-900",
    customerId: "cust-1",
    productType: "전용회선",
    parentAddress: "",
    childAddress: "",
    specification: "",
    circuitCount: 1,
    contractMonths: 36,
    monthlyPrice: 0,
    monthlyCost: 0,
    investmentCost: 0,
    entered: { monthlyPrice: false, monthlyCost: false, investmentCost: false },
    status: "견적요청",
    quoteDate: today,
    lastContactDate: "",
    nextFollowUpDate: "",
    memo: "",
    createdAt: today,
    updatedAt: today,
    rfp,
  });
const state = (quote: Quote): AppData => ({
  customers: [],
  quotes: [quote],
  circuits: [],
  targetMargin: 30,
});

describe("1. Dark fibre: 필수 경로 2개와 가격안", () => {
  const { rfp } = darkFibreSample(today);

  it("Path A·B 두 구간이 생기고 각각 1 FP 다", () => {
    expect(
      rfp.segments.map((s) => [s.name, s.quantity, s.unit, s.bandwidth]),
    ).toEqual([
      ["Path A", 1, "FP", ""],
      ["Path B", 1, "FP", ""],
    ]);
  });

  it("36개월안은 A 와 B 만 더한다. 60개월·IRU 금액은 섞이지 않는다", () => {
    const total = selectionTotal(rfp, defaultSelection(rfp));
    expect(total.option?.name).toBe("36개월");
    expect(total.lines.map((line) => line.mrc)).toEqual([4200000, 4800000]);
    expect(total.mrc).toBe(9000000);
    expect(total.nrc).toBe(6500000);
    expect(total.contractValue).toBe(9000000 * 36 + 6500000);
    expect(total.iruFee).toBeNull();
  });

  it("경로 하나만 골라도 함께 제공해야 하는 다른 경로가 따라온다", () => {
    const total = selectionTotal(rfp, {
      optionId: "m60",
      segmentIds: ["path-a"],
    });
    expect(total.lines.map((line) => line.segment.name)).toEqual([
      "Path A",
      "Path B",
    ]);
    expect(total.mrc).toBe(8000000);
  });

  it("가격안은 나란히 견주고, IRU 는 사용권 대가와 유지관리비를 따로 준다", () => {
    const [m36, m60, iru] = compareOptions(rfp, ["path-a", "path-b"]);
    expect([m36.mrc, m60.mrc]).toEqual([9000000, 8000000]);
    expect(iru.mrc).toBe(0);
    expect(iru.contractValue).toBeNull();
    expect(iru.iruFee).toBe(385000000);
    expect(iru.omFeeYearly).toBe(19000000);
  });

  it("견적 요약 금액은 고른 가격안 하나의 합이다", () => {
    const quote = quoteOf(rfp);
    expect([
      quote.monthlyPrice,
      quote.circuitCount,
      quote.contractMonths,
    ]).toEqual([9000000, 1, 36]);
    const sixty = quoteOf({
      ...rfp,
      selection: { optionId: "m60", segmentIds: ["path-a", "path-b"] },
    });
    expect([sixty.monthlyPrice, sixty.contractMonths]).toEqual([8000000, 60]);
  });

  it("경로 분리 조건은 하나씩 따로 남고, 한 조건의 답이 다른 조건으로 번지지 않는다", () => {
    const separation = rfp.requirements.filter((r) => r.topic === "경로 분리");
    expect(separation).toHaveLength(4);
    const answered = answerRequirement(rfp, "sep-entry", {
      answer: "부분 동의",
      offeredValue: "진입 지점 30m 구간은 2m 이격",
      reason: "건물 인입구가 하나",
    });
    expect(
      answered.requirements
        .filter((r) => r.topic === "경로 분리")
        .map((r) => r.answer),
    ).toEqual(["미답변", "부분 동의", "미답변", "미답변"]);
  });

  it("필수와 선호를 구분한다", () => {
    expect(rfp.requirements.find((r) => r.id === "connector")?.level).toBe(
      "선호",
    );
    expect(rfp.requirements.find((r) => r.id === "fibre")?.level).toBe("필수");
  });

  it("실제 자료가 없으면 KMZ 를 첨부 완료로 바꾸지 못한다", () => {
    expect(() => setDeliverable(rfp, "kmz", "첨부 완료")).toThrow(RangeError);
    const done = setDeliverable(rfp, "kmz", "첨부 완료", "pathA_B.kmz");
    expect(done.deliverables[0]).toMatchObject({
      status: "첨부 완료",
      fileName: "pathA_B.kmz",
    });
    // 개통 뒤에 내는 실측 결과는 제안 단계 자료와 다른 줄이다.
    expect(rfp.deliverables.find((d) => d.id === "otdr")).toMatchObject({
      phase: "인계",
      status: "인계 시 제출",
    });
  });
});

describe("2. 공통 A-end 와 B-end 세 곳", () => {
  const { rfp } = threeSegmentSample(today);

  it("한 요청 안에 구간 3개가 고객이 쓴 이름대로 남는다", () => {
    expect(
      rfp.segments.map((s) => [s.name, s.aEnd === rfp.segments[0].aEnd]),
    ).toEqual([
      ["Group 1", true],
      ["Group 2", true],
      ["Group 3", true],
    ]);
    expect(new Set(rfp.segments.map((s) => s.zEnd)).size).toBe(3);
  });

  it("이미 포함된 크로스커넥트는 합계에 다시 더하지 않는다", () => {
    expect(selectionTotal(rfp, defaultSelection(rfp)).mrc).toBe(
      3100000 + 3400000 + 2900000,
    );
  });

  it("공통 조건은 세 구간 모두에, 예외는 그 구간에만 적용한다", () => {
    expect(requirementsFor(rfp, "g2").map((r) => r.id)).toEqual([
      "all-in",
      "term",
    ]);
    const withException: Rfp = {
      ...rfp,
      requirements: rfp.requirements.map((r) =>
        r.id === "all-in" ? { ...r, exceptSegmentIds: ["g3"] } : r,
      ),
    };
    expect(requirementsFor(withException, "g3").map((r) => r.id)).toEqual([
      "term",
    ]);
    expect(requirementsFor(withException, "g1")).toHaveLength(2);
  });

  it("기준 사건이 있는 리드타임은 날짜로 바꾸지 않는다", () => {
    expect(leadTimeText(rfp.segments[2].supplierLeadTime)).toBe(
      "계약 체결 후 8주",
    );
    expect(rfp.segments[2].supplierLeadTime?.date).toBeUndefined();
    expect(rfp.segments[2].desiredRfs).toBe("2027-05-31");
  });

  it("한 구간만 수주하면 그 구간만 계약으로 넘어간다", () => {
    const quote = quoteOf(rfp);
    const award = { optionId: "m12", segmentIds: ["g2"] };
    const contracts = awardContracts(quote, award, [], today);
    expect(contracts).toHaveLength(1);
    expect(contracts[0]).toMatchObject({
      rfpSegmentId: "g2",
      childAddress: "서울 마포 샘플센터",
      monthlyPrice: 3400000,
      contractMonths: 12,
      status: "개통대기",
    });
    const won = { ...quote, rfp: recordAward(rfp, award) };
    expect(won.rfp?.segments.map((s) => s.status)).toEqual([
      "접수",
      "수주",
      "접수",
    ]);
    expect(expectedContractCount(won)).toBe(1);
    // 같은 요청을 다시 보내도 계약은 하나다.
    const once = reducer(state(won), {
      type: "addCircuitsForQuote",
      quote: won,
      circuits: contracts,
    });
    const twice = reducer(once, {
      type: "addCircuitsForQuote",
      quote: won,
      circuits: awardContracts(won, award, [], today),
    });
    expect(twice.circuits).toHaveLength(1);
    expect(awardContracts(won, award, twice.circuits, today)).toHaveLength(0);
  });

  it("구간별로 NO BID 를 적으면 그 구간은 합계와 수주에서 빠진다", () => {
    const noBid = setSegmentStatus(rfp, "g3", "NO BID", "제공 구간 아님");
    expect(selectionTotal(noBid, defaultSelection(noBid)).mrc).toBe(6500000);
    expect(
      selectionProblems(noBid, { optionId: "m12", segmentIds: ["g3"] }),
    ).toHaveLength(1);
  });
});

describe("3. MACsec 미적용안과 투과 필수안", () => {
  const off = macsecOffSample(today).rfp;
  const through = macsecThroughSample(today).rfp;
  const text = (rfp: Rfp, id: string) =>
    rfp.requirements.find((r) => r.id === id);

  it("두 요청의 조건이 서로 섞이지 않는다", () => {
    expect([off.segments.length, through.segments.length]).toEqual([3, 2]);
    expect(off.options.map((o) => o.contractMonths)).toEqual([12, 24]);
    expect(through.options.map((o) => o.contractMonths)).toEqual([12]);
    expect(text(off, "macsec")).toMatchObject({
      sourceText: "MACsec 미적용",
      level: "제외",
    });
    expect(text(through, "macsec")).toMatchObject({
      sourceText: "MACsec 투과 필요",
      level: "필수",
    });
    expect(text(off, "no-ptn")).toBeUndefined();
    expect(text(through, "no-ptn")?.sourceText).toContain("PTN");
    expect(text(through, "ptn")).toBeUndefined();
  });

  it("모호한 MTU 는 원문을 그대로 두고 고객 확인 필요로 남긴다", () => {
    expect(text(off, "mtu")?.requestedValue).toBe("9216 이상");
    expect(text(through, "mtu")).toMatchObject({
      sourceText: "MTU 9216/9248 이상",
      requestedValue: "9216/9248 이상",
      answer: "고객 확인 필요",
    });
    expect(text(through, "mtu")?.offeredValue).toBeUndefined();
  });

  it("상위국 변경은 담당자가 적용해야 바뀌고, 다른 구간은 그대로다", () => {
    expect(through.segments[1].aEnd).toBe("서울 마포 샘플센터");
    const snapshot = customerSnapshot(through);
    const applied = applyAmendment(through, "amend-1", today);
    expect(applied.segments.map((s) => s.aEnd)).toEqual([
      "서울 가산 예시데이터센터",
      "경기 평촌 가상센터",
    ]);
    expect(applied.segments.map((s) => s.status)).toEqual([
      "접수",
      "기술 검토",
    ]);
    expect(applied.amendments?.[0].appliedAt).toBe(today);
    // 이미 낸 발송본에는 당시 조건이 남는다.
    expect(snapshot.segments[1].aEnd).toBe("서울 마포 샘플센터");
    expect(diffRfp(snapshot, applied)).toContain(
      "상위국 2 A-end: 서울 마포 샘플센터 → 경기 평촌 가상센터",
    );
    expect(applyAmendment(applied, "amend-1", "2026-12-20")).toBe(applied);
  });
});

describe("4. NTT 형식: 같은 Line ID 두 행", () => {
  const { rfp } = nttSample(today);

  it("서비스 하나에 12개월·36개월 가격안 두 개로 보인다", () => {
    expect(rfp.segments).toHaveLength(1);
    expect(rfp.segments[0]).toMatchObject({ externalId: "1001", zEnd: "" });
    const [m12, m36] = compareOptions(rfp, ["line-1"]);
    expect([m12.option?.currency, m12.mrc, m12.nrc]).toEqual([
      "USD",
      1450,
      500,
    ]);
    expect([m36.mrc, m36.nrc]).toEqual([1180, 0]);
    expect(rfp.prices.map((p) => p.externalId)).toEqual([
      "1001-12M",
      "1001-36M",
    ]);
  });

  it("36개월안을 수주하면 계약은 하나다", () => {
    const quote = quoteOf(rfp);
    const contracts = awardContracts(
      quote,
      { optionId: "m36", segmentIds: ["line-1"] },
      [],
      today,
    );
    expect(contracts).toHaveLength(1);
    expect(contracts[0]).toMatchObject({
      contractMonths: 36,
      monthlyPrice: 1180,
      currency: "USD",
      childAddress: "",
    });
  });

  it("원화가 아닌 가격안은 원화 수익률 계산에 넣지 않는다", () => {
    expect(quoteOf(rfp).entered?.monthlyPrice).toBe(false);
  });
});

describe("5. CTAP 형식: 요구값과 제안값", () => {
  const { rfp } = ctapSample(today);

  it("요구 99.9%, 제안 99.4%, 부분 동의 사유가 함께 남는다", () => {
    expect(rfp.requirements[0]).toMatchObject({
      requestedValue: "99.9%",
      offeredValue: "99.4%",
      answer: "부분 동의",
    });
    expect(rfp.requirements[0].reason).toBeTruthy();
  });

  it("동의로 답해도 고객 요구값을 공급자 값으로 옮겨 적지 않는다", () => {
    const agreed = answerRequirement(rfp, "credit", { answer: "동의" });
    expect(agreed.requirements[1].offeredValue).toBeUndefined();
    expect(() =>
      answerRequirement(rfp, "delay", { answer: "부분 동의" }),
    ).toThrow(RangeError);
  });

  it("NO BID 구간은 합계에 넣지 않고, 값이 빈 별도 항목은 0원으로 치지 않는다", () => {
    const total = selectionTotal(rfp, defaultSelection(rfp));
    expect(total.lines.map((line) => line.segment.name)).toEqual(["POP 1"]);
    expect(total.mrc).toBeNull();
    expect(total.missing).toContain("POP 1: 월 요금(MRC) 미정");
  });
});

describe("6. 해외 트래픽과 DC 간 연결", () => {
  const { rfp } = trafficSample(today);

  it("단가 구간 네 개와 초기 검토 두 구간이 따로 남는다", () => {
    const tiers = rfp.rateCards?.[0].tiers ?? [];
    expect(tiers.map((t) => t.commit)).toEqual(["1G", "5G", "10G", "20G"]);
    expect(tiers.filter((t) => t.initialReview).map((t) => t.commit)).toEqual([
      "5G",
      "10G",
    ]);
    expect(tiers.every((t) => t.unitPrice === null)).toBe(true);
  });

  it("중국은 별도 옵션, 800G 는 장래 확장이라 기본 구성에 들어가지 않는다", () => {
    const ids = defaultSelection(rfp).segmentIds;
    expect(ids).toEqual(["intl", "dc-2"]);
    expect(rfp.segments.find((s) => s.id === "china")?.role).toBe("추가 옵션");
    expect(
      selectionProblems(rfp, { optionId: "m36", segmentIds: ["inet-800"] }),
    ).toHaveLength(1);
  });

  it("100G × 2포트와 × 4포트는 따로 보이고 함께 더하지 않는다", () => {
    const two = selectionTotal(rfp, { optionId: "m36", segmentIds: ["dc-2"] });
    const four = selectionTotal(rfp, { optionId: "m36", segmentIds: ["dc-4"] });
    expect([two.mrc, four.mrc]).toEqual([10000000, 18400000]);
    expect(
      rfp.segments
        .filter((s) => s.choiceGroup === "dc-ports")
        .map((s) => [
          s.portSpeed,
          s.quantity,
          s.totalCapacity,
          s.residualOnFailure,
        ]),
    ).toEqual([
      ["100G", 2, "200G", undefined],
      ["100G", 4, "400G", undefined],
    ]);
    expect(
      selectionProblems(rfp, {
        optionId: "m36",
        segmentIds: ["dc-2", "dc-4"],
      }),
    ).toHaveLength(1);
  });

  it("측정 후 조정 조건과 국가별 비중 질문이 남는다", () => {
    expect(rfp.requirements.find((r) => r.id === "adjust")?.level).toBe("질의");
    expect(rfp.questions[0]).toMatchObject({ to: "고객", resolved: false });
  });
});

describe("고객 문서에 담는 사본", () => {
  it("사내 원가·투자비와 원문은 빠진다", () => {
    const { rfp } = darkFibreSample(today);
    const internal: Rfp = {
      ...rfp,
      prices: rfp.prices.map((p) => ({
        ...p,
        monthlyCost: 1000000,
        investment: 50000000,
      })),
      sources: [
        {
          id: "s1",
          kind: "메일",
          name: "요청 메일",
          receivedAt: today,
          text: "원문",
        },
      ],
    };
    const text = JSON.stringify(customerSnapshot(internal));
    expect(text).not.toContain("monthlyCost");
    expect(text).not.toContain("investment");
    expect(text).not.toContain("원문");
    const quote = quoteOf(internal);
    expect([quote.monthlyCost, quote.investmentCost]).toEqual([
      2000000, 100000000,
    ]);
  });
});
