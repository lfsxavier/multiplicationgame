# Picture Times on Cloudflare

This is the deployable version of the multiplication photo reveal game.

Photos are not committed to GitHub. The site code goes to GitHub and Cloudflare Pages; uploaded photos go to a private Cloudflare R2 bucket; photo metadata and used/not-used state go to Cloudflare KV.

## Files

- `public/` - static web app.
- `functions/` - Cloudflare Pages Functions API.
- `functions/_lib/shared.js` - shared auth/storage helpers.

## Cloudflare resources

Create these before or after connecting the GitHub repo:

1. R2 bucket: `picture-times-photos`
2. KV namespace: `picture-times-meta`
3. Pages project bindings:
   - R2 bucket binding named `PHOTOS`
   - KV namespace binding named `PHOTO_META`
4. Pages project environment variables:
   - `FAMILY_CODE`: the passcode you want to type in the app
   - `SESSION_SECRET`: a long random string, different from the family code

## GitHub deploy steps

1. Create a new GitHub repo. Keep it private unless you intentionally want the code public.
2. Push this folder as the repo contents.
3. In Cloudflare, create a Pages project and connect the GitHub repo.
4. Use these Pages build settings:
   - Framework preset: `None`
   - Build command: leave empty
   - Build output directory: `public`
5. After the first deployment, go to the Pages project settings and add the R2, KV, and environment variable bindings above.
6. Redeploy the Pages project so the bindings take effect.
7. Open the Pages URL, enter the family code, add photos, and test a round.

## Safety notes

- Do not commit `outputs/multiplication-reveal/data/` from the local Mac version.
- Do not put personal child/friend photos in GitHub.
- Use the app upload button after deployment; those photos will be stored in R2 instead.
- Anyone with the family code can upload, clear, and use photos, so keep the code private.

## Optional CLI notes

You can deploy through Cloudflare's dashboard only. If you prefer Wrangler later, this project still has the standard Pages shape: static assets in `public/` and Functions in `functions/`.
