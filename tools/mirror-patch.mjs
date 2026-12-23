// Applies this mirror's changes to the upstream sources in src/ (run after tools/fetch-upstream.sh,
// which resets src/ to pristine upstream every time, so this script always starts from scratch).
//
//   node tools/mirror-patch.mjs
//
// 1. Two articles are not reproduced: their text and images are replaced by a short notice
//    (same path, so menus and links keep working). This step is strict: if the articles can't be
//    found where expected, or their headings show up anywhere else, the script fails and nothing
//    is built or published.
// 2. site_url points to this mirror's GitHub Pages address.
// 3. A one-line "unofficial mirror" announcement is shown on every page.
// 4. Links that start at the domain root (/tags/…, /assets/the-offline-opsec-bible.zip) break when
//    the site lives in a sub-folder (as on GitHub Pages): they are made relative, and the offline
//    page points to this mirror's own archive. These cosmetic steps only warn if upstream changed.
// 5. Redirects whose address differs from an existing page only by letter case (simplex-duress-mechanism
//    → simpleX-duress-mechanism) are dropped: on Windows and macOS both are the same folder and the
//    redirect would overwrite the article. Without them the site builds identically on every system.
// 6. Links and images in articles whose name differs from the real file only by letter case
//    (./V2Ray_domain_Fronted_traffic.png for v2ray_domain_Fronted_traffic.png) are corrected: on a
//    Linux web server such a link is broken.
// 7. Tab indentation in mkdocs.yml (YAML forbids it, MkDocs then refuses to build) is replaced by
//    the indentation of the previous line.
// 8. Tags with a colon in an article's front matter ("- Productivity: Self-education") are quoted:
//    unquoted, YAML reads such a tag as a key/value pair and MkDocs refuses the whole build.
//
// Settings come from the environment (GitHub Actions sets them), with defaults for local runs:
//   GITHUB_REPOSITORY, SITE_URL, ZIP_URL, RELEASES_URL.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DOCS = path.join(SRC, 'docs');
const REPO = process.env.GITHUB_REPOSITORY || 'daemon-intelligence/opsec-bible-en';
const [OWNER, NAME] = REPO.split('/');
const SITE_URL = process.env.SITE_URL || `https://${OWNER}.github.io/${NAME}/`;
const ZIP_URL = process.env.ZIP_URL || `https://github.com/${REPO}/releases/latest/download/site-en.zip`;
const RELEASES_URL = process.env.RELEASES_URL || `https://github.com/${REPO}/releases/latest`;
const ONION = 'http://opbible7nans45sg33cbyeiwqmlp5fu7lklu6jd6f3mivrjeqadco5yd.onion/';

const EXCLUDED = [
  {
    slug: 'genesis-market-fed',
    heading: /^#\s+Hacker who used Genesis Market and wanted to join ISIS/m,
    reason: 'It contains a concrete, actionable plan for covertly travelling to join a terrorist ' +
      'organisation while avoiding leaving evidence.',
  },
  {
    slug: 'black-hat-hacking-sensitive-vm',
    heading: /^#\s+Black Hat Hacking Sensitive VMs Tutorial/m,
    reason: 'It is a step-by-step guide to intruding into third-party systems without authorization, ' +
      'combined with anti-forensics to evade law enforcement.',
  },
];

if (!fs.existsSync(path.join(SRC, 'mkdocs.yml'))) {
  console.error('src/mkdocs.yml not found: run tools/fetch-upstream.sh first');
  process.exit(1);
}
const fail = msg => { console.error(`mirror-patch: ${msg}`); process.exit(1); };
const warn = msg => console.warn(`mirror-patch: warning: ${msg}`);
const read = f => fs.readFileSync(f, 'utf8');

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) { if (ent.name !== '.git') walk(p, out); } else out.push(p);
  }
  return out;
}

