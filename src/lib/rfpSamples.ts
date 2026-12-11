/**
 * 여러 구간 요청의 가상 사례. 화면 시연과 테스트가 같이 쓴다.
 * 고객사·주소·금액은 모두 지어낸 값이다. 실제 요청 메일의 "모양"만 따랐다.
 */
import type {
  Rfp,
  RfpOption,
  RfpPrice,
  RfpRequirement,
  RfpSegment,
} from "../types";
import { emptyRfp } from "./rfp";

const segment = (
  id: string,
  name: string,
  rest: Partial<RfpSegment> & Pick<RfpSegment, "service" | "aEnd">,
): RfpSegment => ({
  id,
  name,
  zEnd: "",
  quantity: 1,
  unit: "회선",
  bandwidth: "",
  role: "필수",
  status: "접수",
  ...rest,
});
const option = (
  id: string,
  name: string,
  contractMonths: number | null,
  rest: Partial<RfpOption> = {},
): RfpOption => ({
  id,
  name,
  kind: "기본",
  contractType: "임대",
  contractMonths,
  currency: "KRW",
  ...rest,
});
const price = (
  segmentId: string,
  optionId: string,
  mrc: number | null,
  nrc: number | null,
  rest: Partial<RfpPrice> = {},
): RfpPrice => ({
  segmentId,
  optionId,
  basis: "per 회선",
  perUnit: true,
  mrc,
  nrc,
  tax: "별도",
  ...rest,
});
const need = (
  id: string,
  topic: string,
  sourceText: string,
  rest: Partial<RfpRequirement> = {},
): RfpRequirement => ({
  id,
  topic,
  sourceText,
  level: "필수",
  segmentIds: [],
  answer: "미답변",
  ...rest,
});

export interface RfpSample {
  key: string;
  title: string;
  customerName: string;
  rfp: Rfp;
}

/** A. Dark fibre, 물리 경로 이원화 */
export function darkFibreSample(today: string): RfpSample {
  const ends = {
    service: "Dark fibre",
    aEnd: "서울 도곡 가상데이터센터",
    zEnd: "서울 가산 예시데이터센터",
    quantity: 1,
    unit: "FP" as const,
    bundle: "이원화",
    handoff: "양 끝 패치패널 (고객 케이지·캐비닛)",
  };
  const perFp = { basis: "per FP", perUnit: true };
  return {
    key: "dark-fibre",
    title: "Dark fibre 2 FP (Path A·B 이원화)",
    customerName: "가상클라우드코리아",
    rfp: {
      ...emptyRfp(today),
      customerRef: "RFQ-DF-0001",
      commonTerms:
        "2 FP: Path A 에 1 FP, Path B 에 1 FP. 36개월 기본, 60개월 비교, IRU 는 제공 가능 시 제시.",
      segments: [
        segment("path-a", "Path A", ends),
        segment("path-b", "Path B", ends),
      ],
      options: [
        option("m36", "36개월", 36),
        option("m60", "60개월", 60, { kind: "요청 비교안" }),
        option("iru", "IRU", null, {
          kind: "별도 계약 방식",
          contractType: "IRU",
          termNote:
            "제공 가능 시 제시. 사용권 대가와 유지관리비를 따로 적는다.",
        }),
      ],
      prices: [
        price("path-a", "m36", 4200000, 3000000, perFp),
        price("path-b", "m36", 4800000, 3500000, perFp),
        price("path-a", "m60", 3700000, 3000000, perFp),
        price("path-b", "m60", 4300000, 3500000, perFp),
        price("path-a", "iru", null, null, {
          ...perFp,
          iruFee: 180000000,
          omFeeYearly: 9000000,
        }),
        price("path-b", "iru", null, null, {
          ...perFp,
          iruFee: 205000000,
          omFeeYearly: 10000000,
        }),
      ],
      requirements: [
        need("fibre", "광섬유 종류", "SMF G.652.D"),
        need("handoff", "인계", "양 끝 패치패널 인계, 고객 케이지·캐비닛"),
        need("connector", "커넥터", "LC/UPC 선호", { level: "선호" }),
        need("sep-5m", "경로 분리", "Path A 와 Path B 는 최소 5m 이격"),
        need(
          "sep-entry",
          "경로 분리",
          "양 끝 진입 지점에서는 이격거리 예외를 인정",
        ),
        need(
          "sep-share",
          "경로 분리",
          "관로·서브덕트·건물 인입·접속함·맨홀·분기점 공유 금지",
        ),
        need("sep-road", "경로 분리", "같은 도로에서는 반대편 별도 관로 사용"),
        need("sla-avail", "가용성", "경로별 가용성을 알려 달라", {
          level: "질의",
        }),
        need("sla-mttr", "수리시간", "장애 시 수리시간(MTTR)", {
          level: "질의",
        }),
        need("sla-credit", "서비스 크레딧", "미달 시 서비스 크레딧 기준", {
          level: "질의",
        }),
        need("sla-notice", "예정 작업", "예정 작업·우회 시 통보기간과 절차", {
          level: "질의",
        }),
      ],
      deliverables: [
        {
          id: "kmz",
          name: "경로 KMZ",
          segmentIds: ["path-a", "path-b"],
          phase: "제안",
          status: "요청됨",
        },
        {
          id: "loss",
          name: "예상 광손실",
          segmentIds: ["path-a", "path-b"],
          phase: "제안",
          status: "요청됨",
        },
        {
          id: "otdr",
          name: "OTDR·손실 시험 결과 (실측)",
          segmentIds: ["path-a", "path-b"],
          phase: "인계",
          status: "인계 시 제출",
        },
      ],
    },
  };
}

