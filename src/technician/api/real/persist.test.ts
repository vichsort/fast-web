import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query';
import { dehydrateOptions, keepLastGoodReads } from './persist';

/** O que o persister grava do cliente, e o que volta dele ao abrir. */
function persistAndRestore(queryClient: QueryClient) {
  const saved = keepLastGoodReads({
    timestamp: Date.now(),
    buster: '',
    clientState: dehydrate(queryClient, dehydrateOptions),
  });
  const restored = new QueryClient();
  hydrate(restored, JSON.parse(JSON.stringify(saved.clientState)));
  return restored;
}

describe('technician read cache', () => {
  const key = ['technician', 'orders'];

  it('keeps the last good read after a network failure ("connected" without data)', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await queryClient.fetchQuery({ queryKey: key, queryFn: () => ['order 1'] });
    const goodAt = queryClient.getQueryState(key)?.dataUpdatedAt;
    await queryClient
      .fetchQuery({ queryKey: key, queryFn: () => Promise.reject(new Error('network')) })
      .catch(() => {});
    expect(queryClient.getQueryState(key)?.status).toBe('error');

    const restored = persistAndRestore(queryClient);
    expect(restored.getQueryData(key)).toEqual(['order 1']);
    expect(restored.getQueryState(key)).toMatchObject({ status: 'success', error: null, dataUpdatedAt: goodAt });
  });

  it('does not save a read that never succeeded, nor reads from outside the technician', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await queryClient
      .fetchQuery({ queryKey: key, queryFn: () => Promise.reject(new Error('network')) })
      .catch(() => {});
    queryClient.setQueryData(['office', 'orders'], ['order of the office']);

    expect(persistAndRestore(queryClient).getQueryCache().getAll()).toHaveLength(0);
  });
});
