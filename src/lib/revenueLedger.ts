/** 회사 매출 파일(회선 한 줄당 매출 한 줄)을 읽어 정액 회선만 합산한다. */

export const REVENUE_KINDS = ["전용회선", "인터넷전용선"] as const;
export type RevenueKind = (typeof REVENUE_KINDS)[number];
export type LeaseType = "자가망" | "임차망" | "미기재";
/** 회선구분을 묶은 것. 코아와 선로설비는 광섬유 자체를 빌려주는 다크파이버다. */
export type ServiceGroup = "일반 회선" | "다크파이버" | "상호접속" | "미기재";
/** 자료 자체에 문제가 있어 사람이 봐야 하는 사유. 역마진은 여기에 넣지 않는다. */
export type RevenueIssue =
  | "금액 확인 필요"
  | "음수 금액"
  | "회선매출과 금액 불일치"
  | "임차구분 미기재"
  | "임차망인데 임차비 없음";

export interface RevenueLine {
  month: string;
  division: string;
  department: string;
  team: string;
  owner: string;
  customer: string;
  kind: RevenueKind;
  customerSegment: string;
  payerNumber: string;
  circuitNumber: string;
  amount: number;
  /** 파일의 회선구분 원래 값 */
  circuitClass: string;
  serviceGroup: ServiceGroup;
  parentSite: string;
  childSite: string;
  specification: string;
  leaseType: LeaseType;
  leaseCost: number;
  margin: number;
  /** 임차비가 금액보다 큰 회선. 금액이 음수이거나 읽지 못한 줄은 해당하지 않는다. */
  negativeMargin: boolean;
  issues: RevenueIssue[];
}

export interface RevenueParseResult {
  lines: RevenueLine[];
  /** 대상이 아니어서 뺀 행 수 (매출구분별) */
  excluded: Record<string, number>;
  missingColumns: string[];
  totalRows: number;
}

const REQUIRED_COLUMNS = ["매출구분", "고객사", "회선번호", "금액"];
const HEADER_SEARCH_ROWS = 15;
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);

const text = (value: unknown) =>
  value === null || value === undefined ? "" : String(value).trim();

