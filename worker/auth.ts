/**
 * 아이디·비밀번호 계정과 로그인 유지. 저장소(D1)를 모르는 순수 규칙이라 테스트에서 메모리 저장소로 돌린다.
 *
 * - 비밀번호는 원문을 저장하지 않는다. PBKDF2-SHA256 으로 바꾼 값만 저장한다.
 * - 로그인 토큰도 원문을 저장하지 않는다. 브라우저에는 토큰을, 서버에는 그 지문(SHA-256)만 둔다.
 * - 쿠키는 HttpOnly 라 화면의 스크립트가 읽지 못한다.
 */

export const SESSION_COOKIE = "lineflow_session";
export const SESSION_DAYS = 7;
export const MAX_FAILURES = 5;
export const LOCK_MINUTES = 10;
/** 공개 주소라 계정 수에 상한을 둔다 */
export const MAX_USERS = 200;
/** Cloudflare Workers 가 허용하는 PBKDF2 반복 횟수의 최댓값 */
const DEFAULT_ITERATIONS = 100_000;
const MAX_BODY_CHARS = 2_000;

export interface StoredUser {
  id: string;
  username: string;
  passwordHash: string;
  failedCount: number;
  /** 이 시각(ms)까지 잠김. 잠기지 않았으면 0. */
  lockedUntil: number;
}

export interface AuthStore {
  getUser(username: string): Promise<StoredUser | null>;
  /** 같은 아이디가 이미 있으면 false */
  createUser(user: StoredUser): Promise<boolean>;
  countUsers(): Promise<number>;
  setFailures(
    userId: string,
    failedCount: number,
    lockedUntil: number,
  ): Promise<void>;
  createSession(
    tokenHash: string,
    userId: string,
    expiresAt: number,
  ): Promise<void>;
  getSession(
    tokenHash: string,
  ): Promise<{ userId: string; username: string; expiresAt: number } | null>;
  deleteSession(tokenHash: string): Promise<void>;
}

export interface AuthDeps {
  /** 현재 시각(ms) */
  now: () => number;
  newId: () => string;
  iterations?: number;
}

const toBase64Url = (bytes: Uint8Array) => {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!text || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(
  password: string,
  iterations: number = DEFAULT_ITERATIONS,
): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(password, salt, iterations);
  return `pbkdf2$${iterations}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, rounds, saltText, hashText] = stored.split("$");
  if (scheme !== "pbkdf2" || !/^\d+$/.test(rounds ?? "")) return false;
  const iterations = Number(rounds);
  if (iterations < 1 || iterations > DEFAULT_ITERATIONS) return false;
  let salt: Uint8Array<ArrayBuffer> | null;
  let expected: Uint8Array | null;
  try {
    salt = fromBase64Url(saltText ?? "");
    expected = fromBase64Url(hashText ?? "");
  } catch {
    return false;
  }
  if (!salt || !expected) return false;
  const actual = await derive(password, salt, iterations);
  if (actual.length !== expected.length) return false;
  // 걸린 시간으로 값을 짐작하지 못하게 끝까지 비교한다.
  let difference = 0;
  for (let i = 0; i < actual.length; i += 1)
    difference |= actual[i] ^ expected[i];
  return difference === 0;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

const reply = (body: unknown, status = 200, cookie?: string) => {
  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  };
  if (cookie) headers["set-cookie"] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
};

const cookieFor = (token: string, maxAgeSeconds: number) =>
  `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;

function tokenFrom(request: Request): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=") || null;
  }
  return null;
}

/** 다른 사이트의 화면이 대신 보낸 요청인가. Origin 이 있으면 우리 주소와 같아야 한다. */
export function isCrossSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

/** 쿠키로 로그인한 사람을 찾는다. 없거나 기한이 지났으면 null. */
export async function currentUser(
  request: Request,
  store: AuthStore,
  now: () => number,
): Promise<{ id: string; username: string } | null> {
  const token = tokenFrom(request);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const session = await store.getSession(tokenHash);
  if (!session) return null;
  if (session.expiresAt <= now()) {
    await store.deleteSession(tokenHash);
    return null;
  }
  return { id: session.userId, username: session.username };
}

