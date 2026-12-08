// Funções puras do escritório: montam as views das listas a partir das linhas do banco (select com relações
// embutidas) e filtram como as telas pedem. Valem para os dados reais e para os de exemplo. A O.S. completa é
// montada em src/lib/order-detail.ts, comum ao técnico.
import { ACTIVE_ORDER_STATUSES } from '@/lib/enums';
import { ApiError, classifyRpcError, type RpcError } from '@/lib/errors';
import { calendarDay } from '@/lib/format';
import { phoneDigits } from '@/lib/input';
import { isOverdue } from '@/lib/order-detail';
import type {
  Assignment,
  ClientAddress,
  ClientListItem,
  ClientWithPrivate,
  ExecutionView,
  MemberView,
  OfficeOrderListItem,
  OrderFilters,
  OrderQuery,
  PersonRef,
  ServiceOrder,
} from '@/lib/views';

/**
 * Linha de `service_orders` da lista do escritório (ORDER_LIST_SELECT em api/supabase.ts): só as colunas da tabela,
 * sem execuções nem fotos; `late` são só os complementos tardios sem ciência, filtrados no banco.
 */
export interface OrderListRow extends Omit<OfficeOrderListItem, 'assignees' | 'overdue' | 'late_supplements_unseen'> {
  assignments: (Pick<Assignment, 'unassigned_at'> & { user: PersonRef })[];
  late: { id: string }[];
}

/** Linha de `clients` com os endereços e o status das O.S. (CLIENT_SELECT em api/supabase.ts). */
export interface ClientRow extends ClientWithPrivate {
  addresses: ClientAddress[];
  orders: Pick<ServiceOrder, 'status'>[];
}

/** Linha da lista de O.S. como a tabela lê. */
export function toOrderListItem(row: OrderListRow, now: number): OfficeOrderListItem {
  const { assignments, late, ...order } = row;
  return {
    ...order,
    assignees: assignments.filter((a) => a.unassigned_at === null).map((a) => a.user),
    overdue: isOverdue(row, now),
    late_supplements_unseen: late.length,
  };
}

