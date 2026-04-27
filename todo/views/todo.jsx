import { ticked } from 'ticked-solutions-sdk'

export default function TodoList() {
  const [items, setItems] = useState([])

  useEffect(() => {
    ticked.entities.fetch('ticked.todo.item').then(data => setItems(data ?? []))
  }, [])

  ticked.onEvent('ticked.todo.item-added:1', detail =>
    setItems(prev => [...prev, detail])
  )

  ticked.onEvent('ticked.todo.item-completed:1', detail =>
    setItems(prev => prev.map(i =>
      i.id === detail.id ? { ...i, status: 'completed', completedAt: detail.completedAt } : i
    ))
  )

  ticked.onEvent('ticked.todo.item-deleted:1', detail =>
    setItems(prev => prev.filter(i => i.id !== detail.id))
  )

  const add = (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget).entries())
    if (!data.title?.trim()) return
    ticked.sendEvent('ticked.todo.item-add:1', {
      title: data.title.trim(),
      description: data.description?.trim() || undefined,
    })
    e.currentTarget.reset()
  }

  return (
    <>
      {items.length === 0
        ? <p className="tk-empty">You have no todos yet. Add one below!</p>
        : <List>
            {items.map(item => (
              <ListItem key={item.id}>
                <div className="tk-row">
                  <Link href={`#todo-${item.id}`}>{item.title}</Link>
                  {item.description && <span className="tk-hint">{item.description}</span>}
                  <span className="tk-hint">{item.status}</span>
                </div>
                <div className="tk-row">
                  {item.status === 'pending' &&
                    <Button type="button" onClick={() => ticked.sendEvent('ticked.todo.item-complete:1', { id: item.id })}>
                      Complete
                    </Button>
                  }
                  <Button type="button" onClick={() => ticked.sendEvent('ticked.todo.item-delete:1', { id: item.id })}>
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
