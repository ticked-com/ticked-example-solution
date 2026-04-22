import { ticked } from 'ticked-solutions-sdk'

// ticked.view contains the named parameters decoded from the view filename pattern.
// For todo-[id].tml.js the platform extracts [id] from the hash and exposes it here.
const id = ticked.view.id

// State — registers a single 'todo.item' entity by its SK for fetch and change tracking.
// item    — getter fn returning the current item or null while loading.
// mutate  — { update, remove } (write); any call triggers a re-render automatically.
const [item, mutate] = ticked.state(ticked.entities.get(`todo.item.${id}`))

// Confirmed event listeners
ticked.onEvent('todo.item-updated:1',   event => mutate.update(event))
ticked.onEvent('todo.item-completed:1', event => mutate.update(event))
ticked.onEvent('todo.item-deleted:1',   event => { mutate.remove(event); ticked.navigate.to('#todo') })

// Commands
const update = context =>
  ticked.sendEvent('todo.update-item:1', {
    id,
    title:       context.data.title?.trim(),
    description: context.data.description?.trim() || undefined
  })

const complete = () =>
  ticked.sendEvent('todo.complete-item:1', { id })

const remove = () =>
  ticked.sendEvent('todo.delete-item:1', { id })

export { update, complete, remove }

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
