import {
  IN_PROGRESS_STATUSES,
  type CircuitStatus,
  type QuoteStatus,
} from "../types";

function toLocalDate(value: string) {
  return new Date(`${value}T00:00:00`);
}
export function getTodayLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function getContractEndDate(startDate: string, contractMonths: number) {
  const value = toLocalDate(startDate);
  value.setMonth(value.getMonth() + contractMonths);
  value.setDate(value.getDate() - 1);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
export function addDays(date: string, days: number) {
  const value = toLocalDate(date);
  value.setDate(value.getDate() + days);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
export function getDaysRemaining(endDate: string, today: string) {
  return Math.round(
    (toLocalDate(endDate).getTime() - toLocalDate(today).getTime()) / 86400000,
  );
}
export type ContractLabel =
  "30일 이내" | "90일 이내" | "180일 이내" | "정상" | "무약정" | "해지";
export function getContractStatus(
  endDate: string,
  today: string,
  status: CircuitStatus,
) {
  if (status === "해지")
    return {
      label: "해지" as ContractLabel,
      daysRemaining: null,
      included: false,
    };
  if (!endDate)
    return {
      label: "무약정" as ContractLabel,
      daysRemaining: null,
      included: true,
    };
  const daysRemaining = getDaysRemaining(endDate, today);
  if (daysRemaining < 0)
    return { label: "무약정" as ContractLabel, daysRemaining, included: true };
  if (daysRemaining <= 30)
    return {
      label: "30일 이내" as ContractLabel,
      daysRemaining,
      included: true,
    };
  if (daysRemaining <= 90)
    return {
      label: "90일 이내" as ContractLabel,
      daysRemaining,
      included: true,
    };
  if (daysRemaining <= 180)
    return {
      label: "180일 이내" as ContractLabel,
      daysRemaining,
      included: true,
    };
  return { label: "정상" as ContractLabel, daysRemaining, included: true };
}
export function isOverdueFollowUp(
  status: QuoteStatus,
  nextFollowUpDate: string,
  today: string,
) {
  return (
    IN_PROGRESS_STATUSES.includes(status) &&
    Boolean(nextFollowUpDate) &&
    nextFollowUpDate < today
  );
}
