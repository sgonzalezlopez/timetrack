const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

test('Excel route requires admin authorization before invoking the update controller', () => {
    const routes = []
    const router = {}
    for (const method of ['get', 'post', 'put', 'delete']) {
        router[method] = (url, ...handlers) => routes.push({ method, url, handlers })
    }
    const isAdmin = () => {}
    const readPermission = () => {}
    const update = () => {}
    const updateCategories = () => {}
    const updateAllround = () => {}
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../api/registry.route.js'), 'utf8'), {
        module: { exports: {} }, __corePath: 'core',
        require: name => {
            if (name === 'path') return path
            if (name === 'express') return { Router: () => router }
            if (name.endsWith('authorization')) return { isAdmin, checkPermision: () => readPermission }
            if (name === '../controllers/records-excel.controller') return { update, updateCategories, updateAllround }
            return {}
        }
    })
    const route = routes.find(r => r.method === 'post' && r.url === '/records/excel')
    assert.deepEqual(route.handlers, [readPermission, isAdmin, update])
    const categoriesRoute = routes.find(r => r.method === 'post' && r.url === '/records/excel/categories')
    assert.deepEqual(categoriesRoute.handlers, [readPermission, isAdmin, updateCategories])
    const allroundRoute = routes.find(r => r.method === 'post' && r.url === '/records/excel/allround')
    assert.deepEqual(allroundRoute.handlers, [readPermission, isAdmin, updateAllround])
})

test('race summary API routes require administrator access', () => {
    const routes = []
    const router = {}
    for (const method of ['get', 'post', 'put', 'delete']) {
        router[method] = (url, ...handlers) => routes.push({ method, url, handlers })
    }
    const isAdmin = () => {}
    const controllers = {
        getRaceSummaryOptions() {}, findRaceSummaries() {},
        updateRaceSummary() {}, mergeRaceSummaries() {}
    }
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../api/registry.route.js'), 'utf8'), {
        module: { exports: {} }, __corePath: 'core',
        require: name => {
            if (name === 'path') return path
            if (name === 'express') return { Router: () => router }
            if (name.endsWith('authorization')) return { isAdmin, checkPermision: () => () => {} }
            if (name === '../controllers/registry.controller') return controllers
            return {}
        }
    })
    for (const [method, url, controller] of [
        ['get', '/races/options', controllers.getRaceSummaryOptions],
        ['post', '/races/find', controllers.findRaceSummaries],
        ['put', '/races', controllers.updateRaceSummary],
        ['post', '/races/merge', controllers.mergeRaceSummaries]
    ]) {
        assert.deepEqual(routes.find(route => route.method === method && route.url === url)?.handlers, [isAdmin, controller])
    }
})

test('race summary page is administrator only', () => {
    const uses = []
    const router = { use: (url, ...handlers) => uses.push({ url, handlers }), get() {} }
    const isAdmin = () => {}
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../views-routes/management.route.js'), 'utf8'), {
        module: { exports: {} }, __corePath: 'core',
        require: name => {
            if (name === 'path') return path
            if (name === 'express') return { Router: () => router }
            if (name.endsWith('authorization')) return { isAdmin }
            return {}
        }
    })
    assert.deepEqual(uses.find(route => route.url === '/tests-list')?.handlers, [isAdmin])
})
