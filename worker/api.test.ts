import { describe, expect, it } from "vitest";
import { MAX_BODY_BYTES, handleApi, type StateStore } from "./api";

function memoryStore(): StateStore & { puts: number } {
  let row: { json: string; updatedAt: string } | null = null;
  return {
    puts: 0,
    async get() {
      return row;
    },
    async put(json, updatedAt) {
      this.puts += 1;
      row = { json, updatedAt };
    },
  };
}

const URL_DATA = "https://example.test/api/data";
const now = () => "2026-12-10T09:00:00.000Z";
const OWNER = "user@example.com";
const valid = {
  customers: [{ id: "c-1", name: "가상넷솔루션" }],
  quotes: [{ id: "q-1" }, { id: "q-2" }],
  circuits: [],
  targetMargin: 30,
};
const put = (body: string) =>
  new Request(URL_DATA, {
    method: "PUT",
    body,
    headers: { "content-type": "application/json" },
  });

describe("/api/data", () => {
  it("저장된 것이 없으면 data는 null", async () => {
    const response = await handleApi(
      new Request(URL_DATA),
      memoryStore(),
      now,
      OWNER,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: null,
      updatedAt: null,
      owner: OWNER,
    });
  });

  it("PUT으로 저장한 데이터를 GET으로 그대로 돌려준다", async () => {
    const store = memoryStore();
    const saved = await handleApi(
      put(JSON.stringify(valid)),
      store,
      now,
      OWNER,
    );
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ updatedAt: now() });

    const loaded = await handleApi(new Request(URL_DATA), store, now, OWNER);
    expect(await loaded.json()).toEqual({
      data: valid,
      updatedAt: now(),
      owner: OWNER,
    });
  });

  it("응답은 브라우저가 따로 보관하지 않게 한다", async () => {
    const response = await handleApi(
      new Request(URL_DATA),
      memoryStore(),
      now,
      OWNER,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("모양이 틀린 본문은 400이고 기존 데이터는 그대로다", async () => {
    const store = memoryStore();
    await handleApi(put(JSON.stringify(valid)), store, now, OWNER);
    for (const broken of [
      { ...valid, quotes: 1 },
      { customers: [], quotes: [] },
      { ...valid, techRequests: "x" },
      [],
      null,
      "text",
    ]) {
      const response = await handleApi(
        put(JSON.stringify(broken)),
        store,
        now,
        OWNER,
      );
      expect(response.status).toBe(400);
    }
    expect(store.puts).toBe(1);
    const loaded = await handleApi(new Request(URL_DATA), store, now, OWNER);
    expect((await loaded.json()).data).toEqual(valid);
  });

  it("JSON이 아닌 본문은 400이다", async () => {
    const store = memoryStore();
    const response = await handleApi(put("{not json"), store, now, OWNER);
    expect(response.status).toBe(400);
    expect(store.puts).toBe(0);
  });

  it("크기 제한을 넘는 본문은 413이고 기존 데이터는 그대로다", async () => {
    const store = memoryStore();
    await handleApi(put(JSON.stringify(valid)), store, now, OWNER);
    const big = JSON.stringify({
      ...valid,
      // 한글은 글자 수보다 바이트가 크다. 바이트로 세는지 확인한다.
      memo: "가".repeat(Math.ceil(MAX_BODY_BYTES / 3) + 10),
    });
    expect(big.length).toBeLessThan(MAX_BODY_BYTES);
    const response = await handleApi(put(big), store, now, OWNER);
    expect(response.status).toBe(413);
    expect(store.puts).toBe(1);
  });

  it("크기 제한 바로 아래의 본문은 저장된다", async () => {
    const store = memoryStore();
    const bytes = (text: string) => new TextEncoder().encode(text).length;
    const base = JSON.stringify({ ...valid, memo: "" });
    const body = JSON.stringify({
      ...valid,
      memo: "a".repeat(MAX_BODY_BYTES - bytes(base)),
    });
    expect(bytes(body)).toBe(MAX_BODY_BYTES);
    expect((await handleApi(put(body), store, now, OWNER)).status).toBe(200);
  });

  it("DELETE는 405, 다른 경로는 404", async () => {
    const store = memoryStore();
    const deleted = await handleApi(
      new Request(URL_DATA, { method: "DELETE" }),
      store,
      now,
      OWNER,
    );
    expect(deleted.status).toBe(405);
    const other = await handleApi(
      new Request("https://example.test/api/other"),
      store,
      now,
      OWNER,
    );
    expect(other.status).toBe(404);
  });

  it("저장소에 깨진 글이 들어 있으면 500으로 알리고 덮어쓰지 않는다", async () => {
    const store: StateStore = {
      async get() {
        return { json: "{broken", updatedAt: now() };
      },
      async put() {
        throw new Error("호출되면 안 된다");
      },
    };
    const response = await handleApi(new Request(URL_DATA), store, now, OWNER);
    expect(response.status).toBe(500);
  });
});