async function readCredentials(
  request: Request,
): Promise<{ username: string; password: string } | null> {
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return null;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof body !== "object" || body === null) return null;
  const { username, password } = body as Record<string, unknown>;
  if (typeof username !== "string" || typeof password !== "string") return null;
  return { username: username.trim().toLowerCase(), password };
}

async function startSession(store: AuthStore, userId: string, deps: AuthDeps) {
  const token = toBase64Url(randomBytes(32));
  const lifetime = SESSION_DAYS * 24 * 60 * 60;
  await store.createSession(
    await sha256Hex(token),
    userId,
    deps.now() + lifetime * 1000,
  );
  return cookieFor(token, lifetime);
}

const WRONG = { error: "아이디 또는 비밀번호가 맞지 않습니다." };

export async function handleAuth(
  request: Request,
  store: AuthStore,
  deps: AuthDeps,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  const action = pathname.replace(/^\/api\/auth\//, "");
  if (!["signup", "login", "logout", "me"].includes(action))
    return reply({ error: "없는 경로" }, 404);
  if (request.method !== (action === "me" ? "GET" : "POST"))
    return reply({ error: "허용하지 않는 요청" }, 405);
  if (isCrossSite(request)) return reply({ error: "허용하지 않는 요청" }, 403);

  if (action === "me") {
    const user = await currentUser(request, store, deps.now);
    return user
      ? reply({ username: user.username })
      : reply({ error: "로그인이 필요합니다." }, 401);
  }

  if (action === "logout") {
    const token = tokenFrom(request);
    if (token) await store.deleteSession(await sha256Hex(token));
    return reply({ ok: true }, 200, cookieFor("", 0));
  }

  const credentials = await readCredentials(request);
  if (!credentials)
    return reply({ error: "아이디와 비밀번호를 입력해 주세요." }, 400);
  const { username, password } = credentials;

  if (action === "signup") {
    if (!/^[a-z0-9_]{3,20}$/.test(username))
      return reply(
        { error: "아이디는 영문 소문자·숫자·밑줄 3~20자로 정해 주세요." },
        400,
      );
    if (password.length < 8 || password.length > 72)
      return reply({ error: "비밀번호는 8~72자로 정해 주세요." }, 400);
    if (await store.getUser(username))
      return reply({ error: "이미 쓰이는 아이디입니다." }, 409);
    if ((await store.countUsers()) >= MAX_USERS)
      return reply({ error: "지금은 새로 가입할 수 없습니다." }, 403);
    const user: StoredUser = {
      id: deps.newId(),
      username,
      passwordHash: await hashPassword(password, deps.iterations),
      failedCount: 0,
      lockedUntil: 0,
    };
    if (!(await store.createUser(user)))
      return reply({ error: "이미 쓰이는 아이디입니다." }, 409);
    return reply({ username }, 201, await startSession(store, user.id, deps));
  }

  // login
  const user = await store.getUser(username);
  if (!user) {
    // 없는 아이디도 같은 만큼 계산해, 걸린 시간으로 아이디 유무를 짐작하지 못하게 한다.
    await hashPassword(password, deps.iterations);
    return reply(WRONG, 401);
  }
  const now = deps.now();
  if (user.lockedUntil > now)
    return reply(
      {
        error: `여러 번 틀려 잠겼습니다. ${LOCK_MINUTES}분 뒤에 다시 해 주세요.`,
      },
      429,
    );
  if (!(await verifyPassword(password, user.passwordHash))) {
    // 잠금이 풀린 뒤에는 횟수를 처음부터 다시 센다.
    const failed = (user.lockedUntil > 0 ? 0 : user.failedCount) + 1;
    await store.setFailures(
      user.id,
      failed,
      failed >= MAX_FAILURES ? now + LOCK_MINUTES * 60_000 : 0,
    );
    return reply(WRONG, 401);
  }
  if (user.failedCount || user.lockedUntil)
    await store.setFailures(user.id, 0, 0);
  return reply({ username }, 200, await startSession(store, user.id, deps));
}
