// Funções puras do técnico: juntam o que veio do servidor com o que está no aparelho (rascunhos, fila e recusas
// no Dexie) no formato que as telas leem (docs/screens-technician.md, queue.md).
import type { PhotoData } from '@/components/photos';
import { isOverdue } from '@/lib/order-detail';
import type { OrderDetail, PendingItem } from '@/lib/views';
import type { Draft, DraftPhoto, OrderSnapshot, QueueItem, QueueRefusal } from '@/offline/db';
import { photoAlerts } from '@/photos/alerts';
import type { MyOrder, ParticipantOption, TechOrder } from './api/types';

/** O que o aparelho guarda do usuário logado. */
export interface LocalState {
  userId: string;
  drafts: Draft[];
  photos: Pick<DraftPhoto, 'id' | 'draftId' | 'uploaded'>[];
  queue: QueueItem[];
  refusals: QueueRefusal[];
  /** O.S. já abertas neste aparelho. */
  seen: Set<string>;
}

/** Hora do início guardada no aparelho: o rascunho da tentativa ou, sem ele, o "iniciar" ainda na fila. */
function startedHere(orderId: string, local: LocalState): string | null {
  const attempt = local.drafts.find(
    (d) => d.orderId === orderId && d.supplementsExecutionId === null && d.state !== 'refused',
  );
  if (attempt?.clientStartedAt) return attempt.clientStartedAt;
  const start = local.queue.find((i) => i.orderId === orderId && i.type === 'start');
  return start?.type === 'start' ? start.payload.clientStartedAt : null;
}

/** Status com o efeito local: iniciada no aparelho (04, R1) conta como em execução até o servidor confirmar. */
function localStatus(order: Pick<OrderDetail, 'id' | 'status'>, local: LocalState): OrderDetail['status'] {
  if ((order.status === 'open' || order.status === 'rejected') && startedHere(order.id, local)) return 'in_progress';
  return order.status;
}

/** Quem pode constar como participante (04, R6): atribuído agora ou antes; quem envia primeiro. */
function participantOptions(order: OrderDetail, userId: string): ParticipantOption[] {
  const options = new Map<string, ParticipantOption>();
  for (const a of order.assignments) {
    const prev = options.get(a.user_id);
    options.set(a.user_id, {
      ...a.user,
      active: Boolean(prev?.active) || a.unassigned_at === null,
      isSelf: a.user_id === userId,
    });
  }
  return [...options.values()].sort((a, b) => Number(b.isSelf) - Number(a.isSelf));
}

export function toTechOrder(order: OrderDetail, local: LocalState, now: number): TechOrder {
  const status = localStatus(order, local);
  const materials = local.queue.find((i) => i.orderId === order.id && i.type === 'materials');
  const conflict = local.refusals.find(
    (r) => r.orderId === order.id && r.type === 'materials' && r.code === 'conflict',
  );
  return {
    ...order,
    status,
    overdue: isOverdue({ due_at: order.due_at, status }, now),
    materials_notes: materials?.type === 'materials' ? materials.payload.text : order.materials_notes,
    startedHere: startedHere(order.id, local),
    participantOptions: participantOptions(order, local.userId),
    conflict:
      conflict?.type === 'materials' ? { mine: conflict.payload.text ?? '', current: conflict.current ?? '' } : null,
  };
}

/** Envio novo (não complemento) desta O.S. ainda na fila do aparelho. */
function submissionQueued(orderId: string, local: LocalState): boolean {
  return local.queue.some(
    (i) =>
      i.orderId === orderId &&
      i.type === 'submit' &&
      local.drafts.some((d) => d.id === i.payload.draftId && d.supplementsExecutionId === null),
  );
}

/**
 * Na lista, o envio ainda no aparelho já conta como enviado: aguardando aprovação, fora de "A fazer" e sem atrasar
 * (03, R6), como o servidor deixará a O.S. quando ele chegar. Cancelada fica cancelada.
 */
export function toMyOrder(order: OrderDetail, local: LocalState, now: number): MyOrder {
  const queued = submissionQueued(order.id, local);
  const current = localStatus(order, local);
  const status = queued && current !== 'cancelled' && current !== 'approved' ? 'pending_approval' : current;
  const last = order.attempts.at(-1);
  return {
    ...order,
    status,
    overdue: isOverdue({ due_at: order.due_at, status }, now),
    is_new: !local.seen.has(order.id),
    rejection: status === 'rejected' && last?.review_status === 'rejected' ? last.review_comment : null,
    submission_queued: queued,
  };
}

const PRIORITY_RANK: Record<OrderDetail['priority'], number> = { urgent: 0, high: 1, normal: 2, low: 3 };

type ToDoKey = Pick<OrderDetail, 'order_number' | 'priority' | 'due_at' | 'overdue'>;

/** Ordem de "A fazer": atrasadas, prazo mais próximo (a prioridade desempata), sem prazo pela prioridade, número. */
export function sortToDo<T extends ToDoKey>(orders: T[]): T[] {
  const due = (o: ToDoKey) => (o.due_at ? Date.parse(o.due_at) : Number.POSITIVE_INFINITY);
  return [...orders].sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) ||
      due(a) - due(b) ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      a.order_number - b.order_number,
  );
}

