// Detects what changed in the authors' articles between two mirror runs.
//
//   node tools/changes.mjs --snapshot   # before fetching: keep a copy of the current sources' Markdown in prev/
//   node tools/changes.mjs              # after fetching: compare prev/ with src/, write changes.md and changes.diff
//
// changes.md is the body of the "Upstream changes" issue (list of added / changed / removed pages with
// links to the mirror); changes.diff is the full unified diff, attached to the release. The two excluded
// articles are only mentioned by path, their content is never copied into either file.
// In GitHub Actions the number of changed pages is written to $GITHUB_OUTPUT as `changed`.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DOCS = path.join(ROOT, 'src', 'docs');
const PREV = path.join(ROOT, 'prev');
const REPO = process.env.GITHUB_REPOSITORY || 'daemon-intelligence/opsec-bible-en';
const [OWNER, NAME] = REPO.split('/');
const SITE_URL = process.env.SITE_URL || `https://${OWNER}.github.io/${NAME}/`;
const EXCLUDED = ['opsec/genesis-market-fed/', 'opsec/black-hat-hacking-sensitive-vm/'];
const isExcluded = rel => EXCLUDED.some(e => rel.startsWith(e));

function listMd(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  (function walk(d) {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) { if (ent.name !== '.git') walk(p); } else if (ent.name.endsWith('.md')) out.push(path.relative(dir, p).split(path.sep).join('/'));
    }
  })(dir);
  return out.sort();
}
const read = (dir, rel) => fs.readFileSync(path.join(dir, ...rel.split('/')), 'utf8').replace(/\r\n/g, '\n');
// docs/opsec/x/index.md -> opsec/x/index.html ; docs/hacking/Easy/1.md -> hacking/Easy/1.html
const pageOf = rel => rel.replace(/\.md$/, '.html');

if (process.argv.includes('--snapshot')) {
  fs.rmSync(PREV, { recursive: true, force: true });
  const files = listMd(SRC_DOCS);
  for (const rel of files) {
    if (isExcluded(rel)) continue;
    const dst = path.join(PREV, ...rel.split('/'));
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, read(SRC_DOCS, rel));
  }
  console.log(files.length ? `snapshot: ${files.length} Markdown files kept in prev/` : 'snapshot: no previous sources (first run)');
  process.exit(0);
}

const out = path.join(ROOT, 'changes.md');
const diffFile = path.join(ROOT, 'changes.diff');
fs.rmSync(out, { force: true });
fs.rmSync(diffFile, { force: true });
const setOutput = n => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${n}\n`); };

if (!fs.existsSync(PREV)) { console.log('changes: no previous snapshot (first run) — nothing to compare'); setOutput(0); process.exit(0); }

const before = new Set(listMd(PREV));
const nowSet = new Set(listMd(SRC_DOCS));
const added = [], changed = [], removed = [];
for (const rel of listMd(SRC_DOCS)) {
  if (isExcluded(rel)) continue;
  if (!before.has(rel)) added.push(rel);
  else if (read(PREV, rel) !== read(SRC_DOCS, rel)) changed.push(rel);
}
for (const rel of before) if (!nowSet.has(rel)) removed.push(rel);

let diff = '';
for (const rel of changed) {
  try { execFileSync('git', ['diff', '--no-index', '--no-color', path.join(PREV, rel), path.join(SRC_DOCS, rel)], { encoding: 'utf8' }); }
  catch (e) {
    // git diff exits with 1 when the files differ; its output is the diff
    const body = String(e.stdout || '').split('\n')
      .filter(l => !l.startsWith('diff --git') && !l.startsWith('index '))
      .map(l => (l.startsWith('--- ') ? `--- before/docs/${rel}` : l.startsWith('+++ ') ? `+++ after/docs/${rel}` : l));
    diff += body.join('\n').trimEnd() + '\n';
  }
}

const total = added.length + changed.length + removed.length;
setOutput(total);
if (!total) { console.log('changes: no article changes'); process.exit(0); }

const link = rel => `[\`${pageOf(rel)}\`](${SITE_URL}${pageOf(rel)})`;
const today = new Date().toISOString().slice(0, 10);
const md = [
  `The authors changed ${total} page(s) of The OPSEC Bible (sources fetched ${today}).`, '',
  ...(changed.length ? ['### Changed', '', ...changed.map(r => `- ${link(r)}`), ''] : []),
  ...(added.length ? ['### New', '', ...added.map(r => `- ${link(r)}`), ''] : []),
  ...(removed.length ? ['### Removed', '', ...removed.map(r => `- \`${pageOf(r)}\``), ''] : []),
  'The full diff of the Markdown sources is attached to the latest release as `changes.diff`.', '',
  '### Updating the Russian translation', '',
  'In the `opsec-bible-ru` repository (once this run has published the new release):', '',
  '```bash', 'node tools/sync-en.mjs --release', '```', '',
  'It updates the English source pages, re-extracts the changed articles and writes `work/en-changes.md`',
  'with paragraph-level differences and the translation files to update.', '',
];
fs.writeFileSync(out, md.join('\n'));
fs.writeFileSync(diffFile, diff);
console.log(`changes: ${changed.length} changed, ${added.length} new, ${removed.length} removed → changes.md, changes.diff`);
