import { beforeAll, describe, expect, it } from "vitest";
import { ownerIdFor, verifyAccessJwt, type AccessConfig } from "./access";

const TEAM = "team-example.cloudflareaccess.com";
const AUD = "aud-1234";
const NOW = 1_800_000_000; // 초

const b64url = (input: ArrayBuffer | string) => {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : new Uint8Array(input);
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

let keys: CryptoKeyPair;
let otherKeys: CryptoKeyPair;
let jwks: { keys: JsonWebKey[] };

async function sign(
  payload: Record<string, unknown>,
  options: { kid?: string; alg?: string; key?: CryptoKey } = {},
) {
  const header = { alg: options.alg ?? "RS256", kid: options.kid ?? "k1" };
  const body = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    options.key ?? keys.privateKey,
    new TextEncoder().encode(body),
  );
  return `${body}.${b64url(signature)}`;
}

const good = {
  iss: `https://${TEAM}`,
  aud: [AUD],
  exp: NOW + 600,
  email: "User@Example.com",
};
const config = (): AccessConfig => ({
  teamDomain: TEAM,
  audience: AUD,
  now: () => NOW,
  fetchKeys: async () => jwks,
});

beforeAll(async () => {
  const generate = () =>
    crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    );
  keys = await generate();
  otherKeys = await generate();
  const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
  jwks = { keys: [{ ...jwk, kid: "k1" } as JsonWebKey] };
});

describe("Cloudflare 로그인 확인", () => {
  it("서명·대상·발급자·기한이 맞으면 메일 주소(소문자)를 돌려준다", async () => {
    expect(await verifyAccessJwt(await sign(good), config())).toBe(
      "user@example.com",
    );
  });

  it("토큰이 없거나 모양이 틀리면 null", async () => {
    for (const token of [null, "", "abc", "a.b", "a.b.c.d", "!!.??.**"])
      expect(await verifyAccessJwt(token, config())).toBeNull();
  });

  it("다른 열쇠로 서명한 토큰은 null", async () => {
    const token = await sign(good, { key: otherKeys.privateKey });
    expect(await verifyAccessJwt(token, config())).toBeNull();
  });

  it("내용을 바꿔치기한 토큰은 null", async () => {
    const [header, , signature] = (await sign(good)).split(".");
    const forged = b64url(
      JSON.stringify({ ...good, email: "attacker@example.com" }),
    );
    expect(
      await verifyAccessJwt(`${header}.${forged}.${signature}`, config()),
    ).toBeNull();
  });

  it("서명 방식이 RS256이 아니면 null (서명 없음 포함)", async () => {
    expect(
      await verifyAccessJwt(await sign(good, { alg: "none" }), config()),
    ).toBeNull();
    const unsigned = `${b64url(JSON.stringify({ alg: "none" }))}.${b64url(JSON.stringify(good))}.`;
    expect(await verifyAccessJwt(unsigned, config())).toBeNull();
  });

  it("다른 애플리케이션용 토큰(대상 불일치)은 null", async () => {
    const token = await sign({ ...good, aud: ["other-app"] });
    expect(await verifyAccessJwt(token, config())).toBeNull();
  });

  it("다른 팀이 발급한 토큰은 null", async () => {
    const token = await sign({
      ...good,
      iss: "https://evil.cloudflareaccess.com",
    });
    expect(await verifyAccessJwt(token, config())).toBeNull();
  });

  it("기한이 지났거나 기한이 없는 토큰은 null", async () => {
    expect(
      await verifyAccessJwt(await sign({ ...good, exp: NOW - 1 }), config()),
    ).toBeNull();
    const { exp: _exp, ...noExp } = good;
    expect(await verifyAccessJwt(await sign(noExp), config())).toBeNull();
  });

  it("메일 주소가 없는 토큰은 null", async () => {
    const { email: _email, ...noEmail } = good;
    expect(await verifyAccessJwt(await sign(noEmail), config())).toBeNull();
  });

  it("모르는 열쇠 번호(kid)면 null", async () => {
    const token = await sign(good, { kid: "unknown" });
    expect(await verifyAccessJwt(token, config())).toBeNull();
  });

  it("열쇠 목록을 못 가져오면 null (통과시키지 않는다)", async () => {
    const broken = {
      ...config(),
      fetchKeys: async () => {
        throw new Error("network");
      },
    };
    expect(await verifyAccessJwt(await sign(good), broken)).toBeNull();
  });

  it("설정(팀 주소·대상)이 비어 있으면 null", async () => {
    const token = await sign(good);
    expect(
      await verifyAccessJwt(token, { ...config(), teamDomain: "" }),
    ).toBeNull();
    expect(
      await verifyAccessJwt(token, { ...config(), audience: "" }),
    ).toBeNull();
  });
});

describe("사용자별 저장 칸 이름", () => {
  it("메일 주소 자체가 아니라 그 지문(해시)을 쓴다", async () => {
    const id = await ownerIdFor("user@example.com");
    expect(id).toMatch(/^u:[0-9a-f]{64}$/);
    expect(id).not.toContain("user");
  });

  it("같은 사람은 같은 칸, 다른 사람은 다른 칸", async () => {
    expect(await ownerIdFor("a@example.com")).toBe(
      await ownerIdFor("a@example.com"),
    );
    expect(await ownerIdFor("a@example.com")).not.toBe(
      await ownerIdFor("b@example.com"),
    );
  });
});
