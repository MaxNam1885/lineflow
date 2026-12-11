import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { QuoteDocumentView } from "../components/QuoteDocumentView";
import { documentsOf } from "../lib/quoteDocument";

/**
 * 확정한 견적서 한 버전을 열어 보고 PDF 로 받는 화면.
 * 저장해 둔 그 버전의 값만 쓴다. 지금 견적의 조건이나 회사 기준값은 읽지 않는다.
 * PDF 는 브라우저의 인쇄 기능("PDF로 저장")으로 만든다.
 */
export function QuoteDocumentPage() {
  const { id, version } = useParams();
  const { data } = useApp();
  const navigate = useNavigate();
  const document_ = documentsOf(data.quoteDocuments ?? [], id ?? "").find(
    (item) => item.version === Number(version),
  );
  // 인쇄할 때 PDF 파일 이름이 되도록 제목을 바꿔 둔다.
  useEffect(() => {
    if (!document_) return;
    const before = document.title;
    document.title = `견적서_${document_.quoteNumber}_v${document_.version}`;
    return () => {
      document.title = before;
    };
  }, [document_]);

  if (!document_)
    return (
      <div className="mx-auto max-w-3xl">
        <p>이 버전의 견적서를 찾을 수 없습니다.</p>
        <button
          className="btn-secondary mt-3"
          onClick={() => navigate(`/quotes/${id}`)}
        >
          견적으로 돌아가기
        </button>
      </div>
    );
  return (
    <div>
      <div className="no-print mx-auto mb-4 flex max-w-[760px] flex-wrap items-center justify-between gap-3">
        <button
          className="text-sm font-semibold text-sage-600 hover:underline"
          onClick={() => navigate(`/quotes/${id}`)}
        >
          ← 견적으로 돌아가기
        </button>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">
            {document_.sentAt
              ? `${document_.sentAt} 발송`
              : "아직 발송 기록 없음"}
            {" · "}발행 당시 내용 그대로입니다
          </span>
          <button className="btn-primary" onClick={() => window.print()}>
            PDF로 저장 (인쇄)
          </button>
        </div>
      </div>
      <QuoteDocumentView
        terms={document_}
        versionLabel={`v${document_.version}`}
        issuedAt={document_.issuedAt}
      />
      <p className="no-print mx-auto mt-3 max-w-[760px] text-xs text-slate-500">
        인쇄 창에서 대상을 "PDF로 저장"으로 고르면 PDF 파일로 받을 수 있습니다.
        몇 번을 받아도 같은 v{document_.version}입니다.
      </p>
    </div>
  );
}
