// Carga de valores de entorno locales.
require('dotenv').config({ override: true })
const path = require('path');
const fs = require('fs')
if (typeof __corePath === 'undefined') global.__corePath = path.join(__dirname, './core')
if (typeof __modulesPath === 'undefined') global.__modulesPath = path.join(__dirname, './node_modules')
if (typeof __modelsPath === 'undefined') global.__modelsPath = []
__modelsPath.push(path.join(__dirname, "./models"))
if (typeof __initialization === 'undefined') global.__initialization = []
__initialization.push(path.join(__dirname, "./config/initialize"))

const core = require(path.join(__corePath, '/app'))
const express = require("express");
const initialize = require(path.join(__corePath, "/config/initialize"));
const { config } = require(path.join(__corePath, "/config/config"));
const Apps = require(path.join(__corePath, '/models/app.model'))
const Users = require(path.join(__corePath, '/models/user.model'))
const Coach = require('./models/coach.model')
const Skater = require('./models/skater.model')
const localInitialization = require('./config/initialize')
const i18n = require(path.join(__corePath, '/i18n/i18n.config'))

const default_options = {
  staticPaths : [
    path.join(__dirname, './public'),
  ]
}

async function syncModuleApplications() {
  const applications = localInitialization.applications || []

  for (const application of applications) {
    const parentLink = application.parentLink
    let parent = null

    if (parentLink) {
      parent = await Apps.findOne({ link: parentLink })
      if (!parent) continue
    }

    const payload = { ...application }
    delete payload.parentLink
    payload.parent = parent ? parent._id : null

    await Apps.findOneAndUpdate(
      { link: payload.link },
      payload,
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    )
  }
}

function syncModuleLocales() {
  const moduleLocalesPath = path.join(__dirname, 'locales')
  const rootLocalesPath = path.resolve(__dirname, '../locales')

  if (!fs.existsSync(moduleLocalesPath) || !fs.existsSync(rootLocalesPath)) return

  const localeFiles = fs.readdirSync(moduleLocalesPath).filter(fileName => fileName.endsWith('.json'))

  localeFiles.forEach(fileName => {
    const moduleLocaleFile = path.join(moduleLocalesPath, fileName)
    const rootLocaleFile = path.join(rootLocalesPath, fileName)
    if (!fs.existsSync(rootLocaleFile)) return

    const moduleCatalog = JSON.parse(fs.readFileSync(moduleLocaleFile, 'utf8'))
    const rootCatalog = JSON.parse(fs.readFileSync(rootLocaleFile, 'utf8'))
    const mergedCatalog = { ...rootCatalog, ...moduleCatalog }

    if (JSON.stringify(rootCatalog) !== JSON.stringify(mergedCatalog)) {
      fs.writeFileSync(rootLocaleFile, `${JSON.stringify(mergedCatalog, null, 2)}\n`)
    }

    const localeName = path.basename(fileName, '.json')
    if (typeof i18n.getCatalog === 'function') {
      const activeCatalog = i18n.getCatalog(localeName) || {}
      Object.assign(activeCatalog, mergedCatalog)
    }
  })
}

function hideAdminRacesFromCachedMenu(req, res, next) {
  if (req.user?.roles?.includes('admin') || !Array.isArray(req.session?.apps)) return next()

  function removeRaces(apps) {
    return apps.filter(app => app.link !== '/management/tests-list').map(app => ({
      ...app,
      child: Array.isArray(app.child) ? removeRaces(app.child) : app.child
    }))
  }

  req.session.apps = removeRaces(req.session.apps)
  next()
}

module.exports.run = async function run(opts) {
  var options = {...default_options, ...opts}
  syncModuleLocales()
  let app = await core.setup({
    configureServiceRoutes(app) {
      app.use('/api/v1', require('./api/external.route'))
    },
    deserializeUser : function(id, done) {
    Users.findOne({ _id: id })
      .then(async user => {
        if (!user || user == null) return done(new Error(i18n.__('Invalid session user')))
        delete user.salt;
        delete user.hash;
          if (user.roles.includes('coach')) {
            var c = await Coach.findOne({user : user._id});
            if (c) user.clubs = c.clubs;
          }
          
          if (user.roles.includes('skater')) {
            var s = await Skater.findOne({user : user});
            if (s) user.skater = s.id;
          }
          
          return done(null, user)
      }).catch(done)
  }})
  
  options.staticPaths.forEach(element => {
    core.staticPaths.unshift(element)    
  });

  // core.staticPaths.unshift(path.join(__dirname, './public'))

  app.use('/country-list', express.static(path.join(__modulesPath, '/i18n-iso-countries/langs')));
  app.use('/ol', express.static(path.join(__modulesPath, '/ol')));
  app.use('/peity', express.static(path.join(__modulesPath, '/peity')));
  app.use('/chart', express.static(path.join(__modulesPath, '/chart.js')));
  app.use('/moment', express.static(path.join(__modulesPath, '/moment')));
  app = core.configureStatic(app)

  app.set('views', [path.join(__dirname, '/views'), path.join(__corePath, '/views')]);
  app.locals.registryImportFormats = options.registryImportFormats || []
  const seasonStartMonth = options.registryImportSeasonStartMonth === undefined ? 1 : options.registryImportSeasonStartMonth
  if (!Number.isInteger(seasonStartMonth) || seasonStartMonth < 1 || seasonStartMonth > 12) {
    throw new Error('registryImportSeasonStartMonth must be an integer between 1 and 12')
  }
  app.locals.registryImportSeasonStartMonth = seasonStartMonth
  app.use(hideAdminRacesFromCachedMenu)
  app.use('/api', require('./api/routes'))
  app.use('/', require('./views-routes/routes'));
  app = core.configureRoutes(app)
  app.use(require('./middlewares/missing-static'))


  app = core.configureErrorHandling(app)

  await initialize()
  await syncModuleApplications()

  console.log('Entorno:', config.app.ENV);

  // set port, listen for requests
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}.`);
  });
}
