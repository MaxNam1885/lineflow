import type { AppData } from "../types";
import { isAppDataShape, withDefaults } from "./appDataShape";

const ENDPOINT = "/api/data";

export interface RemoteState {
  /** 서버에 저장된 데이터. 아직 없으면 null. */
  data: AppData | null;
  /** 로그인한 사람(메일 주소). 서버가 알려 주지 않으면 null. */
  owner: string | null;
}

export interface RemoteStore {
  /** 연결이 안 되거나 응답이 이상하면 예외. */
  load(): Promise<RemoteState>;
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
      const body = (await response.json()) as {
        data?: unknown;
        owner?: unknown;
      };
      if (body === null || typeof body !== "object" || !("data" in body))
        throw new Error("서버 응답 모양이 다릅니다.");
      const owner = typeof body.owner === "string" ? body.owner : null;
      if (body.data === null) return { data: null, owner };
      if (!isAppDataShape(body.data))
        throw new Error("서버 데이터 모양이 다릅니다.");
      return { data: withDefaults(body.data), owner };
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

export interface StartingData {
  data: AppData;
  /** 화면의 내용을 data 로 바꿔야 하는가 */
  replaceLocal: boolean;
  /** data 를 서버에 첫 데이터로 올려야 하는가 */
  upload: boolean;
}

/**
 * 첫 조회 뒤 어떤 데이터로 시작할지 정한다.
 * 이 브라우저에 남은 내용이 다른 사람의 것이면 새 사람의 서버로 올리지 않는다.
 */
export function pickStartingData(input: {
  server: RemoteState;
  localData: AppData;
  /** 이 브라우저를 마지막으로 쓴 사람. 기록이 없으면 null. */
  previousOwner: string | null;
  makeSample: () => AppData;
}): StartingData {
  const { server, localData, previousOwner, makeSample } = input;
  if (server.data)
    return { data: server.data, replaceLocal: true, upload: false };
  const leftByAnother =
    server.owner !== null &&
    previousOwner !== null &&
    previousOwner !== server.owner;
  if (leftByAnother)
    return { data: makeSample(), replaceLocal: true, upload: true };
  return { data: localData, replaceLocal: false, upload: true };
}