/** B. 공통 A-end 하나에 B-end 세 곳 */
export function threeSegmentSample(today: string): RfpSample {
  const base = {
    service: "전용회선",
    aEnd: "경기 과천 가상데이터센터",
    bandwidth: "10G",
    desiredRfs: "2027-05-31",
  };
  return {
    key: "three-segments",
    title: "과천 → 가산·마포·평촌 3구간",
    customerName: "예시글로벌네트웍스",
    rfp: {
      ...emptyRfp(today),
      customerRef: "REQ-3SEG-0002",
      commonTerms:
        "초기 12개월, 이후 월 단위 자동 연장. 희망 RFS 2027-05-31. 크로스커넥트 등 전체 비용 포함.",
      segments: [
        segment("g1", "Group 1", { ...base, zEnd: "서울 가산 예시데이터센터" }),
        segment("g2", "Group 2", { ...base, zEnd: "서울 마포 샘플센터" }),
        segment("g3", "Group 3", {
          ...base,
          zEnd: "경기 평촌 가상센터",
          supplierLeadTime: {
            kind: "기준 사건 후",
            event: "계약 체결",
            amount: 8,
            unit: "주",
          },
        }),
      ],
      options: [
        option("m12", "12개월", 12, {
          termNote: "초기 12개월, 이후 월 단위 자동 연장",
        }),
      ],
      prices: [
        price("g1", "m12", 3100000, 1000000, {
          charges: [
            { name: "크로스커넥트", mrc: 150000, nrc: 0, included: true },
          ],
        }),
        price("g2", "m12", 3400000, 1000000, {
          charges: [
            { name: "크로스커넥트", mrc: 150000, nrc: 0, included: true },
          ],
        }),
        price("g3", "m12", 2900000, 1200000, {
          charges: [
            { name: "크로스커넥트", mrc: 150000, nrc: 0, included: true },
          ],
        }),
      ],
      requirements: [
        need("all-in", "가격 범위", "크로스커넥트 등 전체 비용 포함"),
        need("term", "약정", "초기 12개월, 이후 월 단위 자동 연장"),
      ],
    },
  };
}

