import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchCerulean } from '../src/fetchers/cerulean.js';
import { normalizeCerulean } from '../src/normalize.js';
import type { RawCerulean } from '../src/types.js';
import { JSON_HEADERS } from '../src/utils.js';

const url = 'https://ceruleanjobs.com/jobs/example-watchmaker/';
const row: RawCerulean = { title: 'Watchmaker', url, brand: { name: 'Example house' } };
const fetchedAt = '2026-12-02T00:00:00.000Z';
const page = (results: RawCerulean[], hasMore: boolean) => Response.json({ results, hasMore });

afterEach(() => vi.unstubAllGlobals());

describe('fetchCerulean', () => {
  it('uses the public search endpoint, advances by returned rows and deduplicates overlapping pages', async () => {
    const second = { ...row, url: `${url}two/` };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(page([row], true))
      .mockResolvedValueOnce(page([row, second], false));
    vi.stubGlobal('fetch', fetch);
    expect(await fetchCerulean()).toEqual({ items: [row, second], errors: [] });
    expect(fetch.mock.calls.map(([endpoint]) => endpoint)).toEqual([
      'https://ceruleanjobs.com/api/search?limit=48&offset=0',
      'https://ceruleanjobs.com/api/search?limit=48&offset=1',
    ]);
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ headers: JSON_HEADERS });
  });

  it('keeps pages already received if a later page fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(page([row], true))
        .mockResolvedValueOnce(new Response('', { status: 403 })),
    );
    const result = await fetchCerulean();
    expect(result.items).toEqual([row]);
    expect(result.errors[0]).toMatch(/offset 1:.*403/);
  });

  it('distinguishes a malformed response from an empty index', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ jobs: [] }))
        .mockResolvedValueOnce(page([], false)),
    );
    const result = await fetchCerulean();
    expect(result.items).toEqual([]);
    expect(result.errors[0]).toContain('Expected results and hasMore');
    expect(await fetchCerulean()).toEqual({ items: [], errors: [] });
  });

  it('bounds the daily fetch even if the feed keeps returning pages', async () => {
    const fetch = vi.fn(async () => page([row], true));
    vi.stubGlobal('fetch', fetch);
    expect((await fetchCerulean()).items).toEqual([row]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe('normalizeCerulean', () => {
  it('keeps the canonical link, employer, published time, location and job classifications', () => {
    const [job] = normalizeCerulean(
      [
        {
          ...row,
          title: 'Global Retail Director',
          city: 'Hong Kong',
          region: 'Hong Kong',
          country: 'Hong Kong',
          datePosted: '2026-12-01T10:00:00Z',
          description: '<p>Lead the boutique.</p>',
          summary: 'Shorter summary.',
          department: 'retail-operations',
          industry: 'watches-horology',
          seniorityLevel: 'director',
          employmentType: 'full-time',
        },
      ],
      fetchedAt,
    );
    expect(job).toMatchObject({
      title: 'Global Retail Director',
      company: 'Example house',
      source: 'cerulean',
      url,
      location: 'Hong Kong',
      remote: false,
      body: 'Lead the boutique.',
      postedAt: '2026-12-01T10:00:00.000Z',
      tags: ['full-time', 'director', 'watches-horology', 'retail-operations'],
    });
    expect(job?.id).toBe(normalizeCerulean([{ ...row, title: 'Updated title' }], fetchedAt)[0]?.id);
  });

  it('allows missing optional fields and drops rows without a destination or title', () => {
    const jobs = normalizeCerulean(
      [
        { ...row, brand: {}, summary: 'Polish movements.' },
        { ...row, url: '' },
        { ...row, title: ' ' },
      ],
      fetchedAt,
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      body: 'Polish movements.',
      company: null,
      location: null,
      postedAt: null,
      salary: null,
      remote: false,
    });
  });

  it.each([
    ['€3,000–3,500/month', 36000, 42000, 'EUR'],
    ['€36,000/year', 36000, null, 'EUR'],
    ['Up to CHF 120,000/year', null, 120000, 'CHF'],
    ['$40–45/hour', null, null, null],
  ])('preserves %s and derives annual pay when the currency is clear', (pay, min, max, currency) => {
    const [job] = normalizeCerulean([{ ...row, pay: String(pay) }], fetchedAt);
    expect(job).toMatchObject({
      salary: pay,
      salaryMin: min,
      salaryMax: max,
      salaryCurrency: currency,
    });
  });
});
