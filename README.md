# 扶摇跑团网站

> 大鹏一日同风起，扶摇直上九万里

面向怀化学院在校学生的跑团门户 + 活动与里程管理工具。当前进度为 **R1：项目骨架**，仅包含导航首页、数据库初始化脚本、健康检查、测试与容器基础设施，不包含业务功能。

## 技术选型（v0.2 / ADR-001~010）

- 前端：Vite + React + TypeScript + Tailwind CSS
- 后端：Fastify + TypeScript + better-sqlite3 + Zod
- 数据库：SQLite（WAL 模式）；建表 SQL 唯一来源为 `docs/03-schema.sql`
- 包管理：pnpm workspace，`web/` 与 `api/` 双包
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
- 开发服务器启动时会自动按 `docs/03-schema.sql` 初始化 SQLite 数据库

`pnpm dev` 会同时启动 `web` 与 `api`；Vite 将 `/api` 请求代理到 `127.0.0.1:3001`。按 `Ctrl+C` 停止。

单独启动：

```bash
pnpm --filter @fuyao/web dev
pnpm --filter @fuyao/api dev
```

单独启动 API 时，仍需确保前端代理目标端口可用。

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
├── docs/                    # v0.2 五份规格文档（唯一业务口径）
├── web/                     # Vite + React + TS + Tailwind
│   ├── src/
│   │   ├── App.tsx          # R1 导航首页骨架
│   │   ├── App.test.tsx
│   │   └── styles.css       # 国风主题变量
│   └── nginx.conf
├── api/                     # Fastify + TS + SQLite + Zod
│   └── src/
│       ├── app.ts
│       ├── config.ts        # Zod 环境变量校验
│       ├── db/              # 建表脚本与数据库测试
│       ├── routes/health.ts
│       └── server.ts
├── .github/workflows/ci.yml
├── .env.example
├── docker-compose.yml
├── Dockerfile.api
└── Dockerfile.web
```

运行时数据库位于 `api/data/`，上传文件位于 `api/uploads/`，均已被 Git 忽略。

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
- [ ] R2+：按用户确认的规划实现业务功能
