export const PRODUCT_TYPES = ["전용회선", "인터넷전용회선"] as const;
export const CIRCUIT_SPECS = ["100M", "500M", "1G", "10G", "100G"] as const;
export const CONTRACT_MONTHS = [12, 24, 36, 48, 60] as const;
export const QUOTE_STATUSES = [
  "견적요청",
  "기술검토",
  "견적제출",
  "협상중",
  "수주",
  "실주",
  "보류",
] as const;
/** 개통대기: 수주했지만 아직 개통하지 않은 회선. 약정은 개통일부터 센다. */
export const CIRCUIT_STATUSES = ["개통대기", "사용중", "해지"] as const;

export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export type CircuitStatus = (typeof CIRCUIT_STATUSES)[number];
export type ProductType = (typeof PRODUCT_TYPES)[number];
export type RenewalStatus =
  | "미착수"
  | "고객 접촉"
  | "조건 검토"
  | "재약정 견적"
  | "협상 중"
  | "재약정 완료"
  | "재약정 실패";

export interface Customer {
  id: string;
  name: string;
  industry: string;
  memo: string;
  createdAt: string;
  /** 고객 담당자 연락처 */
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  /** 설치 사업장(주소) 목록 */
  sites?: string[];
}
export interface ContactRecord {
  id: string;
  date: string;
  memo: string;
}
export interface QuoteStatusHistoryItem {
  from: QuoteStatus;
  to: QuoteStatus;
  reason: string;
  actor: string;
  changedAt: string;
}
export interface Quote {
  id: string;
  quoteNumber: string;
  customerId: string;
  productType: ProductType;
  parentAddress: string;
  childAddress: string;
  specification: string;
  circuitCount: number;
  contractMonths: number;
  /** 회선 1개의 월 회선료 */
  monthlyPrice: number;
  /** 회선 1개의 월 원가(임차료) */
  monthlyCost: number;
  /** 견적 전체에 한 번 드는 투자비 */
  investmentCost: number;
  /**
   * 세 금액을 실제로 입력했는지. false 는 빈칸(아직 모름), true 는 입력함(0원 포함).
   * 이 항목이 없는 예전 견적은 quoteCosts.amountOf 의 규칙으로 판단한다.
   */
  entered?: {
    monthlyPrice?: boolean;
    monthlyCost?: boolean;
    investmentCost?: boolean;
  };
  status: QuoteStatus;
  quoteDate: string;
  lastContactDate: string;
  nextFollowUpDate: string;
  memo: string;
  contactHistory?: ContactRecord[];
  statusHistory?: QuoteStatusHistoryItem[];
  linkedCircuitId?: string;
  createdAt: string;
  updatedAt: string;
  /** 담당자(로그인 아이디) */
  owner?: string;
  /** 수익률을 보고 고객에게 낼 금액을 정한 날 */
  priceDecidedAt?: string;
  /** 고객에게 청구하는 일회성 설치비. null 은 해당 없음. 내부 투자비와 다른 값이다. */
  installFee?: number | null;
  /** 견적서에 적는 제공 조건 */
  offerConditions?: string;
  /** 보류 사유 */
  holdReason?: string;
  /** 고객이 보낸 요청 원문. 담당자가 저장을 고른 경우에만 남긴다. */
  requestText?: string;
  /** 수주일 */
  wonAt?: string;
  /**
   * 여러 구간·가격 대안이 있는 요청(RFP)의 내용. 없으면 구간 하나짜리 단순 견적이다.
   * 있을 때 위의 상품·주소·회선 수·약정·금액은 "지금 고른 구성"을 요약한 값이다(rfp.syncQuoteFromRfp).
   */
  rfp?: Rfp;
}

/** 수량의 단위. FP 는 광섬유 페어. */
export type RfpUnit = "회선" | "FP" | "포트";
/**
 * 구간이 요청 안에서 맡는 자리.
 * 필수: 함께 제공해야 하는 구성 / 대안: 고객이 그중 하나를 고름 / 추가 옵션: 기본 견적 밖 / 장래 확장: 지금 가격 요청이 아님
 */
export type RfpSegmentRole = "필수" | "대안" | "추가 옵션" | "장래 확장";
export type RfpSegmentStatus =
  "접수" | "기술 검토" | "견적 제출" | "보류" | "수주" | "NO BID";
