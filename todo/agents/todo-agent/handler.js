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

agent.on('todo.add-item:1', async (context) => {
  console.log(JSON.stringify(context.detail));
  console.log(JSON.stringify(context));
  const item = {
    id: crypto.randomUUID(),
    title: context.detail.title,
    description: context.detail.description || '',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  await context.putEntity('todo.item', item);
  await context.sendUserEvent('todo.item-created:1', item);
});

agent.on('todo.complete-item:1', async (context) => {
  const item = await context.getEntity('todo.item', context.detail.id);
  if (!item) return;
  const updated = { ...item, status: 'completed', completedAt: new Date().toISOString() };
  await context.putEntity('todo.item', updated);
  await context.sendUserEvent('todo.item-completed:1', {
    id: updated.id, status: updated.status, completedAt: updated.completedAt,
  });
});

agent.on('todo.delete-item:1', async (context) => {
  await context.deleteEntity('todo.item', context.detail.id);
  await context.sendUserEvent('todo.item-deleted:1', { id: context.detail.id });
});

agent.on('todo.update-item:1', async (context) => {
  const item = await context.getEntity('todo.item', context.detail.id);
  if (!item) return;
  const updated = {
    ...item,
    title:       context.detail.title       !== undefined ? context.detail.title       : item.title,
    description: context.detail.description !== undefined ? context.detail.description : item.description,
  };
  await context.putEntity('todo.item', updated);
  await context.sendUserEvent('todo.item-updated:1', {
    id: updated.id, title: updated.title, description: updated.description,
    status: updated.status, updatedAt: updated.updatedAt,
  });
});

module.exports = { handler: agent.handler };
