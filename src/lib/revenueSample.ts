/** 실제 매출 파일과 같은 머리글을 가진 가상 매출 표를 만든다. 모든 값은 지어낸 것이다. */

export const REVENUE_FILE_HEADER = [
  "선택",
  "매출월",
  "본부",
  "수정부서",
  "부서",
  "영업담당자",
  "사번",
  "사업자번호",
  "고객사",
  "회선매출",
  "매출구분",
  "고객구분",
  "납부자번호",
  "회선번호",
  "납입자명",
  "이용자명",
  "금액",
  "회선구분",
  "기업구분",
  "상위국",
  "하위국",
  "회선규격",
  "임차구분",
  "임차비",
] as const;

const CUSTOMERS = [
  "가상넷솔루션",
  "푸른데이터랩",
  "넥스트링크코리아",
  "한빛유통",
  "모노스페이스제조",
  "오로라헬스",
  "스카이웨이브",
  "코발트로지스틱스",
];
const OWNERS = ["담당자A", "담당자B", "담당자C"];
const DEPARTMENTS = ["기업", "글로벌"];
const TEAMS = ["가상1그룹", "가상2그룹"];
const SEGMENTS = ["일반기업", "금융", "공공", "게임"];
const SPECS = ["100M", "500M", "1G", "10G"];
const PRICES = [420000, 780000, 1250000, 3600000];

/** 가상 파일에 함께 넣을 내 계약. 계약과 비교하는 흐름을 가상 데이터로 보여 주기 위한 것이다. */
export interface SampleContract {
  circuitNumber: string;
  customer: string;
  specification: string;
  /** 회선 1개의 월 요금 */
  monthlyPrice: number;
  /** 회선 1개의 월 비용 */
  monthlyCost?: number;
}

export function createSampleRevenueTable(
  month: string,
  contracts: SampleContract[] = [],
): unknown[][] {
  const rows: unknown[][] = [[...REVENUE_FILE_HEADER]];
  const push = (values: Record<string, unknown>) =>
    rows.push(REVENUE_FILE_HEADER.map((name) => values[name] ?? null));
  const base = (index: number) => {
    const customer = CUSTOMERS[index % CUSTOMERS.length];
    return {
      매출월: `${month}-01`,
      본부: "가상영업부문",
      수정부서: DEPARTMENTS[index % 5 === 0 ? 1 : 0],
      부서: TEAMS[index % TEAMS.length],
      영업담당자: OWNERS[index % OWNERS.length],
      사번: 900001 + (index % OWNERS.length),
      사업자번호: 1000000000 + (index % CUSTOMERS.length),
      고객사: customer,
      고객구분: SEGMENTS[index % SEGMENTS.length],
      납부자번호: 50000001 + (index % CUSTOMERS.length),
      회선번호: `V${month.replace("-", "")}-${String(index + 1).padStart(4, "0")}`,
      납입자명: customer,
      이용자명: customer,
      회선구분:
        index % 8 === 3 ? "코아" : index % 8 === 7 ? "선로설비" : "일반",
      기업구분: "2.기업",
      상위국: `가상국사${(index % 6) + 1}`,
      하위국: `${customer} ${(index % 4) + 1}센터`,
    };
  };
  for (let index = 0; index < 48; index += 1) {
    const spec = index % SPECS.length;
    const amount = PRICES[spec] + (index % 7) * 10000;
    const leased = index % 3 === 0;
    // 일부 임차망 회선은 임차비가 금액보다 크다(역마진).
    const costRate = index % 12 === 9 ? 1.6 : 0.45;
    push({
      ...base(index),
      매출구분: index % 6 === 5 ? "인터넷전용선" : "전용회선",
      회선규격: SPECS[spec],
      회선매출: amount,
      금액: amount,
      임차구분: leased ? "임차망" : "자가망",
      임차비: leased ? Math.round(amount * costRate) : 0,
    });
  }
  // 확인이 필요한 줄: 실제 파일에서 나오는 유형을 하나씩 넣는다.
  push({
    ...base(48),
    매출구분: "전용회선",
    회선규격: "1G",
    회선매출: -420000,
    금액: -420000,
    임차구분: "자가망",
    임차비: 0,
  });
  push({
    ...base(49),
    매출구분: "전용회선",
    회선규격: "500M",
    회선매출: 780000,
    금액: 702000,
    임차구분: "자가망",
    임차비: 0,
  });
  push({
    ...base(50),
    매출구분: "인터넷전용선",
    회선규격: "100M",
    회선매출: 420000,
    금액: 420000,
    임차구분: null,
    임차비: 0,
  });
  push({
    ...base(51),
    매출구분: "전용회선",
    회선규격: "1G",
    회선매출: 1250000,
    금액: 1250000,
    임차구분: "임차망",
    임차비: 0,
  });
  push({
    ...base(52),
    매출구분: "전용회선",
    회선규격: "100M",
    회선매출: 420000,
    금액: 420000,
    임차구분: "임차망",
    임차비: 510000,
  });
  // 내 계약의 회선번호로 된 줄: 계약과 비교되는 여러 경우를 하나씩 넣는다.
  contracts.slice(0, 6).forEach((contract, index) => {
    const cost = contract.monthlyCost ?? 0;
    const row = (amount: number, leaseCost: number, number: string) =>
      push({
        ...base(200 + index),
        고객사: contract.customer,
        납입자명: contract.customer,
        이용자명: contract.customer,
        회선번호: number,
        매출구분: "전용회선",
        회선구분: "일반",
        회선규격: contract.specification,
        회선매출: amount,
        금액: amount,
        임차구분: leaseCost > 0 ? "임차망" : "자가망",
        임차비: leaseCost,
      });
    const { circuitNumber: number, monthlyPrice: price } = contract;
    if (index === 1)
      // 매출은 줄고 임차비는 늘어난 경우
      row(price - 50000, cost + 30000, number);
    else if (index === 2)
      // 회선번호 앞뒤에 공백이 붙은 경우
      row(price, cost, `  ${number} `);
    else if (index === 3) {
      // 한 회선을 두 줄로 나눠 청구한 경우
      const first = Math.round(price * 0.6);
      const firstCost = Math.round(cost * 0.6);
      row(first, firstCost, number);
      row(price - first, cost - firstCost, number);
    } else if (index === 4)
      // VAT 포함 금액으로 들어온 경우
      row(Math.round(price * 1.1), cost, number);
    else row(price, cost, number);
  });
  // 대상이 아닌 매출구분: 올리면 자동으로 걸러지는지 보여 준다.
  for (let index = 0; index < 30; index += 1)
    push({
      ...base(100 + index),
      고객사: "가상전력",
      납입자명: "가상전력",
      이용자명: "가상전력",
      매출구분: index % 3 === 0 ? "AMI" : "배전지능화",
      회선규격: "저속",
      회선매출: 5500,
      금액: 5500,
      임차구분: "자가망",
      임차비: 0,
    });
  return rows;
}