/** 날짜 하나로 뭉치지 않는다. 기준 사건이 있는 리드타임은 날짜를 만들지 않고 그대로 둔다. */
export interface RfpLeadTime {
  kind: "날짜" | "기준 사건 후";
  date?: string;
  amount?: number;
  unit?: "일" | "주" | "개월";
  /** 예: "계약 체결" */
  event?: string;
}
export interface RfpSegment {
  id: string;
  /** 고객이 쓴 이름 그대로. 예: "Group 1", "Path A" */
  name: string;
  /** 상품. 예: "Dark fibre", "전용회선", "인터넷", "해외 트래픽", "DC 간 연결" */
  service: string;
  aEnd: string;
  /** 한쪽 사이트만 있는 요청이면 빈 문자열 */
  zEnd: string;
  quantity: number;
  unit: RfpUnit;
  /** 대역폭. Dark fibre 처럼 없으면 빈 문자열 */
  bandwidth: string;
  /** 포트 구성일 때: 포트 하나의 속도와 합산 용량 */
  portSpeed?: string;
  totalCapacity?: string;
  /** 장애 시 잔여 대역폭. 공급자가 회신한 값만 넣는다. */
  residualOnFailure?: string;
  handoff?: string;
  /** 고객이 지정한 개통 희망일 */
  desiredRfs?: string;
  /** 공급자가 제안한 개통일 또는 리드타임 */
  supplierLeadTime?: RfpLeadTime;
  role: RfpSegmentRole;
  /** 같은 값을 가진 구간은 반드시 함께 제공한다. 예: Path A 와 Path B */
  bundle?: string;
  /** 같은 값을 가진 구간은 고객이 하나만 고르는 대안이다. 예: 100G×2포트 와 100G×4포트 */
  choiceGroup?: string;
  status: RfpSegmentStatus;
  statusNote?: string;
  /** 제안 단계의 예상치 */
  estimate?: { distanceKm?: number; opticalLossDb?: number; entry?: string };
  /** 원문에서의 자리. 예: "메일 3번째 문단", "Email Sheet!A12" */
  sourceRef?: string;
  /** 고객 양식의 행 식별자. 예: Line ID */
  externalId?: string;
}
export interface RfpOption {
  id: string;
  name: string;
  /** 기본: 먼저 제시하는 가격안 / 요청 비교안: 고객이 비교를 요청 / 별도 계약 방식: 제공 가능 시 제시 / 초기 검토: 도입 검토 대상 */
  kind: "기본" | "요청 비교안" | "별도 계약 방식" | "초기 검토";
  contractType: "임대" | "IRU";
  /** 약정 개월. IRU 처럼 월 약정이 아니면 null */
  contractMonths: number | null;
  /** 예: "초기 12개월, 이후 월 단위 자동 연장" */
  termNote?: string;
  currency: string;
  /** 원문에서의 자리 */
  sourceRef?: string;
}
/** 월 요금·설치비 밖에 따로 적힌 항목. included 가 true 면 이미 요금에 들어 있어 합계에 더하지 않는다. */
export interface RfpCharge {
  name: string;
  mrc: number | null;
  nrc: number | null;
  included: boolean;
}
/** 한 구간을 한 가격안으로 낼 때의 금액. 빈칸(null)은 아직 모름, 0 은 0원. */
export interface RfpPrice {
  segmentId: string;
  optionId: string;
  /** 과금 기준 단위. 예: "per FP", "per 포트", "구간 전체" */
  basis: string;
  /** true 면 금액이 단위 하나의 값이라 수량을 곱한다 */
  perUnit: boolean;
  mrc: number | null;
  nrc: number | null;
  /** IRU: 사용권 대가(일회성)와 유지관리비(연) */
  iruFee?: number | null;
  omFeeYearly?: number | null;
  charges?: RfpCharge[];
  /** 세금 포함 여부 */
  tax: "별도" | "포함" | "미정";
  /** 사내 값: 월 원가와 투자비. 고객 문서에는 넣지 않는다. */
  monthlyCost?: number | null;
  investment?: number | null;
  sourceRef?: string;
  externalId?: string;
}
export type RfpRequirementLevel = "필수" | "선호" | "질의" | "제외";
export type RfpAnswerStatus =
  "미답변" | "동의" | "부분 동의" | "불가" | "고객 확인 필요";
