'use strict';

/**
 * Todo agent handler.
 *
 * Uses the platform agent library (injected as ./agent at bundle time).
 * Providers develop against a local stub; the bundler swaps it for the real lib.
 *
 * Handler receives a single `event` argument:
 *   event.detail   — domain payload from the wire envelope
 *   event.user     — { userId } of the user who sent the command
 *   event.time     — ISO 8601 timestamp from the envelope
 *   event.source   — origin of the wire event
 *   event.commandId— client correlation id (or null)
 *
 * `ticked` is a helper bound to this agent's bus + provenance:
 *   ticked.on(type, handler)        — register a handler for an event type
 *   ticked.getEntity / putEntity / deleteEntity / queryEntities — DynamoDB store
 *   ticked.sendUserEvent — publishes a confirmed event back to EventBridge + AppSync
 *
 * The shape mirrors the view runtime (`ticked.on` / `ticked.sendUserEvent`)
 * exactly. Agent helpers take the current `event` as the last positional arg.
 */

const { createAgent } = require('./agent');
const manifest        = require('./manifest.json');

const { ticked, handler } = createAgent(manifest);

ticked.on('ticked.todo.item-add:1', async (event) => {
  const item = {
    id:          event.detail.id,
    title:       event.detail.title,
    description: event.detail.description || '',
    status:      'pending',
    createdAt:   new Date().toISOString(),
  };
  await ticked.putEntity('ticked.todo.item', item, event);
  await ticked.sendUserEvent('ticked.todo.item-added:1', item, event);
});

ticked.on('ticked.todo.item-complete:1', async (event) => {
  const item = await ticked.getEntity('ticked.todo.item', event.detail.id, event);
  if (!item) return;
  const updated = { ...item, status: 'completed', completedAt: new Date().toISOString() };
  await ticked.putEntity('ticked.todo.item', updated, event);
  await ticked.sendUserEvent('ticked.todo.item-completed:1', {
    id: updated.id, status: updated.status, completedAt: updated.completedAt,
  }, event);
});

ticked.on('ticked.todo.item-delete:1', async (event) => {
  await ticked.deleteEntity('ticked.todo.item', event.detail.id, event);
  await ticked.sendUserEvent('ticked.todo.item-deleted:1', { id: event.detail.id }, event);
});

ticked.on('ticked.todo.item-update:1', async (event) => {
  const item = await ticked.getEntity('ticked.todo.item', event.detail.id, event);
  if (!item) return;
  const updated = {
    ...item,
    title:       event.detail.title       !== undefined ? event.detail.title       : item.title,
    description: event.detail.description !== undefined ? event.detail.description : item.description,
  };
  await ticked.putEntity('ticked.todo.item', updated, event);
  await ticked.sendUserEvent('ticked.todo.item-updated:1', {
    id: updated.id, title: updated.title, description: updated.description,
    status: updated.status, updatedAt: updated.updatedAt,
  }, event);
});

module.exports = { handler };