/** O que Pendências mostra de uma O.S. que o servidor ainda manda (está no aparelho). */
export type OrderRef = {
  order_number: number;
  title: string;
  client_name: string | null;
  cancel_reason: string | null;
};

/**
 * Pendências (queue.md): itens da fila em ordem, depois os envios recusados e as recusas de início e materiais.
 * `sending`: o processador está rodando; o primeiro item pronto é o que está no ar. A O.S. que saiu do aparelho (o
 * técnico foi tirado dela) é nomeada pelo retrato guardado ao agir (`OrderSnapshot`), sem "Abrir".
 */
export function pendingItems(
  local: LocalState,
  orders: Map<string, OrderRef>,
  { now, sending }: { now: number; sending: boolean },
): PendingItem[] {
  const naming = (orderId: string, snapshot: OrderSnapshot | undefined, refusal: string | null = null) => {
    const server = orders.get(orderId);
    return {
      order_id: orderId,
      order_number: server?.order_number ?? snapshot?.number ?? 0,
      order_title: server?.title ?? snapshot?.title ?? '',
      client_name: server ? server.client_name : (snapshot?.clientName ?? null),
      on_device: server !== undefined,
      cancel_reason: refusal === 'order_closed' ? (server?.cancel_reason ?? null) : null,
    };
  };
  const queue = [...local.queue].sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  const heads = new Map<string, QueueItem>();
  for (const i of queue) if (!heads.has(i.orderId)) heads.set(i.orderId, i);
  const ready = (i: QueueItem) => i.state === 'pending' && heads.get(i.orderId) === i && i.nextAttemptAt <= now;
  const inFlight = sending ? queue.find(ready) : undefined;

  const fromQueue = queue.map((i): PendingItem => {
    const draft = i.type === 'submit' ? local.drafts.find((d) => d.id === i.payload.draftId) : undefined;
    const photos = draft ? local.photos.filter((p) => p.draftId === draft.id) : null;
    const state: PendingItem['state'] =
      i.state === 'blocked'
        ? 'blocked'
        : heads.get(i.orderId) !== i
          ? 'queued'
          : i.nextAttemptAt > now && i.attempts > 0
            ? 'waiting'
            : i === inFlight
              ? 'sending'
              : 'queued';
    return {
      id: `queue:${i.id}`,
      kind: i.type === 'submit' ? (draft?.supplementsExecutionId ? 'supplement' : 'submit') : i.type,
      state,
      ...naming(i.orderId, i.order ?? draft?.order),
      created_at: i.createdAt,
      next_attempt_at: i.nextAttemptAt > now ? new Date(i.nextAttemptAt).toISOString() : null,
      refusal: null,
      error: i.state === 'blocked' ? i.lastError : null,
      photos: photos ? { done: photos.filter((p) => p.uploaded).length, total: photos.length } : null,
      with_start: false,
      folded: [],
    };
  });

  const refusedDrafts = local.drafts
    .filter((d) => d.state === 'refused')
    .map(
      (d): PendingItem => ({
        id: `draft:${d.id}`,
        kind: d.supplementsExecutionId ? 'supplement' : 'submit',
        state: 'refused',
        ...naming(d.orderId, d.order, d.refusal),
        created_at: d.updatedAt,
        next_attempt_at: null,
        refusal: d.refusal,
        error: null,
        photos: null,
        with_start: false,
        folded: [],
      }),
    );

  const refusals = local.refusals.map(
    (r): PendingItem => ({
      id: `refusal:${r.id}`,
      kind: r.type,
      state: 'refused',
      ...naming(r.orderId, r.order, r.code),
      created_at: r.createdAt,
      next_attempt_at: null,
      refusal: r.code,
      error: null,
      photos: null,
      with_start: false,
      folded: [],
    }),
  );

  return foldStarts([...fromQueue, ...refusedDrafts, ...refusals]);
}

/**
 * O início e o envio da mesma O.S. são um serviço só: o início entra no cartão do envio (na fila com o da fila, recusado
 * com o recusado). Na fila, o início está à frente (Q2), e o cartão mostra o estado dele.
 */
function foldStarts(items: PendingItem[]): PendingItem[] {
  const group = (i: PendingItem) => (i.id.startsWith('queue:') ? 'queue' : 'refused');
  const folded = new Set<string>();
  const merged = items.map((target) => {
    if (target.kind !== 'submit') return target;
    const start = items.find(
      (s) => s.kind === 'start' && s.order_id === target.order_id && group(s) === group(target) && !folded.has(s.id),
    );
    if (!start) return target;
    folded.add(start.id);
    const ahead =
      group(target) === 'queue'
        ? { state: start.state, next_attempt_at: start.next_attempt_at, error: start.error }
        : {};
    return { ...target, ...ahead, with_start: true, folded: [start.id] };
  });
  return merged.filter((i) => !folded.has(i.id));
}

