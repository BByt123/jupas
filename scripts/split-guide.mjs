import { createHash } from 'node:crypto';
import { mkdir, open, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const resources = fileURLToPath(new URL('../resources/', import.meta.url));
const guidePath = join(resources, '《中六升學指南2026》.pdf');
const partsDirectory = join(resources, 'guide-parts');
const maxPartSize = 95_000_000;
const guide = await open(guidePath);
const digest = createHash('sha256');
const parts = [];
let size;

try {
  ({ size } = await guide.stat());
  if (size === 0) throw new Error('The guide PDF is empty.');

  await mkdir(partsDirectory, { recursive: true });

  for (let offset = 0; offset < size;) {
    const part = Buffer.alloc(Math.min(maxPartSize, size - offset));
    let filled = 0;

    while (filled < part.length) {
      const { bytesRead } = await guide.read(part, filled, part.length - filled, offset + filled);
      if (bytesRead === 0) throw new Error('The guide PDF changed while it was being split.');
      filled += bytesRead;
    }

    const name = `guide-${String(parts.length + 1).padStart(2, '0')}.part`;
    await writeFile(join(partsDirectory, name), part);
    digest.update(part);
    parts.push(name);
    offset += filled;
  }
} finally {
  await guide.close();
}

const sha256 = digest.digest('hex');
await writeFile(join(partsDirectory, 'manifest.json'), `${JSON.stringify({ size, sha256, parts }, null, 2)}\n`);

for (const name of await readdir(partsDirectory)) {
  if (/^guide-\d+\.part$/.test(name) && !parts.includes(name)) {
    await rm(join(partsDirectory, name));
  }
}

console.log(`Split ${size} bytes into ${parts.length} parts (SHA-256 ${sha256}).`);
