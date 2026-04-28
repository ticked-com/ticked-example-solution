import { ticked } from 'ticked-solutions-sdk'

export default function ItemDetail() {
  const id = ticked.view.id

  const [item, setItem] = useState(null)

  useEffect(() => {
    ticked.entities.fetch('ticked.todo.item', id).then(data => setItem(data))
  }, [])

  // Confirmation events reconcile optimistic state. We merge the server
  // payload over local state and clear _pending.
  ticked.onEvent('ticked.todo.item-updated:1', event => {
    if (event.detail.id === id) setItem(prev => ({ ...prev, ...event.detail, _pending: false }))
  })
  ticked.onEvent('ticked.todo.item-completed:1', event => {
    if (event.detail.id === id) setItem(prev => ({ ...prev, status: 'completed', completedAt: event.detail.completedAt, _pending: false }))
  })
  ticked.onEvent('ticked.todo.item-deleted:1', event => {
    if (event.detail.id === id) ticked.navigate.to('item')
  })

  const update = (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget).entries())
    const title       = data.title?.trim()
    const description = data.description?.trim() || ''

    // Optimistic: reflect new values immediately. The item-updated:1
    // confirmation will reconcile and clear _pending.
    setItem(prev => ({ ...prev, title, description, _pending: true }))

    ticked.sendEvent('ticked.todo.item-update:1', {
      id, title, description: description || undefined,
    })
  }

  const complete = () => {
    setItem(prev => ({ ...prev, status: 'completed', _pending: true }))
    ticked.sendEvent('ticked.todo.item-complete:1', { id })
  }

  const remove = () => {
    // Optimistic navigation: leave the detail page now; the confirmation
    // event will fire after we've already left, which is harmless.
    ticked.sendEvent('ticked.todo.item-delete:1', { id })
    ticked.navigate.to('item')
  }

  if (!item) return <p className="tk-loading">Loading…</p>

  return (
    <>
      <Link href="#item">← Back</Link>

      <section className="tk-section">
        <h2 className="tk-heading">{item.title}</h2>
        {item.description && <p className="tk-text">{item.description}</p>}
        {item._pending && <span className="tk-hint">saving…</span>}
        {item.status === 'completed'
          ? <span className="tk-hint">Completed</span>
          : <div className="tk-row">
              <Button type="button" onClick={complete}>Mark Complete</Button>
              <Button type="button" onClick={remove}>Delete</Button>
            </div>
        }
      </section>

      {item.status !== 'completed' &&
        <section className="tk-section">
          <h2 className="tk-heading">Edit</h2>
          <Form onSubmit={update}>
            <FieldGroup>
              <TextField name="title"       label="Title"       type="text" defaultValue={item.title} />
              <TextField name="description" label="Description" type="text" defaultValue={item.description ?? ''} />
            </FieldGroup>
            <Button>Save</Button>
          </Form>
        </section>
      }
    </>
  )
}
