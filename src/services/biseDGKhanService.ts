export type BoardCategory = 'notices' | 'slips' | 'schemes' | 'dates';
export interface BoardItem {
  title: string;
  url: string;
  category: BoardCategory;
  audience: 'first-year' | 'hssc' | 'general' | 'other';
  publishedLabel: string | null;
  document: boolean;
}
export interface BoardFeed {
  notices: BoardItem[];
  resources: BoardItem[];
  checkedAt: string;
  source: string;
  stale: boolean;
  warnings: string[];
}
export const BISE_DG_KHAN_INFO = {
  shortName: 'BISE D.G. Khan',
  officialWebsite: 'https://www.bisedgkhan.edu.pk/',
};
export const biseDGKhanService = {
  async getFeed(signal?: AbortSignal): Promise<BoardFeed> {
    const response = await fetch('/api/board', { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The official board feed is unavailable.');
    if (!Array.isArray(data.notices) || !Array.isArray(data.resources) || !data.checkedAt) throw new Error('The official board feed is unavailable.');
    return data;
  },
};
