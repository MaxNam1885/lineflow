import type { AppData, Circuit, Customer, Quote } from "../types";
import { addDays } from "./date";

export function createSampleData(today: string): AppData {
  const names = [
    "가상넷솔루션",
    "푸른데이터랩",
    "넥스트링크코리아",
    "한빛유통",
    "모노스페이스제조",
    "오로라헬스",
    "스카이웨이브",
    "코발트로지스틱스",
  ];
  const customers: Customer[] = names.map((name, index) => ({
    id: `customer-${index + 1}`,
    name,
    industry: ["IT 서비스", "데이터 분석", "제조", "유통"][index % 4],
    memo: "가상 데이터 기반 교육용 고객사입니다.",
    createdAt: today,
  }));
  const statuses: Quote["status"][] = [
    "견적요청",
    "기술검토",
    "견적제출",
    "협상중",
    "수주",
    "실주",
    "보류",
    "견적요청",
    "기술검토",
    "견적제출",
    "협상중",
    "수주",
  ];
  const quotes: Quote[] = statuses.map((status, index) => ({
    id: `quote-${index + 1}`,
    quoteNumber: `Q-${today.slice(0, 4)}-${String(index + 1).padStart(3, "0")}`,
    customerId: customers[index % customers.length].id,
    productType: index % 2 ? "인터넷전용회선" : "전용회선",
    parentAddress: `서울시 가상구 중심로 ${10 + index}`,
    childAddress: `경기도 샘플시 연결로 ${20 + index}`,
    specification: ["100M", "500M", "1G"][index % 3],
    circuitCount: (index % 3) + 1,
    contractMonths: [12, 24, 36, 48, 60][index % 5],
    monthlyPrice: index === 5 ? 400000 : 700000 + index * 70000,
    monthlyCost: index === 5 ? 300000 : 330000 + index * 35000,
    investmentCost:
      index === 7 ? 0 : index === 5 ? 8000000 : 1000000 + index * 450000,
    status,
    quoteDate: addDays(today, -30 - index * 3),
    lastContactDate: addDays(today, -index - 2),
    nextFollowUpDate:
      index < 4
        ? addDays(today, -index - 1)
        : index === 8
          ? ""
          : addDays(today, index + 2),
    memo: "시연용 가상 견적입니다.",
    createdAt: addDays(today, -40 - index),
    updatedAt: addDays(today, -index),
  }));
  const endOffsets = [
    10, 20, 28, 45, 70, 88, 120, 150, 175, -3, -10, 15, 55, 95, 200, 240, 30,
    80, 130, 180,
  ];
  const circuits: Circuit[] = endOffsets.map((offset, index) => ({
    id: `circuit-${index + 1}`,
    circuitNumber: `L-${today.slice(0, 4)}-${String(index + 1).padStart(3, "0")}`,
    customerId: customers[index % customers.length].id,
    productType: index % 2 ? "인터넷전용회선" : "전용회선",
    specification: ["100M", "500M", "1G", "10G"][index % 4],
    parentAddress: `서울시 가상구 중심로 ${index + 1}`,
    childAddress: `인천시 예시구 연결로 ${index + 1}`,
    monthlyPrice: 500000 + index * 30000,
    // 두 건은 일부러 비워 "월 원가 누락" 확인 흐름을 보여 준다.
    monthlyCost:
      index === 6 || index === 13 ? undefined : 280000 + index * 17000,
    contractStartDate: addDays(today, -365),
    contractEndDate: index === 16 ? "" : addDays(today, offset),
    status: index >= 18 ? "해지" : "사용중",
    memo: "시연용 가상 회선입니다.",
    linkedQuoteId: index < 2 ? quotes[index].id : undefined,
  }));
  return { customers, quotes, circuits, targetMargin: 30 };
}
