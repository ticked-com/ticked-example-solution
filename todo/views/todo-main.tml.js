import { ticked } from 'ticked-solutions-sdk'

// State — reactive collection bound to the solution entity type, auto-scoped to current user
const items = ticked.state('todo.item')

// Confirmed event listeners — update local state once the platform acknowledges each command
ticked.onEvent('todo.item-created:1',   event => items.add(event))
ticked.onEvent('todo.item-completed:1', event => items.update(event))
ticked.onEvent('todo.item-deleted:1',   event => items.remove(event))

// Commands — user intent sent to the platform; matched confirmed events drive state updates
const add = context => {
  if (!context.data.title?.trim()) return
  ticked.sendEvent('todo.item-create:1', {
    id: ticked.randomId(),
    title: context.data.title.trim(),
    description: context.data.description?.trim() || undefined
  })
}

const complete = context =>
  ticked.sendEvent('todo.item-complete:1', { id: context.data })

const remove = context =>
  ticked.sendEvent('todo.item-delete:1', { id: context.data })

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
