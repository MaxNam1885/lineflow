/**
 * 고객이 보낸 견적 요청 글에서 견적 조건을 뽑는다.
 * AI가 아니라 정해진 표현을 찾는 규칙이다. 못 찾은 항목은 채우지 않고 알려 준다.
 */
import type { ProductType } from "../types";

export interface RequestFields {
  customerId?: string;
  customerName?: string;
  productType?: ProductType;
  specification?: string;
  circuitCount?: number;
  contractMonths?: number;
  parentAddress?: string;
  childAddress?: string;
}

export interface ParsedRequest {
  fields: RequestFields;
  /** 찾은 항목 이름 */
  found: string[];
  /** 못 찾아서 사람이 채워야 하는 항목 이름 */
  missing: string[];
}

export const REQUEST_EXAMPLE = [
  "[가상넷솔루션] 서울 가상데이터센터 ~ 판교 샘플캠퍼스 전용회선 1G*2회선 견적 요청",
  "",
  "안녕하세요. 위 구간 전용회선 견적 요청드립니다.",
  "- 약정: 36개월",
  "- 개통 희망: 다음 달 초",
  "감사합니다.",
].join("\n");

const SPEED = /(\d+(?:\.\d+)?)\s*([GMgm])(?:bps|b)?(?![A-Za-z가-힣])/;
const ROUTE_SEPARATOR = /\s*(?:~|→|↔|⇄|<->|->)\s*/;
/** 구간의 끝 지점 뒤에 이어지는 말: 여기서 주소를 끊는다 */
const ROUTE_END =
  /[,，(]|\s\d+(?:\.\d+)?\s*[GMgm](?:bps|b)?(?![A-Za-z가-힣])|\s(?:인터넷\s*전용|전용\s*회선|전용선)|\s견적|$/;

const clean = (value: string) =>
  value
    .replace(/^[\s\-•·*]+/, "")
    .replace(/[\s.,。]+$/, "")
    .trim();

function labeled(text: string, label: RegExp): string | undefined {
  const match = text.match(
    new RegExp(`(?:${label.source})\\s*[:：]\\s*(.+)`, "m"),
  );
  const value = match ? clean(match[1]) : "";
  return value || undefined;
}

function findSpecification(text: string): string | undefined {
  const match = text.match(SPEED);
  if (!match) return undefined;
  const amount = Number(match[1]);
  const unit = match[2].toUpperCase();
  // 1000M 은 1G 로 맞춘다.
  if (unit === "M" && amount >= 1000 && amount % 1000 === 0)
    return `${amount / 1000}G`;
  return `${amount}${unit}`;
}

function findCircuitCount(text: string): number | undefined {
  const patterns = [
    /(?:회선\s*수|수량)\s*[:：]?\s*(\d+)/,
    /(\d+)\s*(?:회선|라인)/,
    /\d\s*[GMgm](?:bps|b)?\s*[*xX×]\s*(\d+)/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && Number(match[1]) >= 1) return Number(match[1]);
  }
  return undefined;
}

function findContractMonths(text: string): number | undefined {
  const months = text.match(/(\d+)\s*개월/);
  if (months) return Number(months[1]);
  const years =
    text.match(/(?:약정|계약)[^\n\d]{0,10}(\d+)\s*년/) ??
    text.match(/(\d+)\s*년\s*(?:약정|계약)/);
  return years ? Number(years[1]) * 12 : undefined;
}

