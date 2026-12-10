import { describe, expect, it } from "vitest";
import { requestAiExtraction } from "./aiClient";
import { fromExtractedFields } from "./requestParser";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const fakeFetch = (response: () => Response | Promise<Response>) => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchFn = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return response();
  }) as typeof fetch;
  return { fetchFn, calls };
};

describe("AI 읽기 요청", () => {
  it("글을 보내고 조건과 되물을 것을 받는다", async () => {
    const { fetchFn, calls } = fakeFetch(() =>
      json({ fields: { specification: "10G" }, questions: ["약정은요?"] }),
    );
    expect(await requestAiExtraction(fetchFn, "요청 글")).toEqual({
      ok: true,
      fields: { specification: "10G" },
      questions: ["약정은요?"],
    });
    expect(calls[0].url).toBe("/api/ai/extract");
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      text: "요청 글",
    });
  });

  it("서버가 거절하면 서버의 안내 문구를 돌려준다", async () => {
    const { fetchFn } = fakeFetch(() =>
      json({ error: "오늘 AI 읽기 횟수를 다 썼습니다." }, 429),
    );
    expect(await requestAiExtraction(fetchFn, "요청 글")).toEqual({
      ok: false,
      error: "오늘 AI 읽기 횟수를 다 썼습니다.",
    });
  });

  it("서버가 없거나 응답이 이상하면 일반 안내 문구를 돌려준다", async () => {
    for (const response of [
      () => new Response("<!doctype html>", { status: 200 }),
      () => json({ nothing: true }),
      () => {
        throw new TypeError("Failed to fetch");
      },
    ]) {
      const { fetchFn } = fakeFetch(response);
      const result = await requestAiExtraction(fetchFn, "요청 글");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toContain("AI");
    }
  });
});

describe("AI 가 뽑은 조건을 양식용으로 바꾸기", () => {
  const customers = [{ id: "c-2", name: "푸른데이터랩" }];

  it("목록에 있는 고객사면 그 고객사로 잇고, 찾은 것과 빠진 것을 정리한다", () => {
    const result = fromExtractedFields(
      { customerName: "푸른데이터랩", specification: "10G", circuitCount: 2 },
      customers,
    );
    expect(result.fields.customerId).toBe("c-2");
    expect(result.found).toEqual(["고객사", "회선 규격", "회선 수"]);
    expect(result.missing).toEqual([
      "상품",
      "상위국 주소",
      "하위국 주소",
      "약정기간",
    ]);
  });

  it("목록에 없는 고객사는 새 이름으로 둔다", () => {
    const result = fromExtractedFields(
      { customerName: "새로운상사" },
      customers,
    );
    expect(result.fields.customerId).toBeUndefined();
    expect(result.fields.customerName).toBe("새로운상사");
  });
});
