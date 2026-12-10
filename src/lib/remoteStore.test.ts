import { describe, expect, it } from "vitest";
import { createRemoteStore } from "./remoteStore";
import type { AppData } from "../types";

const data: AppData = {
  customers: [],
  quotes: [],
  circuits: [],
  targetMargin: 30,
};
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

describe("서버 저장소 연결", () => {
  it("서버 데이터가 없으면 null을 돌려준다", async () => {
    const { fetchFn } = fakeFetch(() => json({ data: null, updatedAt: null }));
    expect(await createRemoteStore(fetchFn).load()).toBeNull();
  });

  it("서버 데이터를 AppData로 돌려주고 빠진 항목은 빈 목록으로 채운다", async () => {
    const { fetchFn, calls } = fakeFetch(() =>
      json({ data, updatedAt: "2026-12-10T09:00:00.000Z" }),
    );
    expect(await createRemoteStore(fetchFn).load()).toEqual({
      ...data,
      settlementReviews: [],
      techRequests: [],
    });
    expect(calls[0].url).toBe("/api/data");
  });

  it("서버가 500이면 load가 예외를 던진다", async () => {
    const { fetchFn } = fakeFetch(() => json({ error: "x" }, 500));
    await expect(createRemoteStore(fetchFn).load()).rejects.toThrow();
  });

  it("모양이 틀린 응답이면 load가 예외를 던진다", async () => {
    const { fetchFn } = fakeFetch(() => json({ data: { quotes: 1 } }));
    await expect(createRemoteStore(fetchFn).load()).rejects.toThrow();
  });

  it("서버가 없어 화면 파일(HTML)이 돌아오면 load가 예외를 던진다", async () => {
    const { fetchFn } = fakeFetch(
      () => new Response("<!doctype html><html></html>", { status: 200 }),
    );
    await expect(createRemoteStore(fetchFn).load()).rejects.toThrow();
  });

  it("연결 자체가 안 되면 load가 예외를 던진다", async () => {
    const { fetchFn } = fakeFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    await expect(createRemoteStore(fetchFn).load()).rejects.toThrow();
  });

  it("save는 PUT /api/data로 본문을 보낸다", async () => {
    const { fetchFn, calls } = fakeFetch(() =>
      json({ updatedAt: "2026-12-10T09:00:00.000Z" }),
    );
    await createRemoteStore(fetchFn).save(data);
    expect(calls[0].url).toBe("/api/data");
    expect(calls[0].init?.method).toBe("PUT");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual(data);
  });

  it("save는 실패 응답이면 예외를 던진다", async () => {
    const { fetchFn } = fakeFetch(() => json({ error: "too large" }, 413));
    await expect(createRemoteStore(fetchFn).save(data)).rejects.toThrow();
  });
});
