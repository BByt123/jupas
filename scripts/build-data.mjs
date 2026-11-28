import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceDirectory = resolve(root, 'all subject can be choose');
const applicationFile = resolve(root, 'jupas subject in md', '聯招申請與計分.md');
const output = resolve(root, 'catalogue-data.js');

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => htmlEntities[character]);

function sourceUrl(file) {
  return relative(root, file).split(sep).map(encodeURIComponent).join('/');
}

function resolveLink(href, sourceFile) {
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith('#')) return href;
  if (/^(?:[a-z][a-z\d+.-]*:|[/\\])/i.test(href)) return null;

  const [path, fragment] = href.split('#', 2);
  const target = resolve(dirname(sourceFile), decodeURIComponent(path));
  const relativePath = relative(root, target);
  if (isAbsolute(relativePath) || relativePath === '..' || relativePath.startsWith(`..${sep}`)) return null;
  return sourceUrl(target) + (fragment ? `#${fragment}` : '');
}

// The source documents use headings, paragraphs, lists, tables and a small set of inline markers.
// Only those markers become markup. All other input, including raw HTML, is escaped as text.
function inline(text, sourceFile) {
  const tokens = /\\([\\`*#[\]()|+\-])|(<br\s*\/?>)|`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)/gi;
  let result = '';
  let offset = 0;

  for (const match of text.matchAll(tokens)) {
    const [token, escaped, lineBreak, code, strong, label, href] = match;
    result += escapeHtml(text.slice(offset, match.index));
    if (escaped) result += escapeHtml(escaped);
    else if (lineBreak) result += '<br>';
    else if (code) result += `<code>${escapeHtml(code)}</code>`;
    else if (strong) result += `<strong>${inline(strong, sourceFile)}</strong>`;
    else {
      const url = resolveLink(href, sourceFile);
      result += url ? `<a href="${escapeHtml(url)}">${inline(label, sourceFile)}</a>` : inline(label, sourceFile);
    }
    offset = match.index + token.length;
  }

  return result + escapeHtml(text.slice(offset));
}

const tableCells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim());
const isTableDivider = (line) => Boolean(line?.startsWith('|') && tableCells(line).every((cell) => /^:?-{3,}:?$/.test(cell)));
const listItem = /^-\s+(.+)$/;
const headingLine = /^(#{1,6})\s+(.+)$/;

function renderBlocks(lines, sourceFile, headingOffset = 0) {
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const heading = line.match(headingLine);
    if (!line.trim()) {
      index++;
    } else if (heading) {
      const level = Math.min(6, heading[1].length + headingOffset);
      blocks.push(`<h${level}>${inline(heading[2], sourceFile)}</h${level}>`);
      index++;
    } else if (line.startsWith('|') && isTableDivider(lines[index + 1])) {
      const headers = tableCells(line).map((cell) => `<th scope="col">${inline(cell, sourceFile)}</th>`);
      const rows = [];
      index += 2;
      while (lines[index]?.startsWith('|')) {
        const cells = tableCells(lines[index++]).map((cell) => `<td>${inline(cell, sourceFile)}</td>`);
        rows.push(`<tr>${cells.join('')}</tr>`);
      }
      blocks.push(`<div class="table-scroll"><table><thead><tr>${headers.join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`);
    } else if (listItem.test(line)) {
      const items = [];
      while (listItem.test(lines[index] ?? '')) {
        items.push(`<li>${inline(lines[index++].match(listItem)[1], sourceFile)}</li>`);
      }
      blocks.push(`<ul>${items.join('')}</ul>`);
    } else {
      const paragraph = [line];
      index++;
      while (lines[index]?.trim() && !headingLine.test(lines[index]) && !listItem.test(lines[index]) && !lines[index].startsWith('|')) {
        paragraph.push(lines[index++]);
      }
      blocks.push(`<p>${inline(paragraph.join(' '), sourceFile)}</p>`);
    }
  }

  return blocks.join('\n');
}

