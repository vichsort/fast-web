// Cache das leituras do técnico no IndexedDB (offline.md: "Minhas O.S." abre sem sinal), um por usuário, no Dexie.
import type { DehydrateOptions, QueryClient } from '@tanstack/react-query';
import { type PersistedClient, type Persister, persistQueryClient } from '@tanstack/react-query-persist-client';
import { supabase } from '@/lib/supabase';
import { db } from '@/offline/db';

/** No máximo 3 dias sem sinal (offline.md, premissas). */
const MAX_AGE = 3 * 24 * 60 * 60 * 1000;

function dexiePersister(userId: string): Persister {
  return {
    async persistClient(client: PersistedClient) {
      // Depois do logout (clearUser), uma gravação atrasada não pode trazer o cache de volta.
      const { data } = await supabase.auth.getSession();
      if (data.session?.user.id !== userId) return;
      await db.cache.put({
        userId,
        value: JSON.stringify(keepLastGoodReads(client)),
        savedAt: new Date().toISOString(),
      });
    },
    async restoreClient() {
      const row = await db.cache.get(userId);
      return row ? (JSON.parse(row.value) as PersistedClient) : undefined;
    },
    async removeClient() {
      await db.cache.delete(userId);
    },
  };
}

/**
 * As leituras do técnico que já deram certo uma vez. Depois de uma falha (conectado sem dados), a consulta fica em
 * erro com a leitura anterior: ela continua na cópia, senão a próxima gravação a apaga.
 */
export const dehydrateOptions: DehydrateOptions = {
  shouldDehydrateQuery: (query) => query.queryKey[0] === 'technician' && query.state.data !== undefined,
};

/** Grava a leitura que falhou depois como a última leitura boa: com a hora dela e sem o erro. */
export function keepLastGoodReads(client: PersistedClient): PersistedClient {
  const queries = client.clientState.queries.map((query) =>
    query.state.status === 'error'
      ? {
          ...query,
          state: {
            ...query.state,
            status: 'success' as const,
            error: null,
            fetchFailureCount: 0,
            fetchFailureReason: null,
          },
        }
      : query,
  );
  return { ...client, clientState: { ...client.clientState, queries } };
}

/** Restaura e passa a gravar as leituras `['technician', …]` do usuário. Devolve [parar, restaurado]. */
export function persistTechnicianCache(queryClient: QueryClient, userId: string) {
  return persistQueryClient({
    queryClient,
    persister: dexiePersister(userId),
    maxAge: MAX_AGE,
    buster: userId,
    dehydrateOptions,
  });
}
