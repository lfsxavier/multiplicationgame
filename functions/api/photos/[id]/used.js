import { json, publicPhoto, readPhotos, requireAuth, text, writePhotos } from "../../../_lib/shared.js";

export async function onRequestPost(context) {
  const unauthorized = await requireAuth(context);
  if (unauthorized) return unauthorized;

  let payload = {};
  try {
    payload = await context.request.json();
  } catch (error) {
    return text("Expected JSON body.", 400);
  }

  const photos = await readPhotos(context.env);
  const photo = photos.find((item) => item.id === context.params.id);
  if (!photo) return text("Photo not found.", 404);

  photo.used = Boolean(payload.used);
  photo.usedAt = photo.used ? Date.now() : null;
  await writePhotos(context.env, photos);
  return json(publicPhoto(photo));
}
