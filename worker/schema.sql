-- 앱 데이터 한 벌을 JSON 한 덩어리로 저장한다. 행은 id = 'demo' 하나.
CREATE TABLE IF NOT EXISTS app_state (
  id TEXT PRIMARY KEY,
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
