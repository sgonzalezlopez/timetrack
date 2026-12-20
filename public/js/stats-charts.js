class StatCharts {

   groupedByYear;
   groupedByCategory;
   groupedByClub;
   bestByRace;
   totalRecords = 0;
   races = [];
   currentSkater = null;
   raceCache = new Map();
   raceRequestVersion = 0;

   constructor() {
   }


   refreshData(input, skaterId) {
      this.currentSkater = skaterId || null
      this.groupedByYear = input.groupedByYear || []
      this.groupedByCategory = input.groupedByCategory || []
      this.groupedByClub = input.groupedByClub || []
      this.bestByRace = input.bestByRace || []
      this.races = input.races || []
      this.totalRecords = input.totalRecords || 0
      this.raceCache = new Map()
      this.raceRequestVersion++

      this.refreshHeader()
      this.refreshYear()
      this.refreshCategory()
      this.refreshClub()
      this.refreshSummary()

      this.refreshRaceOptions()
      this.clearRaceView()
   }

   updateRace() {
      const race = $('#race').val()
      const requestVersion = ++this.raceRequestVersion
      if (!race || !this.currentSkater) {
         this.clearRaceView()
         return
      }

      const cachedData = this.raceCache.get(race)
      if (cachedData) {
         this.renderRace(cachedData)
         return
      }

      $.ajax({
         type: 'POST',
         url: '/api/registry/stats/race',
         data: { skater: this.currentSkater, race },
         dataType: 'json',
         success: data => {
            if (requestVersion !== this.raceRequestVersion) return
            this.raceCache.set(race, data)
            this.renderRace(data)
         },
         error: error => {
            if (requestVersion !== this.raceRequestVersion) return
            console.error(error)
            this.clearRaceView()
         }
      })
   }


   refreshHeader() {
      $('#num-records').text(this.totalRecords)
      const firstYear = this.groupedByYear.length > 0 ? this.groupedByYear[0].year : new Date().getFullYear()
      var lbl = firstYear + "-" + new Date().getFullYear()
      $('#num-kpi').text(this.groupedByYear.map(r => r.num).join(','))
      $('#num-kpi').peity('bar')
      $('#lbl-kpi').text(lbl)
   }

   refreshYear() {
      const chart = Chart.getChart("registry-per-year");
      if (chart) chart.destroy()

      new Chart(document.getElementById('registry-per-year'), {
         type: 'bar',
         data: {
            labels: this.groupedByYear.map(r => r.year),
            datasets: [{
               label: 'Registros',
               data: this.groupedByYear.map(r => r.num),
               borderWidth: 1
            }]
         },
         options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
               legend: {
                  position: 'bottom',
               },
               title: {
                  display: true,
                  text: 'Registros por año'
               }
            }
         }
      })

   }

   refreshCategory() {
      const chart = Chart.getChart("registry-per-category");
      if (chart) chart.destroy()

      new Chart(document.getElementById('registry-per-category'), {
         type: 'pie',
         data: {
            labels: this.groupedByCategory.map(r => r.category),
            datasets: [{
               label: 'Registros',
               data: this.groupedByCategory.map(r => r.num),
               borderWidth: 1
            }]
         },
         options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
               legend: {
                  position: 'bottom',
               },
               title: {
                  display: true,
                  text: 'Registros por categoría'
               }
            }
         }
      })
   }

   refreshClub() {
      const chart = Chart.getChart("registry-per-club");
      if (chart) chart.destroy()

      new Chart(document.getElementById('registry-per-club'), {
         type: 'pie',
         data: {
            labels: this.groupedByClub.map(r => r.clubName),
            datasets: [{
               label: 'Registros',
               data: this.groupedByClub.map(r => r.num),
               borderWidth: 1
            }]
         },
         options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
               legend: {
                  position: 'bottom',
               },
               title: {
                  display: true,
                  text: 'Registros por club'
               }
            }
         }
      })
   }

   refreshRaceEvolution(value) {
      const chart = Chart.getChart("race-evolution");
      if (chart) chart.destroy()

      if (!value || value.length === 0) return

      const evol = value
         .filter(r => Number.isFinite(r.totalTime) && r.totalTime > 0 && !Number.isNaN(Date.parse(r.date)))
         .sort((a, b) => new Date(a.date) - new Date(b.date))
      if (evol.length === 0) return

      let bestTime = Infinity
      const times = evol.map(r => [new Date(r.date), r.totalTime])
      const bestTimes = evol.map(r => {
         bestTime = Math.min(bestTime, r.totalTime)
         return [new Date(r.date), bestTime]
      })

      new Chart(document.getElementById('race-evolution'), {
         type: 'line',
         data: {
            datasets: [{
               label: 'Tiempo',
               data: times,
               borderWidth: 2
            }, {
               label: 'Mejor marca hasta la fecha',
               data: bestTimes,
               borderWidth: 2,
               stepped: true
            }]
         },
         options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
               x: {
                  type: 'time',
                  time: {
                     unit: 'day',
                     tooltipFormat: 'dd/MM/yyyy',
                     displayFormats: {
                        'day': 'dd/MM/yyyy',
                        'month': 'MMM yy',
                        'quarter': 'MMM YY'
                     }
                  },
                  title: {
                     display: true,
                     text: 'Fecha'
                  }
               },
               y: {
                  type: 'linear',
                  position: 'left',
                  ticks: {
                    callback: value => {
                      if (!Number.isFinite(value) || value < 0) return ''
                      const roundedValue = Math.round(value)
                      const totalSeconds = Math.floor(roundedValue / 1000)
                      const seconds = String(totalSeconds % 60).padStart(2, '0')
                      const milliseconds = String(roundedValue % 1000).padStart(3, '0')
                      if (value < 60000) return `${seconds}.${milliseconds}`
                      const minutes = String(Math.floor(totalSeconds / 60) % 60).padStart(2, '0')
                      if (value < 3600000) return `${minutes}:${seconds}.${milliseconds}`
                      return `${Math.floor(totalSeconds / 3600)}:${minutes}:${seconds}.${milliseconds}`
                    }
                  }
                }
            },
            plugins: {
               legend: {
                  position: 'bottom',
               },
               title: {
                  display: false,
                  text: 'Evolución de tiempos'
               }
            }
         }
      })
   }

   refreshSummary() {
      $('#summary_table').bootstrapTable('load', this.bestByRace)
   }

   refreshRaceOptions() {
      const options = [new Option('', '')]
      this.races.forEach(race => {
         options.push(new Option(race, race))
      })
      $('#race').empty().append(options)
      $('#race').trigger('change.select2')
   }

   clearRaceView() {
      $('#race-table').bootstrapTable('load', [])
      $('#num-records-race').text('--')
      const chart = Chart.getChart("race-evolution")
      if (chart) chart.destroy()
   }

   renderRace(data) {
      $('#num-records-race').text(data.length)
      $('#race-table').bootstrapTable('load', data)
      this.refreshRaceEvolution(data)
   }
}
