import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBoardFeed, officialUrl, audience } from '../server/boardFeed.mjs';
import handler from '../api/board.mjs';
const row = (title, href = '/Pdf/notice.pdf', date = '11 Dec 2026') => `<div class="notice-row"><span class="notice-date">${date}</span><a href="${href}" class="notice-title">${title}</a></div>`;
test('real title/date/link preserved, no invented publication dates', () => {
 const feed = parseBoardFeed(row('HSSC Part-I Computer Science &amp; English'));
 assert.equal(feed.notices[0].title, 'HSSC Part-I Computer Science & English');
 assert.equal(feed.notices[0].audience, 'first-year');
 assert.equal(feed.notices[0].url, 'https://www.bisedgkhan.edu.pk/Pdf/notice.pdf');
 assert.equal(feed.notices[0].publishedLabel, '11 Dec 2026');
 assert.equal(parseBoardFeed(row('General', '/Pdf/a.pdf', '')).notices[0].publishedLabel, null);
});
test('rejects executable URLs, external hosts, lookalikes and credential URLs', () => {
 for (const url of ['javascript:alert(1)', 'https://bisedgkhan.edu.pk.evil.test/x','https://evil.test/a','http://www.bisedgkhan.edu.pk/a','https://user@bisedgkhan.edu.pk/a','https://bisedgkhan.edu.pk:444/a']) assert.equal(officialUrl(url), null);
 assert.ok(officialUrl('https://registration.bisederaghazikhan.com/Institute_Login.aspx'));
});
test('other-grade slip URL is never classified as a first-year slip', () => {
 assert.equal(audience('Roll Number Slips for HSSC', 'https://registration.bisederaghazikhan.com/Class12th/Admission/Slip/RollNoSlipPrivate.aspx'), 'other');
 assert.equal(audience('SSC 1st Annual 2027'), 'other');
 assert.equal(audience('Computer Science Part 1& 2'), 'hssc');
 assert.equal(audience('HSSC 11th class'), 'first-year');
});
test('only source-backed scheme links appear, never fabricated fallback', () => {
 const feed = parseBoardFeed(row('HSSC rollno slips') + '<a href="/Pdf/model.pdf">11th model paper</a>');
 assert.equal(feed.resources.find(x => x.category === 'schemes')?.url, 'https://www.bisedgkhan.edu.pk/Pdf/model.pdf');
 assert.equal(parseBoardFeed(row('General notice')).resources.filter(x => x.category === 'schemes').length, 0);
});
test('empty or changed source fails instead of inventing an empty successful feed', () => {
 assert.throws(() => parseBoardFeed('<html>maintenance</html>'), /could not be read/);
});
test('scripts and duplicate records are ignored and nonlinked notices point to source', () => {
 const html = row('General notice') + row('General notice') + `<script>${row('fake script')}</script><div class="notice-row"><span class="notice-title">Institute update</span></div>`;
 const feed = parseBoardFeed(html);
 assert.equal(feed.notices.length, 2);
 assert.equal(feed.notices[1].url, 'https://www.bisedgkhan.edu.pk/#notices');
});
test('API refuses mutations', async () => {
 const res = { statusCode: 0, headers: {}, setHeader(k,v) { this.headers[k]=v; }, end(body) { this.body=JSON.parse(body); } };
 await handler({method:'POST'},res);
 assert.equal(res.statusCode,405); assert.equal(res.headers.Allow,'GET');
});

test('PECTAA integration discovers only first-year official links', async () => {
 const { parseCurriculumFeed } = await import('../server/boardFeed.mjs');
 const html = '<a href="/wp-content/uploads/2026/11/ALP-Notification-Grade-11.pdf"><span>Smart Syllabus Grade-11</span></a><a href="/grade9.pdf">Grade-9 pairing</a><a href="https://evil.test/x">Grade-11 model</a>';
 const resources = parseCurriculumFeed(html);
 assert.equal(resources.length, 1);
 assert.equal(resources[0].category, 'schemes');
 assert.equal(resources[0].audience, 'first-year');
 assert.equal(resources[0].url, 'https://pectaa.edu.pk/wp-content/uploads/2026/11/ALP-Notification-Grade-11.pdf');
 assert.throws(() => parseCurriculumFeed('<p>Unavailable</p>'), /could not be read/);
});
