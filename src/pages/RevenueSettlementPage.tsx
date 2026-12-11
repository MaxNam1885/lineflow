import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import { won } from "../components/MoneyInput";
import { Badge } from "../components/Badge";
import { CountUp } from "../components/CountUp";
import {
  filterRevenue,
  parseRevenueTable,
  summarizeRevenue,
  type RevenueGroup,
  type RevenueParseResult,
} from "../lib/revenueLedger";
import { downloadSampleRevenueFile, readRevenueFile } from "../lib/revenueFile";
import { createSampleRevenueTable } from "../lib/revenueSample";
import { setLoadedRevenue, useLoadedRevenue } from "../lib/revenueStore";
import { ContractMatchSection } from "../components/ContractMatchSection";

const PAGE_SIZE = 100;
type View = "customer" | "owner" | "negative" | "lines";

const rate = (value: number | null) =>
  value === null ? "-" : `${value.toFixed(1)}%`;
const uniqueSorted = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));

function GroupTable({
  label,
  groups,
}: {
  label: string;
  groups: RevenueGroup[];
}) {
  // 가장 큰 매출을 기준으로 각 줄의 막대 길이를 정한다.
  const largest = Math.max(
    1,
    ...groups.map((group) => Math.abs(group.revenue)),
  );
  return (
    <table className="data-table min-w-[720px]">
      <thead>
        <tr>
          <th>{label}</th>
          <th className="text-right">회선 수</th>
          <th className="text-right">매출</th>
          <th className="text-right">임차비</th>
          <th className="text-right">마진</th>
          <th className="text-right">마진율</th>
        </tr>
      </thead>
      <tbody>
        {groups.map((group) => (
          <tr key={group.key}>
            <td className="min-w-[180px]">
              <p className="font-semibold">{group.key}</p>
              <div className="share-track mt-1.5">
                <div
                  className={`share-fill ${group.margin < 0 ? "is-negative" : ""}`}
                  style={{
                    width: `${Math.max(2, (Math.abs(group.revenue) / largest) * 100)}%`,
                  }}
                />
              </div>
            </td>
            <td className="text-right">{group.count.toLocaleString()}</td>
            <td className="text-right">{won(group.revenue)}</td>
            <td className="text-right">{won(group.leaseCost)}</td>
            <td
              className={`text-right font-semibold ${group.margin < 0 ? "text-red-600" : ""}`}
            >
              {won(group.margin)}
            </td>
            <td className="text-right">{rate(group.marginRate)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function RevenueSettlementPage() {
  const { today, data } = useApp();
  const loaded = useLoadedRevenue();
  // 가상 파일에는 내 운영 회선 몇 개의 번호를 함께 넣어, 계약과 비교되는 모습을 보여 준다.
  const sampleContracts = data.circuits
    .filter((circuit) => circuit.status === "사용중" && circuit.circuitNumber)
    .slice(0, 6)
    .map((circuit) => ({
      circuitNumber: circuit.circuitNumber,
      customer:
        data.customers.find((c) => c.id === circuit.customerId)?.name ?? "",
      specification: circuit.specification,
      monthlyPrice: circuit.monthlyPrice,
      monthlyCost: circuit.monthlyCost,
    }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("customer");
  const [owner, setOwner] = useState("");
  const [department, setDepartment] = useState("");
  const [kind, setKind] = useState("");
  const [serviceGroup, setServiceGroup] = useState("");
  const [negativeOnly, setNegativeOnly] = useState(false);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  const sampleMonth = today.slice(0, 7);

  const accept = (
    fileName: string,
    synthetic: boolean,
    result: RevenueParseResult,
  ) => {
    if (result.missingColumns.length) {
      setError(
        `이 파일에서 필요한 항목을 찾지 못했습니다: ${result.missingColumns.join(", ")}. 첫 행에 항목 이름이 있는 매출 파일인지 확인해 주세요.`,
      );
      return;
    }
    if (!result.lines.length) {
      setError(
        "전용회선·인터넷전용선 매출 줄이 없습니다. 매출구분 값을 확인해 주세요.",
      );
      return;
    }
    setError("");
    setShown(PAGE_SIZE);
    setOwner("");
    setDepartment("");
    setKind("");
    setServiceGroup("");
    setNegativeOnly(false);
    setIssuesOnly(false);
    setSearch("");
    setLoadedRevenue({ fileName, synthetic, result });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      accept(file.name, false, await readRevenueFile(file));
    } catch {
      setError(
        "파일을 읽지 못했습니다. 엑셀(.xlsx) 파일이 맞는지, 암호가 걸려 있지 않은지 확인해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  };

  const lines = loaded?.result.lines ?? [];
  const filtered = useMemo(
    () =>
      filterRevenue(lines, {
        owner,
        department,
        kind,
        serviceGroup,
        negativeOnly,
        issuesOnly,
        search,
      }),
    [
      lines,
      owner,
      department,
      kind,
      serviceGroup,
      negativeOnly,
      issuesOnly,
      search,
    ],
  );
  const summary = useMemo(() => summarizeRevenue(filtered), [filtered]);
  // 역마진만 볼 때는 적자가 큰 회선부터 보여 준다.
  const listed = useMemo(
    () =>
      negativeOnly
        ? [...filtered].sort((a, b) => a.margin - b.margin)
        : filtered,
    [filtered, negativeOnly],
  );
  const months = uniqueSorted(lines.map((line) => line.month));
  const excluded = Object.entries(loaded?.result.excluded ?? {});
  const excludedCount = excluded.reduce((sum, [, count]) => sum + count, 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="page-title">매출 정산</h2>
          <p className="sub-text mt-0.5">
            회선별 매출 파일을 올리면 전용회선·인터넷전용선만 골라 매출, 임차비,
            마진을 합산하고 계약과 견줍니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="btn-primary cursor-pointer">
            {busy ? "읽는 중…" : "매출 파일 올리기 (.xlsx)"}
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              disabled={busy}
              onChange={(event) => {
                void onFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <button
            className="btn-secondary"
            onClick={() =>
              accept(
                `가상_매출파일_${sampleMonth}.xlsx`,
                true,
                parseRevenueTable(
                  createSampleRevenueTable(sampleMonth, sampleContracts),
                ),
              )
            }
          >
            가상 매출 파일로 보기
          </button>
          <button
            className="btn-secondary"
            onClick={() =>
              void downloadSampleRevenueFile(sampleMonth, sampleContracts)
            }
          >
            가상 파일 내려받기
          </button>
        </div>
      </div>

      <div className="notice mt-4">
        올린 파일은 이 브라우저 안에서만 계산합니다. 서버로 보내거나 저장하지
        않으며, 새로고침하면 지워집니다.
      </div>
      {busy && (
        <div
          role="status"
          className="mt-3 rounded-md border border-line bg-white px-4 py-3 text-sm text-slate-600"
        >
          파일을 읽는 중입니다. 수만 줄짜리 파일은 20초쯤 걸립니다. 그동안 다른
          메뉴를 써도 됩니다.
          <div className="progress-indeterminate mt-3" />
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mt-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {!loaded ? (
        <section className="surface-card mt-6 p-10 text-center text-sm text-slate-500">
          <p className="text-base font-semibold text-slate-700">
            아직 올린 매출 파일이 없습니다.
          </p>
          <p className="mt-2">
            회사 매출 파일을 올리거나, 같은 모양의 가상 파일로 먼저 살펴보세요.
          </p>
          <p className="mt-1">
            필요한 항목: 매출구분, 고객사, 회선번호, 금액 (임차구분·임차비가
            있으면 마진까지 계산)
          </p>
        </section>
      ) : (
        <>
          <p className="surface-card mt-5 px-4 py-3 text-[13px] text-sage-600">
            <span className="sub-text mr-2">지금 보는 파일</span>
            <span className="font-bold text-ink">{loaded.fileName}</span>
            {loaded.synthetic && (
              <span className="ml-2">
                <Badge tone="blue">가상 데이터</Badge>
              </span>
            )}
            <span className="ml-2">
              · 정산월 {months.join(", ") || "미기재"} · 전체{" "}
              {loaded.result.totalRows.toLocaleString()}행 중 대상{" "}
              {lines.length.toLocaleString()}행
            </span>
            {excludedCount > 0 && (
              <span className="ml-1 text-slate-500">
                · 제외 {excludedCount.toLocaleString()}행 (
                {excluded
                  .map(([name, count]) => `${name} ${count.toLocaleString()}`)
                  .join(", ")}
                )
              </span>
            )}
          </p>

          <section
            key={loaded.fileName}
            className="stagger mt-4 grid grid-cols-2 gap-3 md:grid-cols-3"
          >
            {(
              [
                ["대상 회선", summary.total.count, "회선", "border-l-signal"],
                ["매출", summary.total.revenue, "원", "border-l-signal"],
                ["임차비", summary.total.leaseCost, "원", "border-l-slate-300"],
                [
                  `마진 (마진율 ${rate(summary.total.marginRate)})`,
                  summary.total.margin,
                  "원",
                  summary.total.margin < 0
                    ? "border-l-red-400"
                    : "border-l-emerald-400",
                ],
                [
                  "역마진 회선 (임차비 > 금액)",
                  summary.negativeMarginCount,
                  "회선",
                  summary.negativeMarginCount
                    ? "border-l-red-400"
                    : "border-l-slate-300",
                ],
                [
                  "확인 필요 (자료 문제)",
                  summary.issueCount,
                  "회선",
                  summary.issueCount
                    ? "border-l-orange-400"
                    : "border-l-slate-300",
                ],
              ] as const
            ).map(([label, value, unit, accent]) => (
              <div
                key={label}
                className={`surface-card border-l-4 p-4 ${accent}`}
              >
                <p className="kpi-label">{label}</p>
                <p
                  className={`kpi-value mt-2 whitespace-nowrap ${value < 0 ? "text-red-600" : ""}`}
                >
                  <CountUp value={value} />
                  <span className="ml-0.5 text-sm font-semibold text-slate-500">
                    {unit}
                  </span>
                </p>
              </div>
            ))}
          </section>

          <ContractMatchSection lines={lines} />

          <section className="mt-5 grid gap-3">
            <div className="surface-card overflow-x-auto">
              <GroupTable label="상품" groups={summary.byKind} />
            </div>
            <div className="surface-card overflow-x-auto">
              <GroupTable
                label="회선구분 (다크파이버 = 코아·선로설비)"
                groups={summary.byServiceGroup}
              />
            </div>
            <div className="surface-card overflow-x-auto">
              <GroupTable label="자가망·임차망" groups={summary.byLease} />
            </div>
          </section>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <select
              aria-label="영업담당자"
              className="input w-40"
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
            >
              <option value="">전체 담당자</option>
              {uniqueSorted(lines.map((line) => line.owner)).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <select
              aria-label="부서"
              className="input w-36"
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
            >
              <option value="">전체 부서</option>
              {uniqueSorted(lines.map((line) => line.department)).map(
                (name) => (
                  <option key={name}>{name}</option>
                ),
              )}
            </select>
            <select
              aria-label="상품"
              className="input w-40"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="">전체 상품</option>
              <option>전용회선</option>
              <option>인터넷전용선</option>
            </select>
            <select
              aria-label="회선구분"
              className="input w-52"
              value={serviceGroup}
              onChange={(event) => setServiceGroup(event.target.value)}
            >
              <option value="">전체 회선구분</option>
              <option value="일반 회선">일반 회선</option>
              <option value="다크파이버">다크파이버 (코아·선로설비)</option>
              <option value="상호접속">상호접속</option>
              <option value="미기재">미기재</option>
            </select>
            <input
              aria-label="검색"
              className="input w-56"
              placeholder="고객사·회선번호·국사 검색"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setShown(PAGE_SIZE);
              }}
            />
            <button
              className={`btn-secondary ${negativeOnly ? "border-red-500 text-red-700" : ""}`}
              onClick={() => {
                setNegativeOnly((value) => !value);
                setShown(PAGE_SIZE);
              }}
            >
              역마진만
            </button>
            <button
              className={`btn-secondary ${issuesOnly ? "border-orange-500 text-orange-700" : ""}`}
              onClick={() => setIssuesOnly((value) => !value)}
            >
              확인 필요만
            </button>
          </div>

          <div className="mt-4 flex gap-2">
            {(
              [
                ["customer", "고객사별"],
                ["owner", "담당자별"],
                ["negative", "역마진 고객사"],
                ["lines", "회선 목록"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                className={`btn-secondary ${view === id ? "border-signal text-signal" : ""}`}
                onClick={() => setView(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <section className="surface-card mt-3 overflow-x-auto">
            {filtered.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                조건에 맞는 회선이 없습니다. 조건을 줄여 보세요.
              </p>
            ) : view === "customer" ? (
              <GroupTable label="고객사" groups={summary.byCustomer} />
            ) : view === "owner" ? (
              <GroupTable label="영업담당자" groups={summary.byOwner} />
            ) : view === "negative" ? (
              summary.negativeMargins.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  임차비가 금액보다 큰 회선이 없습니다.
                </p>
              ) : (
                <>
                  <p className="border-b border-line px-4 py-3 text-sm text-slate-600">
                    임차비가 금액보다 큰 회선만 고객사별로 모았습니다. 적자가 큰
                    순서이며, 재협상이나 자가망 전환을 검토할 대상입니다.
                  </p>
                  <GroupTable
                    label="고객사 (역마진 회선만)"
                    groups={summary.negativeMargins}
                  />
                </>
              )
            ) : (
              <>
                <table className="data-table min-w-[1180px]">
                  <thead>
                    <tr>
                      <th>고객사·회선번호</th>
                      <th>상품·규격</th>
                      <th>상위국 → 하위국</th>
                      <th>망</th>
                      <th className="text-right">금액</th>
                      <th className="text-right">임차비</th>
                      <th className="text-right">마진</th>
                      <th>역마진·확인 필요</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listed.slice(0, shown).map((line, index) => (
                      <tr key={`${line.circuitNumber}-${index}`}>
                        <td>
                          <p className="font-semibold">{line.customer}</p>
                          <p className="text-xs text-slate-500">
                            {line.circuitNumber} · {line.owner}
                          </p>
                        </td>
                        <td>
                          {line.kind}
                          <br />
                          <span className="text-xs text-slate-500">
                            {line.specification} · {line.circuitClass || "-"}
                          </span>
                        </td>
                        <td className="text-xs">
                          {line.parentSite} → {line.childSite}
                        </td>
                        <td>{line.leaseType}</td>
                        <td className="text-right">{won(line.amount)}</td>
                        <td className="text-right">{won(line.leaseCost)}</td>
                        <td
                          className={`text-right font-semibold ${line.margin < 0 ? "text-red-600" : ""}`}
                        >
                          {won(line.margin)}
                        </td>
                        <td>
                          <div className="space-y-1">
                            {line.negativeMargin && (
                              <Badge tone="red">역마진</Badge>
                            )}
                            {line.issues.map((issue) => (
                              <Badge key={issue} tone="orange">
                                {issue}
                              </Badge>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filtered.length > shown && (
                  <div className="border-t border-line p-3 text-center">
                    <button
                      className="btn-secondary"
                      onClick={() => setShown((value) => value + PAGE_SIZE)}
                    >
                      더 보기 ({shown.toLocaleString()} /{" "}
                      {filtered.length.toLocaleString()})
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
