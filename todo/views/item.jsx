import { ticked } from 'ticked-solutions-sdk'

export default function ItemList() {
  const [items, setItems] = useState([])

  useEffect(() => {
    ticked.entities.fetch('ticked.todo.item').then(data => setItems(data ?? []))
  }, [])

  // Confirmation events reconcile optimistic state. We replace any item
  // matching the same id (optimistic or already-confirmed) with the
  // server-authoritative payload, clearing _pending in the process.
  ticked.onEvent('ticked.todo.item-added:1', event =>
    setItems(prev => {
      const idx = prev.findIndex(i => i.id === event.detail.id)
      if (idx === -1) return [...prev, event.detail]
      const next = prev.slice()
      next[idx] = { ...event.detail }
      return next
    })
  )

  ticked.onEvent('ticked.todo.item-completed:1', event =>
    setItems(prev => prev.map(i =>
      i.id === event.detail.id ? { ...i, status: 'completed', completedAt: event.detail.completedAt, _pending: false } : i
    ))
  )

  ticked.onEvent('ticked.todo.item-deleted:1', event =>
    setItems(prev => prev.filter(i => i.id !== event.detail.id))
  )

  const add = (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget).entries())
    if (!data.title?.trim()) return

    // Optimistic: insert immediately with a client-generated id and
    // _pending flag. The matching item-added:1 confirmation will
    // replace this row with the server-authoritative payload.
    const id = crypto.randomUUID()
    const optimistic = {
      id,
      title:       data.title.trim(),
      description: data.description?.trim() || '',
      status:      'pending',
      _pending:    true,
    }
    setItems(prev => [...prev, optimistic])

    ticked.sendEvent('ticked.todo.item-add:1', {
      id,
      title:       optimistic.title,
      description: optimistic.description || undefined,
    })
    e.currentTarget.reset()
  }

  const complete = (id) => {
    // Optimistic transition. Confirmation event will idempotently re-set
    // the same state with the authoritative completedAt timestamp.
    setItems(prev => prev.map(i =>
      i.id === id ? { ...i, status: 'completed', _pending: true } : i
    ))
    ticked.sendEvent('ticked.todo.item-complete:1', { id })
  }

  const remove = (id) => {
    // Optimistic removal. If the agent rejects, a future failure event
    // would need to re-insert; today every command succeeds for the user
    // who owns the row.
    setItems(prev => prev.filter(i => i.id !== id))
    ticked.sendEvent('ticked.todo.item-delete:1', { id })
  }

  return (
    <>
      {items.length === 0
        ? <p className="tk-empty">You have no todos yet. Add one below!</p>
        : <List>
            {items.map(item => (
              <ListItem key={item.id}>
                <div className="tk-row">
                  <Link href={`#item-${item.id}`}>{item.title}</Link>
                  {item.description && <span className="tk-hint">{item.description}</span>}
                  <span className="tk-hint">{item._pending ? 'saving…' : item.status}</span>
                </div>
                <div className="tk-row">
                  {item.status === 'pending' &&
                    <Button type="button" onClick={() => complete(item.id)}>
                      Complete
                    </Button>
                  }
                  <Button type="button" onClick={() => remove(item.id)}>
                    Delete
                  </Button>
                </div>
              </ListItem>
            ))}
          </List>
      }
      <section className="tk-section">
        <h2 className="tk-heading">Add a Todo</h2>
        <Form onSubmit={add}>
          <FieldGroup>
            <TextField name="title"       label="Title"                  type="text" />
            <TextField name="description" label="Description (optional)" type="text" />
          </FieldGroup>
          <Button>Add Todo</Button>
        </Form>
      </section>
    </>
  )
}
