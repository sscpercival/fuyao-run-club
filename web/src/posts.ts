export type PostTag = "gear" | "training" | "race" | "newbie";
export type PostSort = "latest" | "hot";

export const postTags: { value: PostTag; label: string }[] = [
  { value: "gear", label: "装备" },
  { value: "training", label: "训练" },
  { value: "race", label: "赛事" },
  { value: "newbie", label: "新手问答" },
];

export const postSorts: { value: PostSort; label: string }[] = [
  { value: "latest", label: "最新" },
  { value: "hot", label: "热门" },
];

export const postTagLabels: Record<PostTag, string> = {
  gear: "装备",
  training: "训练",
  race: "赛事",
  newbie: "新手问答",
};

export const postTagClasses: Record<PostTag, string> = {
  gear: "border-mountain/45 bg-mountain/10 text-ink",
  training: "border-gold/50 bg-gold/10 text-ink",
  race: "border-cinnabar/40 bg-cinnabar/10 text-cinnabar",
  newbie: "border-ink/25 bg-ink/5 text-ink",
};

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

export interface PostDetail {
  id: number;
  title: string;
  body: string;
  tag: PostTag;
  photoUrl: string | null;
  authorName: string;
  commentCount: number;
  createdAt: string;
  comments: PostComment[];
}

export interface PostListData {
  items: PostSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PostCreateInput {
  studentId: string;
  name: string;
  title: string;
  body: string;
  tag: PostTag;
  photoUrl?: string | null;
}

export interface CommentCreateInput {
  studentId: string;
  name: string;
  body: string;
}

const postTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatPostTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return postTimeFormatter.format(date);
}

async function requestPostsJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
    throw new Error("网络异常，请检查连接后重试");
  }
  const body = (await response.json().catch(() => null)) as
    | { ok?: boolean; data?: T; error?: { message?: string } }
    | null;
  if (!response.ok || !body?.ok || body.data === undefined) {
    throw new Error(body?.error?.message || "请求未能完成，请稍后再试");
  }
  return body.data;
}

export function fetchPosts(
  tag: PostTag | "all",
  sort: PostSort = "latest",
  page = 1,
  pageSize = 20,
  signal?: AbortSignal,
): Promise<PostListData> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), sort });
  if (tag !== "all") params.set("tag", tag);
  return requestPostsJson<PostListData>(`/api/posts?${params.toString()}`, { signal });
}

export function fetchPost(id: number, signal?: AbortSignal): Promise<PostDetail> {
  return requestPostsJson<PostDetail>(`/api/posts/${id}`, { signal });
}

export function createPost(input: PostCreateInput): Promise<PostDetail> {
  return requestPostsJson<PostDetail>("/api/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function createComment(postId: number, input: CommentCreateInput): Promise<PostComment> {
  return requestPostsJson<PostComment>(`/api/posts/${postId}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
