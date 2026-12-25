const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

function harness({ request, valid = true, countries = () => Promise.resolve([{ id: 'ES', text: 'España' }]) } = {}) {
    const elements = new Map(), requests = [], changes = []
    const draft = { id: 'registry-1', competition: 'event-1', race: '500', times: [12000, 23000], comments: 'unsaved' }
    let hidden = false
    function element(selector) {
        if (!elements.has(selector)) {
            const values = { hidden: true, value: selector.endsWith('_name') ? '  María  ' : selector.endsWith('_lastname') ? ' López ' : '' }
            const handlers = {}
            const item = {
                length: 1, values, handlers,
                0: { reset() {}, reportValidity: () => valid },
                on(event, handler) { handlers[event] = handler; return item },
                prop(key, value) { values[key] = value; return item },
                text(value) { values.text = value; return item },
                attr(key, value) {
                    if (value === undefined) return key === 'data-save-error' ? 'Save failed' : 'Country list failed'
                    values[key] = value
                    return item
                },
                val(value) { if (value === undefined) return values.value; values.value = value; return item },
                trigger(event) { changes.push([selector, event]); return item },
                find() { return { val: () => ({ trigger() {} }), select2() {}, filter: () => ({ remove() {} }) } },
                append(option) { (values.options ||= []).push(option); return item }
            }
            elements.set(selector, item)
        }
        return elements.get(selector)
    }
    const $ = value => typeof value === 'function' ? value() : element(value)
    $.ajax = async options => {
        requests.push(options)
        return request ? request(options) : { _id: 'new-skater', fullname: 'María LÓPEZ' }
    }
    const context = {
        $, getCountries: countries,
        core: { forms: { parse(form) {
            assert.equal(form, 'RegistryNewSkaterForm')
            return { name: element('#RegistryNewSkater_name').val(), lastname: element('#RegistryNewSkater_lastname').val(),
                currentclub: 'club-1', currentcategory: 'LA2', country: 'ES', birthDate: '2010-04-05', active: 'true' }
        } } },
        Option: function (text, value, defaultSelected, selected) { Object.assign(this, { text, value, selected }) },
        bootstrap: { Modal: { getOrCreateInstance: () => ({ hide() {
            element('#RegistryNewSkaterModal').handlers['hide.bs.modal']({ preventDefault() { assert.fail('successful save must close') } })
            hidden = true
        } }) } }
    }
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/registry-new-skater.js'), 'utf8'), context)
    return { element, requests, changes, draft, hidden: () => hidden,
        submit: () => element('#RegistryNewSkaterForm').handlers.submit({ preventDefault() {} }) }
}

test('inline creation selects the saved skater and preserves the unsaved registry draft', async () => {
    const h = harness()
    const before = JSON.stringify(h.draft)
    await h.submit()
    assert.equal(h.requests.length, 1)
    assert.equal(h.requests[0].url, '/api/skater')
    assert.equal(h.requests[0].type, 'POST')
    assert.equal(h.requests[0].data.name, 'María')
    assert.equal(h.requests[0].data.lastname, 'López')
    assert.equal(h.requests[0].data.birthDate, '2010-04-05')
    assert.equal(h.requests[0].data.active, 'true')
    const selected = h.element('#RegistryForm #skater').values
    assert.equal(selected.value, 'new-skater')
    assert.equal(selected.options[0].text, 'María LÓPEZ')
    assert.equal(selected.options[0].selected, true)
    assert.ok(h.changes.some(([selector, event]) => selector === '#RegistryForm #skater' && event === 'change'))
    assert.equal(JSON.stringify(h.draft), before)
    assert.equal(h.hidden(), true)
})

test('failed inline creation preserves the selected skater and form values and permits retry', async () => {
    let fail = true
    const h = harness({ request: async () => { if (fail) throw new Error('validation failed'); return { _id: 'new-skater', name: 'María', lastname: 'López' } } })
    h.element('#RegistryForm #skater').val('previous-skater')
    await h.submit()
    assert.equal(h.element('#RegistryForm #skater').val(), 'previous-skater')
    assert.equal(h.element('#RegistryNewSkater_name').val(), 'María')
    assert.equal(h.element('#RegistryNewSkater_error').values.hidden, false)
    assert.equal(h.element('#RegistryNewSkater_save').values.disabled, false)
    assert.equal(h.hidden(), false)
    fail = false
    await h.submit()
    assert.equal(h.requests.length, 2)
    assert.equal(h.element('#RegistryForm #skater').val(), 'new-skater')
    assert.equal(h.hidden(), true)
})

