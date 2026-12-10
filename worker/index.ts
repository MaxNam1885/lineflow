/**
 * Cloudflare 진입점. /api/* 요청은 직접 처리하고, 나머지는 빌드한 화면 파일을 내보낸다.
 * /api/auth/* 는 가입·로그인, /api/data 는 로그인한 사람의 데이터만 읽고 쓴다.
 */
import { handleApi, type StateStore } from "./api";
import {
  currentUser,
  handleAuth,
  isCrossSite,
  type AuthStore,
  type StoredUser,
} from "./auth";

// 쓰는 기능만 적은 최소 타입. Cloudflare 타입 묶음을 따로 설치하지 않기 위해서다.
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number } }>;
}
interface Env {
  DB: { prepare(query: string): D1Statement };
  ASSETS: { fetch(request: Request): Promise<Response> };
}

function d1Store(env: Env, rowId: string): StateStore {
  return {
    async get() {
      const row = await env.DB.prepare(
        "SELECT json, updated_at FROM app_state WHERE id = ?",
      )
        .bind(rowId)
        .first<{ json: string; updated_at: string }>();
      return row ? { json: row.json, updatedAt: row.updated_at } : null;
    },
    async put(json, updatedAt) {
      await env.DB.prepare(
        "INSERT INTO app_state (id, json, updated_at) VALUES (?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at",
      )
        .bind(rowId, json, updatedAt)
        .run();
    },
  };
}

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  failed_count: number;
  locked_until: number;
}

function d1AuthStore(env: Env): AuthStore {
  return {
    async getUser(username) {
      const row = await env.DB.prepare(
        "SELECT id, username, password_hash, failed_count, locked_until FROM users WHERE username = ?",
      )
        .bind(username)
        .first<UserRow>();
      return row
        ? {
            id: row.id,
            username: row.username,
            passwordHash: row.password_hash,
            failedCount: row.failed_count,
            lockedUntil: row.locked_until,
          }
        : null;
    },
    async createUser(user: StoredUser) {
      const result = await env.DB.prepare(
        "INSERT OR IGNORE INTO users (id, username, password_hash, failed_count, locked_until, created_at) VALUES (?, ?, ?, 0, 0, ?)",
      )
        .bind(
          user.id,
          user.username,
          user.passwordHash,
          new Date().toISOString(),
        )
        .run();
      return (result.meta?.changes ?? 0) === 1;
    },
    async countUsers() {
      const row = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM users",
      ).first<{ n: number }>();
      return row?.n ?? 0;
    },
    async setFailures(userId, failedCount, lockedUntil) {
      await env.DB.prepare(
        "UPDATE users SET failed_count = ?, locked_until = ? WHERE id = ?",
      )
        .bind(failedCount, lockedUntil, userId)
        .run();
    },
    async createSession(tokenHash, userId, expiresAt) {
      // 기한이 지난 로그인 기록은 이때 함께 치운다.
      await env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?")
        .bind(Date.now())
        .run();
      await env.DB.prepare(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      )
        .bind(tokenHash, userId, expiresAt)
        .run();
    },
    async getSession(tokenHash) {
      const row = await env.DB.prepare(
        "SELECT s.user_id AS userId, u.username AS username, s.expires_at AS expiresAt " +
          "FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
      )
        .bind(tokenHash)
        .first<{ userId: string; username: string; expiresAt: number }>();
      return row ?? null;
    },
    async deleteSession(tokenHash) {
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
        .bind(tokenHash)
        .run();
    },
  };
}

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      const auth = d1AuthStore(env);
      const now = () => Date.now();
      if (pathname.startsWith("/api/auth/"))
        return await handleAuth(request, auth, {
          now,
          newId: () => crypto.randomUUID(),
        });
      if (request.method !== "GET" && isCrossSite(request))
        return json({ error: "허용하지 않는 요청" }, 403);
      const user = await currentUser(request, auth, now);
      if (!user) return json({ error: "로그인이 필요합니다." }, 401);
      return await handleApi(
        request,
        d1Store(env, `u:${user.id}`),
        () => new Date().toISOString(),
        user.username,
      );
    } catch {
      return json({ error: "서버 오류" }, 500);
    }
  },
};
