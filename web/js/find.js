// "Find details": a book's title, author, year and cover, looked up in Open Library. Only when asked; only the ISBN,
// or the title and author, are sent (no cookies, no referrer).

const API = 'https://openlibrary.org/search.json';

/** Is this a real ISBN (its check digit holds)? → it without hyphens, or null. */
export function validIsbn(s) {
  const n = String(s).replace(/[-\s]/g, '').toUpperCase();
  if (/^97[89]\d{10}$/.test(n)) return [...n].reduce((a, c, i) => a + c * (i % 2 ? 3 : 1), 0) % 10 ? null : n;
  if (/^\d{9}[\dX]$/.test(n)) return [...n].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 ? null : n;
  return null;
}

/** The first ISBN a text says it has (only where it calls it one). */
export function isbnIn(text) {
  for (const m of String(text).matchAll(/ISBN(?:[- ]?1[03])?\)?\s*:?\s*((?:\d[- ]?){9,12}[\dXx])/gi)) {
    const n = validIsbn(m[1]);
    if (n) return n;
  }
  return null;
}

/** A book's ISBN: from its EPUB's record, else from its first and last pages. */
export async function findIsbn(meta, { getMade, openPdf, unzip }) {
  try {
    const kept = await getMade(meta.id);
    if (!kept) return null;
    if (kept.src && /\.epub$/i.test(kept.srcName || '')) {
      for (const [name, blob] of await unzip(kept.src)) {
        if (!name.endsWith('.opf')) continue;
        for (const m of (await blob.text()).matchAll(/<dc:identifier[^>]*>\s*(?:urn:isbn:|isbn:?)?\s*([\d\- ]{9,16}[\dXx])\s*</gi)) {
          const n = validIsbn(m[1]);
          if (n) return n;
        }
      }
    }
    if (!kept.blob || kept.blob.size > 150e6) return null;
    const doc = await openPdf(await kept.blob.arrayBuffer());
    try {
      const all = doc.numPages;
      for (const p of new Set([1, 2, 3, 4, 5, 6, 7, 8, all - 1, all].filter((p) => p >= 1 && p <= all))) {
        const n = isbnIn((await (await doc.getPage(p)).getTextContent()).items.map((i) => i.str).join(' '));
        if (n) return n;
      }
    } finally {
      doc.destroy();
    }
  } catch (err) {
    console.warn('isbn', err); // (title and author will do)
  }
  return null;
}

export const coverUrl = (id, size) => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;

async function get(url) {
  if (navigator.onLine === false) throw new Error('offline');
  let res;
  try {
    res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
  } catch (err) {
    throw new Error(err.name === 'TimeoutError' ? 'slow' : 'offline');
  }
  if (!res.ok) throw new Error(`http ${res.status}`);
  return res;
}

async function ask(params) {
  const url = `${API}?${new URLSearchParams({ ...params, limit: 5, fields: 'title,author_name,first_publish_year,cover_i' })}`;
  const res = await get(url);
  const json = await res.json().catch(() => null);
  if (!json || !Array.isArray(json.docs)) throw new Error('garbled');
  return json.docs.slice(0, 5).map((d) => ({
    title: String(d.title || '').trim(),
    author: (d.author_name || []).slice(0, 3).join(', '),
    year: d.first_publish_year || null,
    cover: Number.isInteger(d.cover_i) ? d.cover_i : null,
  })).filter((m) => m.title);
}

/** → up to five matches: by ISBN if there is one (by title and author if that finds nothing). */
export async function search({ isbn, title, author }) {
  if (isbn) {
    const found = await ask({ isbn });
    if (found.length) return found;
  }
  return ask(author ? { title, author } : { title });
}

export const cover = async (id) => (await get(`${coverUrl(id, 'L')}?default=false`)).blob();

export function sayWhy(err) {
  const m = String(err && err.message);
  if (m === 'offline') return 'You seem to be offline, or Open Library can’t be reached. Check your connection and try again.';
  if (m === 'slow') return 'Open Library took too long to answer. Try again in a moment.';
  if (m.startsWith('http')) return `Open Library answered with an error (${m.slice(5)}). Try again later.`;
  return 'Something went wrong with that answer from Open Library. Try again later.';
}
