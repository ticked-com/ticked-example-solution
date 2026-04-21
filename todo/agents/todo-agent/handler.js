'use strict';

/**
 * Todo agent handler.
 *
 * Pure domain logic — no imports. The platform provides:
 *   eventType  — the event type string (e.g. 'todo.item-created:1')
 *   detail     — the event payload (without platform metadata)
 *   user       — { userId } of the user who sent the event
 *   store      — { get(id), put(item), remove(id) } scoped to this user's todo items
 */
exports.handler = async ({ eventType, detail, user, store }) => {
  if (eventType === 'todo.item-created:1') {
    await store.put({
      id: detail.id,
      title: detail.title,
      description: detail.description || '',
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    return;
  }

  if (eventType === 'todo.item-completed:1') {
    const item = await store.get(detail.id);
    if (!item) return;
    await store.put({
      ...item,
      status: 'completed',
      completedAt: detail.completedAt || new Date().toISOString(),
    });
    return;
  }

  if (eventType === 'todo.item-deleted:1') {
    await store.remove(detail.id);
  }
};