/** Filtros da lista de O.S. (03, "Filtrar") sobre a view já montada. */
export function orderMatches(o: OfficeOrderListItem, f: OrderFilters, timeZone: string): boolean {
  if (f.search) {
    const q = f.search.trim().toLowerCase().replace(/^#/, '');
    const hay =
      `${o.order_number} ${String(o.order_number).padStart(4, '0')} ${o.title} ${o.client.name} ${o.client.trade_name ?? ''}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
  }
  if (f.status?.length && !f.status.includes(o.status)) return false;
  if (f.priority?.length && !f.priority.includes(o.priority)) return false;
  if (f.service_type?.length && !f.service_type.includes(o.service_type)) return false;
  if (f.technician_id && !o.assignees.some((a) => a.id === f.technician_id)) return false;
  if (f.client_id && o.client_id !== f.client_id) return false;
  if (f.due_from || f.due_to) {
    if (!o.due_at) return false;
    const day = calendarDay(o.due_at, timeZone);
    if (f.due_from && day < f.due_from) return false;
    if (f.due_to && day > f.due_to) return false;
  }
  if (f.overdue && !o.overdue) return false;
  if (f.unassigned && (o.assignees.length > 0 || !ACTIVE_ORDER_STATUSES.includes(o.status))) return false;
  return true;
}

const QUERY_FILTERS = ['status', 'priority', 'service_type', 'client_id', 'overdue'] as const;

/**
 * Separa os filtros da lista de O.S.: `query` é o que o banco aplica (a chave do cache e o pedido à API); `local`, o
 * que filtra a lista já trazida (`orderMatches`). Vazios saem, para filtro vazio e ausente darem a mesma chave.
 */
export function splitOrderFilters(filters: OrderFilters): { query: OrderQuery; local: OrderFilters } {
  const query: Record<string, unknown> = {};
  const local: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    ((QUERY_FILTERS as readonly string[]).includes(key) ? query : local)[key] = value;
  }
  return { query, local };
}

/** Cliente como a lista mostra: principal ativo, endereços ativos e O.S. em andamento (02, R7). */
export function toClientListItem(row: ClientRow): ClientListItem {
  const { addresses, orders, ...client } = row;
  const active = addresses.filter((a) => a.deleted_at === null);
  return {
    ...client,
    primary_address: active.find((a) => a.is_primary) ?? null,
    address_count: active.length,
    open_orders: orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status)).length,
  };
}

/** Busca de clientes: parte do nome ou do fantasia (sem caixa), ou dígitos do telefone ou do CPF/CNPJ. */
export function clientMatches(
  c: Pick<ClientWithPrivate, 'name' | 'trade_name' | 'phone' | 'private'>,
  search: string,
): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  if (`${c.name} ${c.trade_name ?? ''}`.toLowerCase().includes(q)) return true;
  const digits = q.replace(/\D/g, '');
  if (!digits) return false;
  return phoneDigits(c.phone ?? '').includes(digits) || (c.private?.document ?? '').includes(digits);
}

/** Falha de um update direto: CHECK, UNIQUE e NOT NULL são dado fora da regra (errors.md, `invalid_input`). */
export function directWriteError(error: RpcError, status: number): ApiError {
  if (['23514', '23505', '23502'].includes(error.code ?? '')) {
    return new ApiError('rule', 'invalid_input', error.message);
  }
  return classifyRpcError(error, status);
}

/** Texto do endereço copiado na O.S. (03, R3). */
export function addressText(
  a: Pick<ClientAddress, 'street' | 'number' | 'complement' | 'district' | 'city' | 'state' | 'zip_code' | 'reference'>,
): string {
  const clean = (v: string | null) => (v && v.trim() !== '' ? v.trim() : null);
  const zip = clean(a.zip_code);
  const parts = [
    [clean(a.street), clean(a.number), clean(a.complement)].filter(Boolean).join(', '),
    clean(a.district),
    `${a.city}/${a.state.toUpperCase()}`,
    zip ? `CEP ${zip.slice(0, 5)}-${zip.slice(5)}` : null,
  ].filter(Boolean);
  const reference = clean(a.reference);
  return parts.join(' - ') + (reference ? ` (${reference})` : '');
}

/** Maior `received_at` entre os complementos da tentativa (o `p_seen_until` da revisão). */
export function seenUntil(supplements: Pick<ExecutionView, 'received_at'>[]): string | null {
  return supplements.reduce<string | null>(
    (max, x) => (max === null || x.received_at > max ? x.received_at : max),
    null,
  );
}

/**
 * A dupla pode estar trabalhando sem sinal (o servidor só sabe do início que já chegou): em execução ou refazendo.
 * Cancelar aí registra sem revisão o envio que ainda vier (04, R19); o Cancelar avisa.
 */
export function mayHaveOfflineWork(order: Pick<OfficeOrderListItem, 'status'>): boolean {
  return order.status === 'in_progress' || order.status === 'rejected';
}

/** Quem sai da O.S. enquanto a dupla pode estar trabalhando sem sinal: o envio dele será recusado (`not_assigned`). */
export function leavingWhileWorking(
  order: Pick<OfficeOrderListItem, 'status' | 'assignees'>,
  ids: string[],
): PersonRef[] {
  return mayHaveOfflineWork(order) ? order.assignees.filter((a) => !ids.includes(a.id)) : [];
}

export type MemberState = 'active' | 'pending' | 'declined' | 'removed';

/** Estado do vínculo na lista de membros (06): a remoção vale sobre o estado do convite. */
export function memberState(m: Pick<MemberView, 'status' | 'deleted_at'>): MemberState {
  if (m.deleted_at) return 'removed';
  if (m.status === 'pending') return 'pending';
  if (m.status === 'declined') return 'declined';
  return 'active';
}

/**
 * Nome e email de um membro: os digitados no convite até o aceite (06, R9), inclusive de quem foi removido e convidado
 * de novo; depois, o nome do perfil, sem email (o email fica no Auth).
 */
export function memberIdentity(m: Pick<MemberView, 'status' | 'profile' | 'invite'>): {
  name: string;
  email: string | null;
} {
  if (m.status !== 'accepted')
    return { name: m.invite?.full_name ?? m.profile?.full_name ?? '—', email: m.invite?.email ?? null };
  return { name: m.profile?.full_name ?? m.invite?.full_name ?? '—', email: null };
}
