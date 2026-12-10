/**
 * Cloudflare Access 로그인 확인.
 * Access 가 로그인한 사람에게 붙여 주는 토큰(JWT)의 서명·대상·발급자·기한을 확인하고 메일 주소를 꺼낸다.
 * 하나라도 틀리면 null 을 돌려준다. 확인할 수 없으면 통과시키지 않는다.
 */

export interface AccessConfig {
  /** 예: team-name.cloudflareaccess.com */
  teamDomain: string;
  /** 애플리케이션의 AUD 값 */
  audience: string;
  /** 현재 시각(초) */
  now: () => number;
  /** 팀의 공개 열쇠 목록을 가져온다 */
  fetchKeys: () => Promise<{ keys: JsonWebKey[] }>;
}

function decodeBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const decodeJson = (text: string): unknown =>
  JSON.parse(new TextDecoder().decode(decodeBase64Url(text)));

export async function verifyAccessJwt(
  token: string | null,
  config: AccessConfig,
): Promise<string | null> {
  if (!token || !config.teamDomain || !config.audience) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = decodeJson(parts[0]) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return null;
    const { keys } = await config.fetchKeys();
    const jwk = keys.find(
      (key) => (key as JsonWebKey & { kid?: string }).kid === header.kid,
    );
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!valid) return null;

    const payload = decodeJson(parts[1]) as {
      iss?: string;
      aud?: string | string[];
      exp?: number;
      email?: string;
    };
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(config.audience)) return null;
    if (payload.iss !== `https://${config.teamDomain}`) return null;
    if (typeof payload.exp !== "number" || payload.exp <= config.now())
      return null;
    if (typeof payload.email !== "string" || !payload.email.includes("@"))
      return null;
    return payload.email.trim().toLowerCase();
  } catch {
    return null;
  }
}

/** 저장 칸 이름. 메일 주소를 데이터베이스에 남기지 않으려고 지문(SHA-256)을 쓴다. */
export async function ownerIdFor(email: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(email.trim().toLowerCase()),
  );
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `u:${hex}`;
}
