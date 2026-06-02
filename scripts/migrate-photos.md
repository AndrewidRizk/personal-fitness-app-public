# Progress Photo Migration Guide

Progress photos live in **IndexedDB** in your browser — they never left your device.
To migrate them to Supabase Storage, run the following steps in your browser console
**while logged into the new app** (so Supabase has your session).

## Steps

1. Open the new app in Chrome/Edge.
2. Log in with your Google account.
3. Open DevTools → Console.
4. Paste and run the snippet below.

## Browser console snippet

```js
// Migrate progress photos from IndexedDB → Supabase Storage
async function migratePhotos() {
  const photos = await FitnessDB.getLocalProgressPhotos()
  console.log(`Found ${photos.length} photos in IndexedDB`)
  for (const photo of photos) {
    try {
      await FitnessDB.addProgressPhoto(photo)
      console.log('✓ Migrated:', photo.id, photo.date)
    } catch (err) {
      console.warn('✗ Failed:', photo.id, err.message)
    }
  }
  console.log('Photo migration complete.')
}
migratePhotos()
```

## What it does

- Reads every photo from IndexedDB (`fittrack` database, `progress_photos` store).
- Uploads each photo blob to Supabase Storage under `progress-photos/<your-user-id>/`.
- Inserts a row into the `progress_photos` table in Supabase.
- Safe to re-run — uses `upsert` so existing photos are not duplicated.

## After migration

Once you confirm all photos appear in the app's Progress tab,
you can clear IndexedDB if you wish (optional — it's local only):

```js
indexedDB.deleteDatabase('fittrack')
```
