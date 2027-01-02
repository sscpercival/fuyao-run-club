import type { Theme } from "../../api/src/theme/presets.js";
import { postTagLabels, type PostDetail } from "./posts";

export const POST_SHARE_WIDTH = 1080;
export const POST_SHARE_HEIGHT = 1440;

/** 按字数折行；超出 maxLines 时在末行加省略号。 */
export function wrapText(text: string, maxChars: number, maxLines?: number): string[] {
  const compact = text.replace(/\s+/g, " ").trim();
  const lines: string[] = [];
  let rest = compact;
  while (rest.length > maxChars) {
    lines.push(rest.slice(0, maxChars));
    rest = rest.slice(maxChars);
  }
  if (rest) lines.push(rest);
  if (maxLines !== undefined && lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    const last = clipped[maxLines - 1] ?? "";
    clipped[maxLines - 1] = `${last.slice(0, Math.max(1, maxChars - 1))}…`;
    return clipped;
  }
  return lines;
}

export function wrapPostTitle(title: string, maxChars = 13, maxLines = 3): string[] {
  return wrapText(title, maxChars, maxLines);
}

/** 分享图正文摘要：压缩空白并在超出时加省略号。 */
export function postExcerpt(body: string, maxChars = 110): string {
  const compact = body.replace(/\s+/g, " ").trim();
  return compact.length > maxChars ? `${compact.slice(0, maxChars)}…` : compact;
}

/** 帖子分享链接，用于二维码与「复制链接」。 */
export function postPageUrl(postId: number): string {
  return `${window.location.origin}/posts/${postId}`;
}

export function postShareFileName(postId: number): string {
  return `扶摇跑友分享-${postId}.png`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("配图加载失败"));
    image.src = url;
  });
}

async function loadPostPhoto(photoUrl: string | null): Promise<HTMLImageElement | null> {
  if (!photoUrl) return null;
  try {
    return await loadImage(photoUrl);
  } catch {
    // 配图加载失败时降级为纯文字分享图，不影响整体生成。
    return null;
  }
}

/**
 * 合成 1080×1440 PNG 帖子分享图：配图（如有）+ 标题 + 标签 + 正文摘要 + 朱砂「扶摇」印章 + 帖子二维码。
 * 所有图片来自同源 /api/uploads，二维码本地生成，Canvas 不会因跨域被污染。
 */
export async function createPostShareBlob(post: PostDetail, theme: Theme): Promise<Blob> {
  const [{ default: QRCode }, photo] = await Promise.all([
    import("qrcode"),
    loadPostPhoto(post.photoUrl),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = POST_SHARE_WIDTH;
  canvas.height = POST_SHARE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持 Canvas");

  context.fillStyle = theme.paper;
  context.fillRect(0, 0, canvas.width, canvas.height);

  // 鎏金双线边框
  context.strokeStyle = theme.gold;
  context.lineWidth = 2;
  context.strokeRect(42, 42, 996, 1356);
  context.strokeRect(54, 54, 972, 1332);

  // 页眉：站点名 + 标签
  context.fillStyle = theme.ink;
  context.font = '30px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  context.textAlign = "left";
  context.fillText("扶摇跑团 · 跑友分享", 100, 132);
  context.fillStyle = theme.cinnabar;
  context.fillRect(100, 166, 64, 5);
  context.font = '32px "Noto Serif SC", "SimSun", serif';
  context.textAlign = "right";
  context.fillText(`# ${postTagLabels[post.tag]}`, 980, 132);
  context.textAlign = "left";

  // 配图区域（有图时按 cover 裁切绘制在 100, 215, 880 × 460 内）
  const photoRect = { x: 100, y: 215, width: 880, height: 460 };
  let contentTop = 320;
  if (photo) {
    const scale = Math.max(photoRect.width / photo.naturalWidth, photoRect.height / photo.naturalHeight);
    const drawWidth = photo.naturalWidth * scale;
    const drawHeight = photo.naturalHeight * scale;
    context.save();
    context.beginPath();
    context.rect(photoRect.x, photoRect.y, photoRect.width, photoRect.height);
    context.clip();
    context.drawImage(
      photo,
      photoRect.x + (photoRect.width - drawWidth) / 2,
      photoRect.y + (photoRect.height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    context.restore();
    context.strokeStyle = theme.gold;
    context.lineWidth = 2;
    context.strokeRect(photoRect.x, photoRect.y, photoRect.width, photoRect.height);
    contentTop = photoRect.y + photoRect.height + 92;
  }

  // 标题（最多 3 行）
  const titleFontSize = post.title.length <= 16 ? 62 : 52;
  const titleMaxChars = Math.floor(860 / titleFontSize);
  const titleLines = wrapPostTitle(post.title, titleMaxChars, 3);
  context.fillStyle = theme.ink;
  context.font = `${titleFontSize}px "Noto Serif SC", "SimSun", serif`;
  const titleLineHeight = Math.round(titleFontSize * 1.35);
  titleLines.forEach((line, index) => context.fillText(line, 100, contentTop + index * titleLineHeight));
  let cursorY = contentTop + (titleLines.length - 1) * titleLineHeight;

  // 作者
  cursorY += 58;
  context.fillStyle = theme.ink;
  context.font = '30px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  context.fillText(`作者：${post.authorName}`, 100, cursorY);

  // 正文摘要
  cursorY += 62;
  const excerptLines = wrapText(postExcerpt(post.body), 23, photo ? 2 : 4);
  context.font = '34px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  const excerptLineHeight = 50;
  excerptLines.forEach((line, index) => context.fillText(line, 100, cursorY + index * excerptLineHeight));

  // 朱砂「扶摇」印章
  const sealX = 612;
  const sealY = 1180;
  context.fillStyle = theme.cinnabar;
  context.fillRect(sealX, sealY, 124, 140);
  context.strokeStyle = theme.paper;
  context.lineWidth = 3;
  context.strokeRect(sealX + 9, sealY + 9, 106, 122);
  context.fillStyle = theme.paper;
  context.font = '46px "Noto Serif SC", "SimSun", serif';
  context.textAlign = "center";
  context.fillText("扶", sealX + 62, sealY + 58);
  context.fillText("摇", sealX + 62, sealY + 116);
  context.textAlign = "left";

  // 口号
  context.fillStyle = theme.ink;
  context.font = '38px "Noto Serif SC", "SimSun", serif';
  context.fillText("大鹏一日同风起", 100, 1232);
  context.fillText("扶摇直上九万里", 100, 1286);

  // 帖子二维码
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, postPageUrl(post.id), {
    width: 190,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: theme.ink, light: theme.paper },
  });
  context.fillStyle = theme.paper;
  context.fillRect(786, 1160, 210, 210);
  context.drawImage(qrCanvas, 796, 1170);
  context.strokeStyle = theme.gold;
  context.lineWidth = 1;
  context.strokeRect(786, 1160, 210, 210);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("分享图生成失败"))), "image/png");
  });
}
