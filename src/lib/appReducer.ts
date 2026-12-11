/**
 * 앱 데이터를 바꾸는 규칙. 화면(AppContext)과 떼어 두어 테스트할 수 있게 한다.
 *
 * 여러 기록을 함께 바꾸는 동작(견적서 확정, 발송 기록, 수주 회선 만들기)은 한 번의 변경으로 처리한다.
 * 그래서 중간에 끊겨 한쪽만 바뀌는 일이 없고, 같은 요청을 다시 보내도 결과가 같다.
 */
import type {
  AppData,
  Circuit,
  Customer,
  Quote,
  QuoteDocument,
  SettlementReview,
  TechRequest,
} from "../types";
import { expectedContractCount } from "./rfp";

export type Action =
  | { type: "replace"; data: AppData }
  | { type: "upsertQuote"; quote: Quote; customer?: Customer }
  | { type: "upsertCustomer"; customer: Customer }
  | { type: "upsertCircuit"; circuit: Circuit }
  | { type: "upsertSettlementReview"; review: SettlementReview }
  | { type: "upsertTechRequest"; request: TechRequest }
  | { type: "deleteQuote"; id: string }
  | { type: "targetMargin"; value: number }
  /** 견적서 버전을 확정한다. 같은 버전이 이미 있으면 덮어쓰지 않는다. */
  | { type: "confirmQuoteDocument"; document: QuoteDocument; quote: Quote }
  /** 견적서에 발송일을 적고 견적의 상태·다음 연락일을 함께 바꾼다. */
  | { type: "recordDocumentSent"; document: QuoteDocument; quote: Quote }
  /** 수주 견적의 회선을 만든다. 같은 견적의 같은 순번 회선이 이미 있으면 만들지 않는다. */
  | { type: "addCircuitsForQuote"; quote: Quote; circuits: Circuit[] };

const upsertQuote = (quotes: Quote[], quote: Quote) =>
  quotes.some((item) => item.id === quote.id)
    ? quotes.map((item) => (item.id === quote.id ? quote : item))
    : [quote, ...quotes];

export function reducer(state: AppData, action: Action): AppData {
  switch (action.type) {
    case "replace":
      return action.data;
    case "targetMargin":
      return { ...state, targetMargin: action.value };
    case "upsertCustomer":
      return {
        ...state,
        customers: state.customers.some((c) => c.id === action.customer.id)
          ? state.customers.map((c) =>
              c.id === action.customer.id ? action.customer : c,
            )
          : [...state.customers, action.customer],
      };
    case "upsertCircuit":
      return {
        ...state,
        circuits: state.circuits.some((c) => c.id === action.circuit.id)
          ? state.circuits.map((c) =>
              c.id === action.circuit.id ? action.circuit : c,
            )
          : [action.circuit, ...state.circuits],
      };
    case "upsertSettlementReview":
      return {
        ...state,
        settlementReviews: [
          ...(state.settlementReviews ?? []).filter(
            (review) =>
              !(
                review.circuitId === action.review.circuitId &&
                review.targetMonth === action.review.targetMonth
              ),
          ),
          action.review,
        ],
      };
    case "deleteQuote":
      return {
        ...state,
        quotes: state.quotes.filter((q) => q.id !== action.id),
        techRequests: (state.techRequests ?? []).filter(
          (request) => request.quoteId !== action.id,
        ),
        quoteDocuments: (state.quoteDocuments ?? []).filter(
          (document) => document.quoteId !== action.id,
        ),
      };
    case "upsertTechRequest":
      return {
        ...state,
        techRequests: [
          ...(state.techRequests ?? []).filter(
            (request) => request.id !== action.request.id,
          ),
          action.request,
        ],
      };
    case "confirmQuoteDocument": {
      const documents = state.quoteDocuments ?? [];
      return {
        ...state,
        quotes: upsertQuote(state.quotes, action.quote),
        // 확정한 문서는 고치지 않는다. 같은 id 가 다시 오면 처음 것을 둔다.
        quoteDocuments: documents.some((d) => d.id === action.document.id)
          ? documents
          : [...documents, action.document],
      };
    }
    case "recordDocumentSent":
      return {
        ...state,
        quotes: upsertQuote(state.quotes, action.quote),
        quoteDocuments: (state.quoteDocuments ?? []).map((document) =>
          document.id === action.document.id ? action.document : document,
        ),
      };
    case "addCircuitsForQuote": {
      const linked = state.circuits.filter(
        (c) => c.linkedQuoteId === action.quote.id,
      );
      const taken = new Set(linked.map((c) => c.quoteLineNo));
      // 순번이 없는 예전 회선이 있어도 견적의 회선 수를 넘겨 만들지 않는다.
      // 여러 구간 요청이면 채택한 구간 수만큼만 만든다.
      const room = Math.max(
        0,
        expectedContractCount(action.quote) - linked.length,
      );
      const fresh = action.circuits
        .filter(
          (circuit) =>
            circuit.linkedQuoteId === action.quote.id &&
            circuit.quoteLineNo !== undefined &&
            !taken.has(circuit.quoteLineNo) &&
            !state.circuits.some((c) => c.id === circuit.id),
        )
        .slice(0, room);
      return {
        ...state,
        quotes: upsertQuote(state.quotes, action.quote),
        circuits: [...fresh, ...state.circuits],
      };
    }
    case "upsertQuote": {
      const customers =
        action.customer &&
        !state.customers.some((c) => c.id === action.customer?.id)
          ? [...state.customers, action.customer]
          : state.customers;
      return {
        ...state,
        quotes: upsertQuote(state.quotes, action.quote),
        customers,
      };
    }
  }
}
