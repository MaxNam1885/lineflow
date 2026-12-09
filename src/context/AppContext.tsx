import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from "react";
import type {
  AppData,
  Circuit,
  Customer,
  Quote,
  SettlementReview,
  TechRequest,
} from "../types";
import { getTodayLocal } from "../lib/date";
import { loadData, saveData } from "../lib/storage";

type Action =
  | { type: "replace"; data: AppData }
  | { type: "upsertQuote"; quote: Quote; customer?: Customer }
  | { type: "upsertCircuit"; circuit: Circuit }
  | { type: "upsertSettlementReview"; review: SettlementReview }
  | { type: "upsertTechRequest"; request: TechRequest }
  | { type: "deleteQuote"; id: string }
  | { type: "targetMargin"; value: number };
function reducer(state: AppData, action: Action): AppData {
  if (action.type === "replace") return action.data;
  if (action.type === "targetMargin")
    return { ...state, targetMargin: action.value };
  if (action.type === "upsertCircuit")
    return {
      ...state,
      circuits: state.circuits.some((c) => c.id === action.circuit.id)
        ? state.circuits.map((c) =>
            c.id === action.circuit.id ? action.circuit : c,
          )
        : [action.circuit, ...state.circuits],
    };
  if (action.type === "upsertSettlementReview")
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
  if (action.type === "deleteQuote")
    return {
      ...state,
      quotes: state.quotes.filter((q) => q.id !== action.id),
      techRequests: (state.techRequests ?? []).filter(
        (request) => request.quoteId !== action.id,
      ),
    };
  if (action.type === "upsertTechRequest")
    return {
      ...state,
      techRequests: [
        ...(state.techRequests ?? []).filter(
          (request) => request.id !== action.request.id,
        ),
        action.request,
      ],
    };
  const quotes = state.quotes.some((q) => q.id === action.quote.id)
    ? state.quotes.map((q) => (q.id === action.quote.id ? action.quote : q))
    : [action.quote, ...state.quotes];
  const customers =
    action.customer &&
    !state.customers.some((c) => c.id === action.customer?.id)
      ? [...state.customers, action.customer]
      : state.customers;
  return { ...state, quotes, customers };
}
type ContextValue = {
  data: AppData;
  today: string;
  notice: string;
  dispatch: React.Dispatch<Action>;
  resetSamples: () => void;
};
const AppContext = createContext<ContextValue | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const today = getTodayLocal();
  const initial = useMemo(() => loadData(window.localStorage, today), [today]);
  const [data, dispatch] = useReducer(reducer, initial.data);
  const [notice, setNotice] = useState(
    initial.recovered
      ? "저장 데이터가 손상되어 가상 샘플 데이터로 복구했습니다."
      : "",
  );
  useEffect(() => saveData(window.localStorage, data), [data]);
  const resetSamples = () => {
    const next = loadData(
      { getItem: () => null, setItem: () => undefined },
      today,
    ).data;
    dispatch({ type: "replace", data: next });
    setNotice("가상 샘플 데이터를 다시 만들었습니다.");
  };
  return (
    <AppContext.Provider
      value={{ data, today, notice, dispatch, resetSamples }}
    >
      {children}
    </AppContext.Provider>
  );
}
export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("AppProvider 안에서 사용하세요.");
  return context;
}
