# 扶摇跑团网站 · REST API 契约 v0.2

- 基础路径：`/api`
- 数据格式：请求与响应均为 `application/json; charset=utf-8`；图片上传用 `multipart/form-data`
- 参数校验：所有入参经 Zod 校验；数据库全部使用参数化查询
- 鉴权：除 `/api/admin/*`（登录接口除外）外均公开；管理接口需携带 `HttpOnly` Cookie 中的会话 token
- v0.2：签到改为拍照打卡；里程提交即发布并立即上榜，事后核验/下线
- v0.3：新增主题配色查询/设置与「每日一句」接口，详见 `06-poem-feature.md` 与 `02-pages.md`

## 1. 统一响应格式

```json
// 成功
{ "ok": true, "data": { ... } }
// 分页
{ "ok": true, "data": { "items": [...], "total": 42, "page": 1, "pageSize": 20 } }
// 失败
{ "ok": false, "error": { "code": "DUPLICATE_REGISTRATION", "message": "该学号已报名此活动" } }
```

## 2. 错误码约定

| HTTP | code | 含义 |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | 参数不合法（附 `details` 字段说明，含缺少照片、距离/用时不合法） |
| 401 | `UNAUTHORIZED` | 未登录或会话过期 |
| 403 | `FORBIDDEN` | 无管理权限 |
| 404 | `NOT_FOUND` | 资源不存在 |
| 409 | `DUPLICATE_REGISTRATION` / `ALREADY_CHECKED_IN` / `ACTIVITY_FULL` | 业务冲突（重复报名 / 今日已打卡 / 名额已满） |
| 413 | `FILE_TOO_LARGE` | 图片超过大小限制 |
| 415 | `UNSUPPORTED_FILE_TYPE` | 图片类型不支持 |
| 429 | `TOO_MANY_REQUESTS` | 提交过于频繁（限流） |

## 3. 公开接口

| 方法 | 路径 | 说明 | 主要入参 |
| --- | --- | --- | --- |
| GET | `/api/health` | 健康检查 | — |
| POST | `/api/uploads` | 上传图片，返回可访问 URL（压缩、生成缩略图、去 EXIF） | `multipart` 字段 `file`，可选 `purpose=checkin\|run\|photo` |
| GET | `/api/activities` | 活动列表 | `status`, `page`, `pageSize` |
| GET | `/api/activities/:id` | 活动详情（含剩余名额） | — |
| POST | `/api/activities/:id/registrations` | 报名 | `{ studentId, name, paceGroup? }` |
| DELETE | `/api/activities/:id/registrations` | 取消报名 | `{ studentId }` |
| POST | `/api/checkins` | 每日拍照打卡 | `{ studentId, name, photoUrl, activityId?, note? }` |
| POST | `/api/runs` | 提交里程，**立即上榜** | `{ studentId, name, distanceKm, durationSec, runDate, photoUrl, activityId?, cadenceSpm?, heartRateBpm?, caloriesKcal?, note? }` |
| GET | `/api/leaderboard` | 排行榜 | `period=week\|month\|all`, `limit=50` |
| GET | `/api/members/:studentId` | 个人档案与提交记录（含凭证照片与核验状态） | — |
| GET | `/api/posts` | 帖子列表（未删除即可见） | `tag`, `sort=latest\|hot`（默认 `latest`，`hot` 按评论数降序）, `page`, `pageSize` |
| GET | `/api/posts/:id` | 帖子详情与评论 | — |
| POST | `/api/posts` | 发帖（直接发布） | `{ studentId, name, title, body, tag, photoUrl? }` |
| POST | `/api/posts/:id/comments` | 评论（直接发布） | `{ studentId, name, body }` |
| GET | `/api/announcements` | 公告列表 | `page`, `pageSize` |
| GET | `/api/photos` | 相册列表 | `activityId?` |
| GET | `/api/theme` | 获取当前生效主题配色（5 个色值 + 预设名） | — |
| GET | `/api/poems/today` | 获取当日「每日一句」（诗句、作者、出处、配图 URL、分享文案） | `date?`（默认当天，供测试） |

**排行榜响应示例**：

