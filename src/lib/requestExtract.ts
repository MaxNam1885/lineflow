/**
 * 고객 요청 글을 견적 양식에 넣을 값으로 바꾼다.
 *
 * 브라우저 안에서만 돈다. 글을 서버나 AI 로 보내지 않고, 기록(log)에도 남기지 않는다.
 * 정해진 표현을 찾는 규칙(requestParser)을 그대로 쓰고, 여기서는 세 가지를 더 한다.
 *   - 읽은 값을 앱의 선택값(규격·약정 목록)에 맞춘다. 목록에 없으면 채우지 않는다.
 *   - 고객사는 정확히 하나로 읽힐 때만 고른다. 비슷한 이름이 여럿이면 후보로 돌려준다.
 *   - 방향을 알 수 없는 주소, 두 가지로 적힌 약정처럼 모호한 값은 "확인 필요"로 돌려준다.
 */
import { CIRCUIT_SPECS, CONTRACT_MONTHS, type ProductType } from "../types";
import {
  findContractMonthsAll,
  findCustomerName,
  findLooseAddresses,
  findRoute,
  parseQuoteRequest,
} from "./requestParser";

interface CustomerRef {
  id: string;
  name: string;
}

export interface ExtractedValues {
  productType?: ProductType;
  specification?: string;
  circuitCount?: number;
  contractMonths?: number;
  parentAddress?: string;
  childAddress?: string;
}

export interface Extraction {
  /** 양식에 그대로 넣어도 되는 값 */
  values: ExtractedValues;
  customer: {
    /** 글에서 읽은 고객사 이름 */
    readName?: string;
    /** 정확히 하나로 읽힌 기존 고객사. 이때만 자동으로 고른다. */
    exact?: CustomerRef;
    /** 비슷해서 사람이 골라야 하는 기존 고객사 */
    candidates: CustomerRef[];
  };
  /** 상위국인지 하위국인지 알 수 없는 주소 */
  looseAddresses: string[];
  /** 글에 약정이 여러 가지로 적혀 있을 때의 후보(개월) */
  contractCandidates: number[];
  /** 사람이 한 번 확인해야 하는 항목 */
  uncertain: Array<{ label: string; reason: string }>;
  found: string[];
  missing: string[];
}

/** 회사 이름 비교용: 공백과 (주)·주식회사 같은 표기를 뺀다 */
const normalize = (name: string) =>
  name
    .replace(/\(주\)|㈜|주식회사|유한회사|\(유\)/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();

function matchCustomer(
  text: string,
  customers: CustomerRef[],
): Extraction["customer"] {
  const readName = findCustomerName(text);
  if (readName) {
    const key = normalize(readName);
    const exacts = customers.filter((c) => normalize(c.name) === key);
    const similar = customers.filter((c) => {
      const other = normalize(c.name);
      return (
        other !== key &&
        key.length >= 2 &&
        (other.includes(key) || key.includes(other))
      );
    });
    return exacts.length === 1
      ? { readName, exact: exacts[0], candidates: similar }
      : { readName, exact: undefined, candidates: [...exacts, ...similar] };
  }
  // 이름표가 없으면 글에 나온 기존 고객사 이름을 찾는다.
  // 더 긴 이름에 포함된 짧은 이름은 같은 언급으로 보고 뺀다.
  const mentioned = customers.filter((c) => c.name && text.includes(c.name));
  const distinct = mentioned.filter(
    (c) =>
      !mentioned.some(
        (other) => other.id !== c.id && other.name.includes(c.name),
      ),
  );
  if (distinct.length === 1)
    return { readName: distinct[0].name, exact: distinct[0], candidates: [] };
  return { readName: undefined, exact: undefined, candidates: distinct };
}

export function extractRequest(
  text: string,
  customers: CustomerRef[],
): Extraction {
  const { fields } = parseQuoteRequest(text, customers);
  const values: ExtractedValues = {};
  const uncertain: Extraction["uncertain"] = [];

  if (fields.productType) values.productType = fields.productType;
  if (fields.circuitCount) values.circuitCount = fields.circuitCount;

  if (fields.specification) {
    if ((CIRCUIT_SPECS as readonly string[]).includes(fields.specification))
      values.specification = fields.specification;
    else
      uncertain.push({
        label: "회선 규격",
        reason: `글에는 ${fields.specification}(으)로 적혀 있는데 선택 목록에 없습니다.`,
      });
  }

  const terms = text.trim() ? findContractMonthsAll(text) : [];
  let contractCandidates: number[] = [];
  if (terms.length === 1) {
    if ((CONTRACT_MONTHS as readonly number[]).includes(terms[0]))
      values.contractMonths = terms[0];
    else
      uncertain.push({
        label: "약정기간",
        reason: `글에는 ${terms[0]}개월로 적혀 있는데 선택 목록에 없습니다.`,
      });
  } else if (terms.length > 1) {
    contractCandidates = terms.sort((a, b) => a - b);
    uncertain.push({
      label: "약정기간",
      reason: `약정이 ${contractCandidates.map((m) => `${m}개월`).join(", ")}로 여러 가지 적혀 있습니다.`,
    });
  }

  const route = text.trim() ? findRoute(text) : {};
  if (route.parent) values.parentAddress = route.parent;
  if (route.child) values.childAddress = route.child;
  if (route.kind === "구간 표기")
    uncertain.push({
      label: "상위국·하위국 방향",
      reason: "구간에 적힌 순서대로 앞을 상위국, 뒤를 하위국으로 넣었습니다.",
    });
  // 방향이 분명한 주소를 못 찾았을 때만 방향 없는 주소를 후보로 돌려준다.
  const looseAddresses =
    route.parent && route.child
      ? []
      : findLooseAddresses(text).filter(
          (address) => address !== route.parent && address !== route.child,
        );
  if (looseAddresses.length)
    uncertain.push({
      label: "설치 주소",
      reason: "상위국인지 하위국인지 글에서 알 수 없습니다.",
    });

  const customer = text.trim()
    ? matchCustomer(text, customers)
    : { readName: undefined, exact: undefined, candidates: [] };
  if (!customer.exact && customer.candidates.length)
    uncertain.push({
      label: "고객사",
      reason: customer.readName
        ? `"${customer.readName}"와(과) 비슷한 고객사가 ${customer.candidates.length}곳 있습니다.`
        : `글에 기존 고객사가 ${customer.candidates.length}곳 나옵니다.`,
    });

  const checklist: Array<[string, unknown]> = [
    ["고객사", customer.exact ?? customer.readName],
    ["상품", values.productType],
    ["회선 규격", values.specification],
    ["회선 수", values.circuitCount],
    ["상위국 주소", values.parentAddress],
    ["하위국 주소", values.childAddress],
    ["약정기간", values.contractMonths],
  ];
  const uncertainLabels = uncertain.map((item) => item.label);
  return {
    values,
    customer,
    looseAddresses,
    contractCandidates,
    uncertain,
    found: checklist.filter(([, value]) => value).map(([label]) => label),
    // 확인 항목으로 따로 알리는 것은 "못 찾음"에 다시 넣지 않는다.
    missing: checklist
      .filter(([label, value]) => !value && !uncertainLabels.includes(label))
      .filter(
        ([label]) =>
          !(
            /주소$/.test(label) &&
            (uncertainLabels.includes("설치 주소") || looseAddresses.length)
          ),
      )
      .map(([label]) => label),
  };
}
