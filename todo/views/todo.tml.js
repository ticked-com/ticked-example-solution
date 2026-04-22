import { ticked } from 'ticked-solutions-sdk'

// State — registers 'todo.item' for initial fetch and change tracking.
// items   — array-like proxy (read); always reflects current state.
// mutate  — { add, update, remove } (write); any call triggers a re-render automatically.
const [items, mutate] = ticked.state(ticked.entities.get('todo.item'))

// Confirmed event listeners — update local state once the platform acknowledges each command
ticked.onEvent('todo.item-created:1',   event => mutate.add(event))
ticked.onEvent('todo.item-completed:1', event => mutate.update(event))
ticked.onEvent('todo.item-deleted:1',   event => mutate.remove(event))

// Commands — user intent sent to the platform; matched confirmed events drive state updates
const add = context => {
  if (!context.data.title?.trim()) return
  ticked.sendEvent('todo.add-item:1', {
    title: context.data.title.trim(),
    description: context.data.description?.trim() || undefined
  })
}

const complete = context =>
  ticked.sendEvent('todo.complete-item:1', { id: context.data })

const remove = context =>
  ticked.sendEvent('todo.delete-item:1', { id: context.data })

export { add, complete, remove }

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
