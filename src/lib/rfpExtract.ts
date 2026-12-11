/**
 * 요청 메일을 여러 구간 요청으로 읽는다. 브라우저 안의 규칙만 쓰고 어디로도 보내지 않는다.
 *
 * - 메일에 적힌 것만 옮긴다. 금액, 공급자 답변, 약정 조합은 지어내지 않는다.
 * - 읽은 값마다 원문 줄(메일 N행)을 붙여 담당자가 확인할 수 있게 한다.
 * - 뜻이 둘로 읽히는 값은 하나를 고르지 않고 "고객 확인 필요"로 남긴다.
 * - 규칙에 걸리지 않은 줄은 버리지 않고 돌려준다. 담당자가 원문을 보며 직접 등록한다.
 * - 메일 안의 "보내 달라", "수락한다" 같은 문구는 요구사항으로만 적는다. 발송·수주는 사용자가 따로 누른다.
 */
import type {
  Rfp,
  RfpOption,
  RfpRequirement,
  RfpRequirementLevel,
  RfpSegment,
} from "../types";
import { emptyRfp } from "./rfp";

export interface RfpExtraction {
  rfp: Rfp;
  /** 어느 규칙에도 걸리지 않은 줄 */
  unread: Array<{ line: number; text: string }>;
}

interface Line {
  line: number;
  text: string;
}

const BANDWIDTH = /\b(\d+(?:\.\d+)?)\s?([MG])(?:bps)?\b/i;
const bandwidthOf = (text: string) => {
  const match = text.match(BANDWIDTH);
  return match ? `${match[1]}${match[2].toUpperCase()}` : "";
};
const ref = (line: number) => `메일 ${line}행`;
const clean = (value: string) =>
  value
    .replace(/\(\s*\d+\s*(곳|개)?\s*\)/g, "")
    .replace(/[.。]\s*$/, "")
    .trim();

/** 조건의 세기. 묻는 말 → 질의, 빼 달라는 말 → 제외, 바란다는 말 → 선호, 나머지는 필수. */
function levelOf(text: string): RfpRequirementLevel {
  if (/미적용|제외|없이|\bexclud|\bwithout\b|not required/i.test(text))
    return "제외";
  if (
    /\?|가능한지|가능 여부|여부|알려|문의|please advise|please confirm|whether/i.test(
      text,
    )
  )
    return "질의";
  if (/선호|prefer/i.test(text)) return "선호";
  return "필수";
}

/** [항목 이름, 찾는 말]. 한 문장에 여러 항목이 있으면 항목마다 하나씩 만든다. */
const TOPICS: Array<[string, RegExp]> = [
  ["MACsec", /macsec/i],
  ["MTU", /\bMTU\b/i],
  ["LOA-CFA", /LOA[- ]?CFA/i],
  ["크로스커넥트", /크로스\s*커넥트|cross[- ]?connect/i],
  ["인터페이스", /인터페이스|\binterface\b|\b[LS]R4\b/i],
  ["전송 방식", /DWDM|ROADM/i],
  ["납기", /납기|리드\s*타임|lead[- ]?time/i],
  ["장비 제약", /\bPTN\b/i],
  ["광섬유 종류", /G\.?652|\bSMF\b/i],
  ["커넥터", /LC\/UPC|SC\/APC/i],
  ["인계", /패치\s*패널|patch panel|hand-?off/i],
  ["경로 분리", /이격|separat|공유 금지|no sharing|반대편|opposite side|관로/i],
  ["가용성", /가용성|availability/i],
  ["수리시간", /\bMTTR\b|수리\s*시간/i],
  ["서비스 크레딧", /크레딧|credits?\b/i],
  ["예정 작업", /예정\s*작업|planned works?|통보|notice period/i],
  ["commit 조정", /commit.*(조정|adjust)|실측/i],
  ["가격 범위", /전체 비용|all[- ]in/i],
  ["구성 방식", /\bLAG\b|\bECMP\b|독립 회선/i],
  ["이원화", /이원화|Active\/(Standby|Active)|링·국사/i],
];

