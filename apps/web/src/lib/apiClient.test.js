import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError } from './apiClient.js';

describe('apiClient', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('unwraps array inside data and provides resilient fallback properties', async () => {
    const rawItems = [{ id: '1', name: 'Item 1' }, { id: '2', name: 'Item 2' }];
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ status: 'success', data: rawItems, unreadCount: 3 }),
    });

    const res = await api.get('/test-endpoint');

    expect(Array.isArray(res)).toBe(true);
    expect(res).toHaveLength(2);
    expect(res[0].name).toBe('Item 1');
    // .data fallback for legacy callers
    expect(res.data).toEqual(res);
    // unreadCount preservation
    expect(res.unreadCount).toBe(3);
  });

  it('returns object payloads that do not have data envelope directly', async () => {
    const rawPayload = { label: { id: 'lbl-1', name: 'Bug', color: '#ff0000' } };
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => rawPayload,
    });

    const res = await api.get('/labels/lbl-1');

    expect(res).toBeDefined();
    expect(res.label).toBeDefined();
    expect(res.label.name).toBe('Bug');
  });

  it('throws ApiError on HTTP error status code', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({
        error: {
          code: 'NOT_FOUND',
          message: 'Workspace not found',
          details: [{ field: 'id', message: 'Not found' }],
        },
      }),
    });

    await expect(api.get('/workspaces/missing')).rejects.toThrow(ApiError);
  });

  it('throws ApiError with NETWORK_ERROR code on fetch network failure', async () => {
    global.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(api.get('/network-fail')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });
});
