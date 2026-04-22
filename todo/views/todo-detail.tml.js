import { ticked } from 'ticked-solutions-sdk'

// Read the item id from the hash — e.g. #todo-{id} → parts[1]
const id = ticked.navigate.parts[1]

// State — single-item view, filtered from the full collection
const items = ticked.state('todo.item')
const item  = () => items.find(i => i.id === id)

// Confirmed event listeners
ticked.onEvent('todo.item-updated:1',   event => items.update(event))
ticked.onEvent('todo.item-completed:1', event => items.update(event))
ticked.onEvent('todo.item-deleted:1',   event => { items.remove(event); ticked.navigate('#todo') })

// Commands
const update = context =>
  ticked.sendEvent('todo.item-update:1', {
    id,
    title:       context.data.title?.trim(),
    description: context.data.description?.trim() || undefined
  })

const complete = () =>
  ticked.sendEvent('todo.item-complete:1', { id })

const remove = () =>
  ticked.sendEvent('todo.item-delete:1', { id })

// View renderer
export default view => {
  const current = item()
  if (!current) return `<hint>Loading…</hint>`

  return `
    <a href="#todo">← Back</a>

    <section>
      <heading>${current.title}</heading>
      ${current.description ? `<hint>${current.description}</hint>` : ''}
      ${current.status === 'completed'
        ? `<hint>Completed</hint>`
        : `
          <button onClick="complete">Mark Complete</button>
          <button onClick="remove">Delete</button>
        `}
    </section>

    ${current.status !== 'completed' ? `
      <section>
        <heading>Edit</heading>
        <form onSubmit="update">
          <field name="title"       label="Title"       type="text" value="${current.title}" />
          <field name="description" label="Description" type="text" value="${current.description || ''}" />
          <button>Save</button>
        </form>
      </section>
    ` : ''}
  `
}
