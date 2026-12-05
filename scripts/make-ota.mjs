import crypto from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { deriveKeys } from './ota-keys.mjs';

// بستهٔ ساخته‌شده در dist-ota را با کلید خصوصی امضا می‌کند و فایل ota-نسخه.json را می‌سازد.
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const js = await readFile('dist-ota/ota.js', 'utf8');
const css = await readFile('dist-ota/ota.css', 'utf8').catch(() => '');

let notes = process.env.OTA_NOTES ?? '';
if (!notes) {
  const changelog = await readFile('CHANGELOG.md', 'utf8').catch(() => '');
  const section = changelog.split(/^## /m)[1] ?? '';
  notes = section.split('\n').slice(1).join('\n').trim().slice(0, 600);
}

const payload = JSON.stringify({ version: pkg.version, minNative: process.env.OTA_MIN_NATIVE ?? '1.6.0', notes, js, css });
const { privateKey } = deriveKeys(process.env.OTA_SECRET ?? '');
const signature = crypto.sign('sha256', Buffer.from(payload, 'utf8'), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64');

const file = `dist-ota/ota-${pkg.version}.json`;
await writeFile(file, JSON.stringify({ payload, signature }));
process.stdout.write(`${file} (${Math.round(payload.length / 1024)} KB)\n`);
