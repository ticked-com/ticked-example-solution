import { ticked } from 'ticked-solutions-sdk'

// State bindings — reactive collections bound to solution entities (always user-scoped)
const items = ticked.state('todo.item')

// Event listeners — keep local state in sync when events are confirmed by the platform
ticked.onEvent('todo.item-created:1',   event => items.add(event))
ticked.onEvent('todo.item-completed:1', event => items.update(event))
ticked.onEvent('todo.item-deleted:1',   event => items.remove(event))

// Action handlers — bound to form onSubmit / button onClick in the template
const add = context => {
  if (!context.data.title?.trim()) return
  ticked.sendEvent('todo.item-created:1', {
    id: ticked.randomId(),
    title: context.data.title.trim(),
    description: context.data.description?.trim() || undefined
  })
}

const complete = context =>
  ticked.sendEvent('todo.item-completed:1', {
    id: context.data,
    completedAt: new Date().toISOString()
  })

const remove = context =>
  ticked.sendEvent('todo.item-deleted:1', { id: context.data })

// View renderer
export default view =>
  items.length === 0 ? `
    You have no todos yet. Add one below!
  ` : `
    <ul>
      ${items.map(item => `
        <li key="${item.id}">
          <a href="#todo-${item.id}">${item.title}</a>
          ${item.status === 'pending' ? `
            <button onClick="complete" data="${item.id}">Complete</button>
            <button onClick="remove"   data="${item.id}">Delete</button>
          ` : `
            <hint>Completed</hint>
          `}
        </li>
      `)}
    </ul>
    <section>
      <heading>Add a Todo</heading>
      <form onSubmit="add">
        <field name="title"       label="Title"                  type="text" />
        <field name="description" label="Description (optional)" type="text" />
        <button>Add Todo</button>
      </form>
    </section>
  `

/**
 * ticked-solutions-sdk API
 *
 * STATE
 *
 *   ticked.state(entityType)
 *   Binds a reactive local collection to the named solution entity type.
 *   Always scoped to the current user — the platform enforces this, providers never handle user identity.
 *   Populated on view load; kept in sync by onEvent listeners.
 *
 *   collection.add(event)    — appends event payload as a new item
 *   collection.update(event) — replaces the item matching event.id with the updated payload
 *   collection.remove(event) — removes the item matching event.id
 *
 * EVENTS
 *
 *   ticked.sendEvent(eventType, detail)
 *   Sends an event to the platform event bus. Events are always user-bound — the platform
 *   injects the user context. Providers never include or handle user identity directly.
 *   Format: 'namespace.event-name:version' e.g. 'todo.item-created:1'
 *
 *   ticked.onEvent(eventType, handler)
 *   Registers a listener for confirmed platform events delivered via AppSync.
 *   Use to update local state once the agent has processed the event.
 *
 * ACTIONS
 *
 *   Local functions bound to form onSubmit or button onClick attributes in the template.
 *   context.data contains:
 *     - form handler:   object of field values keyed by field name e.g. { title, description }
 *     - button handler: the value of the button's data attribute  e.g. the item id string
 *
 * NAVIGATION
 *
 *   <a href="#todo">           — main view  (resolved from manifest main-nav-item)
 *   <a href="#todo-{id}">      — detail view (todo-detail.tml.js), id available as ticked.navigate.parts[1]
 *
 *   ticked.navigate.parts
 *   Current hash split by '-': ['todo'] or ['todo', '{id}'].
 *   Use in detail/sub views to read dynamic segments e.g. const id = ticked.navigate.parts[1]
 *
 * UTILITIES
 *
 *   ticked.randomId() — generates a UUID for use as a client-side entity id
 */
