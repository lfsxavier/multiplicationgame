import {
  cleanName,
  json,
  photoFileFor,
  publicPhoto,
  readPhotos,
  requireAuth,
  text,
  writePhotos
} from "../../_lib/shared.js";

export async function onRequestGet(context) {
  const unauthorized = await requireAuth(context);
  if (unauthorized) return unauthorized;

  const photos = await readPhotos(context.env);
  return json(photos.map(publicPhoto));
}

export async function onRequestPost(context) {
  const unauthorized = await requireAuth(context);
  if (unauthorized) return unauthorized;

  const form = await context.request.formData();
  const files = form.getAll("photos").filter((file) => {
    return file && typeof file === "object" && String(file.type || "").startsWith("image/");
  });

  if (files.length === 0) return text("No image files uploaded.", 400);

  const photos = await readPhotos(context.env);
  const added = [];

  for (const file of files) {
    const id = crypto.randomUUID().replace(/-/g, "");
    const type = file.type || "image/jpeg";
    const storedFile = photoFileFor(id, type);
    await context.env.PHOTOS.put(storedFile, await file.arrayBuffer(), {
      httpMetadata: { contentType: type }
    });

    const photo = {
      id,
      name: cleanName(file.name),
      file: storedFile,
      type,
      used: false,
      usedAt: null,
      createdAt: Date.now()
    };
    photos.push(photo);
    added.push(publicPhoto(photo));
  }

  await writePhotos(context.env, photos);
  return json(added, 201);
}

export async function onRequestDelete(context) {
  const unauthorized = await requireAuth(context);
  if (unauthorized) return unauthorized;

  const photos = await readPhotos(context.env);
  await Promise.all(photos.map((photo) => context.env.PHOTOS.delete(photo.file)));
  await writePhotos(context.env, []);
  return json([]);
}