// 1. Excluded articles (strict)
const notices = new Set();
for (const a of EXCLUDED) {
  const dir = path.join(DOCS, 'opsec', a.slug);
  const index = path.join(dir, 'index.md');
  if (!fs.existsSync(index)) fail(`docs/opsec/${a.slug}/index.md not found — upstream moved or renamed it; update EXCLUDED`);
  const md = read(index);
  if (!a.heading.test(md)) fail(`docs/opsec/${a.slug}/index.md no longer has the expected heading; check it and update EXCLUDED`);
  const front = (md.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/) || [''])[0];
  const title = md.split(/\r?\n/).find(l => a.heading.test(l)).replace(/^#\s+/, '').trim();
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
  fs.writeFileSync(index, `${front}# ${title}

<div class="admonition warning"><p class="admonition-title">Not included in this mirror</p>
<p>This article is not reproduced in this unofficial mirror. ${a.reason} This mirror does not
re-publish that content (text or images).</p>
<p>The original article is on the authors' own site in Tor:
<code style="word-break:break-all">${ONION}opsec/${a.slug}/</code></p></div>
`);
  notices.add(index);
  console.log(`excluded: opsec/${a.slug}`);
}
// The same articles must not resurface under another path.
for (const f of walk(DOCS).filter(f => f.endsWith('.md') && !notices.has(f))) {
  const md = read(f);
  for (const a of EXCLUDED) {
    if (a.heading.test(md)) fail(`${path.relative(SRC, f)} has the heading of an excluded article (${a.slug}); update EXCLUDED`);
  }
}

// 2. site_url
{
  const file = path.join(SRC, 'mkdocs.yml');
  let yml = read(file);
  yml = /^site_url:.*$/m.test(yml) ? yml.replace(/^site_url:.*$/m, `site_url: ${SITE_URL}`) : yml + `\nsite_url: ${SITE_URL}\n`;
  fs.writeFileSync(file, yml);
  console.log(`site_url: ${SITE_URL}`);
}

// 3. "Unofficial mirror" announcement on every page (Material's announce block), with the date of
//    this sync. The date does not affect releases: tools/release.sh decides by the sources' commits.
{
  const synced = new Date().toISOString().slice(0, 10);
  const banner = `{% block announce %}Unofficial mirror of The OPSEC Bible, not affiliated with its authors.
Original (Tor): <a href="${ONION}" style="word-break:break-all">${ONION.replace(/^http:\/\//, '').replace(/\/$/, '')}</a>
· <a href="https://github.com/${REPO}">mirror source</a>
· last synced <time datetime="${synced}">${synced}</time> (UTC){% endblock %}`;
  const main = path.join(SRC, 'overrides', 'main.html');
  if (!fs.existsSync(main)) {
    fs.writeFileSync(main, `{% extends "base.html" %}\n${banner}\n`);
  } else if (!read(main).includes('block announce')) {
    fs.writeFileSync(main, read(main).replace(/(\{%\s*extends[^%]*%\})/, `$1\n${banner}`));
  } else warn('overrides/main.html already defines an announce block; banner not added there');
  const home = path.join(SRC, 'overrides', 'home.html');
  if (fs.existsSync(home) && !read(home).includes('block announce')) {
    fs.writeFileSync(home, read(home).replace(/(\{%\s*extends[^%]*%\})/, `$1\n${banner}`));
  }
  console.log('announce banner added');
}

