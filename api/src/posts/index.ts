import type Database from "better-sqlite3";
import { z } from "zod";
import { ensureMember, MemberConflictError } from "../members/index.js";
import { uploadedPhotoUrlSchema } from "../uploads/index.js";

export const postTagSchema = z.enum(["gear", "training", "race", "newbie"]);

export const postCreateSchema = z.object({
  studentId: z.string().trim().min(4).max(20),
  name: z.string().trim().min(1).max(30),
  title: z.string().trim().min(2, "标题至少 2 个字").max(80, "标题不能超过 80 个字"),
  body: z.string().trim().min(5, "正文至少 5 个字").max(5000, "正文不能超过 5000 个字"),
  tag: postTagSchema,
  photoUrl: uploadedPhotoUrlSchema.nullable().optional(),
});

export const commentCreateSchema = z.object({
  studentId: z.string().trim().min(4).max(20),
  name: z.string().trim().min(1).max(30),
  body: z.string().trim().min(1, "评论不能为空").max(500, "评论不能超过 500 个字"),
});

const postSortSchema = z.enum(["latest", "hot"]);

export const postListQuerySchema = z.object({
  tag: postTagSchema.optional(),
  sort: postSortSchema.default("latest"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const postIdParamSchema = z.object({
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export type PostTag = z.infer<typeof postTagSchema>;
export type PostSort = z.infer<typeof postSortSchema>;
export type PostCreateInput = z.infer<typeof postCreateSchema>;
export type CommentCreateInput = z.infer<typeof commentCreateSchema>;

export interface PostSummary {
  id: number;
  title: string;
  excerpt: string;
  tag: PostTag;
  photoUrl: string | null;
  authorName: string;
  commentCount: number;
  createdAt: string;
}

export interface PostComment {
  id: number;
  postId: number;
  body: string;
  authorName: string;
  createdAt: string;
}

export interface PostDetail extends Omit<PostSummary, "excerpt"> {
  body: string;
  comments: PostComment[];
}

export class PostError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function normalizeTimestamp(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return `${value.replace(" ", "T")}.000Z`;
  }
  return value;
}

export function excerptOf(body: string, maxLength = 140): string {
  const compact = body.replace(/\s+/g, " ").trim();
  return compact.length > maxLength ? `${compact.slice(0, maxLength)}…` : compact;
}

interface PostListRow {
  id: number;
  title: string;
  body: string;
  tag: PostTag;
  photo_url: string | null;
  author_name: string;
  comment_count: number;
  created_at: string;
}

interface PostDetailRow {
  id: number;
  title: string;
  body: string;
  tag: PostTag;
  photo_url: string | null;
  author_name: string;
  created_at: string;
}

interface CommentRow {
  id: number;
  post_id: number;
  body: string;
  author_name: string;
  created_at: string;
}

export function listPosts(
  db: Database.Database,
  options: { tag?: PostTag; sort?: PostSort; page: number; pageSize: number },
): { items: PostSummary[]; total: number; page: number; pageSize: number } {
  const where = options.tag ? "WHERE p.status = 'published' AND p.tag = ?" : "WHERE p.status = 'published'";
  const params = options.tag ? [options.tag] : [];
  // 热门排序按已发布评论数降序（不引入点赞/收藏），同评论数按发布时间倒序；排序片段为静态常量。
  const orderBy =
    options.sort === "hot"
      ? "ORDER BY comment_count DESC, p.created_at DESC, p.id DESC"
      : "ORDER BY p.created_at DESC, p.id DESC";
  const total = (db.prepare(`SELECT COUNT(*) AS count FROM posts p ${where}`).get(...params) as { count: number }).count;
  const rows = db
    .prepare(
      `SELECT p.id, p.title, p.body, p.tag, p.photo_url, m.name AS author_name,
              (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'published') AS comment_count,
              p.created_at
       FROM posts p
       JOIN members m ON m.student_id = p.student_id
       ${where}
       ${orderBy}
       LIMIT ? OFFSET ?`,
    )
    .all(...params, options.pageSize, (options.page - 1) * options.pageSize) as PostListRow[];
  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      excerpt: excerptOf(row.body),
      tag: row.tag,
      photoUrl: row.photo_url ?? null,
      authorName: row.author_name,
      commentCount: row.comment_count,
      createdAt: normalizeTimestamp(row.created_at),
    })),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}

export function getPost(db: Database.Database, id: number): PostDetail {
  const row = db
    .prepare(
      `SELECT p.id, p.title, p.body, p.tag, p.photo_url, m.name AS author_name, p.created_at
       FROM posts p
       JOIN members m ON m.student_id = p.student_id
       WHERE p.id = ? AND p.status = 'published'`,
    )
    .get(id) as PostDetailRow | undefined;
  if (!row) {
    throw new PostError(404, "NOT_FOUND", "帖子不存在或已被删除");
  }
  const commentRows = db
    .prepare(
      `SELECT c.id, c.post_id, c.body, m.name AS author_name, c.created_at
       FROM comments c
       JOIN members m ON m.student_id = c.student_id
       WHERE c.post_id = ? AND c.status = 'published'
       ORDER BY c.created_at ASC, c.id ASC`,
    )
    .all(id) as CommentRow[];
  const comments: PostComment[] = commentRows.map((comment) => ({
    id: comment.id,
    postId: comment.post_id,
    body: comment.body,
    authorName: comment.author_name,
    createdAt: normalizeTimestamp(comment.created_at),
  }));
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    tag: row.tag,
    photoUrl: row.photo_url ?? null,
    authorName: row.author_name,
    commentCount: comments.length,
    createdAt: normalizeTimestamp(row.created_at),
    comments,
  };
}