/** C-1. 100G 전용회선, MACsec 미적용, 상위국 3곳 */
export function macsecOffSample(today: string): RfpSample {
  const base = {
    service: "전용회선",
    bandwidth: "100G",
    zEnd: "경기 판교 가상캠퍼스",
  };
  const ids = ["u1", "u2", "u3"];
  return {
    key: "macsec-off",
    title: "100G 전용회선 (MACsec 미적용, 상위국 3곳)",
    customerName: "샘플인터랙티브",
    rfp: {
      ...emptyRfp(today),
      customerRef: "MAIL-100G-A",
      commonTerms: "MACsec 미적용. MTU 9216 이상. 1년·2년 가격.",
      segments: [
        segment("u1", "상위국 1", {
          ...base,
          aEnd: "서울 가산 예시데이터센터",
        }),
        segment("u2", "상위국 2", { ...base, aEnd: "서울 마포 샘플센터" }),
        segment("u3", "상위국 3", { ...base, aEnd: "경기 평촌 가상센터" }),
      ],
      options: [
        option("y1", "1년", 12),
        option("y2", "2년", 24, { kind: "요청 비교안" }),
      ],
      prices: ids.flatMap((id) => [
        price(id, "y1", null, null),
        price(id, "y2", null, null),
      ]),
      requirements: [
        need("macsec", "MACsec", "MACsec 미적용", { level: "제외" }),
        need("mtu", "MTU", "MTU 9216 이상", { requestedValue: "9216 이상" }),
        need("ptn", "납기", "기존망·PTN 활용 시 납기 단축 가능 여부", {
          level: "질의",
        }),
        need("if", "인터페이스", "100GBASE-LR4"),
        need("loa", "LOA-CFA", "LOA-CFA 발급", { level: "질의" }),
        need("xc", "크로스커넥트", "크로스커넥트 포함 여부", {
          level: "질의",
        }),
      ],
    },
  };
}

/** C-2. 100G 전용회선, MACsec 투과 필수, 상위국 2곳. 위 사례와 조건을 섞지 않는다. */
export function macsecThroughSample(today: string): RfpSample {
  const base = {
    service: "전용회선",
    bandwidth: "100G",
    zEnd: "경기 판교 가상캠퍼스",
  };
  return {
    key: "macsec-through",
    title: "100G 전용회선 (MACsec 투과, 상위국 2곳)",
    customerName: "샘플인터랙티브",
    rfp: {
      ...emptyRfp(today),
      customerRef: "MAIL-100G-B",
      commonTerms: "MACsec 투과 필요. DWDM/ROADM. 1년 가격.",
      segments: [
        segment("u1", "상위국 1", {
          ...base,
          aEnd: "서울 가산 예시데이터센터",
        }),
        segment("u2", "상위국 2", { ...base, aEnd: "서울 마포 샘플센터" }),
      ],
      options: [option("y1", "1년", 12)],
      prices: [price("u1", "y1", null, null), price("u2", "y1", null, null)],
      requirements: [
        need("macsec", "MACsec", "MACsec 투과 필요"),
        need("transport", "전송 방식", "DWDM/ROADM"),
        need("no-ptn", "장비 제약", "MAC 을 종단하는 PTN 등 장비 제외", {
          level: "제외",
        }),
        need("mtu", "MTU", "MTU 9216/9248 이상", {
          requestedValue: "9216/9248 이상",
          answer: "고객 확인 필요",
          reason: "기준이 9216 인지 9248 인지 원문만으로 정할 수 없음",
        }),
      ],
      questions: [
        {
          id: "mtu",
          to: "고객",
          text: "MTU 기준이 9216 이상인지 9248 이상인지 확인",
          sourceText: "MTU 9216/9248 이상",
          resolved: false,
        },
      ],
      amendments: [
        {
          id: "amend-1",
          receivedAt: today,
          summary: "후속 메일: 상위국 2 를 마포에서 평촌으로 변경",
          changes: [
            {
              segmentId: "u2",
              field: "aEnd",
              before: "서울 마포 샘플센터",
              after: "경기 평촌 가상센터",
            },
          ],
        },
      ],
    },
  };
}