```json
{
  "ok": true,
  "data": {
    "period": "month",
    "items": [
      { "rank": 1, "studentId": "20241xxxx", "name": "张三",
        "totalKm": 42.6, "runCount": 9, "bestPaceSecPerKm": 342.5 }
    ]
  }
}
```

**报名一致性规则**：`studentId` 与 `name` 同时提交；若 `student_id` 已存在但姓名不一致，返回 `400 VALIDATION_ERROR`（提示联系负责人核对档案），防止误填冒用。

**打卡规则**：按本地日期生成 `checkin_date`，同一学号同一天只能打卡一次；必须携带已上传的 `photoUrl`；可关联活动但不强制。

**里程规则**：`distanceKm`、`durationSec`、`runDate`、`photoUrl` 必填，其余选填；服务端只做合法性校验（距离 > 0、用时 > 0、日期不晚于今天）并计算配速，**不做前置审核**，写入后 `status=published`、`verify_state=unverified`，立即进入排行榜。配速明显异常等可疑数据不拦截，由后台筛选与事后核验处理。

**跑友分享规则**：`GET /api/posts` 与 `GET /api/posts/:id` 的条目均返回 `photoUrl`（`string | null`），帖子列表另返回 140 字 `excerpt` 摘要；`POST /api/posts` 的 `photoUrl` 为选填，须为经 `POST /api/uploads` 上传后返回的合法图片 URL（`/api/uploads/<uuid>.webp`），否则返回 `400 VALIDATION_ERROR`；不引入点赞/收藏字段，`sort=hot` 按已发布评论数降序、同评论数按发布时间倒序；帖子与评论仍为直接发布，由管理员事后删除（软删除）并写入审计日志。

## 4. 管理接口（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/admin/login` | 登录，设置 HttpOnly Cookie |
| POST | `/api/admin/logout` | 退出并删除会话 |
| GET | `/api/admin/me` | 当前管理员信息 |
| GET | `/api/admin/overview` | 总览统计（含未核验与异常数） |
| GET/POST | `/api/admin/activities` | 活动列表 / 创建 |
| GET/PATCH/DELETE | `/api/admin/activities/:id` | 详情 / 更新 / 取消 |
| GET | `/api/admin/activities/:id/registrations` | 报名名单（支持 `format=csv`） |
| GET | `/api/admin/checkins` | 打卡记录（按日期/活动筛选，支持导出与查看照片） |
| GET | `/api/admin/runs` | 里程列表，支持 `verifyState`、`status`、异常筛选（配速/距离合理性） |
| PATCH | `/api/admin/runs/:id/verify` | 事后核验：`{ action: "verify"\|"flag", note? }` |
| PATCH | `/api/admin/runs/:id/status` | 下线/恢复：`{ status: "removed"\|"published", note? }`，下线即退出榜单 |
| GET | `/api/admin/posts` | 帖子列表 |
| DELETE | `/api/admin/posts/:id` | 删除帖子（`status=removed`） |
| DELETE | `/api/admin/comments/:id` | 删除评论 |
| GET/POST/PATCH/DELETE | `/api/admin/announcements` | 公告管理 |
| GET/POST/DELETE | `/api/admin/photos` | 相册管理 |
| GET | `/api/admin/members` | 成员列表与累计数据 |
| GET | `/api/admin/audit-logs` | 审计日志 |
| GET/PATCH | `/api/admin/theme` | 读取 / 更新主题配色（含对比度校验，写审计日志） |

**导出 CSV**：返回 `Content-Type: text/csv; charset=utf-8` 且带 UTF-8 BOM，避免 Excel 中文乱码。

## 5. 限流与安全约定

- 公开写接口按 IP 做简单限流（如 60 次/分钟），上传接口更严格（如 10 次/分钟）
- 上传图片限制 `image/jpeg|png|webp`、单张 ≤ 5MB；服务端压缩并生成缩略图，**剥离 EXIF（含 GPS）**；重命名后存储，不执行任何用户上传文件
- 管理员的核验、下线、删除操作全部写入 `audit_logs`
- 后台提供异常数据辅助筛选（如配速超出合理区间、距离与时间不匹配、重复图片 URL），只提示不自动拦截
