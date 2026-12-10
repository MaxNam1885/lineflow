import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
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
import { STORAGE_KEY, loadData, saveData } from "../lib/storage";
import { createRemoteStore, pickStartingData } from "../lib/remoteStore";
import { signOutRequest } from "../lib/authClient";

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
export type SyncStatus = "확인 중" | "서버에 저장됨" | "이 브라우저에만 저장됨";
type ContextValue = {
  data: AppData;
  today: string;
  notice: string;
  syncStatus: SyncStatus;
  /** 로그인한 사람(아이디). 로그인 없는 곳에서는 null. */
  user: string | null;
  dispatch: React.Dispatch<Action>;
  resetSamples: () => void;
  signOut: () => void;
};
/** 이 브라우저를 마지막으로 쓴 사람. 다른 사람의 내용을 내 서버로 올리지 않기 위해 둔다. */
const OWNER_KEY = "lineflow-owner";
/** 서버 저장은 변경을 이만큼 모아서 한 번에 보낸다. */
const REMOTE_SAVE_DELAY_MS = 600;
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

  // 서버 저장. 서버가 없거나 연결이 안 되면 브라우저 저장만으로 계속 동작한다.
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("확인 중");
  const remote = useMemo(
    () => createRemoteStore(window.fetch.bind(window)),
    [],
  );
  const latest = useRef(data);
  latest.current = data;
  // 서버와 같다고 확인된 마지막 내용. 같은 내용을 다시 보내지 않기 위해 둔다.
  const synced = useRef<string | null>(null);
  const [user, setUser] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    remote
      .load()
      .then(async (server) => {
        if (cancelled) return;
        const start = pickStartingData({
          server,
          localData: latest.current,
          previousOwner: window.localStorage.getItem(OWNER_KEY),
          makeSample: () =>
            loadData({ getItem: () => null, setItem: () => undefined }, today)
              .data,
        });
        if (start.upload) {
          // 서버가 비어 있으면 첫 데이터를 올린다.
          await remote.save(start.data);
          if (cancelled) return;
        }
        synced.current = JSON.stringify(start.data);
        if (start.replaceLocal) dispatch({ type: "replace", data: start.data });
        if (server.owner) {
          window.localStorage.setItem(OWNER_KEY, server.owner);
          setUser(server.owner);
        }
        setSyncStatus("서버에 저장됨");
      })
      .catch(() => {
        if (!cancelled) setSyncStatus("이 브라우저에만 저장됨");
      });
    return () => {
      cancelled = true;
    };
  }, [remote, today]);
  useEffect(() => {
    // 첫 조회가 끝나 서버와 맞춰진 뒤에만 보낸다. 조회 전 내용으로 서버를 덮어쓰지 않는다.
    if (synced.current === null) return;
    const body = JSON.stringify(data);
    if (body === synced.current) return;
    const timer = window.setTimeout(() => {
      remote
        .save(data)
        .then(() => {
          synced.current = body;
          setSyncStatus("서버에 저장됨");
        })
        .catch(() => setSyncStatus("이 브라우저에만 저장됨"));
    }, REMOTE_SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [data, remote, syncStatus]);

  const resetSamples = () => {
    const next = loadData(
      { getItem: () => null, setItem: () => undefined },
      today,
    ).data;
    dispatch({ type: "replace", data: next });
    setNotice("가상 샘플 데이터를 다시 만들었습니다.");
  };
  // 로그아웃: 서버의 로그인 기록을 지우고, 이 브라우저에 남은 내 데이터도 지운 뒤 처음으로 간다.
  const signOut = () => {
    void signOutRequest(window.fetch.bind(window)).finally(() => {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(OWNER_KEY);
      window.location.hash = "#/";
      window.location.reload();
    });
  };
  return (
    <AppContext.Provider
      value={{
        data,
        today,
        notice,
        syncStatus,
        user,
        dispatch,
        resetSamples,
        signOut,
      }}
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
