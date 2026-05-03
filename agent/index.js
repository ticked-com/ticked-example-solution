'use strict';

/**
 * Solution agent library — injected into every agent zip at bundle time.
 *
 * Mirrors the platform agent library API. createAgent returns
 * { ticked, handler }:
 *
 *   const agent = require('./ticked-agent-sdk')
 *   const manifest = require('./manifest.json')
 *   const { ticked, handler } = agent.create(manifest)
 *
 *   ticked.on('ticked.todo.item-add:1', async (event) => {
 *     await ticked.putEntity('ticked.todo.item', { id: event.detail.id, ... }, event)
 *     await ticked.sendUserEvent('ticked.todo.item-added:1', { ... }, event)
 *   })
 *
 *   module.exports = { handler }
 *
 * Same shape as the view runtime in the browser: `ticked.on(type, handler)` to
 * react, `ticked.sendUserEvent(type, detail, event)` to publish.
 *
 * Handler receives a single `event` argument:
 *   event['detail-type']  — versioned event type
 *   event.source          — origin string from the wire envelope
 *   event.time            — ISO 8601 timestamp from the wire envelope
 *   event.detail          — domain payload
 *   event.user            — { userId, ... } from the verified JWT (or null)
 *   event.commandId       — client-generated correlation id (or null)
 *
 * `ticked` exposes the convenience helpers, each taking `event` last:
 *   ticked.getEntity(entityType, id, event)
 *   ticked.putEntity(entityType, item, event)
 *   ticked.deleteEntity(entityType, id, event)
 *   ticked.queryEntities(entityType, event)
 *   ticked.sendUserEvent(eventType, detail, event)
 *   ticked.onError(errorName, fn)
 *
 * Environment variables (set by the control plane when deploying the agent):
 *   AGENT_NAMESPACE   — solution namespace (e.g. "ticked.todo")
 *   AGENT_NAME        — agent name (e.g. "main")
 *   EVENT_BUS_NAME    — EventBridge bus name
 */

const {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  DeleteItemCommand,
  QueryCommand,
} = require('@aws-sdk/client-dynamodb');
const { marshall, unmarshall } = require('@aws-sdk/util-dynamodb');
const { EventBridgeClient, PutEventsCommand } = require('@aws-sdk/client-eventbridge');

const ddb = new DynamoDBClient({});
const eb  = new EventBridgeClient({});

// ── Entity store ──────────────────────────────────────────────────────────────

function strip({ pk, sk, ...item }) { return item; }

function dbGet(tableName, userId, id) {
  return ddb.send(new GetItemCommand({
    TableName: tableName,
    Key: marshall({ pk: userId, sk: id }),
  })).then(r => r.Item ? strip(unmarshall(r.Item)) : null);
}

function dbPut(tableName, userId, item) {
  const now = new Date().toISOString();
  const record = { pk: userId, sk: item.id, ...item, updatedAt: now, createdAt: item.createdAt || now };
  return ddb.send(new PutItemCommand({
    TableName: tableName,
    Item: marshall(record, { removeUndefinedValues: true }),
  })).then(() => strip(record));
}

function dbDelete(tableName, userId, id) {
  return ddb.send(new DeleteItemCommand({
    TableName: tableName,
    Key: marshall({ pk: userId, sk: id }),
  }));
}

function dbQuery(tableName, userId) {
  return ddb.send(new QueryCommand({
    TableName: tableName,
    KeyConditionExpression: 'pk = :pk',
    ExpressionAttributeValues: marshall({ ':pk': userId }),
  })).then(r => (r.Items || []).map(raw => strip(unmarshall(raw))));
}

// ── createAgent ───────────────────────────────────────────────────────────────

function createAgent({ name }) {
  const namespace = process.env.AGENT_NAMESPACE;
  const busName   = process.env.EVENT_BUS_NAME;
  const source    = `${namespace}.${name}`;
  const handlers  = {};

  const ticked = {
    on(eventType, fn) {
      handlers[eventType] = fn;
      return ticked;
    },

    getEntity: (entityType, id, event) =>
      dbGet(entityType, event.user?.userId, id),

    putEntity: (entityType, item, event) =>
      dbPut(entityType, event.user?.userId, item),

    deleteEntity: (entityType, id, event) =>
      dbDelete(entityType, event.user?.userId, id),

    queryEntities: (entityType, event) =>
      dbQuery(entityType, event.user?.userId),

    sendUserEvent: async (eventType, detail, event) => {
      console.log(`[${name}] sendUserEvent ${eventType}`);
      await eb.send(new PutEventsCommand({
        Entries: [{
          EventBusName: busName,
          Source:       source,
          DetailType:   eventType,
          Time:         new Date(),
          Detail: JSON.stringify({
            'detail-type': eventType,
            source,
            time:   new Date().toISOString(),
            detail,
            ...(event.commandId ? { commandId: event.commandId } : {}),
            _user:  event.user || null,
          }),
        }],
      }));
    },

    onError: (errorName, fn) => (err) => {
      if (err.name === errorName || (err.__type || '').endsWith(errorName)) return fn(err);
      throw err;
    },
  };

  function on(eventType, fn) {
    handlers[eventType] = fn;
    return ticked;
  }

  async function handler(rawEvent) {
    const eventType = rawEvent['detail-type'];
    const fn = handlers[eventType];
    if (!fn) return;

    const raw = rawEvent.detail || {};
    const event = {
      'detail-type': eventType,
      source:        rawEvent.source || null,
      time:          rawEvent.time   || null,
      detail:        raw.detail || {},
      user:          raw._user || null,
      commandId:     raw.commandId || null,
    };

    try {
      await fn(event);
    } catch (err) {
      console.error(`[${name}] error [${eventType}]:`, err);
      throw err;
    }
  }

  return { agent: { on, handler }, ticked, handler };
}

// Canonical: `const agent = require('./ticked-agent-sdk'); agent.create(manifest)`
// `createAgent` retained as a deprecated alias for one release.
module.exports = { create: createAgent, createAgent };