/** Pendências contadas por O.S.: com recusa ou bloqueio precisa do técnico; as outras só esperam no aparelho. */
export function pendingOrderCounts(items: Pick<PendingItem, 'order_id' | 'state'>[]) {
  const all = new Set(items.map((i) => i.order_id));
  const attention = new Set(items.filter((i) => i.state === 'refused' || i.state === 'blocked').map((i) => i.order_id));
  return { attention: attention.size, onDevice: all.size - attention.size, total: all.size };
}

/** Alertas das fotos do rascunho, calculados como o doc 04 manda (src/photos/alerts.ts). */
export function withAlerts(photos: PhotoData[], startedAt: string | null): PhotoData[] {
  return photos.map((p) => ({
    ...p,
    alerts: photoAlerts({ source: p.source, capturedAt: p.captured_at }, { clientStartedAt: startedAt }),
  }));
}

/** F9 (photos.md): a foto abre pelo arquivo guardado no aparelho quando há; senão pela URL assinada. */
export function withLocalPhotos<A extends { photos: PhotoData[]; supplements: { photos: PhotoData[] }[] }>(
  attempts: A[],
  localUrl: (photoId: string) => string | null,
): A[] {
  const swap = (photos: PhotoData[]) => photos.map((p) => ({ ...p, url: localUrl(p.id) ?? p.url }));
  return attempts.map((a) => ({
    ...a,
    photos: swap(a.photos),
    supplements: a.supplements.map((s) => ({ ...s, photos: swap(s.photos) })),
  }));
}

/** Dias que a O.S. aprovada ou cancelada fica na lista do técnico (docs/decisions.md, Telas do técnico). */
export const CLOSED_VISIBLE_DAYS = 7;
const CLOSED_STATUSES: readonly string[] = ['approved', 'cancelled'];

/** Início da janela das encerradas: `updated_at` é a hora do fechamento (nada muda a O.S. depois dele). */
export function closedCutoff(now: number): string {
  return new Date(now - CLOSED_VISIBLE_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** Em andamento, sempre; aprovada ou cancelada, só nos 7 dias depois do fechamento. */
export function inTechnicianList(o: Pick<OrderDetail, 'status' | 'updated_at'>, now: number): boolean {
  return !CLOSED_STATUSES.includes(o.status) || o.updated_at >= closedCutoff(now);
}

/**
 * Aviso depois de "Enviar" (execução e complemento). O real sempre enfileira (queue.md, Q4). "Com sinal" é só o
 * último pedido que deu certo (Q7): até a resposta, o aviso diz que o envio ficou guardado e sobe sozinho, sem
 * afirmar que já está subindo. Sem sinal conhecido, que entrou na fila.
 */
export function sendNotice(result: 'sent' | 'queued', offline: boolean): 'sentToast' | 'queuedToast' | 'storedToast' {
  if (result === 'sent') return 'sentToast';
  return offline ? 'queuedToast' : 'storedToast';
}

/** Rascunho com o que enviar: foto ou texto. O "Iniciar" sozinho também cria um, vazio (actions.ts, start). */
export function draftHasContent(draft: { description: string; photos: unknown[] } | null): boolean {
  return draft !== null && (draft.photos.length > 0 || draft.description.trim() !== '');
}

/** O que o envio da execução vira no servidor: tentativa nova, complemento, complemento tardio ou anulado. */
export type ExecutionOutcome = 'attempt' | 'supplement' | 'lateSupplement' | 'voided';

/**
 * A execução aceita tentativa nova em open, in_progress e rejected (04, R2). Nos outros status, só o rascunho que já
 * estava no aparelho, que o servidor recebe como complemento (R4), complemento tardio (R11) ou anulado (R19): nenhuma
 * prova fica presa no aparelho. Com um envio já na fila, nada. `null`: a execução não abre.
 */
export function executionOutcome(
  status: OrderDetail['status'],
  { hasDraft, queuedSubmit }: { hasDraft: boolean; queuedSubmit: boolean },
): ExecutionOutcome | null {
  if (queuedSubmit) return null;
  if (status === 'open' || status === 'in_progress' || status === 'rejected') return 'attempt';
  if (!hasDraft) return null;
  if (status === 'pending_approval') return 'supplement';
  if (status === 'approved') return 'lateSupplement';
  return 'voided';
}

/**
 * Aviso do "Atualizar" pelo resultado, nunca pelo pedido: lista nova com a hora dela; sem sinal (ou a leitura falhou), a
 * hora da lista que continua na tela. `lastSyncAt`: a hora da lista na tela depois da tentativa.
 */
export function refreshNotice({
  offline,
  failed,
  lastSyncAt,
}: {
  offline: boolean;
  failed: boolean;
  lastSyncAt: string | null;
}): { key: 'refreshedAt' | 'refreshOffline' | 'refreshOfflineNever'; time: string | null } {
  if (!offline && !failed) return { key: 'refreshedAt', time: lastSyncAt };
  return lastSyncAt ? { key: 'refreshOffline', time: lastSyncAt } : { key: 'refreshOfflineNever', time: null };
}