test('pending creation prevents duplicate requests and dismissal until it completes', async () => {
    let finish
    const h = harness({ request: () => new Promise(resolve => { finish = resolve }) })
    const pending = h.submit()
    await h.submit()
    assert.equal(h.requests.length, 1)
    let prevented = false
    h.element('#RegistryNewSkaterModal').handlers['hide.bs.modal']({ preventDefault() { prevented = true } })
    assert.equal(prevented, true)
    assert.equal(h.element('#RegistryNewSkater_save').values.disabled, true)
    finish({ _id: 'new-skater' })
    await pending
    assert.equal(h.hidden(), true)
    assert.equal(h.element('#RegistryNewSkater_save').values.disabled, false)
})

test('invalid input and cancelling the modal never create a skater or modify the registry', async () => {
    const h = harness({ valid: false })
    const before = JSON.stringify(h.draft)
    h.element('#RegistryNewSkaterModal').handlers['show.bs.modal']()
    h.element('#RegistryNewSkaterModal').handlers['hide.bs.modal']({ preventDefault: assert.fail })
    await h.submit()
    assert.equal(h.requests.length, 0)
    assert.equal(JSON.stringify(h.draft), before)
})

test('country-list failure is visible and reopening permits another attempt', async () => {
    let calls = 0
    const h = harness({ countries: () => { calls++; return calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve([{ id: 'ES', text: 'España' }]) } })
    const open = h.element('#RegistryNewSkaterModal').handlers['show.bs.modal']
    open()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(h.element('#RegistryNewSkater_error').values.hidden, false)
    open()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(calls, 2)
    assert.equal(h.element('#RegistryNewSkater_country').values.options[0].value, 'ES')
})

function routeHarness({ permissions = [], failure } = {}) {
    const routes = new Map(), rendered = [], checks = []
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../views-routes/management.route.js'), 'utf8'), {
        module: { exports: {} }, __corePath: 'core',
        require: name => {
            if (name === 'path') return path
            if (name === 'express') return { Router: () => ({ get: (url, handler) => routes.set(url, handler), use() {} }) }
            if (name.endsWith('authorization')) return { getPermissionsForEntity: async (entity, user) => {
                checks.push({ entity, user }); if (failure) throw failure; return permissions
            } }
            if (name.endsWith('actions')) return { renderWithApps: async (...args) => { rendered.push(args) } }
            return {}
        }
    })
    return { routes, rendered, checks }
}

test('new and existing registry views use skater creation permission independently of registry permissions', async () => {
    for (const permissions of [[], ['R'], ['C', 'R']]) for (const route of ['/:page', '/:page/:id']) {
        const h = routeHarness({ permissions })
        const user = { roles: ['coach'] }
        await h.routes.get(route)({ params: { page: 'registry', id: 'registry-1' }, user }, {}, assert.fail)
        assert.equal(h.rendered[0][4].canCreateSkater, permissions.includes('C'))
        assert.equal(h.checks[0].entity, 'skater')
        assert.strictEqual(h.checks[0].user, user)
    }
})

test('other management pages keep their rendering and permission lookup failures reach Express', async () => {
    const failure = new Error('permission lookup failed')
    const h = routeHarness({ failure })
    await h.routes.get('/:page')({ params: { page: 'club' } }, {}, assert.fail)
    assert.equal(h.checks.length, 0)
    assert.equal(h.rendered[0][3], 'management/club')
    let forwarded
    await h.routes.get('/:page/:id')({ params: { page: 'registry', id: 'registry-1' } }, {}, error => { forwarded = error })
    assert.strictEqual(forwarded, failure)
    assert.equal(h.rendered.length, 1)
})
