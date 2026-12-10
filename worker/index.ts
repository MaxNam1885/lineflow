/**
 * Cloudflare 진입점. /api/* 요청은 직접 처리하고, 나머지는 빌드한 화면 파일을 내보낸다.
 * /api/* 는 Cloudflare Access 로 로그인한 사람만 쓸 수 있고, 데이터는 사람마다 따로 저장한다.
 */
import { ownerIdFor, verifyAccessJwt } from "./access";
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
  /** 예: team-name.cloudflareaccess.com */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  /** 내 컴퓨터에서 돌릴 때만 쓰는 가짜 사용자. ACCESS_TEAM_DOMAIN 이 비어 있을 때만 읽는다. */
  DEV_USER_EMAIL?: string;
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

// 팀 공개 열쇠는 자주 바뀌지 않는다. 한 시간 동안 다시 받지 않는다.
const KEY_CACHE_MS = 60 * 60 * 1000;
let cachedKeys: { keys: JsonWebKey[]; at: number; team: string } | null = null;

async function fetchTeamKeys(teamDomain: string) {
  if (
    cachedKeys &&
    cachedKeys.team === teamDomain &&
    Date.now() - cachedKeys.at < KEY_CACHE_MS
  )
    return { keys: cachedKeys.keys };
  const response = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error("열쇠 목록을 받지 못했습니다.");
  const body = (await response.json()) as { keys?: JsonWebKey[] };
  if (!Array.isArray(body.keys)) throw new Error("열쇠 목록 모양이 다릅니다.");
  cachedKeys = { keys: body.keys, at: Date.now(), team: teamDomain };
  return { keys: body.keys };
}

async function signedInEmail(request: Request, env: Env) {
  const teamDomain = env.ACCESS_TEAM_DOMAIN ?? "";
  if (!teamDomain) return env.DEV_USER_EMAIL?.trim().toLowerCase() || null;
  return verifyAccessJwt(request.headers.get("cf-access-jwt-assertion"), {
    teamDomain,
    audience: env.ACCESS_AUD ?? "",
    now: () => Math.floor(Date.now() / 1000),
    fetchKeys: () => fetchTeamKeys(teamDomain),
  });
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
      const email = await signedInEmail(request, env);
      if (!email) return json({ error: "로그인이 필요합니다." }, 401);
      const store = d1Store(env, await ownerIdFor(email));
      return await handleApi(
        request,
        store,
        () => new Date().toISOString(),
        email,
      );
    } catch {
      return json({ error: "서버 오류" }, 500);
    }
  },
};
