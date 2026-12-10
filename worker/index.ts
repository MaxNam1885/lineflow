/**
 * Cloudflare 진입점. /api/* 요청은 직접 처리하고, 나머지는 빌드한 화면 파일을 내보낸다.
 */
import { handleApi, type StateStore } from "./api";

// 쓰는 기능만 적은 최소 타입. Cloudflare 타입 묶음을 따로 설치하지 않기 위해서다.
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
interface Env {
  DB: { prepare(query: string): D1Statement };
  ASSETS: { fetch(request: Request): Promise<Response> };
}

// 공개 데모는 데이터 한 벌만 쓴다.
const ROW_ID = "demo";

function d1Store(env: Env): StateStore {
  return {
    async get() {
      const row = await env.DB.prepare(
        "SELECT json, updated_at FROM app_state WHERE id = ?",
      )
        .bind(ROW_ID)
        .first<{ json: string; updated_at: string }>();
      return row ? { json: row.json, updatedAt: row.updated_at } : null;
    },
    async put(json, updatedAt) {
      await env.DB.prepare(
        "INSERT INTO app_state (id, json, updated_at) VALUES (?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at",
      )
        .bind(ROW_ID, json, updatedAt)
        .run();
    },
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await handleApi(request, d1Store(env), () =>
        new Date().toISOString(),
      );
    } catch {
      return new Response(JSON.stringify({ error: "서버 오류" }), {
        status: 500,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }
  },
};
