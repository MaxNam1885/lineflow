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
export const CIRCUIT_STATUSES = ["사용중", "해지"] as const;

export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export type CircuitStatus = (typeof CIRCUIT_STATUSES)[number];
export type ProductType = (typeof PRODUCT_TYPES)[number];

export interface Customer {
  id: string;
  name: string;
  industry: string;
  memo: string;
  createdAt: string;
}
export interface ContactRecord {
  id: string;
  date: string;
  memo: string;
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
  monthlyPrice: number;
  monthlyCost: number;
  investmentCost: number;
  status: QuoteStatus;
  quoteDate: string;
  lastContactDate: string;
  nextFollowUpDate: string;
  memo: string;
  contactHistory?: ContactRecord[];
  linkedCircuitId?: string;
  createdAt: string;
  updatedAt: string;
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
  contractStartDate: string;
  contractEndDate: string;
  status: CircuitStatus;
  memo: string;
  linkedQuoteId?: string;
}
export interface AppData {
  customers: Customer[];
  quotes: Quote[];
  circuits: Circuit[];
  targetMargin: number;
}
export const IN_PROGRESS_STATUSES: QuoteStatus[] = [
  "견적요청",
  "기술검토",
  "견적제출",
  "협상중",
];
