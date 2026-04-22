const state = (val) => {
    return [val, func => {
        func(val)
        //rerender
    }]
}

const [items, mutateItems] = state([{ id: 0, title: 'Example Todo', status: 'pending' }])


console.log(items)

//add
mutateItems(items => items.push({ id: 1, title: 'Test Todo', status: 'pending' }))

console.log(items)

//update
mutateItems(items => {
    items.find(i => i.id === 0).title = 'Example Todo (updated)'
})

console.log(items)

//remove
mutateItems(items => {
    items.splice(items.findIndex(i => i.id = 1), 1)
})

console.log(items)
