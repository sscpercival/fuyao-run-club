-- 扶摇跑团网站 · 数据库结构 v0.2
-- 引擎：SQLite（WAL 模式），所有写操作必须使用参数化查询
-- 身份口径：学号 student_id 唯一；姓名 name 用于展示与二次核对
-- v0.2：签到改为拍照打卡（每日一次）；里程提交即发布并立即上榜，事后核验/下线

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- 1. 成员（免登录，首次提交即建档）
CREATE TABLE IF NOT EXISTS members (
  student_id   TEXT PRIMARY KEY CHECK (length(trim(student_id)) BETWEEN 4 AND 20),
  name         TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 30),
  phone        TEXT,
  grade        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. 管理员
CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,           -- argon2id 或 bcrypt
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. 管理员会话（支持主动失效与审计）
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash  TEXT PRIMARY KEY,          -- SHA-256(随机 token)
  admin_id    INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. 活动
CREATE TABLE IF NOT EXISTS activities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  start_at     TEXT NOT NULL,            -- ISO 8601
  end_at       TEXT NOT NULL,
  location     TEXT NOT NULL,
  route_note   TEXT NOT NULL DEFAULT '',
  distance_km  REAL CHECK (distance_km IS NULL OR distance_km > 0),
  pace_groups  TEXT NOT NULL DEFAULT '[]', -- JSON 数组，如 ["6:00-6:30","6:30-7:00"]
  capacity     INTEGER NOT NULL CHECK (capacity > 0),
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('draft','open','ongoing','finished','cancelled')),
  created_by   INTEGER REFERENCES admins(id),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (end_at >= start_at)
);

-- 5. 报名（唯一约束防重复报名；事务内校验名额）
CREATE TABLE IF NOT EXISTS registrations (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id  INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  student_id   TEXT NOT NULL REFERENCES members(student_id),
  name_snapshot TEXT NOT NULL,
  pace_group   TEXT,
  status       TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  cancelled_at TEXT,
  UNIQUE (activity_id, student_id)
);

-- 6. 每日拍照打卡（到场照片为凭证；每人每天一次，可关联活动）
CREATE TABLE IF NOT EXISTS checkins (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id   TEXT NOT NULL REFERENCES members(student_id),
  activity_id  INTEGER REFERENCES activities(id) ON DELETE SET NULL,
  photo_url    TEXT NOT NULL,            -- 到场照片（已压缩、去 EXIF）
  note         TEXT NOT NULL DEFAULT '',
  checkin_date TEXT NOT NULL,            -- YYYY-MM-DD，按本地日期
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (student_id, checkin_date)
);

-- 7. 里程记录（提交即发布并立即上榜；照片为凭证；事后核验/下线）
CREATE TABLE IF NOT EXISTS runs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id    TEXT NOT NULL REFERENCES members(student_id),
  activity_id   INTEGER REFERENCES activities(id) ON DELETE SET NULL,
  distance_km   REAL NOT NULL CHECK (distance_km > 0 AND distance_km <= 200),
  duration_sec  INTEGER NOT NULL CHECK (duration_sec > 0),
  run_date      TEXT NOT NULL,           -- YYYY-MM-DD，服务端校验不晚于今天
  photo_url     TEXT NOT NULL,           -- 运动软件记录截图（必填）
  cadence_spm   INTEGER,                 -- 选填：步频
  heart_rate_bpm INTEGER,                -- 选填：心率
  calories_kcal REAL,                    -- 选填：卡路里
  note          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','removed')),
  verify_state  TEXT NOT NULL DEFAULT 'unverified' CHECK (verify_state IN ('unverified','verified','flagged')),
  verify_note   TEXT,
  verified_by   INTEGER REFERENCES admins(id),
  verified_at   TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 8. 跑友分享帖子（直接发布，先发布后治理）
CREATE TABLE IF NOT EXISTS posts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id   TEXT NOT NULL REFERENCES members(student_id),
  title        TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 80),
  body         TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 5 AND 5000),
  tag          TEXT NOT NULL CHECK (tag IN ('gear','training','race','newbie')),
  photo_url    TEXT,                      -- 选填配图（经 /api/uploads 上传的合法图片 URL；旧库由幂等迁移补列）
  status       TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','removed')),
  removed_by   INTEGER REFERENCES admins(id),
  removed_at   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. 评论（直接发布，先发布后治理）
CREATE TABLE IF NOT EXISTS comments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id      INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  student_id   TEXT NOT NULL REFERENCES members(student_id),
  body         TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 500),
  status       TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','removed')),
  removed_by   INTEGER REFERENCES admins(id),
  removed_at   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 10. 公告
CREATE TABLE IF NOT EXISTS announcements (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  pinned      INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1)),
  published   INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0,1)),
  created_by  INTEGER REFERENCES admins(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 11. 相册
CREATE TABLE IF NOT EXISTS photos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER REFERENCES activities(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  url         TEXT NOT NULL,             -- 本地 /uploads/... 或对象存储 URL
  caption     TEXT NOT NULL DEFAULT '',
  event_date  TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 12. 审计日志（记录所有管理操作）
CREATE TABLE IF NOT EXISTS audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id    INTEGER REFERENCES admins(id),
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   TEXT,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 13. 主题配色设置（v0.3：后台可调全站主色，单行有效配置）
CREATE TABLE IF NOT EXISTS theme_settings (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  preset       TEXT NOT NULL DEFAULT 'xuanzhi_daiqing',
  ink          TEXT NOT NULL CHECK (ink GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  paper        TEXT NOT NULL CHECK (paper GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  mountain     TEXT NOT NULL CHECK (mountain GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  cinnabar     TEXT NOT NULL CHECK (cinnabar GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  gold         TEXT NOT NULL CHECK (gold GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  updated_by   INTEGER REFERENCES admins(id),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_registrations_activity ON registrations(activity_id, status);
CREATE INDEX IF NOT EXISTS idx_runs_status_date ON runs(status, run_date);
CREATE INDEX IF NOT EXISTS idx_runs_student ON runs(student_id, status);
CREATE INDEX IF NOT EXISTS idx_runs_verify ON runs(verify_state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkins_date ON checkins(checkin_date);
CREATE INDEX IF NOT EXISTS idx_posts_status_time ON posts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_post_status ON comments(post_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(created_at DESC);

-- 排行榜聚合视图：按学号汇总「未下线」的里程（提交即计入，无需前置审核）
-- 周榜/月榜由 API 在该视图基础上按 run_date 过滤后聚合，口径保持一致
CREATE VIEW IF NOT EXISTS v_leaderboard AS
SELECT
  m.student_id,
  m.name,
  ROUND(SUM(r.distance_km), 2) AS total_km,
  COUNT(r.id) AS run_count,
  ROUND(MIN(CAST(r.duration_sec AS REAL) / r.distance_km), 1) AS best_pace_sec_per_km,
  MAX(r.run_date) AS last_run_date
FROM runs r
JOIN members m ON m.student_id = r.student_id
WHERE r.status = 'published'
GROUP BY m.student_id, m.name;
