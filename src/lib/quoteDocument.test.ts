import { describe, expect, it } from "vitest";
import {
  confirmDocument,
  documentMoney,
  documentsOf,
  draftTerms,
  installFeeText,
  latestSent,
  recordSent,
} from "./quoteDocument";
import { withAmounts } from "./quoteCosts";
import type { Quote, QuoteDocument } from "../types";

const quote: Quote = withAmounts(
  {
    id: "q-1",
    quoteNumber: "Q-2026-900",
    customerId: "c-1",
    productType: "전용회선",
    parentAddress: "서울시 가상구 중심로 1",
    childAddress: "경기도 샘플시 연결로 2",
    specification: "1G",
    circuitCount: 2,
    contractMonths: 36,
    monthlyPrice: 0,
    monthlyCost: 0,
    investmentCost: 0,
    status: "기술검토",
    quoteDate: "2026-12-10",
    lastContactDate: "",
    nextFollowUpDate: "",
    memo: "내부 메모: 경쟁사 대비 5% 낮게",
    createdAt: "2026-12-10",
    updatedAt: "2026-12-10",
    installFee: 500000,
    offerConditions: "개통 후 익월부터 과금",
  },
  { monthlyPrice: 1500000, monthlyCost: 900000, investmentCost: 36000000 },
);
const terms = (q: Quote = quote) => draftTerms(q, "가상넷솔루션", "2027-01-09");

describe("견적서 확정과 버전", () => {
  it("처음 확정하면 v1 이고 그때의 조건을 담는다", () => {
    const { document, created } = confirmDocument([], terms(), "2026-12-12");
    expect(created).toBe(true);
    expect(document).toMatchObject({
      id: "q-1-v1",
      version: 1,
      issuedAt: "2026-12-12",
      validUntil: "2027-01-09",
      quoteNumber: "Q-2026-900",
      customerName: "가상넷솔루션",
      contractMonths: 36,
      monthlyPrice: 1500000,
      installFee: 500000,
      vatRate: 0.1,
    });
  });

  it("견적서에는 내부 원가·투자비·메모가 들어가지 않는다", () => {
    const { document } = confirmDocument([], terms(), "2026-12-12");
    const text = JSON.stringify(document);
    expect(text).not.toContain("900000");
    expect(text).not.toContain("36000000");
    expect(text).not.toContain("내부 메모");
    expect(Object.keys(document)).not.toContain("monthlyCost");
    expect(Object.keys(document)).not.toContain("investmentCost");
  });

  it("같은 조건으로 다시 확정해도 버전이 늘지 않는다", () => {
    const first = confirmDocument([], terms(), "2026-12-12");
    const again = confirmDocument([first.document], terms(), "2026-12-13");
    expect(again.created).toBe(false);
    expect(again.document).toBe(first.document);
  });

  it("회선료를 바꾸면 v2 가 되고 v1 은 발행 당시 금액으로 남는다", () => {
    const v1 = confirmDocument([], terms(), "2026-12-12").document;
    const changed = withAmounts(quote, { monthlyPrice: 1400000 });
    const v2 = confirmDocument([v1], terms(changed), "2026-12-15");
    expect(v2.created).toBe(true);
    expect(v2.document.id).toBe("q-1-v2");
    expect(v2.document.monthlyPrice).toBe(1400000);
    expect(v1.monthlyPrice).toBe(1500000);
    expect(documentsOf([v2.document, v1], "q-1").map((d) => d.version)).toEqual(
      [1, 2],
    );
  });

  it("다른 견적의 견적서와 버전 번호가 섞이지 않는다", () => {
    const other = {
      ...confirmDocument([], terms(), "2026-12-12").document,
      id: "q-9-v3",
      quoteId: "q-9",
      version: 3,
    };
    expect(
      confirmDocument([other], terms(), "2026-12-12").document.version,
    ).toBe(1);
  });

  it("회선료가 비어 있으면 확정하지 못한다", () => {
    const blank = withAmounts(quote, { monthlyPrice: null });
    expect(() => confirmDocument([], terms(blank), "2026-12-12")).toThrow();
  });
});

