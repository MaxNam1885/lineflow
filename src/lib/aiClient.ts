import type { RequestFields } from "./requestParser";

export type AiExtractionResult =
  | {
      ok: true;
      fields: Omit<RequestFields, "customerId">;
      /** 글에 없어서 고객에게 되물어야 할 것 */
      questions: string[];
    }
  | { ok: false; error: string };

const GENERIC =
  "AI 읽기를 쓸 수 없습니다. 로그인한 서버 주소에서만 됩니다. '양식만 채우기'를 써 주세요.";

/** 요청 글을 서버의 AI 로 보내 조건을 받는다. 서버가 이미 값을 다듬어 준다. */
export async function requestAiExtraction(
  fetchFn: typeof fetch,
  text: string,
): Promise<AiExtractionResult> {
  try {
    const response = await fetchFn("/api/ai/extract", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const body = (await response.json()) as {
      fields?: unknown;
      questions?: unknown;
      error?: unknown;
    };
    if (!response.ok)
      return {
        ok: false,
        error: typeof body.error === "string" ? body.error : GENERIC,
      };
    if (typeof body.fields !== "object" || body.fields === null)
      return { ok: false, error: GENERIC };
    return {
      ok: true,
      fields: body.fields as Omit<RequestFields, "customerId">,
      questions: Array.isArray(body.questions)
        ? body.questions.filter((q): q is string => typeof q === "string")
        : [],
    };
  } catch {
    return { ok: false, error: GENERIC };
  }
}
