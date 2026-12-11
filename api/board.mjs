import { loadBoardFeed } from '../server/boardFeed.mjs';
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); res.statusCode = 405; res.end(JSON.stringify({ error: 'Method not allowed' })); return; }
  try {
    const feed = await loadBoardFeed();
    res.setHeader('Cache-Control', feed.stale ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=60');
    res.statusCode = 200; res.end(JSON.stringify(feed));
  } catch (error) {
    res.setHeader('Cache-Control', 'no-store'); res.statusCode = 503;
    res.end(JSON.stringify({ error: error.message }));
  }
}
