const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

test('race evolution includes total-only marks and tracks the best time', () => {
  let chartConfig
  class Chart {
    constructor(canvas, config) { chartConfig = config }
    static getChart() { return null }
  }
  const context = { Chart, document: { getElementById: () => ({}) }, Date, Number, Math, String }
  const source = fs.readFileSync(path.join(__dirname, '../public/js/stats-charts.js'), 'utf8')
  vm.runInNewContext(`${source}\nglobalThis.StatCharts = StatCharts`, context)

  const charts = new context.StatCharts()
  charts.refreshRaceEvolution([
    { date: '2024-01-03', totalTime: 45000, times: [45000] },
    { date: '2024-01-01', totalTime: 46000, times: [46000] },
    { date: '2024-01-02', totalTime: 47000, times: [47000] },
    { date: '2024-01-04', totalTime: 0, times: [] }
  ])

  const datasets = chartConfig.data.datasets
  assert.deepEqual(Array.from(datasets[0].data, point => point[1]), [46000, 47000, 45000])
  assert.deepEqual(Array.from(datasets[1].data, point => point[1]), [46000, 46000, 45000])
  const formatTick = chartConfig.options.scales.y.ticks.callback
  assert.equal(formatTick(45000), '45.000')
  assert.equal(formatTick(61523), '01:01.523')
})