const markdownLines = (text) => text.replace(/^\uFEFF/, '').split(/\r?\n/);
const plainText = (text) => text.replace(/\*\*|`/g, '').replace(/<br\s*\/?>/gi, '\n').trim();

function numberIn(text, pattern) {
  const match = text.match(pattern);
  return match ? Number(match[1].replaceAll(',', '')) : null;
}

async function readCourse(cells, sourceFile) {
  const [identifier, title, places, score, requirements, interview, references] = cells;
  const link = identifier.match(/^\[(JS[A-Z0-9]+)\]\(([^)]+)\)(?:\s*(★))?$/);
  const titleLines = title.split(/<br\s*\/?>/i);
  const [institution, ...topic] = (titleLines[1] ?? '').split('・');
  if (!link || !institution || !topic.length) throw new Error(`Could not read course row: ${cells.join(' | ')}`);

  const [, code, detailPath, featured] = link;
  const detailUrl = resolveLink(detailPath, sourceFile);
  if (!detailUrl?.endsWith('.md')) throw new Error(`Invalid source path for ${code}`);
  const detailFile = resolve(root, decodeURIComponent(detailUrl));
  const [detailHeading, ...detailLines] = markdownLines(await readFile(detailFile, 'utf8'));
  if (!detailHeading.startsWith(`# ${code} `)) throw new Error(`Unexpected heading in ${detailUrl}`);

  return {
    code,
    title: plainText(titleLines[0]),
    institution,
    topics: topic.join('・'),
    featured: Boolean(featured),
    seats: numberIn(places, /^([\d,]+)/),
    admissions: plainText(places),
    lq: numberIn(score, /\bLQ\s+(\d+(?:\.\d+)?)/),
    average: numberIn(score, /平均\s+(\d+(?:\.\d+)?)/),
    score: plainText(score),
    requirementsHtml: inline(requirements, sourceFile),
    interviewHtml: inline(interview, sourceFile),
    sourcesHtml: inline(references, sourceFile),
    detailTitle: detailHeading.slice(2),
    detailsHtml: renderBlocks(detailLines, detailFile, 2),
    sourceUrl: detailUrl,
  };
}

async function readCatalogue(file) {
  const lines = markdownLines(await readFile(file, 'utf8'));
  const title = lines[0].match(/^#\s+(.+)$/)?.[1];
  const tableIndex = lines.findIndex((line, index) => line.startsWith('|') && isTableDivider(lines[index + 1]));
  const sectionIndex = lines.slice(0, tableIndex).findLastIndex((line) => line.startsWith('## '));
  if (!title || tableIndex < 0 || sectionIndex < 0) throw new Error(`Missing comparison table in ${sourceUrl(file)}`);

  const columns = tableCells(lines[tableIndex]);
  if (columns.length !== 7) throw new Error(`Expected seven comparison columns in ${sourceUrl(file)}`);

  let tableEnd = tableIndex + 2;
  while (lines[tableEnd]?.startsWith('|')) tableEnd++;
  const rows = lines.slice(tableIndex + 2, tableEnd).map(tableCells);
  if (!rows.length || rows.some((row) => row.length !== columns.length)) throw new Error(`Invalid comparison rows in ${sourceUrl(file)}`);
  const courses = await Promise.all(rows.map((row) => readCourse(row, file)));

  return {
    title,
    sourceUrl: sourceUrl(file),
    introHtml: renderBlocks(lines.slice(1, sectionIndex), file),
    comparisonTitle: lines[sectionIndex].slice(3),
    comparisonIntroHtml: renderBlocks(lines.slice(sectionIndex + 1, tableIndex), file),
    columns,
    notesHtml: renderBlocks(lines.slice(tableEnd), file),
    courses,
  };
}

async function readDownload(file, manifestFile) {
  let size;
  try {
    size = (await stat(file)).size;
  } catch (error) {
    if (error.code !== 'ENOENT' || !manifestFile) throw error;
    ({ size } = JSON.parse(await readFile(manifestFile, 'utf8')));
  }
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error(`Invalid download size for ${sourceUrl(file)}`);
  return { title: basename(file, '.pdf'), name: basename(file), url: sourceUrl(file), size };
}

const markdownFiles = (await readdir(sourceDirectory)).filter((file) => extname(file).toLowerCase() === '.md').sort();
if (!markdownFiles.length) throw new Error(`No Markdown sources found in ${sourceDirectory}`);

const [catalogues, downloads, applicationMarkdown] = await Promise.all([
  Promise.all(markdownFiles.map((file) => readCatalogue(resolve(sourceDirectory, file)))),
  Promise.all([
    readDownload(resolve(sourceDirectory, 'JUPAS 2027 ICT及生物相關課程.pdf')),
    readDownload(resolve(root, 'resources', '《中六升學指南2026》.pdf'), resolve(root, 'resources', 'guide-parts', 'manifest.json')),
  ]),
  readFile(applicationFile, 'utf8'),
]);
const courses = catalogues.flatMap((catalogue) => catalogue.courses);
const documents = catalogues.map(({ courses: sectionCourses, ...catalogue }) => ({
  ...catalogue,
  codes: sectionCourses.map((course) => course.code),
}));
const generated = {
  courses,
  documents,
  downloads,
  references: { applicationHtml: renderBlocks(markdownLines(applicationMarkdown), applicationFile, 2) },
};
await writeFile(output, `// Generated by scripts/build-data.mjs.\nwindow.catalogueData = ${JSON.stringify(generated, null, 2)};\n`, 'utf8');
console.log(`Generated ${sourceUrl(output)} from ${markdownFiles.length} Markdown source(s) with ${courses.length} courses.`);
