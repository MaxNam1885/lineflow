import { describe, expect, it } from "vitest";
import { checkSession, submitCredentials } from "./authClient";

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

describe("로그인 상태 확인", () => {
  it("로그인돼 있으면 아이디를 돌려준다", async () => {
    const { fetchFn, calls } = fakeFetch(() => json({ username: "user_a" }));
    expect(await checkSession(fetchFn)).toEqual({
      kind: "signedIn",
      username: "user_a",
    });
    expect(calls[0].url).toBe("/api/auth/me");
  });

  it("401이면 로그인 필요", async () => {
    const { fetchFn } = fakeFetch(() => json({ error: "x" }, 401));
    expect(await checkSession(fetchFn)).toEqual({ kind: "signedOut" });
  });

  it("서버가 없는 곳(화면 파일이 돌아오거나 404, 연결 실패)은 서버 없음", async () => {
    for (const response of [
      () => new Response("<!doctype html>", { status: 200 }),
      () => new Response("not found", { status: 404 }),
      () => json({ nothing: true }),
      () => {
        throw new TypeError("Failed to fetch");
      },
    ]) {
      const { fetchFn } = fakeFetch(response);
      expect(await checkSession(fetchFn)).toEqual({ kind: "noServer" });
    }
  });

  it("서버 오류(500)는 로그인 필요로 보지 않고 오류로 알린다", async () => {
    const { fetchFn } = fakeFetch(() => json({ error: "서버 오류" }, 500));
    expect(await checkSession(fetchFn)).toEqual({ kind: "error" });
  });
});

describe("가입·로그인 보내기", () => {
  it("로그인 성공이면 아이디를 돌려준다", async () => {
    const { fetchFn, calls } = fakeFetch(() => json({ username: "user_a" }));
    expect(
      await submitCredentials(fetchFn, "login", "User_A", "password-1234"),
    ).toEqual({ ok: true, username: "user_a" });
    expect(calls[0].url).toBe("/api/auth/login");
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      username: "User_A",
      password: "password-1234",
    });
  });

  it("가입은 /api/auth/signup 으로 보낸다", async () => {
    const { fetchFn, calls } = fakeFetch(() =>
      json({ username: "user_a" }, 201),
    );
    expect(
      (await submitCredentials(fetchFn, "signup", "user_a", "password-1234"))
        .ok,
    ).toBe(true);
    expect(calls[0].url).toBe("/api/auth/signup");
  });

  it("실패하면 서버가 준 안내 문구를 돌려준다", async () => {
    const { fetchFn } = fakeFetch(() =>
      json({ error: "이미 쓰이는 아이디입니다." }, 409),
    );
    expect(
      await submitCredentials(fetchFn, "signup", "user_a", "password-1234"),
    ).toEqual({ ok: false, error: "이미 쓰이는 아이디입니다." });
  });

  it("연결이 안 되거나 응답이 이상하면 일반 안내 문구를 돌려준다", async () => {
    for (const response of [
      () => {
        throw new TypeError("Failed to fetch");
      },
      () => new Response("<html>", { status: 502 }),
    ]) {
      const { fetchFn } = fakeFetch(response);
      const result = await submitCredentials(fetchFn, "login", "a", "b");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
    }
  });
});
