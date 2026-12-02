import type { FetcherResult, RawCerulean } from '../types.js';
import { fetchJson, JSON_HEADERS } from '../utils.js';

const ENDPOINT = 'https://ceruleanjobs.com/api/search';
const PAGE_SIZE = 48; // API maximum
const PAGE_CAP = 4; // Recent listings for a daily run, following the Himalayas fetcher.

interface SearchPage {
  results: RawCerulean[];
  hasMore: boolean;
}

export async function fetchCerulean(): Promise<FetcherResult<RawCerulean>> {
  const jobs = new Map<string, RawCerulean>();
  const errors: string[] = [];
  let offset = 0;
  for (let page = 0; page < PAGE_CAP; page++) {
    try {
      const data = await fetchJson<SearchPage>(`${ENDPOINT}?limit=${PAGE_SIZE}&offset=${offset}`, {
        headers: JSON_HEADERS,
      });
      if (!Array.isArray(data?.results) || typeof data.hasMore !== 'boolean') {
        throw new Error('Expected results and hasMore in the Cerulean search response');
      }
      for (const job of data.results) {
        if (typeof job?.url === 'string' && job.url && typeof job.title === 'string') {
          jobs.set(job.url, job);
        }
      }
      if (!data.hasMore || data.results.length === 0) break;
      offset += data.results.length;
    } catch (err) {
      errors.push(`offset ${offset}: ${err instanceof Error ? err.message : String(err)}`);
      break;
    }
  }
  return { items: [...jobs.values()], errors };
}
