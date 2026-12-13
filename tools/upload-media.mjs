#!/usr/bin/env node
/* upload-media.mjs — put an image in the site's Cloudinary library folder and add it
   to media.json, which /media.html reads. One command, no hand-editing, no API secret:
   it uses the same unsigned upload preset the site's admin already uses.

   Usage:
     node tools/upload-media.mjs <file> [--id social-page-390] [--note "تابعنا 390"]

   Re-running with the same --id replaces that entry (Cloudinary overwrites the asset).
   Run it from the repository root, then commit media.json. */
import { readFile, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';

const CLOUD = 'equ8tj7v';
const PRESET = 'anwar-lebanon';
const FOLDER = 'anwar-lebanon/library';
const MEDIA_JSON = resolve('media.json');

const argv = process.argv.slice(2);
if (!argv.length || argv[0] === '--help' || argv[0] === '-h') {
  console.error('usage: node tools/upload-media.mjs <file> [--id public-id] [--note "text"]');
  process.exit(1);
}
let file = null, id = null, note = '';
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--id') id = argv[++i];
  else if (a === '--note') note = argv[++i] || '';
  else if (!file) file = a;
}
if (!file) { console.error('missing file'); process.exit(1); }

const bytes = await readFile(resolve(file));
const ext = extname(file).toLowerCase().replace('.', '') || 'jpg';
const publicId = id || basename(file, extname(file)).replace(/[^a-zA-Z0-9-_]+/g, '-').toLowerCase();

const form = new FormData();
form.append('upload_preset', PRESET);
form.append('folder', FOLDER);
form.append('public_id', publicId);
form.append('file', new Blob([bytes]), basename(file));

const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: form });
const out = await res.json();
if (!res.ok) {
  console.error('upload failed:', out && (out.error && out.error.message || JSON.stringify(out)));
  process.exit(1);
}

const entry = {
  publicId: out.public_id,
  name: out.display_name || publicId,
  url: out.secure_url,
  width: out.width,
  height: out.height,
  bytes: out.bytes,
  format: out.format,
  createdAt: out.created_at || new Date().toISOString(),
  note
};

let doc = { folder: FOLDER, images: [] };
try { doc = JSON.parse(await readFile(MEDIA_JSON, 'utf8')); } catch (e) {}
doc.folder = FOLDER;
doc.images = (doc.images || []).filter(x => x.publicId !== entry.publicId);
doc.images.unshift(entry);
doc.images.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
doc.updatedAt = new Date().toISOString();
await writeFile(MEDIA_JSON, JSON.stringify(doc, null, 2) + '\n');

console.log(entry.url);
console.log(`added ${entry.publicId} (${entry.width}x${entry.height}, ${Math.round(entry.bytes / 1024)} KB) to ${FOLDER}; media.json now has ${doc.images.length} image(s)`);
