import { describe, expect, it } from "vitest";
import {
  LOCK_MINUTES,
  MAX_FAILURES,
  MAX_USERS,
  SESSION_COOKIE,
  SESSION_DAYS,
  currentUser,
  handleAuth,
  hashPassword,
  verifyPassword,
  type AuthDeps,
  type AuthStore,
  type StoredUser,
} from "./auth";

const BASE = "https://example.test";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function memoryStore() {
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, { userId: string; expiresAt: number }>();
  const store: AuthStore = {
    async getUser(username) {
      return users.get(username) ?? null;
    },
    async createUser(user) {
      if (users.has(user.username)) return false;
      users.set(user.username, { ...user });
      return true;
    },
    async countUsers() {
      return users.size;
    },
    async setFailures(userId, failedCount, lockedUntil) {
      for (const user of users.values())
        if (user.id === userId)
          Object.assign(user, { failedCount, lockedUntil });
    },
    async createSession(tokenHash, userId, expiresAt) {
      sessions.set(tokenHash, { userId, expiresAt });
    },
    async getSession(tokenHash) {
      const session = sessions.get(tokenHash);
      if (!session) return null;
      const user = [...users.values()].find((u) => u.id === session.userId);
      return user
        ? {
            userId: user.id,
            username: user.username,
            expiresAt: session.expiresAt,
          }
        : null;
    },
    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },
  };
  return { store, users, sessions };
}

function setup() {
  const memory = memoryStore();
  const clock = { now: 1_800_000_000_000 };
  let counter = 0;
  const deps: AuthDeps = {
    now: () => clock.now,
    // 테스트에서는 빠르게 돌린다. 실제 값은 auth.ts 의 기본값이다.
    iterations: 1000,
    newId: () => `id-${(counter += 1)}`,
  };
  const call = (
    path: string,
    init: {
      method?: string;
      body?: unknown;
      cookie?: string;
      origin?: string;
      raw?: string;
    } = {},
  ) => {
    const headers: Record<string, string> = {};
    if (init.body !== undefined || init.raw !== undefined)
      headers["content-type"] = "application/json";
    if (init.cookie) headers.cookie = init.cookie;
    if (init.origin) headers.origin = init.origin;
    return handleAuth(
      new Request(BASE + path, {
        method: init.method ?? "POST",
        headers,
        body:
          init.raw ??
          (init.body === undefined ? undefined : JSON.stringify(init.body)),
      }),
      memory.store,
      deps,
    );
  };
  const signup = (username: string, password: string) =>
    call("/api/auth/signup", { body: { username, password } });
  const login = (username: string, password: string) =>
    call("/api/auth/login", { body: { username, password } });
  return { ...memory, clock, deps, call, signup, login };
}

/** 응답의 Set-Cookie 에서 "이름=값" 만 꺼낸다 */
const cookieOf = (response: Response) =>
  (response.headers.get("set-cookie") ?? "").split(";")[0];

