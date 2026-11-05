export function ComingSoonPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="max-w-2xl rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <p className="section-label">phase 2</p>
      <h3 className="mt-1 text-2xl font-bold">{title}</h3>
      <p className="mt-3 leading-7 text-slate-600">{description}</p>
      <div className="mt-6 rounded-md bg-slate-50 p-4 text-sm text-slate-600">
        이 화면은 2차 예정 기능입니다. 현재 1차에서는 고객사·견적·회선 데이터
        구조와 약정 판정 함수를 먼저 준비했습니다.
      </div>
    </div>
  );
}
