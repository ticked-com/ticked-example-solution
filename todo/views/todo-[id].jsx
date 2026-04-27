import { ticked } from 'ticked-solutions-sdk'

export default function TodoDetail() {
  const id = ticked.view.id

  const [item, setItem] = useState(null)

  useEffect(() => {
    ticked.entities.fetch(`ticked.todo.item.${id}`).then(data => setItem(data))
  }, [])

  ticked.onEvent('ticked.todo.item-updated:1',   detail => { if (detail.id === id) setItem(prev => ({ ...prev, ...detail })) })
  ticked.onEvent('ticked.todo.item-completed:1', detail => { if (detail.id === id) setItem(prev => ({ ...prev, status: 'completed', completedAt: detail.completedAt })) })
  ticked.onEvent('ticked.todo.item-deleted:1',   detail => { if (detail.id === id) ticked.navigate.to('todo') })

  const update = (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget).entries())
    ticked.sendEvent('ticked.todo.item-update:1', {
      id,
      title:       data.title?.trim(),
      description: data.description?.trim() || undefined,
    })
  }

  if (!item) return <p className="tk-loading">Loading…</p>

  return (
    <>
      <Link href="#todo">← Back</Link>

      <section className="tk-section">
        <h2 className="tk-heading">{item.title}</h2>
        {item.description && <p className="tk-text">{item.description}</p>}
        {item.status === 'completed'
          ? <span className="tk-hint">Completed</span>
          : <div className="tk-row">
              <Button type="button" onClick={() => ticked.sendEvent('ticked.todo.item-complete:1', { id })}>
                Mark Complete
              </Button>
              <Button type="button" onClick={() => ticked.sendEvent('ticked.todo.item-delete:1', { id })}>
                Delete
              </Button>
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
