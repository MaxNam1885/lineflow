import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import {
  IN_PROGRESS_STATUSES,
  QUOTE_STATUSES,
  type QuoteStatus,
} from "../types";
import { isOverdueFollowUp } from "../lib/date";
import { Badge } from "../components/Badge";
export function TrackingPage() {
  const { data, today, dispatch } = useApp();
  const navigate = useNavigate();
  const rows = useMemo(
    () =>
      data.quotes
        .filter(
          (q) =>
            IN_PROGRESS_STATUSES.includes(q.status) &&
            (q.nextFollowUpDate === today ||
              isOverdueFollowUp(q.status, q.nextFollowUpDate, today)),
        )
        .sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate)),
    [data, today],
  );
  const customer = (id: string) =>
    data.customers.find((c) => c.id === id)?.name ?? "-";
  const contact = (id: string) => {
    const q = data.quotes.find((x) => x.id === id);
    const memo = window.prompt("오늘 고객과 나눈 내용을 기록하세요.");
    if (q && memo)
      dispatch({
        type: "upsertQuote",
        quote: {
          ...q,
          lastContactDate: today,
          contactHistory: [
            ...(q.contactHistory ?? []),
            { id: crypto.randomUUID(), date: today, memo },
          ],
          updatedAt: today,
        },
      });
  };
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">sales follow-up</p>
          <h3 className="mt-1 text-2xl font-bold">오늘 연락할 견적</h3>
          <p className="mt-2 text-sm text-slate-500">
            오늘 예정과 추적 지연인 진행 견적입니다.
          </p>
        </div>
        <Badge tone="red">{rows.length}건</Badge>
      </div>
      <div className="mt-6 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">견적번호</th>
              <th>고객사</th>
              <th>현재 상태</th>
              <th>다음 추적일</th>
              <th>마지막 접촉일</th>
              <th>빠른 처리</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((q) => {
              const overdue = isOverdueFollowUp(
                q.status,
                q.nextFollowUpDate,
                today,
              );
              return (
                <tr key={q.id} className="border-t">
                  <td className="px-4 py-3 font-semibold text-blue-700">
                    <button onClick={() => navigate(`/quotes/${q.id}`)}>
                      {q.quoteNumber}
                    </button>
                  </td>
                  <td>{customer(q.customerId)}</td>
                  <td>
                    <select
                      className="input w-28 py-1 text-xs"
                      value={q.status}
                      onChange={(e) =>
                        dispatch({
                          type: "upsertQuote",
                          quote: {
                            ...q,
                            status: e.target.value as QuoteStatus,
                            updatedAt: today,
                          },
                        })
                      }
                    >
                      {QUOTE_STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <Badge tone={overdue ? "red" : "orange"}>
                      {q.nextFollowUpDate}
                    </Badge>
                  </td>
                  <td>{q.lastContactDate || "-"}</td>
                  <td>
                    <button
                      className="text-sm font-semibold text-blue-600"
                      onClick={() => contact(q.id)}
                    >
                      접촉 기록
                    </button>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  오늘 처리할 견적이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
