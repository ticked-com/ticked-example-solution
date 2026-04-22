import { ticked } from 'ticked-solutions-sdk'

const id = ticked.view.id

const [item, mutate] = ticked.state(ticked.entities.get(`todo.item.${id}`))

ticked.onEvent('todo.item-updated:1',   event => mutate(item => Object.assign(item, event)))
ticked.onEvent('todo.item-completed:1', event => mutate(item => Object.assign(item, event)))
ticked.onEvent('todo.item-deleted:1',   () => ticked.navigate.to('#todo'))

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

export default () => `
  <a href="#todo">← Back</a>

  <section>
    <heading>${item.title}</heading>
    ${item.description ? `<hint>${item.description}</hint>` : ''}
    ${item.status === 'completed'
      ? `<hint>Completed</hint>`
      : `
        <button onClick="complete">Mark Complete</button>
        <button onClick="remove">Delete</button>
      `}
  </section>

  ${item.status !== 'completed' ? `
    <section>
      <heading>Edit</heading>
      <form onSubmit="update">
        <field name="title"       label="Title"       type="text" value="${item.title}" />
        <field name="description" label="Description" type="text" value="${item.description || ''}" />
        <button>Save</button>
      </form>
    </section>
  ` : ''}
`
