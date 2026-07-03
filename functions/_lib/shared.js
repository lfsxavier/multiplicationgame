const COOKIE_NAME = "picture_times_session";
const PHOTO_INDEX_KEY = "photos:index";
const SESSION_SECONDS = 60 * 60 * 24 * 30;

export { PHOTO_INDEX_KEY };

export function json(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

export function text(message, status = 400) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export async function requireAuth(context) {
  if (await isAuthed(context.request, context.env)) return null;
  return text("Unauthorized", 401);
}

export async function isAuthed(request, env) {
  const token = getCookie(request, COOKIE_NAME);
  if (!token) return false;
  return token === await sessionToken(env);
}

export async function sessionCookie(env, request) {
  const token = await sessionToken(env);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_SECONDS}${secure}`;
}

export async function verifyCode(code, env) {
  if (!env.FAMILY_CODE || !env.SESSION_SECRET) return false;
  return String(code || "") === env.FAMILY_CODE;
}

export function publicPhoto(photo) {
  return {
    ...photo,
    url: `/photos/${photo.file}`
  };
}

export async function readPhotos(env) {
  const photos = await env.PHOTO_META.get(PHOTO_INDEX_KEY, "json");
  return Array.isArray(photos) ? photos : [];
}

export async function writePhotos(env, photos) {
  await env.PHOTO_META.put(PHOTO_INDEX_KEY, JSON.stringify(photos));
}

export function cleanName(name) {
  const stem = String(name || "photo").replace(/\.[^.]+$/, "").slice(0, 48) || "photo";
  return stem.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "photo";
}

export function extensionFor(type) {
  if (type === "image/png") return ".png";
  if (type === "image/webp") return ".webp";
  if (type === "image/gif") return ".gif";
  return ".jpg";
}

export function photoFileFor(id, type) {
  return `${id}${extensionFor(type)}`;
}

function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  const cookies = cookieHeader.split(";").map((item) => item.trim());
  const prefix = `${name}=`;
  const cookie = cookies.find((item) => item.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : "";
}

async function sessionToken(env) {
  return sha256(`${env.FAMILY_CODE}:${env.SESSION_SECRET}`);
}

async function sha256(value) {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