/** 기술·계약 조건 하나. 고객이 요구한 것과 공급자가 답한 것을 따로 둔다. */
export interface RfpRequirement {
  id: string;
  /** 예: "경로 분리", "SLA", "MTU", "MACsec" */
  topic: string;
  /** 고객 요구 원문 */
  sourceText: string;
  level: RfpRequirementLevel;
  /** 적용 구간. 비어 있으면 요청 전체(공통 조건) */
  segmentIds: string[];
  /** 공통 조건인데 적용하지 않는 구간 */
  exceptSegmentIds?: string[];
  /** 적용 가격안. 비어 있으면 모든 가격안 */
  optionIds?: string[];
  /** 고객이 요구한 값. 예: "99.9%" */
  requestedValue?: string;
  answer: RfpAnswerStatus;
  /** 공급자가 답한 값. 고객 요구값을 옮겨 적지 않는다. */
  offeredValue?: string;
  /** 차이 또는 예외 사유 */
  reason?: string;
  evidence?: string;
  reviewer?: string;
  sourceRef?: string;
}
export type RfpDeliverableStatus =
  "요청됨" | "준비 중" | "첨부 완료" | "인계 시 제출";
export interface RfpDeliverable {
  id: string;
  /** 예: "KMZ", "OTDR 시험 결과" */
  name: string;
  segmentIds: string[];
  /** 제안: 견적과 함께 내는 예상 자료 / 인계: 개통 후 내는 실측 자료 */
  phase: "제안" | "인계";
  status: RfpDeliverableStatus;
  /** 실제로 등록한 자료 이름. 이 값이 있어야 "첨부 완료"가 된다. */
  fileName?: string;
  sourceRef?: string;
}
export interface RfpQuestion {
  id: string;
  text: string;
  /** 누구에게 물을지 */
  to: "고객" | "기술팀";
  sourceText?: string;
  resolved: boolean;
  answer?: string;
}
/** 사용량 단가표. 예: 해외 트래픽 commit 별 단가 */
export interface RfpRateCard {
  id: string;
  segmentId: string;
  name: string;
  portSpeed?: string;
  /** burst 과금 기준. 예: "95th percentile" */
  burstBasis?: string;
  billing?: "정액제" | "종량제" | "미정";
  tiers: Array<{
    /** 과금 기준이 되는 commit. 예: "5G" */
    commit: string;
    unitPrice: number | null;
    /** 고객이 초기 도입을 검토한다고 한 구간 */
    initialReview: boolean;
  }>;
  currency: string;
}
export interface RfpSource {
  id: string;
  kind: "메일" | "이미지" | "엑셀";
  name: string;
  receivedAt: string;
  /** 원문. 담당자가 저장을 고른 경우에만 남긴다. */
  text?: string;
}
/** 후속 메일로 온 변경. 담당자가 확인하고 적용하기 전까지 구간은 바뀌지 않는다. */
export interface RfpAmendment {
  id: string;
  receivedAt: string;
  summary: string;
  changes: Array<{
    segmentId: string;
    field: "aEnd" | "zEnd" | "bandwidth" | "quantity" | "desiredRfs";
    before: string;
    after: string;
  }>;
  appliedAt?: string;
}
export interface RfpSelection {
  optionId: string;
  segmentIds: string[];
}
export interface Rfp {
  /** 고객의 요청번호 */
  customerRef: string;
  receivedAt: string;
  /** 회신기한 */
  dueDate: string;
  /** 공통 조건 요약 */
  commonTerms: string;
  segments: RfpSegment[];
  options: RfpOption[];
  prices: RfpPrice[];
  requirements: RfpRequirement[];
  deliverables: RfpDeliverable[];
  questions: RfpQuestion[];
  rateCards?: RfpRateCard[];
  sources?: RfpSource[];
  amendments?: RfpAmendment[];
  /** 지금 수익률을 보고 있는 구성 */
  selection?: RfpSelection;
  /** 고객이 채택한 구성 */
  award?: RfpSelection;
}
/**
 * 고객에게 낸 견적서 한 부. 확정한 순간의 조건을 그대로 담아 두고 다시 고치지 않는다.
 * 내부 원가·투자비·수익성 값은 담지 않는다.
 */
