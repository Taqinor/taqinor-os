const pw = require('C:/dev/taqinor-os/frontend/node_modules/playwright'); const webkit = pw[process.env.MOTEUR || 'webkit']
const fs = require('fs')
const BASE = 'http://127.0.0.1:4061'
const SHOTS = 'C:/dev/taqinor-os/logs/nightly-qa/playwright'
const MDP = /^MDP\s*=.*,\s*['"]([^'"]+)['"]\)/m.exec(fs.readFileSync('C:/Users/kasri/AppData/Local/Temp/claude/s/479279188307/scratchpad/instr/semer.py', 'utf8'))[1]
async function ouvrir(dir) {
  const ctx = await webkit.launchPersistentContext(dir, {
    baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    locale: 'fr-FR', permissions: ['geolocation'], geolocation: { latitude: 33.5731, longitude: -7.5898, accuracy: 15 },
  })
  await ctx.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch {}
    try { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = undefined } catch {}
  })
  const p = ctx.pages()[0] || await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('  [console.' + m.type() + ']', m.text().slice(0, 200)) })
  p.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 200)))
  return { ctx, p }
}
async function connecter(p) {
  const me = await p.request.get('/api/django/auth/me/')
  if (me.ok()) return
  const r = await p.request.post('/api/django/token/', { data: { username: 'rv_t1s', password: MDP } })
  if (r.status() !== 200) throw new Error('login ' + r.status())
}
async function fermerAccueil(p) {
  for (const n of ['Plus tard', 'Passer']) {
    const b = p.getByRole('button', { name: n })
    if (await b.count()) { try { await b.first().click({ timeout: 2000 }) } catch {} }
  }
}
module.exports = { webkit, BASE, SHOTS, ouvrir, connecter, fermerAccueil }
const { request } = require('C:/dev/taqinor-os/frontend/node_modules/playwright')
async function api() {
  const r = await request.newContext({ baseURL: BASE })
  const x = await r.post('/api/django/token/', { data: { username: 'rv_t1s', password: MDP } })
  if (x.status() !== 200) throw new Error('api login ' + x.status())
  return r
}
async function serveur(r, id) { return (await r.get(`/api/django/visites/visites/${id}/`)).json() }
function resume(v) {
  const photos = (v.checklist || []).reduce((n, b) => n + b.slots.reduce((m, s) => m + (s.photos ? s.photos.length : (s.nb_photos || 0)), 0), 0)
  return { statut: v.statut, en_route: !!v.en_route_le, arrivee: !!v.arrivee_le, photos, retour: v.retour_terrain, qualif: v.qualification, toiture: v.mesures && v.mesures.toiture }
}
module.exports.api = api; module.exports.serveur = serveur; module.exports.resume = resume