export function createPost(db: Database.Database, input: PostCreateInput, now = new Date()): PostDetail {
  const insert = db.transaction((): PostDetail => {
    try {
      ensureMember(db, input);
    } catch (error) {
      if (error instanceof MemberConflictError) {
        throw new PostError(error.statusCode, error.code, error.message);
      }
      throw error;
    }
    const createdAt = now.toISOString();
    const photoUrl = input.photoUrl ?? null;
    // 直接发布即可见，先发布后治理。
    const result = db
      .prepare("INSERT INTO posts (student_id, title, body, tag, photo_url, status, created_at) VALUES (?, ?, ?, ?, ?, 'published', ?)")
      .run(input.studentId, input.title, input.body, input.tag, photoUrl, createdAt);
    return {
      id: Number(result.lastInsertRowid),
      title: input.title,
      body: input.body,
      tag: input.tag,
      photoUrl,
      authorName: input.name,
      commentCount: 0,
      createdAt,
      comments: [],
    };
  });
  return insert.immediate();
}

export function createComment(
  db: Database.Database,
  postId: number,
  input: CommentCreateInput,
  now = new Date(),
): PostComment {
  const insert = db.transaction((): PostComment => {
    const post = db.prepare("SELECT id FROM posts WHERE id = ? AND status = 'published'").get(postId) as
      | { id: number }
      | undefined;
    if (!post) {
      throw new PostError(404, "NOT_FOUND", "帖子不存在或已被删除");
    }
    try {
      ensureMember(db, input);
    } catch (error) {
      if (error instanceof MemberConflictError) {
        throw new PostError(error.statusCode, error.code, error.message);
      }
      throw error;
    }
    const createdAt = now.toISOString();
    const result = db
      .prepare("INSERT INTO comments (post_id, student_id, body, status, created_at) VALUES (?, ?, ?, 'published', ?)")
      .run(postId, input.studentId, input.body, createdAt);
    return {
      id: Number(result.lastInsertRowid),
      postId,
      body: input.body,
      authorName: input.name,
      createdAt,
    };
  });
  return insert.immediate();
}