function toServiceGroup(circuitClass: string): ServiceGroup {
  if (circuitClass === "코아" || circuitClass === "선로설비")
    return "다크파이버";
  if (circuitClass === "일반") return "일반 회선";
  if (circuitClass === "상호접속") return "상호접속";
  return "미기재";
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[,\s원]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

function toMonth(value: unknown): string {
  const fromDate = (date: Date) =>
    `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  if (value instanceof Date && !Number.isNaN(value.getTime()))
    // 엑셀 날짜는 자정이라 시간대에 따라 전날로 밀릴 수 있어 12시간을 더해 읽는다.
    return fromDate(new Date(value.getTime() + 12 * 3600 * 1000));
  if (typeof value === "number" && value > 20000 && value < 80000)
    return fromDate(new Date(EXCEL_EPOCH_UTC + Math.round(value) * 86400000));
  const match = text(value).match(/^(\d{4})\D?(\d{2})/);
  return match ? `${match[1]}-${match[2]}` : "";
}

function findHeader(table: unknown[][]) {
  for (let i = 0; i < Math.min(table.length, HEADER_SEARCH_ROWS); i += 1) {
    const names = (table[i] ?? []).map(text);
    if (names.includes("매출구분")) return { index: i, names };
  }
  return null;
}

export function parseRevenueTable(table: unknown[][]): RevenueParseResult {
  const header = findHeader(table);
  if (!header)
    return {
      lines: [],
      excluded: {},
      missingColumns: REQUIRED_COLUMNS,
      totalRows: 0,
    };
  const column = new Map<string, number>();
  header.names.forEach((name, index) => {
    if (name && !column.has(name)) column.set(name, index);
  });
  const missingColumns = REQUIRED_COLUMNS.filter((name) => !column.has(name));
  if (missingColumns.length)
    return { lines: [], excluded: {}, missingColumns, totalRows: 0 };

  const lines: RevenueLine[] = [];
  const excluded: Record<string, number> = {};
  let totalRows = 0;
  for (const row of table.slice(header.index + 1)) {
    const cell = (name: string) => {
      const index = column.get(name);
      return index === undefined ? null : (row?.[index] ?? null);
    };
    const kind = text(cell("매출구분"));
    if (!kind) continue;
    totalRows += 1;
    if (!(REVENUE_KINDS as readonly string[]).includes(kind)) {
      excluded[kind] = (excluded[kind] ?? 0) + 1;
      continue;
    }
    const issues: RevenueIssue[] = [];
    const amount = toNumber(cell("금액"));
    const listed = toNumber(cell("회선매출"));
    const leaseText = text(cell("임차구분"));
    const leaseType: LeaseType =
      leaseText === "자가망" || leaseText === "임차망" ? leaseText : "미기재";
    const leaseCost = toNumber(cell("임차비")) ?? 0;
    if (amount === null) issues.push("금액 확인 필요");
    else {
      if (amount < 0) issues.push("음수 금액");
      if (listed !== null && listed !== amount)
        issues.push("회선매출과 금액 불일치");
    }
    if (leaseType === "미기재") issues.push("임차구분 미기재");
    if (leaseType === "임차망" && leaseCost <= 0)
      issues.push("임차망인데 임차비 없음");
    const circuitClass = text(cell("회선구분"));
    lines.push({
      month: toMonth(cell("매출월")),
      division: text(cell("본부")),
      department: text(cell("수정부서")) || text(cell("부서")),
      team: text(cell("부서")),
      owner: text(cell("영업담당자")),
      customer: text(cell("고객사")),
      kind: kind as RevenueKind,
      customerSegment: text(cell("고객구분")),
      payerNumber: text(cell("납부자번호")),
      circuitNumber: text(cell("회선번호")),
      amount: amount ?? 0,
      circuitClass,
      serviceGroup: toServiceGroup(circuitClass),
      parentSite: text(cell("상위국")),
      childSite: text(cell("하위국")),
      specification: text(cell("회선규격")),
      leaseType,
      leaseCost,
      margin: (amount ?? 0) - leaseCost,
      negativeMargin: amount !== null && amount >= 0 && leaseCost > amount,
      issues,
    });
  }
  return { lines, excluded, missingColumns: [], totalRows };
}

export interface RevenueGroup {
  key: string;
  count: number;
  revenue: number;
  leaseCost: number;
  margin: number;
  marginRate: number | null;
}

/** 금액을 읽지 못한 줄은 합계에 넣지 않는다. */
const countsInTotal = (line: RevenueLine) =>
  !line.issues.includes("금액 확인 필요");

function group(key: string, lines: RevenueLine[]): RevenueGroup {
  const revenue = lines.reduce((sum, line) => sum + line.amount, 0);
  const leaseCost = lines.reduce((sum, line) => sum + line.leaseCost, 0);
  const margin = revenue - leaseCost;
  return {
    key,
    count: lines.length,
    revenue,
    leaseCost,
    margin,
    marginRate: revenue > 0 ? Math.round((margin / revenue) * 1000) / 10 : null,
  };
}

function groupBy(lines: RevenueLine[], pick: (line: RevenueLine) => string) {
  const buckets = new Map<string, RevenueLine[]>();
  for (const line of lines) {
    const key = pick(line) || "(비어 있음)";
    const bucket = buckets.get(key);
    if (bucket) bucket.push(line);
    else buckets.set(key, [line]);
  }
  return [...buckets.entries()]
    .map(([key, items]) => group(key, items))
    .sort((a, b) => b.revenue - a.revenue || a.key.localeCompare(b.key, "ko"));
}

export function summarizeRevenue(lines: RevenueLine[]) {
  const counted = lines.filter(countsInTotal);
  const negative = counted.filter((line) => line.negativeMargin);
  return {
    total: group("전체", counted),
    lineCount: lines.length,
    issueCount: lines.filter((line) => line.issues.length > 0).length,
    negativeMarginCount: negative.length,
    /** 역마진 회선만 고객사별로 묶어 적자가 큰 순서로 */
    negativeMargins: groupBy(negative, (line) => line.customer).sort(
      (a, b) => a.margin - b.margin || a.key.localeCompare(b.key, "ko"),
    ),
    byCustomer: groupBy(counted, (line) => line.customer),
    byKind: groupBy(counted, (line) => line.kind),
    byServiceGroup: groupBy(counted, (line) => line.serviceGroup),
    byDepartment: groupBy(counted, (line) => line.department),
    byOwner: groupBy(counted, (line) => line.owner),
    byLease: groupBy(counted, (line) => line.leaseType),
  };
}

export interface RevenueFilter {
  owner?: string;
  department?: string;
  kind?: string;
  serviceGroup?: string;
  negativeOnly?: boolean;
  issuesOnly?: boolean;
  search?: string;
}

export function filterRevenue(lines: RevenueLine[], filter: RevenueFilter) {
  const keyword = filter.search?.trim().toLowerCase() ?? "";
  return lines.filter(
    (line) =>
      (!filter.owner || line.owner === filter.owner) &&
      (!filter.department || line.department === filter.department) &&
      (!filter.kind || line.kind === filter.kind) &&
      (!filter.serviceGroup || line.serviceGroup === filter.serviceGroup) &&
      (!filter.negativeOnly || line.negativeMargin) &&
      (!filter.issuesOnly || line.issues.length > 0) &&
      (!keyword ||
        [line.customer, line.circuitNumber, line.parentSite, line.childSite]
          .join(" ")
          .toLowerCase()
          .includes(keyword)),
  );
}