/** NTT 형식: 같은 Line ID·사이트·100M DIA 에 약정 12개월과 36개월 */
export function nttSample(today: string): RfpSample {
  const usd = { currency: "USD" };
  return {
    key: "ntt",
    title: "NTT 형식 DIA 100M (같은 Line ID, 12·36개월)",
    customerName: "가상글로벌캐리어",
    rfp: {
      ...emptyRfp(today),
      customerRef: "NTT-RFQ-0004",
      commonTerms:
        "Email Sheet 의 같은 Line ID 두 행은 같은 서비스의 가격안이다.",
      segments: [
        segment("line-1", "Line 1001", {
          service: "DIA (기업 인터넷)",
          aEnd: "서울 예시구 가상로 10 (고객 사이트)",
          bandwidth: "100M",
          externalId: "1001",
          handoff: "1000BASE-LX",
          sourceRef: "Email Sheet!A6:A7",
        }),
      ],
      options: [
        option("m12", "12개월", 12, usd),
        option("m36", "36개월", 36, { ...usd, kind: "요청 비교안" }),
      ],
      prices: [
        price("line-1", "m12", 1450, 500, {
          externalId: "1001-12M",
          sourceRef: "Email Sheet!A6",
        }),
        price("line-1", "m36", 1180, 0, {
          externalId: "1001-36M",
          sourceRef: "Email Sheet!A7",
        }),
      ],
      requirements: [
        need("ip", "공인 IP", "Public IP /29", { segmentIds: ["line-1"] }),
        need("lead", "리드타임", "Lead time (weeks)", {
          level: "질의",
          segmentIds: ["line-1"],
        }),
      ],
    },
  };
}

/** CTAP 형식: 고객이 요구한 값과 공급자가 제안한 값이 다르다 */
export function ctapSample(today: string): RfpSample {
  return {
    key: "ctap",
    title: "CTAP 형식 (가용성 99.9% 요구, 99.4% 제안)",
    customerName: "예시콘텐츠플랫폼",
    rfp: {
      ...emptyRfp(today),
      customerRef: "CTAP-0005",
      commonTerms: "POP 주소·가격·약관·SLA·기술요건·납기 지연 보상 시트로 회신",
      segments: [
        segment("pop-1", "POP 1", {
          service: "전용회선 (보호 회선)",
          aEnd: "서울 가산 예시데이터센터",
          zEnd: "부산 가상데이터센터",
          bandwidth: "10G",
        }),
        segment("pop-2", "POP 2", {
          service: "전용회선",
          aEnd: "서울 가산 예시데이터센터",
          zEnd: "제주 샘플센터",
          bandwidth: "10G",
          status: "NO BID",
          statusNote: "제공 구간 아님",
        }),
      ],
      options: [option("m36", "36개월", 36)],
      prices: [
        price("pop-1", "m36", 6500000, 2000000, {
          charges: [
            { name: "크로스커넥트", mrc: null, nrc: null, included: false },
          ],
        }),
      ],
      requirements: [
        need(
          "avail",
          "가용성 (보호 회선)",
          "Protected circuit availability 99.9%",
          {
            segmentIds: ["pop-1"],
            requestedValue: "99.9%",
            answer: "부분 동의",
            offeredValue: "99.4%",
            reason: "부산 구간 일부가 단일 관로라 99.9%는 보장하지 못함",
            sourceRef: "SLA!C8",
          },
        ),
        need(
          "credit",
          "SLA 크레딧",
          "가용성 미달 시 월 요금의 일정 비율 크레딧",
          {
            segmentIds: ["pop-1"],
            sourceRef: "SLA!C12",
          },
        ),
        need("delay", "납기 지연 보상", "RFS 지연 주당 보상", {
          segmentIds: ["pop-1"],
          sourceRef: "Delay LD!C5",
        }),
      ],
      deliverables: [
        {
          id: "route",
          name: "경로 자료",
          segmentIds: ["pop-1"],
          phase: "제안",
          status: "요청됨",
        },
      ],
    },
  };
}