describe("비밀번호 보관", () => {
  it("원문을 저장하지 않고, 같은 비밀번호도 매번 다른 값이 된다", async () => {
    const a = await hashPassword("correct horse", 1000);
    const b = await hashPassword("correct horse", 1000);
    expect(a).not.toContain("correct horse");
    expect(a).not.toBe(b);
    expect(a.startsWith("pbkdf2$1000$")).toBe(true);
  });

  it("맞는 비밀번호만 통과한다", async () => {
    const stored = await hashPassword("correct horse", 1000);
    expect(await verifyPassword("correct horse", stored)).toBe(true);
    expect(await verifyPassword("correct horsE", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("모양이 틀린 저장값은 통과시키지 않는다", async () => {
    for (const broken of [
      "",
      "plain",
      "pbkdf2$x$y$z",
      "pbkdf2$1000$$",
      "md5$1$a$b",
    ])
      expect(await verifyPassword("anything", broken)).toBe(false);
  });
});

describe("회원가입", () => {
  it("가입하면 바로 로그인된 상태가 되고 쿠키는 스크립트가 읽지 못한다", async () => {
    const t = setup();
    const response = await t.signup("Seungji_01", "password-1234");
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ username: "seungji_01" });
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"])
      expect(setCookie).toContain(flag);
    expect(setCookie).toContain(`Max-Age=${SESSION_DAYS * 24 * 60 * 60}`);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("서버에는 비밀번호 원문도 로그인 토큰 원문도 남지 않는다", async () => {
    const t = setup();
    const response = await t.signup("user_a", "password-1234");
    const token = cookieOf(response).split("=")[1];
    const user = t.users.get("user_a");
    expect(user?.passwordHash).not.toContain("password-1234");
    expect([...t.sessions.keys()]).toHaveLength(1);
    expect([...t.sessions.keys()][0]).not.toBe(token);
  });

  it("아이디 규칙: 영문 소문자·숫자·밑줄 3~20자", async () => {
    const t = setup();
    for (const bad of [
      "ab",
      "a".repeat(21),
      "한글아이디",
      "a b c",
      "a@b.com",
      "a-b-c",
      "",
    ])
      expect((await t.signup(bad, "password-1234")).status).toBe(400);
    expect((await t.signup("abc", "password-1234")).status).toBe(201);
    expect((await t.signup("a".repeat(20), "password-1234")).status).toBe(201);
  });

  it("비밀번호 규칙: 8~72자", async () => {
    const t = setup();
    expect((await t.signup("user_a", "1234567")).status).toBe(400);
    expect((await t.signup("user_a", "a".repeat(73))).status).toBe(400);
    expect((await t.signup("user_a", "12345678")).status).toBe(201);
    expect((await t.signup("user_b", "a".repeat(72))).status).toBe(201);
  });

  it("이미 있는 아이디는 409 (대소문자만 달라도 같다)", async () => {
    const t = setup();
    await t.signup("user_a", "password-1234");
    expect((await t.signup("USER_A", "password-5678")).status).toBe(409);
    expect(t.users.size).toBe(1);
  });

  it("계정 수가 상한에 닿으면 403", async () => {
    const t = setup();
    for (let i = 0; i < MAX_USERS; i += 1)
      t.users.set(`seed_${i}`, {
        id: `seed-${i}`,
        username: `seed_${i}`,
        passwordHash: "x",
        failedCount: 0,
        lockedUntil: 0,
      });
    expect((await t.signup("one_more", "password-1234")).status).toBe(403);
  });

  it("본문이 JSON이 아니거나 글자가 아니면 400", async () => {
    const t = setup();
    expect((await t.call("/api/auth/signup", { raw: "{oops" })).status).toBe(
      400,
    );
    expect(
      (
        await t.call("/api/auth/signup", {
          body: { username: 1, password: ["x"] },
        })
      ).status,
    ).toBe(400);
    expect((await t.call("/api/auth/signup", { body: null })).status).toBe(400);
  });
});

describe("로그인", () => {
  it("맞는 아이디·비밀번호면 쿠키를 주고, 그 쿠키로 누구인지 확인된다", async () => {
    const t = setup();
    await t.signup("user_a", "password-1234");
    const response = await t.login("User_A", "password-1234");
    expect(response.status).toBe(200);
    const cookie = cookieOf(response);
    const me = await t.call("/api/auth/me", { method: "GET", cookie });
    expect(await me.json()).toEqual({ username: "user_a" });
    const user = await currentUser(
      new Request(`${BASE}/api/data`, { headers: { cookie } }),
      t.store,
      t.deps.now,
    );
    expect(user).toEqual({ id: "id-1", username: "user_a" });
  });

  it("틀린 비밀번호와 없는 아이디는 같은 응답이다 (아이디 유무를 알려 주지 않는다)", async () => {
    const t = setup();
    await t.signup("user_a", "password-1234");
    const wrong = await t.login("user_a", "wrong-password");
    const unknown = await t.login("nobody", "wrong-password");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
    expect(wrong.headers.get("set-cookie")).toBeNull();
  });

  it(`${MAX_FAILURES}번 틀리면 잠기고, 잠긴 동안은 맞는 비밀번호도 거절한다`, async () => {
    const t = setup();
    await t.signup("user_a", "password-1234");
    for (let i = 0; i < MAX_FAILURES; i += 1)
      expect((await t.login("user_a", "wrong-password")).status).toBe(401);
    expect((await t.login("user_a", "password-1234")).status).toBe(429);
    t.clock.now += LOCK_MINUTES * MINUTE - 1;
    expect((await t.login("user_a", "password-1234")).status).toBe(429);
    t.clock.now += 1;
    expect((await t.login("user_a", "password-1234")).status).toBe(200);
  });

  it("로그인에 성공하면 틀린 횟수가 0으로 돌아간다", async () => {
    const t = setup();
    await t.signup("user_a", "password-1234");
    for (let i = 0; i < MAX_FAILURES - 1; i += 1)
      await t.login("user_a", "wrong-password");
    expect((await t.login("user_a", "password-1234")).status).toBe(200);
    for (let i = 0; i < MAX_FAILURES - 1; i += 1)
      expect((await t.login("user_a", "wrong-password")).status).toBe(401);
    expect((await t.login("user_a", "password-1234")).status).toBe(200);
  });
});

describe("로그인 유지와 로그아웃", () => {
  it("쿠키가 없거나 지어낸 쿠키면 아무도 아니다", async () => {
    const t = setup();
    await t.signup("user_a", "password-1234");
    for (const cookie of [
      undefined,
      `${SESSION_COOKIE}=`,
      `${SESSION_COOKIE}=made-up`,
      "other=1",
    ]) {
      const me = await t.call("/api/auth/me", { method: "GET", cookie });
      expect(me.status).toBe(401);
    }
  });

  it(`${SESSION_DAYS}일이 지나면 로그인이 풀린다`, async () => {
    const t = setup();
    const cookie = cookieOf(await t.signup("user_a", "password-1234"));
    t.clock.now += SESSION_DAYS * DAY - 1;
    expect(
      (await t.call("/api/auth/me", { method: "GET", cookie })).status,
    ).toBe(200);
    t.clock.now += 1;
    expect(
      (await t.call("/api/auth/me", { method: "GET", cookie })).status,
    ).toBe(401);
  });

  it("로그아웃하면 그 쿠키는 더 이상 통하지 않고 브라우저 쿠키도 지운다", async () => {
    const t = setup();
    const cookie = cookieOf(await t.signup("user_a", "password-1234"));
    const out = await t.call("/api/auth/logout", { cookie });
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(t.sessions.size).toBe(0);
    expect(
      (await t.call("/api/auth/me", { method: "GET", cookie })).status,
    ).toBe(401);
  });

  it("한 사람의 쿠키로 다른 사람이 되지 않는다", async () => {
    const t = setup();
    const a = cookieOf(await t.signup("user_a", "password-1234"));
    const b = cookieOf(await t.signup("user_b", "password-5678"));
    expect(a).not.toBe(b);
    expect(
      await (await t.call("/api/auth/me", { method: "GET", cookie: a })).json(),
    ).toEqual({
      username: "user_a",
    });
    expect(
      await (await t.call("/api/auth/me", { method: "GET", cookie: b })).json(),
    ).toEqual({
      username: "user_b",
    });
  });
});

describe("요청 막기", () => {
  it("다른 사이트에서 보낸 요청(Origin 불일치)은 403", async () => {
    const t = setup();
    await t.signup("user_a", "password-1234");
    const response = await t.call("/api/auth/login", {
      body: { username: "user_a", password: "password-1234" },
      origin: "https://evil.example",
    });
    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
    const same = await t.call("/api/auth/login", {
      body: { username: "user_a", password: "password-1234" },
      origin: BASE,
    });
    expect(same.status).toBe(200);
  });

  it("없는 경로는 404, 방식이 틀리면 405", async () => {
    const t = setup();
    expect((await t.call("/api/auth/other")).status).toBe(404);
    expect((await t.call("/api/auth/login", { method: "GET" })).status).toBe(
      405,
    );
    expect((await t.call("/api/auth/me", { method: "POST" })).status).toBe(405);
  });
});