function findRoute(text: string): { parent?: string; child?: string } {
  const parent = labeled(text, /상위국(?:\s*주소)?/);
  const child = labeled(text, /하위국(?:\s*주소)?|설치\s*(?:장소|주소|위치)/);
  if (parent || child) return { parent, child };

  for (const line of text.split("\n")) {
    const fromTo = line.match(/(.+?)에서\s+(.+?)까지/);
    if (fromTo) return { parent: clean(fromTo[1]), child: clean(fromTo[2]) };
    const parts = line.split(ROUTE_SEPARATOR);
    if (parts.length < 2) continue;
    // 앞쪽: 고객사 대괄호와 "구간:" 같은 이름표를 떼어 낸다.
    let left = parts[0].replace(/^\s*\[[^\]]*\]\s*/, "");
    if (/[:：]/.test(left)) left = left.slice(left.search(/[:：]/) + 1);
    left = clean(left.replace(/^\s*(?:회선\s*)?구간\s*/, ""));
    const right = clean(parts[1].slice(0, parts[1].search(ROUTE_END)));
    if (left.length >= 2 && right.length >= 2)
      return { parent: left, child: right };
  }
  return {};
}

function findCustomer(
  text: string,
  customers: Array<{ id: string; name: string }>,
): { id?: string; name?: string } {
  const bracket = text.match(/^\s*\[([^\]\n]{1,40})\]/m);
  const named =
    (bracket ? clean(bracket[1]) : undefined) ??
    labeled(text, /고객사|고객명|업체명|회사명/);
  if (named) {
    const known = customers.find((customer) => customer.name === named);
    return { id: known?.id, name: named };
  }
  // 이름표가 없으면 글 안에 나온 기존 고객사 이름을 찾는다. 긴 이름부터 본다.
  const mentioned = [...customers]
    .sort((a, b) => b.name.length - a.name.length)
    .find((customer) => customer.name && text.includes(customer.name));
  return mentioned ? { id: mentioned.id, name: mentioned.name } : {};
}

export function parseQuoteRequest(
  text: string,
  customers: Array<{ id: string; name: string }>,
): ParsedRequest {
  const fields: RequestFields = {};
  if (text.trim()) {
    const customer = findCustomer(text, customers);
    if (customer.name) fields.customerName = customer.name;
    if (customer.id) fields.customerId = customer.id;

    const route = findRoute(text);
    if (route.parent) fields.parentAddress = route.parent;
    if (route.child) fields.childAddress = route.child;

    if (/인터넷\s*전용/.test(text)) fields.productType = "인터넷전용회선";
    else if (/전용\s*회선|전용선|전용\s*라인/.test(text))
      fields.productType = "전용회선";
    // 두 지점을 잇는 구간이면 전용회선으로 본다.
    else if (route.parent && route.child) fields.productType = "전용회선";

    const specification = findSpecification(text);
    if (specification) fields.specification = specification;
    const circuitCount = findCircuitCount(text);
    if (circuitCount) fields.circuitCount = circuitCount;
    const contractMonths = findContractMonths(text);
    if (contractMonths) fields.contractMonths = contractMonths;
  }

  return summarizeFields(fields);
}

/** 뽑은 조건에서 찾은 항목과 빠진 항목의 이름을 정리한다. */
export function summarizeFields(fields: RequestFields): ParsedRequest {
  const checklist: Array<[string, unknown]> = [
    ["고객사", fields.customerName],
    ["상품", fields.productType],
    ["회선 규격", fields.specification],
    ["회선 수", fields.circuitCount],
    ["상위국 주소", fields.parentAddress],
    ["하위국 주소", fields.childAddress],
    ["약정기간", fields.contractMonths],
  ];
  return {
    fields,
    found: checklist.filter(([, value]) => value).map(([label]) => label),
    missing: checklist.filter(([, value]) => !value).map(([label]) => label),
  };
}

/** AI 가 뽑은 조건을 같은 모양으로 바꾼다. 고객사 이름이 목록에 있으면 그 고객사로 잇는다. */
export function fromExtractedFields(
  extracted: Omit<RequestFields, "customerId">,
  customers: Array<{ id: string; name: string }>,
): ParsedRequest {
  const fields: RequestFields = { ...extracted };
  const known = extracted.customerName
    ? customers.find((customer) => customer.name === extracted.customerName)
    : undefined;
  if (known) fields.customerId = known.id;
  return summarizeFields(fields);
}
