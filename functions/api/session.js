import { isAuthed, json, sessionCookie, text, verifyCode } from "../_lib/shared.js";

export async function onRequestGet(context) {
  if (!(await isAuthed(context.request, context.env))) {
    return text("Unauthorized", 401);
  }
  return json({ ok: true });
}

export async function onRequestPost(context) {
  let payload = {};
  try {
    payload = await context.request.json();
  } catch (error) {
    return text("Expected JSON body.", 400);
  }

  if (!(await verifyCode(payload.code, context.env))) {
    return text("Unauthorized", 401);
  }

  return json(
    { ok: true },
    200,
    { "Set-Cookie": await sessionCookie(context.env, context.request) }
  );
}