/** D. 해외 트래픽 단가, 중국 별도 옵션, DC 간 100G × 2포트 / 4포트 */
export function trafficSample(today: string): RfpSample {
  const dc = {
    service: "DC 간 연결",
    aEnd: "서울 가산 예시데이터센터",
    zEnd: "경기 평촌 가상센터",
    unit: "포트" as const,
    portSpeed: "100G",
    role: "대안" as const,
    choiceGroup: "dc-ports",
  };
  return {
    key: "traffic",
    title: "해외 트래픽 단가 + DC 간 100G × 2 / 4포트",
    customerName: "가상게임즈",
    rfp: {
      ...emptyRfp(today),
      customerRef: "MAIL-TRAFFIC-0006",
      commonTerms:
        "해외 트래픽 1G·5G·10G·20G 단가. 초기 도입은 5G·10G 검토. 중국은 기본 견적에서 빼고 별도 옵션.",
      segments: [
        segment("intl", "해외 트래픽", {
          service: "해외 트래픽",
          aEnd: "서울 가산 예시데이터센터",
          unit: "포트",
          portSpeed: "100G",
        }),
        segment("china", "중국 트래픽", {
          service: "해외 트래픽 (중국)",
          aEnd: "서울 가산 예시데이터센터",
          unit: "포트",
          role: "추가 옵션",
          statusNote: "기본 견적에서 제외, 별도 옵션",
        }),
        segment("dc-2", "100G × 2포트", {
          ...dc,
          quantity: 2,
          totalCapacity: "200G",
        }),
        segment("dc-4", "100G × 4포트", {
          ...dc,
          quantity: 4,
          totalCapacity: "400G",
        }),
        segment("inet-800", "인터넷 800G 확장", {
          service: "인터넷",
          aEnd: "서울 가산 예시데이터센터",
          bandwidth: "800G",
          role: "장래 확장",
          statusNote: "가격 요청이 아니라 향후 확장 가능 여부 질의",
        }),
      ],
      options: [option("m36", "36개월", 36)],
      prices: [
        price("intl", "m36", null, null, { basis: "commit 단가표 참조" }),
        price("dc-2", "m36", 5000000, 2000000, { basis: "per 포트" }),
        price("dc-4", "m36", 4600000, 2000000, { basis: "per 포트" }),
      ],
      rateCards: [
        {
          id: "intl-rate",
          segmentId: "intl",
          name: "해외 트래픽 commit 별 단가",
          portSpeed: "100G",
          burstBasis: "95th percentile 초과분",
          billing: "종량제",
          currency: "KRW",
          tiers: [
            { commit: "1G", unitPrice: null, initialReview: false },
            { commit: "5G", unitPrice: null, initialReview: true },
            { commit: "10G", unitPrice: null, initialReview: true },
            { commit: "20G", unitPrice: null, initialReview: false },
          ],
        },
      ],
      requirements: [
        need(
          "adjust",
          "commit 조정",
          "1개월 이상 실측 후 commit 조정 (상향·하향 조건 포함)",
          { level: "질의", segmentIds: ["intl"] },
        ),
        need("country", "국가별 단가", "국가별 단가와 트래픽 비중", {
          level: "질의",
          segmentIds: ["intl", "china"],
        }),
        need("lag", "구성 방식", "LAG·ECMP·독립 회선 가능 여부", {
          level: "질의",
          segmentIds: ["dc-2", "dc-4"],
        }),
        need(
          "diverse",
          "이원화",
          "사업자·물리 경로 이원화, 링·국사 분리, Active/Standby·Active/Active",
          { level: "질의", segmentIds: ["dc-2", "dc-4"] },
        ),
        need("residual", "장애 시 잔여 대역폭", "한 포트 장애 시 보장 대역폭", {
          level: "질의",
          segmentIds: ["dc-2", "dc-4"],
        }),
      ],
      questions: [
        {
          id: "share",
          to: "고객",
          text: "국가별 트래픽 비중 (예상 월 비용 계산에 필요한 값)",
          resolved: false,
        },
      ],
    },
  };
}

export const RFP_SAMPLES = [
  darkFibreSample,
  threeSegmentSample,
  macsecOffSample,
  macsecThroughSample,
  nttSample,
  ctapSample,
  trafficSample,
];
