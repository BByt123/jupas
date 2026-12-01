import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { cp, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const output = resolve(root, '.pages');
const partsDirectory = join(root, 'resources', 'guide-parts');
const manifest = JSON.parse(await readFile(join(partsDirectory, 'manifest.json'), 'utf8'));
const guidePath = join(output, 'resources', '《中六升學指南2026》.pdf');
const temporaryGuidePath = `${guidePath}.partial`;

if (dirname(output) !== root) throw new Error('The Pages output must be inside the project.');
if (!Array.isArray(manifest.parts) || !manifest.parts.length || manifest.parts.some(name => !/^guide-\d+\.part$/.test(name))) {
  throw new Error('The guide manifest contains invalid part names.');
}
if (!Number.isSafeInteger(manifest.size) || manifest.size <= 0 || !/^[0-9a-f]{64}$/.test(manifest.sha256)) {
  throw new Error('The guide manifest contains an invalid size or SHA-256 checksum.');
}

await import('./build-data.mjs');

const sitePaths = [
  'index.html',
  'styles.css',
  'app.js',
  'ranking.html',
  'ranking.css',
  'ranking.js',
  'catalogue-data.js',
  'assets',
  'all/JUPAS Selected Programmes.html',
  'all subject can be choose',
  'jupas subject in md',
];

await rm(output, { recursive: true, force: true });
await mkdir(dirname(guidePath), { recursive: true });

for (const path of sitePaths) {
  await cp(join(root, path), join(output, path), { recursive: true });
}

const digest = createHash('sha256');
let size = 0;

async function* readParts() {
  for (const name of manifest.parts) {
    for await (const chunk of createReadStream(join(partsDirectory, name))) {
      digest.update(chunk);
      size += chunk.length;
      yield chunk;
    }
  }
}

try {
  await pipeline(readParts(), createWriteStream(temporaryGuidePath));
  if (size !== manifest.size || digest.digest('hex') !== manifest.sha256) {
    throw new Error('The rebuilt guide PDF does not match the expected size and SHA-256 checksum.');
  }
  await rename(temporaryGuidePath, guidePath);
} finally {
  await rm(temporaryGuidePath, { force: true });
}

console.log(`Built ${output} with the verified ${size}-byte guide PDF.`);
