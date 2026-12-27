// The catalogue: free libraries, searched and read from without a server of Carrel's own.
//
//   lists of its own (js/catalogue-worker.js: nothing leaves the device)   Project Gutenberg, Standard Ebooks, Perseus and
//                                                                          First1KGreek, The Greek Library, Eulogikon,
//                                                                          Idealism Edition
//   asked while you type                                                   the Internet Archive's scans, Wikisource
//
// A page may only read from sites that allow it (CORS). gutenberg.org doesn't: its books come from the Internet Archive's
// copies, or from GitHub's (GITenberg); the Archive's own files by its address for that, archive.org/cors.

import { zip } from './zip.js';
import { wikiBook, wikiSearch } from './wikisource.js';

export const LIBRARIES = [
  { key: 'gutenberg', name: 'Project Gutenberg' },
  { key: 'archive', name: 'Internet Archive', live: true },
  { key: 'standard', name: 'Standard Ebooks' },
  { key: 'wikisource', name: 'Wikisource', live: true },
  { key: 'wikibooks', name: 'Wikibooks', live: true },
  { key: 'wikiversity', name: 'Wikiversity', live: true },
  { key: 'zenodo', name: 'Zenodo papers', live: true },
  { key: 'arxiv', name: 'arXiv papers', live: true },
  { key: 'openstax', name: 'OpenStax textbooks', live: true },
  { key: 'idealism', name: 'Idealism Edition' },
  { key: 'perseus', name: 'Perseus' },
  { key: 'greeklibrary', name: 'The Greek Library' },
  { key: 'eulogikon', name: 'Eulogikon' },
];

