import type { AppData } from "../types";
import { isAppDataShape, withDefaults } from "./appDataShape";

const ENDPOINT = "/api/data";

export interface RemoteStore {
  /** 서버에 저장된 데이터. 아직 없으면 null. 연결이 안 되거나 응답이 이상하면 예외. */
  load(): Promise<AppData | null>;
  save(data: AppData): Promise<void>;
}

export function createRemoteStore(fetchFn: typeof fetch): RemoteStore {
  return {
    async load() {
      const response = await fetchFn(ENDPOINT, {
        headers: { accept: "application/json" },
      });
      if (!response.ok) throw new Error(`서버 응답 ${response.status}`);
      // 서버가 없는 곳에서는 화면 파일(HTML)이 돌아온다. JSON이 아니면 여기서 예외가 난다.
      const body = (await response.json()) as { data?: unknown };
      if (body === null || typeof body !== "object" || !("data" in body))
        throw new Error("서버 응답 모양이 다릅니다.");
      if (body.data === null) return null;
      if (!isAppDataShape(body.data))
        throw new Error("서버 데이터 모양이 다릅니다.");
      return withDefaults(body.data);
    },
    async save(data) {
      const response = await fetchFn(ENDPOINT, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error(`서버 응답 ${response.status}`);
    },
  };
}
