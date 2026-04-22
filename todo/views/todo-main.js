/**
 * 
 * context provides the following...
 * 
 *   GETTING ENTITY STATE
 * 
 *   NOTE: The User is always the PK of all solution entities so this returns all items of this type for the current user.
 * 
 *   context.entities.[entityType].get - returns all items of the specified entity type. Bound to the user.
 * 
 *   context.entities.[entityType].[id].get - returns a single item of the specified entity type by ID. Bound to the user.
 * 
 *   SENDING EVENTS
 * 
 *   NOTE: All events are user bound so the platform will only route events to solutions if the user matches. 
 *   This means that solutions can only receive events from other solutions for the same user, and can only 
 *   send events to other solutions for the same user.
 * 
 *   context.events.[eventName].post(detail) - sends an event to the platform event bus.
 *
 *   <link to="#todo-3"> — navigate to another view by name. All navigation within a solution is based on # uri scheme starting with the solution name e.g. #todo which maps to the primary view in the manifest 
 *   for other views the delimiter is a hyphen e.g. #todo-3 where the 3 may be dynamically rendered.
 * 
 *   context.navigate.parts - returns the parts of the current navigation hash as an array split by the hyphen delimiter e.g. #todo-3 would return ['todo', '3']. 
 * 
 *  NOTE the helper functions below should be converted into markup style helpers rather than code. The whole file format should change from a .js file to a .tml file as in Ticked Markup Language. and only contain template style markup.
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