// ------------------------------------------------------------------ searching
let worker = null;
let turn = 0;
const waiting = new Map();
/** In the lists that came with the app: { total, lost, langs: [[code, n]], rows } */
export function search(q) {
  if (!worker) {
    worker = new Worker(new URL('./catalogue-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const done = waiting.get(data.id);
      waiting.delete(data.id);
      if (done) done(data);
    };
  }
  const id = ++turn;
  return new Promise((done) => {
    waiting.set(id, done);
    // (between two that fit as well: what you read)
    worker.postMessage({ id, mine: (navigator.languages || []).map((l) => l.slice(0, 2)), ...q });
  });
}
/** The lists take room: gone when the catalogue is shut for good. */
export function forget() {
  if (worker) worker.terminate();
  worker = null;
  waiting.clear();
}

const CODES = { en: 'eng English', de: 'ger deu German', fr: 'fre fra French', it: 'ita Italian', es: 'spa Spanish', la: 'lat Latin', grc: 'grc "Ancient Greek"', el: 'gre ell Greek', nl: 'dut nld Dutch', pt: 'por Portuguese', he: 'heb Hebrew', ar: 'ara Arabic', fa: 'per fas Persian', ru: 'rus Russian', zh: 'chi zho Chinese', ja: 'jpn Japanese', pl: 'pol Polish', sv: 'swe Swedish', da: 'dan Danish', no: 'nor Norwegian', fi: 'fin Finnish', hu: 'hun Hungarian', cs: 'cze ces Czech', tr: 'tur Turkish', yi: 'yid Yiddish', ur: 'urd Urdu', sa: 'san Sanskrit' };
const codeOf = (x) => {
  const l = String(Array.isArray(x) ? x[0] || '' : x || '').toLowerCase();
  return (Object.entries(CODES).find(([c, all]) => c === l || all.toLowerCase().replace(/"/g, '').split(' ').includes(l)) || [''])[0];
};
const first = (x) => (Array.isArray(x) ? x[0] : x) || '';

/** Scans of old books in the Internet Archive, those that may be read without borrowing them. */
export async function searchArchive({ words, lang, from = 0, many = 25, signal }) {
  const all = words.normalize('NFC').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  const asked = all.length ? all.map((w) => `(title:(${w}) OR creator:(${w}))`).join(' AND ') : 'collection:(americana OR toronto)';
  const q = `${asked} AND mediatype:texts AND format:(PDF) AND NOT collection:(inlibrary OR printdisabled OR gutenberg OR lendinglibrary) AND NOT access-restricted-item:true${lang && CODES[lang] ? ` AND language:(${CODES[lang].split(/ (?=(?:[^"]*"[^"]*")*[^"]*$)/).join(' OR ')})` : ''}`;
  const u = new URL('https://archive.org/advancedsearch.php');
  u.search = new URLSearchParams([['q', q], ...['identifier', 'title', 'creator', 'year', 'language', 'volume', 'imagecount'].map((f) => ['fl[]', f]), ['rows', many], ['page', Math.floor(from / many) + 1], ['output', 'json'], ...(all.length ? [] : [['sort[]', 'downloads desc']])]);
  const { response } = await json(u, signal);
  return {
    total: response.numFound,
    rows: response.docs.map((d) => ({ lib: 'archive', title: first(d.title), author: first(d.creator).replace(/,\s*(?:\d{4}\??\s*-.*|(?:active|ca\.?|approximately|b\.|d\.)\s.*)$/, '').replace(/^([^,]+), ([^,]+)$/, '$2 $1'), lang: codeOf(d.language), key: d.identifier, more: '', year: first(d.year), volume: first(d.volume), pages: first(d.imagecount) })),
  };
}
export const searchWiki = wikiSearch;
export const searchWikibooks = (o) => wikiSearch(o, 'wikibooks');
export const searchWikiversity = (o) => wikiSearch(o, 'wikiversity');

/** arXiv, asked through DataCite (which registers its papers): arXiv's own search can't be asked from inside an app. */
export async function searchArxiv({ words, from = 0, many = 25, signal }) {
  const all = words.normalize('NFC').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  const u = new URL('https://api.datacite.org/dois');
  u.search = new URLSearchParams({ 'client-id': 'arxiv.content', 'page[size]': String(many), 'page[number]': String(Math.floor(from / many) + 1), ...(all.length ? { query: all.map((w) => `(titles.title:"${w}" OR creators.name:"${w}")`).join(' AND ') } : { sort: '-created' }) });
  const d = await json(u, signal);
  const rows = d.data.flatMap(({ attributes: a }) => {
    const id = a.doi.match(/arxiv\.(.+)$/i)?.[1];
    return id ? [{ lib: 'arxiv', title: a.titles[0].title.replace(/\s+/g, ' '), author: a.creators[0]?.name.replace(/^([^,]+), (.+)$/, '$2 $1') || '', lang: '', key: id, more: '', year: a.publicationYear }] : [];
  });
  return { total: Math.min(d.meta.total, 10000), rows };
}

/** OpenStax's free college textbooks: a short list, fetched once and searched here. */
let openstax = null;
export async function searchOpenstax({ words, from = 0, signal }) {
  if (from) return { total: 0, rows: [] };
  openstax ||= (await json('https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&fields=title,high_resolution_pdf_url&limit=250', signal)).items.filter((b) => b.high_resolution_pdf_url);
  const all = words.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = openstax.filter((b) => all.every((w) => b.title.toLowerCase().includes(w))).sort((a, b) => a.title.localeCompare(b.title)).map((b) => ({ lib: 'openstax', title: b.title, author: 'OpenStax', lang: '', key: b.high_resolution_pdf_url, more: '' }));
  return { total: rows.length, rows };
}

/** Open research papers and reports on Zenodo: those that come as a PDF. */
export async function searchZenodo({ words, from = 0, many = 25, signal }) {
  const u = new URL('https://zenodo.org/api/records');
  const q = words.normalize('NFC').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean).join(' AND ');
  u.search = new URLSearchParams({ q, type: 'publication', size: String(many), page: String(Math.floor(from / many) + 1), ...(!q && { sort: 'mostviewed' }) });
  const { hits } = await json(u, signal);
  const rows = hits.hits.flatMap((h) => {
    const file = (h.files || []).find((f) => /\.pdf$/i.test(f.key));
    if (!file) return [];
    const m = h.metadata;
    return [{ lib: 'zenodo', title: m.title, author: m.creators?.[0]?.name.replace(/^([^,]+), (.+)$/, '$2 $1') || '', lang: codeOf(m.language), key: `${h.id}/${file.key}`, more: '', year: (m.publication_date || '').slice(0, 4) }];
  });
  return { total: Math.min(hits.total, 10000), rows };
}

// ------------------------------------------------------------------ fetching
async function json(url, signal) {
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw Object.assign(new Error(`${r.status}`), { status: r.status });
  return r.json();
}
/** A file, piece by piece: → Blob. step(share of it that is here) */
async function take(url, { step = () => {}, size = 0, signal, type = '' } = {}) {
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw Object.assign(new Error(`${r.status}`), { status: r.status });
  const total = size || (r.headers.get('content-encoding') ? 0 : +r.headers.get('content-length')) || 0;
  if (!r.body || !r.body.getReader) return new Blob([await r.arrayBuffer()], { type });
  const from = r.body.getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await from.read();
    if (done) break;
    parts.push(value);
    n += value.length;
    step(total ? Math.min(0.99, n / total) : 1 - 1 / (1 + n / 4e5));
  }
  return new Blob(parts, { type });
}
const pause = (ms) => new Promise((x) => setTimeout(x, ms));
/** The first of these files that is there: on GitHub, or (it is busy now and then) from its mirror. at: 'owner/repo@branch' */
async function github(at, files, opts) {
  const [repo, branch] = at.split('@');
  let last;
  for (const f of files) {
    for (const [u, wait] of [[`https://raw.githubusercontent.com/${repo}/${branch}/${f}`, 0], [`https://cdn.jsdelivr.net/gh/${repo}@${branch}/${f}`, 0], [`https://raw.githubusercontent.com/${repo}/${branch}/${f}`, 1500]]) {
      if (wait) await pause(wait);
      try {
        return await take(u, opts);
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        last = e;
        if (e.status === 404) break; // (it isn't there: the next name)
      }
    }
  }
  throw last;
}
const enc = encodeURIComponent;
const path = (p) => p.split('/').map(enc).join('/');
const nameFor = (row, ext) => `${(row.title || row.key).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'book'}${ext}`;
const filesOf = async (id, signal) => ((await json(`https://archive.org/metadata/${enc(id)}/files`, signal)).result || []).filter((f) => f.name && f.private !== 'true');
const cors = (id, name) => `https://archive.org/cors/${enc(id)}/${path(name)}`;

const FETCH = {
  async gutenberg(row, o) {
    const [n, ...rest] = row.key.split(' ');
    const repo = rest.find((x) => x[0] === '/');
    const item = rest.find((x) => x[0] !== '/');
    const there = async () => new File([await github(`GITenberg/${enc(`${repo.slice(1)}_${n}`)}@master`, [`${n}-0.txt`, `${n}-8.txt`, `${n}.txt`], { ...o, type: 'text/plain' })], nameFor(row, '.txt'));
    if (!item) return there();
    const id = item[0] === '=' ? item.slice(1) : `${item}${n.padStart(5, '0')}gut`;
    const all = await filesOf(id, o.signal);
    const named = (l) => l.map((x) => all.find((f) => f.name === x)).find(Boolean);
    let best = named([`pg${n}-images.epub`, `pg${n}.epub`, `${n}-0.txt`, `pg${n}.txt.utf8`, `${n}-8.txt`, `${n}.txt`]);
    if (!best && repo) {
      try {
        return await there();
      } catch (e) {
        if (e.name === 'AbortError') throw e;
      }
    }
    best ||= all.filter((f) => /\.txt$/i.test(f.name) && !/^7/.test(f.name)).sort((a, b) => b.size - a.size)[0];
    if (!best) throw Object.assign(new Error('404'), { status: 404 });
    const b = await take(cors(id, best.name), { ...o, size: +best.size });
    return new File([b], nameFor(row, /\.epub$/.test(best.name) ? '.epub' : '.txt'));
  },
  async archive(row, o) {
    const { files = [], metadata = {} } = await json(`https://archive.org/metadata/${enc(row.key)}`, o.signal);
    // (which way it is read: the Archive says so, or its language does)
    row.rtl = metadata['page-progression'] ? metadata['page-progression'] === 'rl' : /^(?:he|ar|fa|ur|yi)$/.test(row.lang);
    const all = files.filter((f) => f.name && f.private !== 'true').filter((f) => /\.pdf$/i.test(f.name) && !/_encrypted|_bw\.pdf$/i.test(f.name));
    const best = ['Text PDF', 'Additional Text PDF', 'Image Container PDF', 'Grayscale PDF'].map((x) => all.find((f) => f.format === x)).find(Boolean) || all.sort((a, b) => b.size - a.size)[0];
    if (!best) throw Object.assign(new Error('404'), { status: 404 });
    const b = await take(cors(row.key, best.name), { ...o, size: +best.size, type: 'application/pdf' });
    return new File([b], nameFor(row, '.pdf'), { type: 'application/pdf' });
  },
  async perseus(row, o) {
    const repo = { g: 'PerseusDL/canonical-greekLit', l: 'PerseusDL/canonical-latinLit', f: 'OpenGreekAndLatin/First1KGreek' }[row.key[0]];
    return new File([await github(`${repo}@master`, [`data/${path(row.key.slice(1))}.xml`], { ...o, type: 'text/xml' })], nameFor(row, '.xml'));
  },
  async greeklibrary(row, o) {
    const b = await take(`https://gitlab.lisn.upsaclay.fr/api/v4/projects/1918/packages/generic/corpus/1/works/${path(row.key)}.json.gz`, o);
    return new File([b], nameFor(row, '.json.gz'));
  },
  async eulogikon(row, o) {
    return new File([await github('eulogikon/ancient-greek-texts@main', [`grc/${enc(row.key)}.grc.txt`], { ...o, type: 'text/plain' })], nameFor(row, '.txt'));
  },
  /** Hegel, Goethe and others, a volume at a time: “hegel dtabf/GW09”. */
  async idealism(row, o) {
    const [who, file] = row.key.split(' ');
    return new File([await take(`https://${who}.idealismedition.com/assets/${path(file)}.xml`, { ...o, type: 'text/xml' })], nameFor(row, '.xml'));
  },
  /** Its books lie on GitHub as what an EPUB is made of: packed here. */
  async standard(row, { step, signal }) {
    const [name, branch = 'master'] = row.key.split('@');
    let list;
    try {
      list = (await json(`https://api.github.com/repos/standardebooks/${enc(name)}/git/trees/${enc(branch)}?recursive=1`, signal)).tree.filter((f) => f.type === 'blob').map((f) => f.path);
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      // (GitHub answers so many questions an hour; its mirror tells the same)
      list = (await json(`https://data.jsdelivr.com/v1/packages/gh/standardebooks/${enc(name)}@${enc(branch)}?structure=flat`, signal)).files.map((f) => f.name.slice(1));
    }
    list = list.filter((p) => p.startsWith('src/') && !/\/(?:\.|onix\.xml)/.test(p) && p !== 'src/mimetype');
    const out = [{ name: 'mimetype', blob: new Blob(['application/epub+zip']) }];
    let k = 0;
    const lane = async () => {
      while (k < list.length) {
        const p = list[k++];
        out.push({ name: p.slice(4), blob: await github(`standardebooks/${enc(name)}@${enc(branch)}`, [path(p)], { signal }) });
        step(out.length / (list.length + 2));
      }
    };
    await Promise.all(Array.from({ length: 6 }, lane));
    return new File([await zip(out)], nameFor(row, '.epub'));
  },
  async wikisource(row, o) {
    return new File([await wikiBook(row, o)], nameFor(row, '.epub'));
  },
  wikibooks: (row, o) => FETCH.wikisource(row, o),
  wikiversity: (row, o) => FETCH.wikisource(row, o),
  async arxiv(row, o) {
    return new File([await take(`https://arxiv.org/pdf/${path(row.key)}`, { ...o, type: 'application/pdf' })], nameFor(row, '.pdf'), { type: 'application/pdf' });
  },
  async openstax(row, o) {
    // (the address comes from their list: only their own file host is followed)
    if (!row.key.startsWith('https://assets.openstax.org/')) throw Object.assign(new Error('404'), { status: 404 });
    return new File([await take(row.key, { ...o, type: 'application/pdf' })], nameFor(row, '.pdf'), { type: 'application/pdf' });
  },
  async zenodo(row, o) {
    const [id, ...name] = row.key.split('/');
    const b = await take(`https://zenodo.org/api/records/${enc(id)}/files/${enc(name.join('/'))}/content`, { ...o, type: 'application/pdf' });
    return new File([b], nameFor(row, '.pdf'), { type: 'application/pdf' });
  },
};

/** What a row stands for → a File, as if you had chosen it yourself. */
export const fetchRow = (row, { step = () => {}, signal } = {}) => FETCH[row.lib](row, { step, signal });
/** How a book on the shelf says where it came from. */
export const sourceOf = (row) => `${row.lib}:${row.key}`;