describe("견적서 금액", () => {
  it("회선당·전체 월 요금과 설치비를 공급가액, 부가세, 합계로 나눠 보여 준다", () => {
    const { document } = confirmDocument([], terms(), "2026-12-12");
    expect(documentMoney(document)).toEqual({
      monthlyPerCircuit: 1500000,
      monthlyTotal: 3000000,
      monthlyVat: 300000,
      monthlyWithVat: 3300000,
      install: 500000,
      installVat: 50000,
      installWithVat: 550000,
      contractTotal: 3000000 * 36 + 500000,
    });
  });

  it("설치비가 해당 없음이면 0원으로 더하지 않고 비워 둔다", () => {
    const { document } = confirmDocument(
      [],
      terms({ ...quote, installFee: null }),
      "2026-12-12",
    );
    const money = documentMoney(document);
    expect(money.install).toBeNull();
    expect(money.installWithVat).toBeNull();
    expect(money.contractTotal).toBe(3000000 * 36);
  });
});

describe("고객 청구 설치비", () => {
  it("미입력은 별도 협의, 0원은 설치비 없음, 금액은 그대로 읽는다", () => {
    expect(installFeeText(null)).toBe("별도 협의");
    expect(installFeeText(0)).toBe("설치비 없음");
    expect(installFeeText(300000)).toBe("300,000원");
  });

  it("내부 투자비를 고객 청구 설치비로 채우지 않는다", () => {
    const drafted = draftTerms(
      { ...quote, investmentCost: 3600000, installFee: undefined },
      "가상넷솔루션",
      "2027-01-09",
    );
    expect(drafted.installFee).toBeNull();
  });

  it("설치비는 견적 전체에 한 번이다. 회선 수를 곱하지 않는다", () => {
    const money = documentMoney({
      monthlyPrice: 1000000,
      circuitCount: 2,
      contractMonths: 36,
      installFee: 300000,
      vatRate: 0.1,
    });
    expect(money.install).toBe(300000);
    expect(money.installVat).toBe(30000);
    expect(money.installWithVat).toBe(330000);
    expect(money.contractTotal).toBe(2000000 * 36 + 300000);
  });

  it("설치비만 바꿔도 새 버전이 되고, 앞 버전의 설치비는 그대로다", () => {
    const first = confirmDocument(
      [],
      terms({ ...quote, installFee: 300000 }),
      "2026-12-12",
    ).document;
    const second = confirmDocument(
      [first],
      terms({ ...quote, installFee: 500000 }),
      "2026-12-13",
    );
    expect(second.created).toBe(true);
    expect([first.installFee, second.document.installFee]).toEqual([
      300000, 500000,
    ]);
    expect(second.document.vatRate).toBe(0.1);
  });
});

describe("발송 기록", () => {
  const v1 = confirmDocument([], terms(), "2026-12-12").document;
  const v2 = confirmDocument(
    [v1],
    terms(withAmounts(quote, { monthlyPrice: 1400000 })),
    "2026-12-15",
  ).document;

  it("확정과 발송은 따로다. 확정만 한 문서에는 발송일이 없다", () => {
    expect(v1.sentAt).toBeUndefined();
    expect(latestSent([v1, v2], "q-1")).toBeUndefined();
  });

  it("고른 버전에 발송일과 다음 연락일을 적고 조건은 바꾸지 않는다", () => {
    const sent = recordSent(v1, "2026-12-13", "2026-12-20");
    expect(sent).toMatchObject({
      sentAt: "2026-12-13",
      nextContactDate: "2026-12-20",
      monthlyPrice: 1500000,
      version: 1,
    });
  });

  it("가장 나중에 보낸 버전이 최신 발송본이다", () => {
    const docs: QuoteDocument[] = [
      recordSent(v1, "2026-12-13", "2026-12-20"),
      recordSent(v2, "2026-12-16", "2026-12-23"),
    ];
    expect(latestSent(docs, "q-1")?.version).toBe(2);
    expect(latestSent([docs[0], v2], "q-1")?.version).toBe(1);
  });
});
