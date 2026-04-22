'use strict';

/**
 * Todo agent handler.
 *
 * Pure domain logic — no imports. The platform runtime provides:
 *   eventType  — the event type string (e.g. 'todo.add-item:1')
 *   detail     — the event payload (without platform metadata)
 *   user       — { userId } of the user who sent the command
 *   store      — { get(id), put(item), remove(id), query() } scoped to this user's todo items
 *   emit       — emit(eventType, payload) — publishes a confirmed event back to EventBridge;
 *                the runtime attaches _user so the event-dispatcher routes it to AppSync
 *
 * Commands received → Confirmed events emitted:
 *   todo.add-item:1      → todo.item-created:1   (enriched: id, status, createdAt added by agent)
 *   todo.complete-item:1 → todo.item-completed:1  (enriched: status, completedAt added by agent)
 *   todo.delete-item:1   → todo.item-deleted:1
 *   todo.update-item:1   → todo.item-updated:1   (enriched: updatedAt added by agent)
 */
exports.handler = async ({ eventType, detail, user, store, emit }) => {
  if (eventType === 'todo.add-item:1') {
    const item = {
      id: crypto.randomUUID(),
      title: detail.title,
      description: detail.description || '',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    await store.put(item);
    await emit('todo.item-created:1', item);
    return;
  }

  if (eventType === 'todo.complete-item:1') {
    const item = await store.get(detail.id);
    if (!item) return;
    const updated = { ...item, status: 'completed', completedAt: new Date().toISOString() };
    await store.put(updated);
    await emit('todo.item-completed:1', { id: updated.id, status: updated.status, completedAt: updated.completedAt });
    return;
  }

  if (eventType === 'todo.delete-item:1') {
    await store.remove(detail.id);
    await emit('todo.item-deleted:1', { id: detail.id });
    return;
  }

  if (eventType === 'todo.update-item:1') {
    const item = await store.get(detail.id);
    if (!item) return;
    const updated = {
      ...item,
      title:       detail.title       !== undefined ? detail.title       : item.title,
      description: detail.description !== undefined ? detail.description : item.description,
      updatedAt:   new Date().toISOString(),
    };
    await store.put(updated);
    await emit('todo.item-updated:1', {
      id:          updated.id,
      title:       updated.title,
      description: updated.description,
      status:      updated.status,
      updatedAt:   updated.updatedAt,
    });
  }
};
