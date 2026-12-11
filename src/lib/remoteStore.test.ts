import { describe, expect, it } from "vitest";
import { createRemoteStore, pickStartingData } from "./remoteStore";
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
  it("서버 데이터가 없으면 data는 null이고 로그인한 사람은 알려 준다", async () => {
    const { fetchFn } = fakeFetch(() =>
      json({ data: null, updatedAt: null, owner: "me@example.com" }),
    );
    expect(await createRemoteStore(fetchFn).load()).toEqual({
      data: null,
      owner: "me@example.com",
    });
  });

  it("서버 데이터를 AppData로 돌려주고 빠진 항목은 빈 목록으로 채운다", async () => {
    const { fetchFn, calls } = fakeFetch(() =>
      json({ data, updatedAt: "2026-12-10T09:00:00.000Z" }),
    );
    expect(await createRemoteStore(fetchFn).load()).toEqual({
      data: {
        ...data,
        settlementReviews: [],
        techRequests: [],
        quoteDocuments: [],
      },
      owner: null,
    });
    expect(calls[0].url).toBe("/api/data");
  });

  it("서버가 500이면 load가 예외를 던진다", async () => {
    const { fetchFn } = fakeFetch(() => json({ error: "x" }, 500));
    await expect(createRemoteStore(fetchFn).load()).rejects.toThrow();
  });

  it("로그인이 안 돼 401이면 load가 예외를 던진다", async () => {
    const { fetchFn } = fakeFetch(() => json({ error: "로그인" }, 401));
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

describe("첫 조회 뒤 시작 데이터 정하기", () => {
  const local: AppData = { ...data, targetMargin: 11 };
  const server: AppData = { ...data, targetMargin: 22 };
  const sample: AppData = { ...data, targetMargin: 33 };
  const makeSample = () => sample;

  it("서버에 내 데이터가 있으면 그것을 쓰고 올리지 않는다", () => {
    expect(
      pickStartingData({
        server: { data: server, owner: "me@example.com" },
        localData: local,
        previousOwner: "other@example.com",
        makeSample,
      }),
    ).toEqual({ data: server, replaceLocal: true, upload: false });
  });

  it("서버가 비어 있고 이 브라우저를 내가 쓰던 것이면 지금 내용을 올린다", () => {
    expect(
      pickStartingData({
        server: { data: null, owner: "me@example.com" },
        localData: local,
        previousOwner: "me@example.com",
        makeSample,
      }),
    ).toEqual({ data: local, replaceLocal: false, upload: true });
  });

  it("서버가 비어 있고 쓴 사람 기록이 없으면 지금 내용을 올린다", () => {
    expect(
      pickStartingData({
        server: { data: null, owner: "me@example.com" },
        localData: local,
        previousOwner: null,
        makeSample,
      }).data,
    ).toBe(local);
  });

  it("이 브라우저에 다른 사람의 내용이 남아 있으면 올리지 않고 새 샘플로 시작한다", () => {
    expect(
      pickStartingData({
        server: { data: null, owner: "me@example.com" },
        localData: local,
        previousOwner: "other@example.com",
        makeSample,
      }),
    ).toEqual({ data: sample, replaceLocal: true, upload: true });
  });

  it("서버가 로그인한 사람을 알려 주지 않으면(로그인 없는 서버) 지금 내용을 올린다", () => {
    expect(
      pickStartingData({
        server: { data: null, owner: null },
        localData: local,
        previousOwner: "other@example.com",
        makeSample,
      }).data,
    ).toBe(local);
  });
});
