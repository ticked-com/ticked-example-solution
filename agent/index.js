'use strict';

/**
 * Solution agent library — injected into every agent zip at bundle time.
 *
 * Provides createAgent() with the same API as the platform agent library.
 * Solution handlers require('./agent') and use context.detail, context.putEntity,
 * context.sendUserEvent, etc. — identical pattern to platform agents.
 *
 * The bundler swaps any local stub for this file when creating the agent zip.
 *
 * EventBridge Detail structure (set by the event-api, read here):
 *   {
 *     'detail-type': 'todo.add-item:1',
 *     source:        'ticked/web',
 *     detail:        { title, description, ... },   ← domain payload
 *     _user:         { userId, email, ... },
 *     _tenant:       { orgId, tenantId },
 *   }
 *
 * context.detail = raw.detail — mirrors platform context.js exactly.
 *
 * Environment variables (set by the control plane when deploying the agent):
 *   AGENT_NAMESPACE   — solution namespace (e.g. "todo")
 *   AGENT_NAME        — agent name       (e.g. "todo-agent")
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

function buildStore(tableName, userId) {
  function strip({ pk, sk, ...item }) { return item; }

  return {
    async get(id) {
      const result = await ddb.send(new GetItemCommand({
        TableName: tableName,
        Key: marshall({ pk: userId, sk: id }),
      }));
      return result.Item ? strip(unmarshall(result.Item)) : null;
    },

    async put(item) {
      const now    = new Date().toISOString();
      const record = {
        pk: userId,
        sk: item.id,
        ...item,
        updatedAt: now,
        createdAt: item.createdAt || now,
      };
      await ddb.send(new PutItemCommand({
        TableName: tableName,
        Item: marshall(record, { removeUndefinedValues: true }),
      }));
      return strip(record);
    },

    async remove(id) {
      await ddb.send(new DeleteItemCommand({
        TableName: tableName,
        Key: marshall({ pk: userId, sk: id }),
      }));
    },

    async query() {
      const result = await ddb.send(new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: marshall({ ':pk': userId }),
      }));
      return (result.Items || []).map(raw => strip(unmarshall(raw)));
    },
  };
}

// ── Event publisher ───────────────────────────────────────────────────────────

function buildPublisher({ user, source }) {
  const busName = process.env.EVENT_BUS_NAME;

  return {
    async sendUserEvent(eventType, detail) {
      console.log(`[agent] sendUserEvent ${eventType}`);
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
            _user:  user,
          }),
        }],
      }));
    },
  };
}

// ── Context ───────────────────────────────────────────────────────────────────

function buildContext({ event, namespace, agentName }) {
  const raw       = event.detail || {};
  const user      = raw._user    || null;
  const detail    = raw.detail   || {};
  const eventType = event['detail-type'] || '';
  const userId    = user?.userId;
  const source    = `ticked.${namespace}.${agentName}`;
  const publisher = buildPublisher({ user, source });

  const stores = {};
  function storeFor(entityType) {
    return (stores[entityType] ??= buildStore(entityType, userId));
  }

  return {
    user,
    detail,
    eventType,
    putEntity:     (entityType, item) => storeFor(entityType).put(item),
    getEntity:     (entityType, id)   => storeFor(entityType).get(id),
    deleteEntity:  (entityType, id)   => storeFor(entityType).remove(id),
    queryEntities: (entityType)       => storeFor(entityType).query(),
    sendUserEvent: (type, payload)    => publisher.sendUserEvent(type, payload),
    onError: (errorName, fn) => (err) => {
      if (err.name === errorName || (err.__type || '').endsWith(errorName)) return fn(err);
      throw err;
    },
  };
}

// ── createAgent ───────────────────────────────────────────────────────────────

function createAgent({ name }) {
  const namespace = process.env.AGENT_NAMESPACE;
  const handlers  = {};

  function on(eventType, fn) {
    handlers[eventType] = fn;
  }

  async function handler(event) {
    const eventType = event['detail-type'];
    const fn = handlers[eventType];
    if (!fn) return;

    const context = buildContext({ event, namespace, agentName: name });
    try {
      await fn(context);
    } catch (err) {
      console.error(`[${name}] error [${eventType}]:`, err);
      throw err;
    }
  }

  return { on, handler };
}

module.exports = { createAgent };
