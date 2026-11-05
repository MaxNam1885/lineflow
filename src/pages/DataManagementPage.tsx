import { useState } from "react";
import { useApp } from "../context/AppContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
export function DataManagementPage() {
  const { data, dispatch, resetSamples } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [margin, setMargin] = useState(data.targetMargin);
  return (
    <div>
      <p className="section-label">data management</p>
      <h3 className="mt-1 text-2xl font-bold">데이터 관리</h3>
      <div className="mt-6 grid max-w-3xl grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h4 className="font-bold">목표 이익률 설정</h4>
          <p className="mt-2 text-sm text-slate-500">
            손익 분석의 최소 월 회선료와 색상 판정에 사용합니다.
          </p>
          <div className="mt-4 flex gap-2">
            <input
              className="input w-28"
              type="number"
              min="0"
              max="99"
              value={margin}
              onChange={(e) => setMargin(Number(e.target.value))}
            />
            <button
              className="btn-primary"
              onClick={() => dispatch({ type: "targetMargin", value: margin })}
            >
              저장
            </button>
          </div>
        </section>
        <section className="rounded-lg border border-red-200 bg-white p-6 shadow-sm">
          <h4 className="font-bold text-red-700">샘플 데이터 초기화</h4>
          <p className="mt-2 text-sm text-slate-500">
            현재 입력한 고객사와 견적을 가상 샘플 데이터로 바꿉니다.
          </p>
          <button className="btn-danger mt-4" onClick={() => setConfirm(true)}>
            샘플 데이터 다시 만들기
          </button>
        </section>
      </div>
      <ConfirmDialog
        open={confirm}
        title="샘플 데이터로 초기화할까요?"
        message="현재 브라우저에 저장된 데이터가 모두 대체됩니다."
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          resetSamples();
          setConfirm(false);
        }}
      />
    </div>
  );
}
