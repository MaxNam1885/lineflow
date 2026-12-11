import { getDaysRemaining } from "./date";
import type { Circuit } from "../types";

export type ContractRisk =
  | "만료"
  | "30일 이내"
  | "90일 이내"
  | "90일 초과"
  | "무약정"
  | "개통 대기"
  | "해지";

export function getContractRisk(circuit: Circuit, today: string): ContractRisk {
  if (circuit.status === "해지") return "해지";
  if (circuit.status === "개통대기") return "개통 대기";
  if (!circuit.contractEndDate) return "무약정";
  const days = getDaysRemaining(circuit.contractEndDate, today);
  if (days < 0) return "만료";
  if (days <= 30) return "30일 이내";
  if (days <= 90) return "90일 이내";
  return "90일 초과";
}

export function completeRenewal(
  circuit: Circuit,
  contractStartDate: string,
  contractEndDate: string,
  contractMonths: number,
  completedAt: string,
): Circuit {
  return {
    ...circuit,
    contractStartDate,
    contractEndDate,
    contractMonths,
    renewalStatus: "재약정 완료",
    renewalConfirmed: true,
    contractHistory: [
      ...(circuit.contractHistory ?? []),
      {
        contractStartDate: circuit.contractStartDate,
        contractEndDate: circuit.contractEndDate,
        contractMonths: circuit.contractMonths,
        completedAt,
      },
    ],
  };
}

export function summarizeContractRisk(circuits: Circuit[], today: string) {
  const active = circuits.filter((circuit) => circuit.status === "사용중");
  const risks = active.map((circuit) => ({
    circuit,
    risk: getContractRisk(circuit, today),
  }));
  const count = (risk: ContractRisk) =>
    risks.filter((item) => item.risk === risk).length;
  const atRisk = risks.filter((item) =>
    ["만료", "30일 이내", "90일 이내"].includes(item.risk),
  );
  return {
    managed: active.length,
    expired: count("만료"),
    within30: count("30일 이내"),
    within90: count("90일 이내"),
    uncontracted: count("무약정"),
    renewalInProgress: active.filter(
      (circuit) =>
        circuit.renewalStatus &&
        !["미착수", "재약정 완료", "재약정 실패"].includes(
          circuit.renewalStatus,
        ),
    ).length,
    riskMrc: atRisk.reduce((sum, item) => sum + item.circuit.monthlyPrice, 0),
  };
}

export function summarizeCustomerContractRisk(
  circuits: Circuit[],
  today: string,
) {
  const byCustomer = circuits
    .filter((circuit) => circuit.status === "사용중")
    .reduce<Record<string, Circuit[]>>(
      (groups, circuit) => ({
        ...groups,
        [circuit.customerId]: [...(groups[circuit.customerId] ?? []), circuit],
      }),
      {},
    );
  return Object.entries(byCustomer).map(([customerId, rows]) => {
    const summary = summarizeContractRisk(rows, today);
    const eligible = rows.filter((circuit) =>
      ["만료", "30일 이내", "90일 이내"].includes(
        getContractRisk(circuit, today),
      ),
    );
    const completed = eligible.filter(
      (circuit) => circuit.renewalStatus === "재약정 완료",
    );
    return {
      customerId,
      circuitCount: rows.length,
      totalMrc: rows.reduce((sum, circuit) => sum + circuit.monthlyPrice, 0),
      ...summary,
      renewalProgress: eligible.length
        ? Math.round((completed.length / eligible.length) * 100)
        : 0,
    };
  });
}
