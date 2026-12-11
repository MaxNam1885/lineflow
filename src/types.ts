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
