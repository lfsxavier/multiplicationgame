import { requireAuth, text } from "../_lib/shared.js";

export async function onRequestGet(context) {
  const unauthorized = await requireAuth(context);
  if (unauthorized) return unauthorized;

  const file = context.params.file;
  if (!/^[a-f0-9]+\.(jpg|jpeg|png|webp|gif)$/i.test(file)) {
    return text("Not found.", 404);
  }

  const object = await context.env.PHOTOS.get(file);
  if (!object) return text("Not found.", 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Cache-Control", "private, max-age=300");
  return new Response(object.body, { headers });
}
