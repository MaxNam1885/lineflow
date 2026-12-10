/**
 * /api/data 읽기·쓰기 규칙. 저장소(D1)를 모르는 순수 로직이라 테스트에서 메모리 저장소로 돌린다.
 */
import { isAppDataShape } from "../src/lib/appDataShape";

export interface StateStore {
  get(): Promise<{ json: string; updatedAt: string } | null>;
  put(json: string, updatedAt: string): Promise<void>;
}

/** 본문 크기 제한(바이트). 공개 주소라 아무나 큰 글을 밀어 넣지 못하게 한다. */
export const MAX_BODY_BYTES = 1_000_000;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

export async function handleApi(
  request: Request,
  store: StateStore,
  now: () => string,
  /** 로그인한 사람의 메일 주소. store 는 이미 이 사람의 저장 칸을 가리킨다. */
  owner: string,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname !== "/api/data") return reply({ error: "없는 경로" }, 404);

  if (request.method === "GET") {
    const row = await store.get();
    if (!row) return reply({ data: null, updatedAt: null, owner });
    try {
      return reply({
        data: JSON.parse(row.json),
        updatedAt: row.updatedAt,
        owner,
      });
    } catch {
      return reply({ error: "저장된 데이터를 읽을 수 없습니다." }, 500);
    }
  }

  if (request.method === "PUT") {
    const declared = Number(request.headers.get("content-length") ?? 0);
    if (declared > MAX_BODY_BYTES)
      return reply({ error: "데이터가 너무 큽니다." }, 413);
    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES)
      return reply({ error: "데이터가 너무 큽니다." }, 413);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return reply({ error: "JSON이 아닙니다." }, 400);
    }
    if (!isAppDataShape(parsed))
      return reply({ error: "데이터 모양이 다릅니다." }, 400);
    const updatedAt = now();
    await store.put(text, updatedAt);
    return reply({ updatedAt });
  }

  return reply({ error: "허용하지 않는 요청" }, 405);
}
