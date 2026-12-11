import { describe, expect, it } from "vitest";
import { extractRfp, RFP_MAIL_EXAMPLES } from "./rfpExtract";
import { defaultSelection, selectionTotal } from "./rfp";

const today = "2026-12-11";
const read = (key: keyof typeof RFP_MAIL_EXAMPLES) =>
  extractRfp(RFP_MAIL_EXAMPLES[key], today);
const topic = (
  result: ReturnType<typeof extractRfp>,
  name: string,
  index = 0,
) => result.rfp.requirements.filter((item) => item.topic === name)[index];

describe("Dark fibre 영문 메일", () => {
  const result = read("darkFibre");
  const { rfp } = result;

  it("Path A·B 를 각각 1 FP 의 필수 경로로 읽고 대역폭은 비워 둔다", () => {
    expect(
      rfp.segments.map((s) => [
        s.name,
        s.quantity,
        s.unit,
        s.bandwidth,
        s.bundle,
      ]),
    ).toEqual([
      ["Path A", 1, "FP", "", "이원화"],
      ["Path B", 1, "FP", "", "이원화"],
    ]);
    expect(rfp.segments[0]).toMatchObject({
      service: "Dark fibre",
      aEnd: "Dogok Virtual DC",
      zEnd: "Gasan Sample DC",
    });
    expect(rfp.customerRef).toBe("RFQ-DF-0001");
  });

  it("36개월은 기본, 60개월은 비교안, IRU 는 별도 계약 방식이다", () => {
    expect(
      rfp.options.map((o) => [
        o.name,
        o.kind,
        o.contractType,
        o.contractMonths,
      ]),
    ).toEqual([
      ["36개월", "기본", "임대", 36],
      ["60개월", "요청 비교안", "임대", 60],
      ["IRU", "별도 계약 방식", "IRU", null],
    ]);
    // 금액은 지어내지 않는다.
    expect(rfp.prices).toEqual([]);
    expect(selectionTotal(rfp, defaultSelection(rfp)).mrc).toBeNull();
  });

  it("필수와 선호를 나누고, 경로 분리 조건 네 줄을 따로 남긴다", () => {
    expect(topic(result, "광섬유 종류").level).toBe("필수");
    expect(topic(result, "커넥터").level).toBe("선호");
    const separation = rfp.requirements.filter((r) => r.topic === "경로 분리");
    expect(separation.map((r) => r.sourceText)).toEqual([
      "Path A and Path B must be separated by at least 5m.",
      "Exception to the separation distance is accepted at the building entry points on both ends.",
      "No sharing of duct, sub-duct, building entry, joint closure, manhole or branch point.",
      "On the same road, use a separate duct on the opposite side.",
    ]);
    expect(separation.every((r) => r.answer === "미답변")).toBe(true);
  });

  it("한 문장에 묶인 SLA 질의를 항목별로 나눈다", () => {
    for (const name of ["가용성", "수리시간", "서비스 크레딧", "예정 작업"])
      expect(topic(result, name)).toMatchObject({ level: "질의" });
  });

  it("제출물은 요청됨으로 시작하고, 인계 때 내는 시험 결과는 따로 둔다", () => {
    expect(rfp.deliverables.map((d) => [d.name, d.phase, d.status])).toEqual([
      ["경로 KMZ", "제안", "요청됨"],
      ["예상 광손실", "제안", "요청됨"],
      ["OTDR·손실 시험 결과 (실측)", "인계", "인계 시 제출"],
    ]);
  });

  it("읽은 값마다 원문 줄을 찾아갈 수 있다", () => {
    expect(rfp.segments[0].sourceRef).toBe("메일 3행");
    expect(topic(result, "커넥터").sourceRef).toBe("메일 6행");
    expect(rfp.options[0].sourceRef).toBe("메일 11행");
  });
});

describe("공통 A-end 와 Group 세 줄", () => {
  const { rfp } = read("threeGroups");

  it("고객이 쓴 Group 이름으로 구간 3개를 만든다", () => {
    expect(
      rfp.segments.map((s) => [s.name, s.aEnd, s.zEnd, s.bandwidth]),
    ).toEqual([
      [
        "Group 1",
        "경기 과천 가상데이터센터",
        "서울 가산 예시데이터센터",
        "10G",
      ],
      ["Group 2", "경기 과천 가상데이터센터", "서울 마포 샘플센터", "10G"],
      ["Group 3", "경기 과천 가상데이터센터", "경기 평촌 가상센터", "10G"],
    ]);
  });

  it("초기 12개월 약정과 희망 RFS, 전체 비용 포함을 공통 조건으로 잇는다", () => {
    expect(rfp.options).toHaveLength(1);
    expect(rfp.options[0]).toMatchObject({
      contractMonths: 12,
      termNote: "계약기간은 초기 12개월, 이후 월 단위 자동 연장입니다.",
    });
    expect(rfp.segments.every((s) => s.desiredRfs === "2027-05-31")).toBe(true);
    expect(rfp.requirements.find((r) => r.topic === "가격 범위")).toMatchObject(
      { segmentIds: [], level: "필수" },
    );
    expect(rfp.commonTerms).toContain("2027-05-31");
  });
});

