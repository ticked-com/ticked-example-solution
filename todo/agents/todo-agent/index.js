'use strict';

/**
 * Todo agent handler.
 *
 * Uses the platform agent library (injected as ./agent at bundle time).
 * Providers develop against a local stub; the bundler swaps it for the real lib.
 *
 * context.detail   — domain payload from the event
 * context.user     — { userId } of the user who sent the command
 * context.putEntity / getEntity / deleteEntity / queryEntities — DynamoDB store
 * context.sendUserEvent — publishes a confirmed event back to EventBridge + AppSync
 */

const { createAgent } = require('./agent');

const agent = createAgent({ name: 'todo-agent' });

agent.on('ticked.todo.item-add:1', async (context) => {
  const item = {
    id: crypto.randomUUID(),
    title: context.detail.title,
    description: context.detail.description || '',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  await context.putEntity('ticked.todo.item', item);
  await context.sendUserEvent('ticked.todo.item-added:1', item);
});

agent.on('ticked.todo.item-complete:1', async (context) => {
  const item = await context.getEntity('ticked.todo.item', context.detail.id);
  if (!item) return;
  const updated = { ...item, status: 'completed', completedAt: new Date().toISOString() };
  await context.putEntity('ticked.todo.item', updated);
  await context.sendUserEvent('ticked.todo.item-completed:1', {
    id: updated.id, status: updated.status, completedAt: updated.completedAt,
  });
});

agent.on('ticked.todo.item-delete:1', async (context) => {
  await context.deleteEntity('ticked.todo.item', context.detail.id);
  await context.sendUserEvent('ticked.todo.item-deleted:1', { id: context.detail.id });
});

agent.on('ticked.todo.item-update:1', async (context) => {
  const item = await context.getEntity('ticked.todo.item', context.detail.id);
  if (!item) return;
  const updated = {
    ...item,
    title:       context.detail.title       !== undefined ? context.detail.title       : item.title,
    description: context.detail.description !== undefined ? context.detail.description : item.description,
  };
  await context.putEntity('ticked.todo.item', updated);
  await context.sendUserEvent('ticked.todo.item-updated:1', {
    id: updated.id, title: updated.title, description: updated.description,
    status: updated.status, updatedAt: updated.updatedAt,
  });
});

module.exports = { handler: agent.handler };
