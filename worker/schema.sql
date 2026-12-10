-- 사람마다 앱 데이터 한 벌을 JSON 한 덩어리로 저장한다. id = 'u:' + 사용자 id.
CREATE TABLE IF NOT EXISTS app_state (
  id TEXT PRIMARY KEY,
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 계정. 비밀번호 원문은 저장하지 않는다(PBKDF2 로 바꾼 값만).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 로그인 유지. 토큰 원문이 아니라 지문(SHA-256)만 저장한다.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- AI 읽기 횟수. 사람마다 하루 한도를 두기 위해 센다.
CREATE TABLE IF NOT EXISTS ai_usage (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
