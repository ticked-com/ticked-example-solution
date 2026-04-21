/**
 * todo-list view
 *
 * Content-only — the platform provides the page shell, title (from manifest), and navigation.
 * Both template and actions receive a single platform-supplied context:
 *
 *   context.data      — entity data (list) when template is called;
 *                       button data attribute or form field values when action is called
 *   context.user      — { userId } of the signed-in user
 *   context.sendEvent — publish an event to the platform event bus
 *   context.navigate  — navigate to another view by name
 *
 * Template helpers are inlined — this file has no external dependencies.
 */

const esc    = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const list   = (items, fn) => Array.isArray(items) && items.length ? items.map(fn).join('') : '';
const when   = (c, s) => c ? s : '';
const unless = (c, s) => !c ? s : '';

export const template = (context) => `
  ${unless(context.data.length, `
    <empty>You have no todos yet. Add one below!</empty>
  `)}
  ${when(context.data.length, `
    <list>
      ${list(context.data, item => `
        <item key="${esc(item.id)}">
          <row>
            <label>${esc(item.title)}</label>
            ${when(item.description, `<hint>${esc(item.description)}</hint>`)}
          </row>
          <row>
            ${when(item.status === 'pending', `
              <button action="complete" data="${esc(item.id)}">Complete</button>
              <button action="delete"   data="${esc(item.id)}">Delete</button>
            `)}
            ${when(item.status === 'completed', `
              <hint>Completed</hint>
              <button action="delete" data="${esc(item.id)}">Delete</button>
            `)}
          </row>
        </item>
      `)}
    </list>
  `)}
  <section>
    <heading>Add a Todo</heading>
    <form action="add">
      <field name="title"       label="Title"                    type="text" />
      <field name="description" label="Description (optional)"   type="text" />
      <button>Add Todo</button>
    </form>
  </section>
`;

export const actions = {
  add: (context) => {
    if (!context.data?.title?.trim()) return;
    context.sendEvent('todo.item-created:1', {
      id: crypto.randomUUID(),
      title: context.data.title.trim(),
      description: context.data.description?.trim() || undefined,
    });
  },

  complete: (context) =>
    context.sendEvent('todo.item-completed:1', {
      id: context.data,
      completedAt: new Date().toISOString(),
    }),

  delete: (context) =>
    context.sendEvent('todo.item-deleted:1', { id: context.data }),
};
