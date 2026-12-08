// Leituras do técnico: o servidor (com o cache persistido para abrir sem sinal) mais o que está no aparelho.
import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { invokeFunction } from '@/lib/edge-functions';
import { ApiError, classifyRpcError } from '@/lib/errors';
import { clientLabel } from '@/lib/format';
import { type OrderRow, toOrderDetail } from '@/lib/order-detail';
import { photoUrls } from '@/lib/orders-query';
import { supabase } from '@/lib/supabase';
import type { OrderDetail, PendingItem, SyncState } from '@/lib/views';
import { db } from '@/offline/db';
import { enqueueStrandedDrafts } from '@/offline/queue';
import { pruneSeenPhotos, saveSeenPhotos } from '@/offline/seen-photos';
import {
  closedCutoff,
  inTechnicianList,
  pendingItems,
  toMyOrder,
  toTechOrder,
  withAlerts,
  withLocalPhotos,
} from '../../derive';
import type { Draft, MyOrder, Read, TechOrder, TechSession } from '../types';
import { current } from './context';
import { parseDraftKey, photoData, seenPhotoUrl, useLocal } from './local';
import { markOnline, queued, useRunner } from './runner';
import { TECHNICIAN_ORDER_SELECT } from './select';

/** Leitura que marca o sinal: deu certo, há sinal; falhou por rede, não há (Q7). */
async function track<T>(read: () => Promise<T>): Promise<T> {
  try {
    const value = await read();
    markOnline(true);
    return value;
  } catch (error) {
    if (error instanceof ApiError && error.errorClass === 'network') markOnline(false);
    throw error;
  }
}

async function fetchOrders(): Promise<OrderDetail[]> {
  const { data, error, status } = await supabase
    .from('service_orders')
    .select(TECHNICIAN_ORDER_SELECT)
    // Encerradas só nos últimos 7 dias (inTechnicianList); a lista e o cache não crescem sem fim.
    .or(`status.in.(open,in_progress,pending_approval,rejected),updated_at.gte.${closedCutoff(Date.now())}`)
    .order('order_number', { ascending: false });
  if (error) throw classifyRpcError(error, status);
  const now = Date.now();
  // O RLS mostra só as O.S. com atribuição ativa do técnico (03, R14).
  const rows = data as unknown as OrderRow[];
  // F10: as fotos guardadas saem junto com a O.S.
  void pruneSeenPhotos(
    db,
    current().userId,
    rows.map((r) => r.id),
  );
  // O rascunho de uma O.S. que saiu do aparelho não fica preso nele: vai à fila, e o servidor decide (queue.md).
  void enqueueStrandedDrafts(db, { userId: current().userId, orderIds: rows.map((r) => r.id) }).then((count) => {
    if (count > 0) queued();
  });
  return rows.map((row) => toOrderDetail(row, now));
}

async function download(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`photo download ${response.status}`);
  return response.blob();
}

async function fetchOrder(id: string): Promise<OrderDetail | null> {
  const { data, error, status } = await supabase
    .from('service_orders')
    .select(TECHNICIAN_ORDER_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw classifyRpcError(error, status);
  if (!data) return null;
  const row = data as unknown as OrderRow;
  let urls = new Map<string, string>();
  try {
    urls = await photoUrls(
      row.executions.flatMap((e) => e.photos.map((p) => p.id)),
      invokeFunction,
    );
  } catch (error) {
    if (!(error instanceof ApiError) || !['network', 'server'].includes(error.errorClass)) throw error;
  }
  // F8: guarda como arquivo, em segundo plano, as fotos que ainda não estão no aparelho.
  void saveSeenPhotos(db, {
    userId: current().userId,
    orderId: id,
    photos: [...urls].map(([photoId, url]) => ({ id: photoId, url })),
    download,
  });
  return toOrderDetail(row, Date.now(), urls);
}

export const ordersKey = ['technician', 'orders'] as const;
export const orderKey = (id: string) => ['technician', 'order', id] as const;

export function useTechSession(): Read<TechSession> {
  const { userId, companyId, role } = current();
  return useQuery({
    queryKey: ['technician', 'session', userId],
    queryFn: () =>
      track(async () => {
        const [profile, company] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', userId).single(),
          supabase.from('companies').select('*').eq('id', companyId).single(),
        ]);
        if (profile.error) throw classifyRpcError(profile.error, profile.status);
        if (company.error) throw classifyRpcError(company.error, company.status);
        return { profile: profile.data, company: company.data, role };
      }),
  });
}

