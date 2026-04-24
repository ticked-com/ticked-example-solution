import { ticked } from 'ticked-solutions-sdk'

const [items, mutate] = ticked.state(ticked.entities.get('todo.item'))

ticked.onEvent('todo.item-created:1', item => mutate(items => items.push(item)))

ticked.onEvent('todo.item-completed:1', detail => mutate(items => {
  const item = items.find(i => i.id === detail.id)
  if (item) { item.status = 'completed'; item.completedAt = detail.completedAt }
}))

ticked.onEvent('todo.item-deleted:1', detail => mutate(items => {
  items.splice(items.findIndex(i => i.id === detail.id), 1)
}))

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

export default () => `
  ${items.length === 0 ? `
    <empty>You have no todos yet. Add one below!</empty>
  ` : `
    <list>
      ${items.map(item => `
        <item key="${item.id}">
          <row>
            <a href="#todo-${item.id}">${item.title}</a>
            ${item.description ? `<hint>${item.description}</hint>` : ''}
            <hint>${item.status}</hint>
          </row>
          <row>
            ${item.status === 'pending' ? `
              <button onClick="complete" data="${item.id}">Complete</button>
            ` : ''}
            <button onClick="remove" data="${item.id}">Delete</button>
          </row>
        </item>
      `).join('')}
    </list>
  `}
  <section>
    <heading>Add a Todo</heading>
    <form onSubmit="add">
      <field name="title"       label="Title"                  type="text" />
      <field name="description" label="Description (optional)" type="text" />
      <button>Add Todo</button>
    </form>
  </section>
`
