import { json, publicPhoto, readPhotos, requireAuth, writePhotos } from "../../_lib/shared.js";

export async function onRequestPost(context) {
  const unauthorized = await requireAuth(context);
  if (unauthorized) return unauthorized;

  const photos = await readPhotos(context.env);
  const updated = photos.map((photo) => ({
    ...photo,
    used: false,
    usedAt: null
  }));
  await writePhotos(context.env, updated);
  return json(updated.map(publicPhoto));
}