describe("100G 전용회선 두 메일", () => {
  const off = read("macsecOff");
  const through = read("macsecThrough");

  it("상위국 수와 약정이 메일마다 다르게 남는다", () => {
    expect(off.rfp.segments.map((s) => s.aEnd)).toEqual([
      "서울 가산 예시데이터센터",
      "서울 마포 샘플센터",
      "경기 평촌 가상센터",
    ]);
    expect(through.rfp.segments).toHaveLength(2);
    expect(off.rfp.segments[0]).toMatchObject({
      zEnd: "경기 판교 가상캠퍼스",
      bandwidth: "100G",
      service: "전용회선",
    });
    expect(off.rfp.options.map((o) => o.contractMonths)).toEqual([12, 24]);
    expect(through.rfp.options.map((o) => o.contractMonths)).toEqual([12]);
  });

  it("MACsec 미적용은 제외, 투과 필요는 필수로 읽는다", () => {
    expect(topic(off, "MACsec")).toMatchObject({
      level: "제외",
      sourceText: "MACsec 미적용입니다.",
    });
    expect(topic(through, "MACsec")).toMatchObject({ level: "필수" });
  });

  it("한 줄에 든 전송 방식과 장비 제외를 따로 읽는다", () => {
    expect(topic(through, "전송 방식")).toMatchObject({ level: "필수" });
    expect(topic(through, "장비 제약")).toMatchObject({ level: "제외" });
    expect(topic(off, "장비 제약")).toBeUndefined();
    expect(topic(off, "납기")).toMatchObject({ level: "질의" });
  });

  it("MTU 는 분명하면 요구값으로, 모호하면 원문 그대로 확인 대상으로 둔다", () => {
    expect(topic(off, "MTU")).toMatchObject({
      requestedValue: "9216 이상",
      answer: "미답변",
    });
    expect(topic(through, "MTU")).toMatchObject({
      requestedValue: "9216/9248 이상",
      answer: "고객 확인 필요",
    });
    expect(through.rfp.questions.map((q) => q.sourceText)).toContain(
      "MTU 9216/9248 이상",
    );
    expect(off.rfp.questions).toHaveLength(0);
  });
});

describe("해외 트래픽과 DC 간 연결", () => {
  const { rfp } = read("traffic");

  it("단가 구간 네 개와 초기 검토 두 개를 따로 둔다", () => {
    const tiers = rfp.rateCards?.[0].tiers ?? [];
    expect(tiers.map((t) => [t.commit, t.initialReview, t.unitPrice])).toEqual([
      ["1G", false, null],
      ["5G", true, null],
      ["10G", true, null],
      ["20G", false, null],
    ]);
  });

  it("중국은 별도 옵션, 800G 는 장래 확장, 2포트·4포트는 하나만 고르는 대안이다", () => {
    expect(
      rfp.segments.map((s) => [s.name, s.role, s.choiceGroup ?? ""]),
    ).toEqual([
      ["해외 트래픽", "필수", ""],
      ["중국 트래픽", "추가 옵션", ""],
      ["100G × 2포트", "대안", "포트 구성"],
      ["100G × 4포트", "대안", "포트 구성"],
      ["800G 확장", "장래 확장", ""],
    ]);
    expect(
      rfp.segments
        .filter((s) => s.choiceGroup)
        .map((s) => [s.portSpeed, s.quantity, s.unit, s.totalCapacity]),
    ).toEqual([
      ["100G", 2, "포트", "200G"],
      ["100G", 4, "포트", "400G"],
    ]);
    expect(defaultSelection(rfp).segmentIds).toHaveLength(2);
  });

  it("측정 후 조정은 질의로, 받지 못한 국가별 비중은 확인할 질문으로 남긴다", () => {
    expect(rfp.requirements.find((r) => r.topic === "commit 조정")?.level).toBe(
      "질의",
    );
    expect(rfp.questions.map((q) => q.text).join(" ")).toContain("국가별");
    // "1개월 이상 실측"을 약정 1개월로 읽지 않는다.
    expect(rfp.options).toHaveLength(0);
  });
});

describe("읽지 못한 것", () => {
  it("규칙에 걸리지 않은 줄은 버리지 않고 돌려준다", () => {
    const result = extractRfp(
      "안녕하세요.\n상위국: 서울 가상센터\n하위국: 부산 예시센터\n특수 조건은 첨부 참조 바랍니다.",
      today,
    );
    expect(result.unread.map((line) => line.text)).toContain(
      "특수 조건은 첨부 참조 바랍니다.",
    );
    expect(result.rfp.segments).toHaveLength(1);
  });

  it("구간을 찾지 못하면 빈 요청과 원문 줄을 준다", () => {
    const result = extractRfp("견적 부탁드립니다.", today);
    expect(result.rfp.segments).toHaveLength(0);
    expect(result.unread).toHaveLength(1);
  });
});
