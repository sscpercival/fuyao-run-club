# 扶摇跑团网站

> 大鹏一日同风起，扶摇直上九万里

面向怀化学院在校学生的跑团门户 + 活动与里程管理工具。当前进度为 **R2 活动与报名已完成**，已包含国风首页 Hero、后台主题配色、每日一句诗词与 Canvas 分享图，以及活动发布/报名/取消、管理后台活动管理与名单 CSV 导出。

## 技术选型（v0.3 / ADR-001~013）

- 前端：Vite + React + TypeScript + Tailwind CSS
- 后端：Fastify + TypeScript + better-sqlite3 + Zod
- 管理密码：argon2id 加盐哈希；会话令牌仅以 SHA-256 摘要入库
- 数据库：SQLite（WAL 模式）；建表 SQL 唯一来源为 `docs/03-schema.sql`
- 包管理：pnpm workspace，`web/` 与 `api/` 双包
- 诗词分享：Canvas 2D + qrcode（前端合成，不占服务端存储）
- 测试：Vitest；CI：GitHub Actions
- 部署：先本地，后云服务器；Docker Compose + Nginx 已预留

## 环境要求

- Node.js **22.12+**（推荐 Node 22 LTS）
- pnpm **10+**（仓库指定 `pnpm@12.31.0`）
- Git

若尚未安装 pnpm，可通过 Node 自带 Corepack 启用：

```bash
corepack enable
pnpm --version
```

## 本地启动

在仓库根目录执行：

```bash
cp .env.example .env
pnpm install
pnpm dev
```

Windows PowerShell 可用 `Copy-Item .env.example .env` 代替 `cp`。

- 前端：<http://localhost:5173>
- API 健康检查：<http://localhost:3001/api/health>
- 主题管理：<http://localhost:5173/admin/theme>
- 每日一句：<http://localhost:5173/poem>
- 开发服务器启动时会自动按 `docs/03-schema.sql` 初始化 SQLite 数据库

## 主题配色

管理员在 `/admin/theme` 登录后可选择「宣纸黛青 / 月白松烟 / 缃色朱砂」三套预设，或微调主色、纸色、山色、朱砂、鎏金五色。页面提供首页与卡片实时预览，并在保存前校验正文、反白文字、大标题与强调色对比度。

- `GET /api/theme`：公开读取当前主题
- `GET /api/admin/theme`：登录后读取当前主题
- `PATCH /api/admin/theme`：登录后保存主题，同一事务写入 `audit_logs`
- 主题保存在 SQLite `theme_settings` 表；首页在首次绘制前同步应用 CSS 变量，刷新立即生效
- 对比度不足或色值非法时返回 HTTP 400，不写入配置

管理员账号来自 `.env` 中的 `ADMIN_USERNAME` 与 `ADMIN_PASSWORD`。生产环境必须配置，密码至少 8 位；请勿提交 `.env`。

`pnpm dev` 会同时启动 `web` 与 `api`；Vite 将 `/api` 请求代理到 `127.0.0.1:3001`。按 `Ctrl+C` 停止。

单独启动：

```bash
pnpm --filter @fuyao/web dev
pnpm --filter @fuyao/api dev
```

单独启动 API 时，仍需确保前端代理目标端口可用。

## 每日一句

- 词库：`api/data/poems.json`，收录 101 句公版唐诗、宋诗与宋词。
- 选句：按 UTC+8 日期计算天数序号，`poems[dayIndex % poems.length]`，同一天全站一致，无定时任务、无数据库写入。
- 接口：`GET /api/poems/today`；测试可用 `?date=YYYY-MM-DD` 指定日期。
- 配图：12 张本地公版古画 WebP，来源与授权见 `web/public/poems/CREDITS.md`，运行时无外链图片。
- 分享：首页卡片与 `/poem` 页均可生成 1080×1440 PNG，包含古画、诗句、出处、朱砂印章与首页二维码；支持下载、系统分享和复制链接。
- 配色：分享图与页面共用 `GET /api/theme` 返回的五色。

```bash
curl "http://localhost:3001/api/poems/today?date=2027-01-02"
```

## 环境变量

