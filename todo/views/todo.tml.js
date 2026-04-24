import { ticked } from 'ticked-solutions-sdk'

const [items, mutate] = ticked.state(ticked.entities.get('todo.item'))

ticked.onEvent('todo.item-created:1',   
  event => mutate(items => items.push(event))
)

ticked.onEvent('todo.item-completed:1', 
  event => mutate(items => { 
    const i = items.find(i => i.id === event.id);
    if (i) {
      i.status = 'completed';
    }
  })
)
ticked.onEvent('todo.item-deleted:1',   
  event => mutate(items => {
    console.log(JSON.stringify(items))
    console.log(JSON.stringify(event))
    items.splice(items.findIndex(i => i.id === event.id), 1)
  })
)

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
      `).join('')}
    </ul>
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
