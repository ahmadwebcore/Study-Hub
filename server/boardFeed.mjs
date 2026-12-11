const HOME = 'https://www.bisedgkhan.edu.pk/';
const PECTAA = 'https://pectaa.edu.pk/curriculum-compliance/';
const HOSTS = new Set(['www.bisedgkhan.edu.pk', 'bisedgkhan.edu.pk', 'registration.bisederaghazikhan.com', 'pectaa.edu.pk']);
export function officialUrl(href, base = HOME) {
  try {
    const url = new URL(href, base);
    if (url.protocol !== 'https:' || url.username || url.password || !HOSTS.has(url.hostname) || url.port) return null;
    return url.href;
  } catch { return null; }
}
function text(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&(?:amp|nbsp|quot|apos|lt|gt);/g, e => ({'&amp;':'&','&nbsp;':' ','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'}[e]))
    .replace(/&#(\d+);/g, (_, n) => +n <= 0x10ffff ? String.fromCodePoint(+n) : '').replace(/\s+/g, ' ').trim();
}
function category(title) {
  if (/pairing|model\s*paper|assessment\s*(scheme|framework)|scheme of stud|syllab/i.test(title)) return 'schemes';
  if (/roll\s*(?:no|number)|slips?/i.test(title)) return 'slips';
  if (/date\s*sheet|exam.*schedule/i.test(title)) return 'dates';
  return 'notices';
}
export function audience(title, url = '') {
  const input = title + ' ' + url;
  if (/part\s*(?:1|i)\s*(?:&|and)\s*(?:2|ii)/i.test(input)) return 'hssc';
  if (/11th|class\s*11|first\s*year|1st\s*year|part[\s-]*(?:i|1)(?![iv\d])/i.test(input)) return 'first-year';
  if (/12th|class\s*12|part[\s-]*(?:ii|2)|\bssc\b|9th|10th|matric/i.test(input) && !/\bhssc\b.*\bssc\b|\bssc\b.*\bhssc\b/i.test(input)) return 'other';
  if (/hssc|intermediate|\binter\b/i.test(input)) return 'hssc';
  return 'general';
}
export function parseBoardFeed(html) {
  const clean = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '');
  const notices = [];
  for (const match of clean.matchAll(/<div\b[^>]*class=["'][^"']*\bnotice-row\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)) {
    const row = match[1];
    const titleMatch = row.match(/<(a|span)\b([^>]*class=["'][^"']*\bnotice-title\b[^"']*["'][^>]*)>([\s\S]*?)<\/\1>/i);
    if (!titleMatch) continue;
    const title = text(titleMatch[3]);
    if (!title) continue;
    const rawLink = titleMatch[2].match(/href=["']([^"']+)["']/i)?.[1];
    const url = rawLink ? officialUrl(text(rawLink)) : null;
    if (rawLink && !url) continue;
    const date = text(row.match(/class=["'][^"']*notice-date[^"']*["'][^>]*>([\s\S]*?)<\//i)?.[1] || '');
    notices.push({ title, url: url || HOME + '#notices', publishedLabel: date || null, category: category(title), audience: audience(title, url || ''), document: !!url && /\.pdf(?:[?#]|$)/i.test(url) });
  }
  if (!notices.length) throw new Error('The official notice feed could not be read. Use the board website while we reconnect.');
  const resources = [];
  const seen = new Set();
  for (const match of clean.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = match[1].match(/href=["']([^"']+)["']/i)?.[1];
    const title = text(match[2]);
    if (!href || href.startsWith('#') || !/roll\s*(?:no|number)|slips?|date\s*sheet|pairing|model\s*paper|scheme of stud|hssc results|regular admission.*hssc|registration online/i.test(title)) continue;
    const url = officialUrl(text(href));
    // The board's legacy Date Sheets menu currently points to a confirmed 404.
    if (!url || new URL(url).pathname === '/SchemeOfStudy.php' || seen.has(url)) continue;
    seen.add(url);
    resources.push({ title, url, category: category(title), audience: audience(title, url), document: /\.pdf(?:[?#]|$)/i.test(url), publishedLabel: null });
  }
  return { notices: [...new Map(notices.map(n => [n.title + n.url, n])).values()].slice(0, 100), resources: resources.slice(0, 40) };
}
export function parseCurriculumFeed(html) {
  const resources = [];
  const clean = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '');
  for (const match of clean.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const title = text(match[2]);
    if (!/grade[\s-]*11|class[\s-]*11|11th/i.test(title)) continue;
    const href = match[1].match(/href=["']([^"']+)["']/i)?.[1];
    const url = href ? officialUrl(text(href), PECTAA) : null;
    if (!url || new URL(url).hostname !== 'pectaa.edu.pk') continue;
    resources.push({ title, url, category: 'schemes', audience: 'first-year', document: /\.pdf(?:[?#]|$)/i.test(url), publishedLabel: null });
  }
  if (!resources.length) throw new Error('Grade-11 curriculum links could not be read.');
  return [...new Map(resources.map(item => [item.url, item])).values()];
}
async function fetchHtml(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000), redirect: 'error', headers: { Accept: 'text/html' } });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('Official website temporarily unavailable.');
  const html = await response.text();
  if (html.length > 2_000_000) throw new Error('Official response could not be read.');
  return html;
}
let cached;
let inFlight;
export async function loadBoardFeed() {
  if (cached && Date.now() - Date.parse(cached.checkedAt) < 300_000) return { ...cached, stale: false };
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const [board, curriculum] = await Promise.allSettled([
        fetchHtml(HOME).then(parseBoardFeed), fetchHtml(PECTAA).then(parseCurriculumFeed),
      ]);
      if (board.status === 'rejected' && curriculum.status === 'rejected') throw new Error('Official sources unavailable');
      const warnings = [];
      if (board.status === 'rejected') warnings.push('BISE DG Khan notices could not be refreshed. Use its official website.');
      if (curriculum.status === 'rejected') warnings.push('PECTAA Grade-11 schemes could not be refreshed. Use its official website.');
      cached = {
        notices: board.status === 'fulfilled' ? board.value.notices : [],
        resources: [...(curriculum.status === 'fulfilled' ? curriculum.value : []), ...(board.status === 'fulfilled' ? board.value.resources : [])],
        checkedAt: new Date().toISOString(), source: HOME, warnings,
      };
      return { ...cached, stale: false };
    } catch {
      if (cached) return { ...cached, stale: true };
      throw new Error('Could not refresh the official board feed. Open the official website or try again shortly.');
    } finally { inFlight = undefined; }
  })();
  return inFlight;
}