const sentences = (text: string) =>
  text
    .split(/(?<=하며|이며)\s+|;\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

export function extractRfp(text: string, today: string): RfpExtraction {
  const lines: Line[] = text
    .split(/\r?\n/)
    .map((raw, index) => ({ line: index + 1, text: raw.trim() }))
    .filter((item) => item.text);
  const rfp = emptyRfp(today);
  let serial = 0;
  const id = (prefix: string) => `${prefix}${(serial += 1)}`;
  const find = (pattern: RegExp) =>
    lines.find((item) => pattern.test(item.text));
  const whole = lines.map((item) => item.text).join("\n");

  // 고객의 요청번호
  const refMatch = whole.match(
    /(?:요청번호|Ref(?:erence)?\.?(?: No\.?)?)\s*[:：]\s*([A-Z0-9][-A-Z0-9]+)|\(([A-Z]{2,}(?:-[A-Z0-9]+)+)\)/i,
  );
  rfp.customerRef = refMatch?.[1] ?? refMatch?.[2] ?? "";

  // 상품과 대역폭 (메일 전체에 한 번 적힌 경우)
  const darkFibre = /dark\s*fib(?:re|er)|다크\s*파이버/i.test(whole);
  const serviceLine = find(/(\d+\s?[MG])\s*(전용회선|인터넷|DIA)/i);
  const service = darkFibre
    ? "Dark fibre"
    : /전용회선/.test(whole)
      ? "전용회선"
      : /DIA|인터넷/i.test(whole)
        ? "인터넷"
        : "전용회선";
  const commonBandwidth = serviceLine ? bandwidthOf(serviceLine.text) : "";
  const used = new Set<number>();
  // 상품과 대역폭을 읽은 줄
  if (serviceLine) used.add(serviceLine.line);
  const segment = (
    name: string,
    line: number,
    rest: Partial<RfpSegment> & Pick<RfpSegment, "aEnd">,
  ): RfpSegment => ({
    id: id("s"),
    name,
    service,
    zEnd: "",
    quantity: 1,
    unit: "회선",
    bandwidth: "",
    role: "필수",
    status: "접수",
    sourceRef: ref(line),
    ...rest,
  });

  // ── 구간 ①: 공통 A-end 와 Group 줄
  const aEndLine = find(/^(?:공통\s*)?A-?\s?end\s*[:：]/i);
  const commonA = aEndLine
    ? clean(aEndLine.text.replace(/^[^:：]+[:：]/, ""))
    : "";
  if (aEndLine) used.add(aEndLine.line);
  for (const item of lines) {
    const group = item.text.match(/^((?:Group|그룹)\s*\d+)\s*[:：]\s*(.+)$/i);
    if (!group) continue;
    used.add(item.line);
    const parts = group[2]
      .replace(/^[BZ]-?\s?end\s*[:：]?\s*/i, "")
      .split(/[,，]/)
      .map((part) => clean(part));
    rfp.segments.push(
      segment(group[1], item.line, {
        aEnd: commonA,
        zEnd: parts[0] ?? "",
        bandwidth: bandwidthOf(parts.slice(1).join(" ")) || commonBandwidth,
      }),
    );
  }

  // ── 구간 ②: 상위국 여러 곳과 하위국
  const upper = find(/^상위국\s*[:：]/);
  const lower = find(/^하위국\s*[:：]/);
  if (upper && !rfp.segments.length) {
    used.add(upper.line);
    if (lower) used.add(lower.line);
    const zEnd = lower ? clean(lower.text.replace(/^[^:：]+[:：]/, "")) : "";
    clean(upper.text.replace(/^[^:：]+[:：]/, ""))
      .split(/[,，]/)
      .map((part) => clean(part))
      .filter(Boolean)
      .forEach((aEnd, index, all) =>
        rfp.segments.push(
          segment(
            all.length > 1 ? `상위국 ${index + 1}` : "구간 1",
            upper.line,
            {
              aEnd,
              zEnd,
              bandwidth: commonBandwidth,
            },
          ),
        ),
      );
  }

  // ── 구간 ③: Dark fibre 의 Path 별 FP
  if (darkFibre && !rfp.segments.length) {
    const between = whole.match(
      /between\s+(.+?)\s+and\s+(.+?)(?=[:.,]|\s+\d|$)/im,
    );
    const korean = whole.match(
      /([가-힣A-Za-z ]+?)\s*[–—~-]\s*([가-힣A-Za-z ]+?)\s*구간/,
    );
    const ends = {
      aEnd: clean(between?.[1] ?? korean?.[1] ?? ""),
      zEnd: clean(between?.[2] ?? korean?.[2] ?? ""),
    };
    const handoff = find(/patch panel|패치\s*패널/i);
    for (const item of lines) {
      const paths = [
        ...item.text.matchAll(
          /(\d+)\s*FP\s*(?:on|in|at)?\s*Path\s*([A-Z])\b/gi,
        ),
      ].map((match) => [match[2], match[1]]);
      for (const match of item.text.matchAll(
        /Path\s*([A-Z])\s*에\s*(\d+)\s*FP/gi,
      ))
        paths.push([match[1], match[2]]);
      if (!paths.length) continue;
      used.add(item.line);
      for (const [name, count] of paths)
        rfp.segments.push(
          segment(`Path ${name.toUpperCase()}`, item.line, {
            ...ends,
            quantity: Number(count),
            unit: "FP",
            handoff: handoff ? "양 끝 패치패널" : undefined,
          }),
        );
    }
    if (rfp.segments.length > 1)
      rfp.segments = rfp.segments.map((item) => ({
        ...item,
        bundle: "이원화",
      }));
  }

  // ── 구간 ④: 해외 트래픽, 중국 별도, 포트 구성 대안, 장래 확장
  const traffic = find(/해외\s*트래픽/);
  if (traffic) {
    const tierLine = lines.find(
      (item) => /단가/.test(item.text) && /\d+G/.test(item.text),
    );
    const initial = lines.find(
      (item) => /초기/.test(item.text) && /\d+G/.test(item.text),
    );
    const trafficSegment = segment("해외 트래픽", traffic.line, {
      service: "해외 트래픽",
      aEnd: "",
      unit: "포트",
    });
    rfp.segments.push(trafficSegment);
    if (tierLine) {
      used.add(tierLine.line);
      const reviewed: string[] = initial
        ? (initial.text.match(/\d+G/g) ?? [])
        : [];
      if (initial) used.add(initial.line);
      rfp.rateCards = [
        {
          id: id("r"),
          segmentId: trafficSegment.id,
          name: "해외 트래픽 commit 별 단가",
          billing: "미정",
          currency: "KRW",
          tiers: (tierLine.text.match(/\d+G/g) ?? []).map((commit) => ({
            commit,
            unitPrice: null,
            initialReview: reviewed.includes(commit),
          })),
        },
      ];
    }
    const china = find(/중국.*(제외|별도)/);
    if (china) {
      used.add(china.line);
      rfp.segments.push(
        segment("중국 트래픽", china.line, {
          service: "해외 트래픽 (중국)",
          aEnd: "",
          unit: "포트",
          role: "추가 옵션",
          statusNote: "기본 견적에서 제외, 별도 옵션",
        }),
      );
    }
    // 국가별 비중을 받지 못했으면 예상 월 비용을 낼 수 없다.
    if (!/비중\s*[:：]?\s*\d/.test(whole))
      rfp.questions.push({
        id: id("q"),
        to: "고객",
        text: "국가별 트래픽 비중 (예상 월 비용 계산에 필요한 값)",
        resolved: false,
      });
  }
  for (const item of lines) {
    const ports = [
      ...item.text.matchAll(/(\d+)G\s*[×xX*]\s*(\d+)\s*(?:포트|ports?)/g),
    ];
    if (ports.length < 2) continue;
    used.add(item.line);
    for (const match of ports)
      rfp.segments.push(
        segment(`${match[1]}G × ${match[2]}포트`, item.line, {
          service: /DC/i.test(item.text) ? "DC 간 연결" : service,
          aEnd: "",
          quantity: Number(match[2]),
          unit: "포트",
          portSpeed: `${match[1]}G`,
          totalCapacity: `${Number(match[1]) * Number(match[2])}G`,
          role: "대안",
          choiceGroup: "포트 구성",
        }),
      );
  }
  const future = find(/(\d+G)\s*확장|향후.*?(\d+G)/);
  if (future) {
    used.add(future.line);
    const speed = future.text.match(/\d+G/)?.[0] ?? "";
    rfp.segments.push(
      segment(`${speed} 확장`, future.line, {
        service: "인터넷",
        aEnd: "",
        bandwidth: speed,
        role: "장래 확장",
        statusNote: "가격 요청이 아니라 향후 확장 가능 여부 질의",
      }),
    );
  }

  // ── 가격안: 메일에 적힌 약정만. 실측 기간·통보 기간은 약정이 아니다.
  const options: RfpOption[] = [];
  const addOption = (option: Omit<RfpOption, "id" | "currency">) => {
    if (options.some((item) => item.name === option.name)) return;
    options.push({ ...option, id: id("o"), currency: "KRW" });
  };
  for (const item of lines) {
    if (/실측|측정|통보|notice|RFS|납기|lead/i.test(item.text)) continue;
    const terms: number[] = [];
    for (const match of item.text.matchAll(/(\d+)\s*(?:개월|months?)/gi))
      terms.push(Number(match[1]));
    for (const match of item.text.matchAll(/(\d+)\s*년/g))
      if (Number(match[1]) <= 10) terms.push(Number(match[1]) * 12);
    if (!terms.length && !/\bIRU\b/.test(item.text)) continue;
    used.add(item.line);
    const note = /자동\s*연장|auto[- ]?renew/i.test(item.text)
      ? item.text
      : undefined;
    for (const months of terms)
      addOption({
        name:
          months % 12 === 0 && /년/.test(item.text)
            ? `${months / 12}년`
            : `${months}개월`,
        kind: options.length ? "요청 비교안" : "기본",
        contractType: "임대",
        contractMonths: months,
        termNote: note,
        sourceRef: ref(item.line),
      });
    if (/\bIRU\b/.test(item.text))
      addOption({
        name: "IRU",
        kind: "별도 계약 방식",
        contractType: "IRU",
        contractMonths: null,
        termNote: "제공 가능 시 제시. 사용권 대가와 유지관리비를 따로 적는다.",
        sourceRef: ref(item.line),
      });
  }
  rfp.options = options;

  // ── 희망 개통일: 고객이 지정한 날짜만 옮긴다.
  const rfs = find(/RFS[^0-9]*(\d{4}-\d{2}-\d{2})/i);
  const commons: string[] = [];
  if (rfs) {
    used.add(rfs.line);
    const date = rfs.text.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "";
    rfp.segments = rfp.segments.map((item) => ({ ...item, desiredRfs: date }));
    commons.push(rfs.text);
  }

  // ── 제출물
  const deliverable = (
    pattern: RegExp,
    name: string,
    phase: "제안" | "인계",
  ) => {
    const hit = find(pattern);
    if (!hit) return;
    used.add(hit.line);
    rfp.deliverables.push({
      id: id("d"),
      name,
      segmentIds: rfp.segments.map((item) => item.id),
      phase,
      status: phase === "인계" ? "인계 시 제출" : "요청됨",
      sourceRef: ref(hit.line),
    });
  };
  deliverable(/\bKMZ\b/i, "경로 KMZ", "제안");
  deliverable(/optical loss|광손실/i, "예상 광손실", "제안");
  deliverable(/\bOTDR\b|손실\s*시험/i, "OTDR·손실 시험 결과 (실측)", "인계");

  // ── 기술·계약 조건
  const requirements: RfpRequirement[] = [];
  for (const item of lines) {
    for (const clause of sentences(item.text)) {
      const hits = TOPICS.filter(([, pattern]) => pattern.test(clause)).map(
        ([name]) => name,
      );
      // "PTN 활용 시 납기 단축"은 납기 질의이고, "PTN 장비 제외"는 장비 제약이다.
      const topics = hits.includes("납기")
        ? hits.filter((name) => name !== "장비 제약")
        : hits;
      for (const name of topics) {
        used.add(item.line);
        const requirement: RfpRequirement = {
          id: id("n"),
          topic: name,
          sourceText: clause,
          level: levelOf(clause),
          segmentIds: [],
          answer: "미답변",
          sourceRef: ref(item.line),
        };
        if (name === "MTU") {
          const value = clause.match(
            /\d{4}(?:\s*\/\s*\d{4})?\s*(?:이상|bytes?)?/,
          );
          requirement.requestedValue = value?.[0]
            .replace(/\s*\/\s*/, "/")
            .trim();
          // 숫자가 둘이면 하나를 고르지 않는다.
          if (/\d{4}\s*\/\s*\d{4}/.test(clause)) {
            requirement.answer = "고객 확인 필요";
            requirement.reason = "기준 숫자가 둘이라 원문만으로 정할 수 없음";
            rfp.questions.push({
              id: id("q"),
              to: "고객",
              text: "MTU 기준 숫자가 어느 쪽인지 확인",
              sourceText: clause,
              resolved: false,
            });
          }
        }
        if (name === "가용성")
          requirement.requestedValue = clause.match(/\d{2}(?:\.\d+)?\s?%/)?.[0];
        if (name === "가격 범위") commons.push(clause);
        requirements.push(requirement);
      }
    }
  }
  rfp.requirements = requirements;
  for (const option of options)
    if (option.termNote && option.contractType === "임대")
      commons.push(option.termNote);
  rfp.commonTerms = [...new Set(commons)].join(" ");

  return {
    rfp,
    unread: lines
      .filter((item) => !used.has(item.line))
      .map((item) => ({ line: item.line, text: item.text })),
  };
}

/** 가상 요청 메일. 고객사·장소는 지어낸 것이다. */
export const RFP_MAIL_EXAMPLES = {
  darkFibre: [
    "Subject: RFQ - Dark fibre Dogok to Gasan (RFQ-DF-0001)",
    "Hello,",
    "We need 2 FP between Dogok Virtual DC and Gasan Sample DC: 1 FP on Path A and 1 FP on Path B.",
    "Fibre type must be SMF G.652.D.",
    "Hand-off at patch panel in customer cage/cabinet on both ends.",
    "LC/UPC connectors preferred.",
    "Path A and Path B must be separated by at least 5m.",
    "Exception to the separation distance is accepted at the building entry points on both ends.",
    "No sharing of duct, sub-duct, building entry, joint closure, manhole or branch point.",
    "On the same road, use a separate duct on the opposite side.",
    "Please quote MRC/NRC per FP for 36 months, and 60 months for comparison. IRU pricing if available.",
    "Please provide KMZ for each path.",
    "Please provide estimated optical loss per path.",
    "OTDR test results are to be submitted at handover.",
    "Please advise availability, MTTR, service credits and notice period for planned works.",
  ].join("\n"),
  threeGroups: [
    "제목: 전용회선 견적 요청 (REQ-3SEG-0002)",
    "안녕하세요, 아래 3개 구간 견적 부탁드립니다.",
    "A-end: 경기 과천 가상데이터센터",
    "Group 1: B-end 서울 가산 예시데이터센터, 10G",
    "Group 2: B-end 서울 마포 샘플센터, 10G",
    "Group 3: B-end 경기 평촌 가상센터, 10G",
    "계약기간은 초기 12개월, 이후 월 단위 자동 연장입니다.",
    "희망 RFS는 2027-05-31 입니다.",
    "크로스커넥트 등 전체 비용을 포함해 주세요.",
  ].join("\n"),
  macsecOff: [
    "100G 전용회선 견적 요청드립니다.",
    "상위국: 서울 가산 예시데이터센터, 서울 마포 샘플센터, 경기 평촌 가상센터",
    "하위국: 경기 판교 가상캠퍼스",
    "MACsec 미적용입니다.",
    "MTU 9216 이상 필요합니다.",
    "기존망·PTN 활용 시 납기 단축이 가능한지 알려 주세요.",
    "1년, 2년 가격 부탁드립니다.",
  ].join("\n"),
  macsecThrough: [
    "100G 전용회선 견적 요청드립니다.",
    "상위국: 서울 가산 예시데이터센터, 서울 마포 샘플센터 (2곳)",
    "하위국: 경기 판교 가상캠퍼스",
    "MACsec 투과 필요합니다.",
    "DWDM/ROADM 구성이어야 하며 MAC을 종단하는 PTN 등 장비는 제외해 주세요.",
    "MTU 9216/9248 이상",
    "1년 가격 부탁드립니다.",
  ].join("\n"),
  traffic: [
    "해외 트래픽 1G·5G·10G·20G 별 단가를 요청드립니다.",
    "초기 도입은 5G·10G 로 검토 중입니다.",
    "중국 트래픽은 기본 견적에서 제외하고 별도 옵션으로 주세요.",
    "1개월 이상 실측 후 commit 을 조정할 수 있는지, 상향·하향 조건도 알려 주세요.",
    "DC 간 연결은 100G × 2포트와 100G × 4포트 두 가지로 비교 견적 부탁드립니다.",
    "향후 800G 확장이 가능한지도 알려 주세요.",
  ].join("\n"),
} as const;