export interface QuoteDocument {
  /** `${quoteId}-v${version}`. 같은 버전을 두 번 만들지 않기 위한 값. */
  id: string;
  quoteId: string;
  version: number;
  /** 발행일(확정한 날) */
  issuedAt: string;
  validUntil: string;
  quoteNumber: string;
  customerName: string;
  productType: ProductType;
  specification: string;
  circuitCount: number;
  contractMonths: number;
  parentAddress: string;
  childAddress: string;
  conditions: string;
  /** 회선당 월 요금(공급가액) */
  monthlyPrice: number;
  /** 일회성 설치비(공급가액). null 은 해당 없음. */
  installFee: number | null;
  /** 부가세율. 금액은 모두 VAT 별도 공급가액이다. */
  vatRate: number;
  /** 실제로 고객에게 보낸 날 */
  sentAt?: string;
  /** 보낸 뒤 다시 연락하기로 한 날 */
  nextContactDate?: string;
  /** 여러 구간 요청이면: 그 시점에 제시한 구간·가격안·기술 답변·첨부 목록(사내 원가 제외) */
  rfp?: Rfp;
}
export interface Circuit {
  id: string;
  circuitNumber: string;
  customerId: string;
  productType: ProductType;
  specification: string;
  parentAddress: string;
  childAddress: string;
  monthlyPrice: number;
  monthlyCost?: number;
  contractStartDate: string;
  contractMonths?: number;
  contractEndDate: string;
  status: CircuitStatus;
  memo: string;
  linkedQuoteId?: string;
  /** 수주 견적 안에서 몇 번째 회선인지(1부터). 같은 견적에서 회선을 두 번 만들지 않기 위한 값. */
  quoteLineNo?: number;
  /** 계약 조건의 근거가 된 견적서 버전 */
  quoteDocumentVersion?: number;
  /** 여러 구간 요청에서 온 계약이면: 어느 구간인지, 상품 이름과 수량·단위 */
  rfpSegmentId?: string;
  serviceLabel?: string;
  quantity?: number;
  unit?: RfpUnit;
  currency?: string;
  /** 수주일 */
  orderDate?: string;
  /** 개통 예정일 */
  plannedActivationDate?: string;
  /** 실제 개통일 */
  activationDate?: string;
  manager?: string;
  renewalStatus?: RenewalStatus;
  lastCustomerContactDate?: string;
  nextActivityDate?: string;
  renewalMemo?: string;
  renewalQuoteId?: string;
  renewalConfirmed?: boolean;
  contractHistory?: Array<{
    contractStartDate: string;
    contractEndDate: string;
    contractMonths?: number;
    completedAt: string;
  }>;
}
export interface SettlementReview {
  circuitId: string;
  targetMonth: string;
  status: "미확인" | "확인" | "확인 필요";
  memo: string;
  updatedAt: string;
}
export type TechReplyResult = "가능" | "조건부가능" | "불가";
/** 견적 요청 건을 기술팀에 넘겨 구성 가능 여부와 투자비를 받아 오는 요청 */
export interface TechRequest {
  id: string;
  quoteId: string;
  requestedAt: string;
  /** 회신 희망일 */
  dueDate: string;
  delivery: "미발송" | "메일 창";
  status: "요청" | "회신";
  repliedAt?: string;
  result?: TechReplyResult;
  /** 투자비 합계 */
  investmentCost?: number;
  /** 회신 투자비를 전송·IP·선로로 나눈 금액 */
  investmentBreakdown?: InvestmentBreakdown;
  /** 선로구분. 철거비 계산에 쓴다. */
  lineType?: "포설" | "가공" | "코어임차" | "회선임차";
  condition?: string;
}
export interface InvestmentBreakdown {
  transmission: number;
  ip: number;
  line: number;
}
export interface AppData {
  customers: Customer[];
  quotes: Quote[];
  circuits: Circuit[];
  targetMargin: number;
  settlementReviews?: SettlementReview[];
  techRequests?: TechRequest[];
  quoteDocuments?: QuoteDocument[];
}
export const IN_PROGRESS_STATUSES: QuoteStatus[] = [
  "견적요청",
  "기술검토",
  "견적제출",
  "협상중",
];
