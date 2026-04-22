'use strict';

/**
 * Platform-provided agent runtime wrapper.
 *
 * Bridges the gap between the raw AWS Lambda/EventBridge invocation contract
 * and the zero-import solution agent interface:
 *
 *   handler({ eventType, detail, user, store, emit })
 *
 * This file is injected into every solution agent zip by the bundle script.
 * The Lambda handler is set to `runtime.handler`.
 *
 * Environment variables (set by the control plane when deploying the agent):
 *   AGENT_ENTITY_TYPE — the entity type this agent writes to (e.g. "todo.item")
 *   AGENT_NAMESPACE   — the solution namespace (e.g. "todo")
 *   AGENT_NAME        — the agent name (e.g. "todo-agent")
 *   EVENT_BUS_NAME    — EventBridge bus for publishing confirmed events
 *
 * DynamoDB table convention for user-scoped entities:
 *   table name  = AGENT_ENTITY_TYPE (e.g. "todo.item")
 *   pk          = userId
 *   sk          = item id
 */

const {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  DeleteItemCommand,
  QueryCommand,
  CreateTableCommand,
  waitUntilTableExists,
} = require('@aws-sdk/client-dynamodb');
const { marshall, unmarshall } = require('@aws-sdk/util-dynamodb');
const { EventBridgeClient, PutEventsCommand } = require('@aws-sdk/client-eventbridge');

const ddb = new DynamoDBClient({});
const eb  = new EventBridgeClient({});

async function ensureTable(tableName) {
  try {
    await ddb.send(new CreateTableCommand({
      TableName: tableName,
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'sk', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'pk', AttributeType: 'S' },
        { AttributeName: 'sk', AttributeType: 'S' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    }));
    await waitUntilTableExists({ client: ddb, maxWaitTime: 60 }, { TableName: tableName });
  } catch (err) {
    if (err.name !== 'ResourceInUseException') throw err;
  }
}

function buildStore(tableName, userId) {
  async function withLazyCreate(fn) {
    try {
      return await fn();
    } catch (err) {
      if (err.name === 'ResourceNotFoundException') {
        await ensureTable(tableName);
        return fn();
      }
      throw err;
    }
  }

  return {
    async get(id) {
      return withLazyCreate(async () => {
        const result = await ddb.send(new GetItemCommand({
          TableName: tableName,
          Key: marshall({ pk: userId, sk: id }),
        }));
        return result.Item ? unmarshall(result.Item) : null;
      });
    },
    async put(item) {
      return withLazyCreate(() => ddb.send(new PutItemCommand({
        TableName: tableName,
        Item: marshall({ pk: userId, sk: item.id, ...item }, { removeUndefinedValues: true }),
      })));
    },
    async remove(id) {
      return withLazyCreate(() => ddb.send(new DeleteItemCommand({
        TableName: tableName,
        Key: marshall({ pk: userId, sk: id }),
      })));
    },
    async query() {
      return withLazyCreate(async () => {
        const result = await ddb.send(new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: marshall({ ':pk': userId }),
        }));
        return (result.Items || []).map(item => unmarshall(item));
      });
    },
  };
}

/**
 * buildEmit — returns an emit(eventType, payload) function for the handler.
 *
 * Publishes a confirmed event back onto EventBridge with _user attached so the
 * ticked-event-dispatcher routes it to the correct user's AppSync channel.
 * Source is 'ticked.{namespace}.{agentName}' — always prefixed with 'ticked.'
 * so existing EventBridge rules that filter on { source: [{ prefix: 'ticked.' }] } match.
 */
function buildEmit({ user, eventBusName, namespace, agentName }) {
  const source = `ticked.${namespace}.${agentName}`;
  return async function emit(eventType, payload) {
    await eb.send(new PutEventsCommand({
      Entries: [{
        EventBusName: eventBusName,
        Source: source,
        DetailType: eventType,
        Detail: JSON.stringify({ ...payload, _user: user }),
      }],
    }));
  };
}

exports.handler = async (event) => {
  const entityType  = process.env.AGENT_ENTITY_TYPE;
  const namespace   = process.env.AGENT_NAMESPACE;
  const agentName   = process.env.AGENT_NAME;
  const eventBusName = process.env.EVENT_BUS_NAME;

  const rawDetail = event.detail || {};
  const user = rawDetail._user || null;
  const detail = Object.fromEntries(
    Object.entries(rawDetail).filter(([k]) => k !== '_user' && k !== '_tenant')
  );
  const eventType = event['detail-type'];
  const userId = user?.userId;

  const store = buildStore(entityType, userId);
  const emit  = buildEmit({ user, eventBusName, namespace, agentName });

  await require('./handler').handler({ eventType, detail, user, store, emit });
};