export function useTimeZone(): string {
  return useTechSession().data?.company.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function useServerOrders() {
  return useQuery({ queryKey: ordersKey, queryFn: () => track(fetchOrders) });
}

export function useMyOrders(): Read<MyOrder[]> {
  const query = useServerOrders();
  const local = useLocal();
  const data = React.useMemo(() => {
    if (!query.data || !local) return undefined;
    // O cache pode ser de dias atrás: a janela das encerradas vale também para ele.
    const now = Date.now();
    return query.data.filter((o) => inTechnicianList(o, now)).map((o) => toMyOrder(o, local, now));
  }, [query.data, local]);
  return { ...query, data, isPending: query.isPending || !local };
}

export function useTechOrder(orderId: string): Read<TechOrder | null> {
  const list = useServerOrders();
  const query = useQuery({
    queryKey: orderKey(orderId),
    queryFn: () => track(() => fetchOrder(orderId)),
    // Sem sinal e sem o detalhe em cache, mostra o que a lista trouxe (sem URLs de foto).
    placeholderData: () => list.data?.find((o) => o.id === orderId),
  });
  // Leitura que falhou sem nada guardado do detalhe: também a da lista (o placeholder só vale enquanto espera).
  const server = query.data === undefined && query.isError ? list.data?.find((o) => o.id === orderId) : query.data;
  const local = useLocal();
  const data = React.useMemo(() => {
    if (server === undefined || !local) return undefined;
    if (!server) return null;
    const order = toTechOrder(server, local, Date.now());
    return { ...order, attempts: withLocalPhotos(order.attempts, seenPhotoUrl) };
  }, [server, local]);
  return { ...query, data, isPending: (query.isPending && !query.isPlaceholderData) || !local };
}

export function usePendingItems(): Read<PendingItem[]> {
  const local = useLocal();
  const orders = useServerOrders().data;
  const runner = useRunner();
  const data = React.useMemo(() => {
    if (!local) return undefined;
    const refs = new Map(
      (orders ?? []).map((o) => [
        o.id,
        {
          order_number: o.order_number,
          title: o.title,
          client_name: clientLabel(o.client),
          cancel_reason: o.cancel_reason,
        },
      ]),
    );
    return pendingItems(local, refs, { now: Date.now(), sending: runner.running });
  }, [local, orders, runner.running]);
  return {
    data,
    isPending: !local,
    isError: false,
    isFetching: runner.running,
    refetch: async () => ({ isError: false, dataUpdatedAt: Date.now() }),
  };
}

export function useQueueDraft(itemId: string): Pick<Draft, 'description' | 'photos'> | null {
  const local = useLocal();
  if (!local) return null;
  const [kind, id] = itemId.split(':');
  const item = kind === 'queue' ? local.queue.find((i) => String(i.id) === id) : undefined;
  const draftId = item?.type === 'submit' ? item.payload.draftId : kind === 'draft' ? id : null;
  const draft = draftId ? local.drafts.find((d) => d.id === draftId) : undefined;
  if (!draft) return null;
  const photos = local.photoRows.filter((p) => p.draftId === draft.id).map(photoData);
  return { description: draft.description, photos: withAlerts(photos, draft.clientStartedAt) };
}

export function useDraft(key: string): Draft | null {
  const local = useLocal();
  if (!local) return null;
  const { orderId, attemptId } = parseDraftKey(key);
  const draft = local.drafts.find(
    (d) => d.orderId === orderId && d.supplementsExecutionId === attemptId && d.state === 'editing',
  );
  if (!draft) return null;
  const photos = local.photoRows
    .filter((p) => p.draftId === draft.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(photoData);
  return {
    startedAt: draft.clientStartedAt,
    description: draft.description,
    participants: draft.participants,
    photos,
  };
}

export function useSyncStatus(): SyncState | undefined {
  const runner = useRunner();
  const orders = useServerOrders();
  const pending = usePendingItems().data;
  if (!pending) return undefined;
  const fetchedAt = orders.dataUpdatedAt ? new Date(orders.dataUpdatedAt).toISOString() : null;
  const last =
    [fetchedAt, runner.lastSyncAt]
      .filter((v): v is string => v !== null)
      .sort()
      .at(-1) ?? null;
  return {
    last_sync_at: last,
    pending: pending.filter((i) => ['sending', 'waiting', 'queued'].includes(i.state)).length,
    blocked: pending.filter((i) => i.state === 'blocked').length,
    online: runner.online,
    syncing: runner.running,
    needs_login: runner.status?.kind === 'needs_login',
  };
}
