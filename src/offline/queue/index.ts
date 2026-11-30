// Fila offline do técnico (docs/queue.md). Sem React e sem DOM: roda na página e no service worker (Q11).

export { ApiError, type ErrorClass } from '@/lib/errors';
export type { Clock, PhotoRef, QueueApi, QueueLock } from './api';
export { clearUser, dismissRefusal, listRefusals, pendingCount, retryBlocked } from './device';
export { enqueueMaterials, enqueueStart, enqueueStrandedDrafts, enqueueSubmit } from './enqueue';
export { QUEUE_LOCK_NAME, webLock } from './lock';
export { processQueue, type QueueDeps, type QueueStatus, wakeNetworkWaits } from './processor';
export { createSupabaseQueueApi, type QueueApiOptions, type QueueSupabaseClient } from './supabase-api';
export { type PassResult, QUEUE_CHANNEL, type QueueMessage, runPass, SYNC_TAG, syncInWorker } from './sync';