复制 `.env.example` 为 `.env`，不要提交 `.env`。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `development` | Node 运行环境 |
| `HOST` | `127.0.0.1` | API 监听地址 |
| `PORT` | `3001` | API 端口 |
| `DATABASE_PATH` | `./data/fuyao.db` | 相对路径以 `api/` 为工作目录 |
| `UPLOAD_DIR` | `./uploads` | 相对路径以 `api/` 为工作目录 |
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:3001` | Vite 开发代理目标 |
| `ADMIN_USERNAME` | 无 | 管理员账号；开发环境配置后自动创建首个账号 |
| `ADMIN_PASSWORD` | 无 | 管理员密码，至少 8 位；生产环境必填 |

## 常用命令

```bash
pnpm dev          # 同时启动前后端
pnpm test         # 运行全部测试
pnpm typecheck    # TypeScript 类型检查
pnpm build        # 构建前后端
pnpm db:migrate   # 按 docs/03-schema.sql 初始化数据库
```

生产构建后的 API 启动：

```bash
pnpm --filter @fuyao/api start
```

健康检查返回 HTTP 200，响应遵循 `docs/04-api.md` 的统一格式：

```json
{ "ok": true, "data": { "status": "ok" } }
```

也可用以下命令验收：

```bash
curl http://localhost:3001/api/health
```

Windows PowerShell：

```powershell
Invoke-RestMethod http://localhost:3001/api/health
```

## 目录结构

```text
fuyao-run-club/
├── docs/                    # v0.3 六份规格文档（唯一业务口径）
├── web/                     # Vite + React + TS + Tailwind
│   ├── src/
│   │   ├── App.tsx          # 首页与页面入口
│   │   ├── Hero.tsx         # 多层远山、云雾、大鹏羽翼与印章
│   │   ├── ThemeAdmin.tsx   # 预设、五色微调、预览与对比度校验
│   │   ├── ThemeContext.tsx
│   │   ├── PoemCard.tsx      # 首页诗词卡片
│   │   ├── PoemPage.tsx      # /poem 独立页
│   │   ├── PoemShareButton.tsx
│   │   ├── poem.ts           # 选句展示与 Canvas 分享图
│   │   ├── App.test.tsx
│   │   └── poem.test.ts
│   ├── public/poems/         # 本地公版古画 WebP 与 CREDITS.md
│   │   └── styles.css       # 国风主题变量
│   └── nginx.conf
├── api/                     # Fastify + TS + SQLite + Zod
│   ├── src/
│       ├── app.ts
│       ├── config.ts        # Zod 环境变量校验
│       ├── admin.ts         # 首个管理员初始化
│       ├── auth/            # 会话鉴权
│       ├── db/              # 建表脚本与数据库测试
│       ├── theme/           # 预设、对比度与主题存储
│       ├── poems/           # 本地词库、日期锚点与分享文案
│       ├── routes/health.ts
│       ├── routes/theme.ts
│       ├── routes/poems.ts
│   ├── data/poems.json      # 随代码入库的公版词库
│       └── server.ts
├── .github/workflows/ci.yml
├── .env.example
├── docker-compose.yml
├── Dockerfile.api
└── Dockerfile.web
```

运行时数据库位于 `api/data/`，上传文件位于 `api/uploads/`，均已被 Git 忽略；`api/data/poems.json` 为随代码版本管理的静态词库。

## Docker Compose

```bash
docker compose up --build
```

- 访问：<http://localhost:8080>
- 健康检查：<http://localhost:8080/api/health>
- SQLite 与上传目录使用命名卷持久化
- 此配置用于本地/单机验证；正式上线仍需按实际域名配置 HTTPS 与备份策略

## 规格文档

- `docs/01-PRD.md` — 产品需求与验收标准
- `docs/02-pages.md` — 页面与视觉规格
- `docs/03-schema.sql` — 数据库建表 SQL
- `docs/04-api.md` — REST 接口契约
- `docs/05-decisions.md` — 架构决策记录（ADR）
- `docs/06-poem-feature.md` — 「每日一句」诗词、配图与分享图规格

影响数据表、接口或技术栈的改动，必须先更新 ADR 与对应规格文档，再修改代码。

## 开发状态

- [x] v0.2 五份规格文档 + v0.3 视觉约束、主题配色与每日一句规格
- [x] R1：项目骨架、健康检查、建表脚本、测试、CI、Docker Compose
- [x] R1.5：国风 Hero、后台主题配色、对比度校验、审计日志
- [x] 每日一句：本地词库、确定性选句、公版古画、Canvas 分享图
- [x] R2：活动发布/报名/取消、管理后台活动管理与名单 CSV 导出
- [x] R3：图片上传管道、拍照打卡、里程提交（提交即上榜）
- [x] R4：排行榜、个人档案（`/me`，含主题配色入口）
- [ ] R5：跑友分享、管理后台核验与内容治理
- [ ] R6：上线加固（HTTPS、备份恢复演练、压测与简历数据）