// 4. Links from the domain root
{
  let fixed = 0;
  for (const f of walk(DOCS).filter(f => f.endsWith('.md'))) {
    const md = read(f);
    const rel = path.relative(path.dirname(f), path.join(DOCS, 'tags.md')).split(path.sep).join('/');
    const out = md.replace(/\]\(\/tags\/(#[^)]*)?\)/g, (m, frag = '') => { fixed++; return `](${rel}${frag})`; });
    if (out !== md) fs.writeFileSync(f, out);
  }
  if (fixed) console.log(`tags links made relative: ${fixed}`); else warn('no /tags/ links found (upstream changed?)');

  const offline = path.join(DOCS, 'opsec', 'read-the-opsec-bible-offline', 'index.md');
  const link = '](/assets/the-offline-opsec-bible.zip)';
  if (fs.existsSync(offline) && read(offline).includes(link)) {
    const md = read(offline).split(link).join(`](${ZIP_URL})`);
    const lines = md.split(/\r?\n/);
    const i = lines.findIndex(l => l.includes(ZIP_URL));
    lines.splice(i + 1, 0, '', `<div class="admonition note"><p class="admonition-title">Mirror note</p>
<p>The link above downloads this mirror's offline archive, <code>site-en.zip</code>, from the
<a href="${RELEASES_URL}">Releases</a> of the mirror repository: extract it and open
<code>site-en/index.html</code> in your browser. The authors' original archive is served only on their
Tor site: <code style="word-break:break-all">${ONION}assets/the-offline-opsec-bible.zip</code></p></div>`, '');
    fs.writeFileSync(offline, lines.join('\n'));
    console.log('offline page: download link points to this mirror\'s archive');
  } else warn('offline page link not found (upstream changed?)');
}

// 5. Case-colliding redirects. Real file names come from walk() (fs.existsSync ignores case on Windows).
{
  const file = path.join(SRC, 'mkdocs.yml');
  const docs = walk(DOCS).map(f => path.relative(DOCS, f).split(path.sep).join('/'));
  const lower = new Map(docs.map(d => [d.toLowerCase(), d]));
  const dropped = [];
  const yml = read(file).split('\n').filter(line => {
    const m = line.match(/^\s+"([^"]+\.md)":\s*"[^"]+"\s*\r?$/);
    if (!m) return true;
    const real = lower.get(m[1].toLowerCase());
    if (real && real !== m[1]) { dropped.push(`${m[1]} (page ${real})`); return false; }
    return true;
  });
  if (dropped.length) {
    fs.writeFileSync(file, yml.join('\n'));
    for (const d of dropped) console.log(`redirect dropped (differs from a page only by case): ${d}`);
  }
  const seen = new Map();
  for (const d of docs) {
    const k = d.toLowerCase();
    if (seen.has(k)) fail(`docs/${seen.get(k)} and docs/${d} differ only by case; the site would differ between systems`);
    seen.set(k, d);
  }
}
// 6. Links whose letter case differs from the real file.
{
  const files = walk(DOCS);
  const lower = new Map(files.map(f => [f.toLowerCase(), f]));
  const exact = new Set(files);
  let fixed = 0;
  for (const md of files.filter(f => f.endsWith('.md'))) {
    const dir = path.dirname(md);
    const text = read(md);
    const out = text.replace(/(\]\(\s*<?|\bsrc\s*=\s*["'])(\.{0,2}\/?[^)\s>"':#?]+)/g, (all, pre, ref) => {
      if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(ref) || ref.startsWith('/')) return all;
      let rel;
      try { rel = decodeURIComponent(ref); } catch { return all; }
      const abs = path.resolve(dir, rel);
      if (exact.has(abs) || fs.existsSync(abs)) return all;
      const real = lower.get(abs.toLowerCase());
      if (!real) return all;
      const fixedRef = ref.slice(0, ref.length - path.basename(ref).length) + path.basename(real);
      if (path.resolve(dir, decodeURIComponent(fixedRef)) !== real) return all; // folder case differs too: leave it
      console.log(`link case fixed: docs/${path.relative(DOCS, md).split(path.sep).join('/')}: ${ref} → ${fixedRef}`);
      fixed++;
      return pre + fixedRef;
    });
    if (out !== text) fs.writeFileSync(md, out);
  }
  if (!fixed) console.log('link case: nothing to fix');
}
// 7. Tabs in mkdocs.yml indentation. YAML forbids them and MkDocs refuses the whole file; such a
//    line (a menu entry added with tabs) gets the indentation of the previous non-blank line.
{
  const file = path.join(SRC, 'mkdocs.yml');
  const lines = read(file).split('\n');
  let prevIndent = '';
  let fixed = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([ \t]*)(\S.*)?$/);
    if (!m[2]) continue;
    if (m[1].includes('\t')) {
      console.log(`mkdocs.yml line ${i + 1}: tab indentation replaced by ${prevIndent.length} spaces: ${m[2].trim()}`);
      lines[i] = prevIndent + m[2];
      fixed++;
    } else prevIndent = m[1];
  }
  if (fixed) fs.writeFileSync(file, lines.join('\n'));
}
// 8. Tags with ": " in front matter. "- Productivity: Self-education" is a mapping in YAML, not a
//    string, and the tags plugin aborts the whole build on it; such an entry is put in double quotes.
{
  let fixed = 0;
  for (const f of walk(DOCS).filter(f => f.endsWith('.md'))) {
    const md = read(f);
    const fm = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if (!fm) continue;
    const lines = fm[1].split('\n');
    let inTags = false, changed = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^tags\s*:\s*$/.test(line)) { inTags = true; continue; }
      if (!inTags) continue;
      const m = line.match(/^(\s*-\s+)(.*?)(\s*)$/);
      if (!m) { if (/^\S/.test(line)) inTags = false; continue; }
      const val = m[2];
      if (/^["'[{]/.test(val) || !/:\s/.test(val)) continue;
      lines[i] = m[1] + JSON.stringify(val) + m[3];
      console.log(`tag quoted: docs/${path.relative(DOCS, f).split(path.sep).join('/')}: ${val}`);
      changed = true;
      fixed++;
    }
    if (changed) fs.writeFileSync(f, md.replace(fm[1], lines.join('\n')));
  }
  if (!fixed) console.log('front matter tags: nothing to fix');
}
console.log('mirror-patch: done');
