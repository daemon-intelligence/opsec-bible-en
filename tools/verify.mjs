// Checks a freshly built site before it replaces the published one (called by tools/build.sh).
//
//   node tools/verify.mjs [site-folder]     default: _site
//
// Fails (exit code 1) when:
//  - main pages, the sitemap or the search index are missing;
//  - upstream lost more than 10% of its pages compared to the previous run (prev/, tools/changes.mjs):
//    usually a half-fetched submodule rather than a real change; ALLOW_SHRINK=1 publishes anyway;
//  - the two excluded articles are anything but the notice (tools/mirror-patch.mjs);
//  - two paths differ only by letter case (they would overwrite each other on Windows and macOS);
//  - the site is over 1 GB (the GitHub Pages limit).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.resolve(ROOT, process.argv[2] || '_site');
const EXCLUDED = ['opsec/genesis-market-fed', 'opsec/black-hat-hacking-sensitive-vm'];
const errors = [];

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const countMd = dir => (fs.existsSync(dir) ? walk(dir).filter(f => f.endsWith('.md')).length : 0);

if (!fs.existsSync(SITE)) { console.error(`verify: ${SITE} not found`); process.exit(1); }
const files = walk(SITE).map(f => path.relative(SITE, f).split(path.sep).join('/'));
const fileSet = new Set(files);

for (const f of ['index.html', 'opsec/index.html', 'productivity/index.html', 'hacking/index.html', 'sitemap.xml', 'search/search_index.json']) {
  if (!fileSet.has(f)) errors.push(`missing ${f}`);
}

const sitemap = fileSet.has('sitemap.xml') ? fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8') : '';
const pages = (sitemap.match(/<loc>/g) || []).length;
const prevMd = countMd(path.join(ROOT, 'prev'));
const nowMd = countMd(path.join(ROOT, 'src', 'docs')) - EXCLUDED.length; // prev/ has no excluded articles
if (prevMd && nowMd < prevMd * 0.9 && !process.env.ALLOW_SHRINK) {
  errors.push(`upstream has ${nowMd} Markdown pages, the previous run had ${prevMd} (−${prevMd - nowMd}); ` +
    'looks like an incomplete fetch. If the authors really removed them, rerun with ALLOW_SHRINK=1');
}

for (const slug of EXCLUDED) {
  const inDir = files.filter(f => f.startsWith(slug + '/'));
  const index = path.join(SITE, slug, 'index.html');
  if (!fs.existsSync(index) || !fs.readFileSync(index, 'utf8').includes('Not included in this mirror')) {
    errors.push(`${slug}/index.html is not the "not included" notice`);
  }
  for (const f of inDir) if (f !== `${slug}/index.html`) errors.push(`${f}: excluded article must have no other files`);
}

const byLower = new Map();
for (const f of files) {
  const k = f.toLowerCase();
  if (byLower.has(k)) errors.push(`${byLower.get(k)} and ${f} differ only by case`);
  else byLower.set(k, f);
}

const bytes = files.reduce((n, f) => n + fs.statSync(path.join(SITE, f)).size, 0);
const mb = Math.round(bytes / 1048576);
if (mb >= 1000) errors.push(`site is ${mb} MB, over the 1 GB GitHub Pages limit`);

console.log(`verify: ${pages} pages in the sitemap, ${files.length} files, ${mb} MB` +
  (prevMd ? `; Markdown pages ${prevMd} → ${nowMd}` : ''));
if (errors.length) {
  for (const e of errors) console.error(`verify: ERROR ${e}`);
  process.exit(1);
}
console.log('verify: OK');
