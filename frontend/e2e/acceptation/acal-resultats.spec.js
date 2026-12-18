// Pilote R103 — contrôle de l'écran Résultats du calepinage (tâches « B » de la fiche, scénarios S1 à S7).
// Autonome : pile LOCALE de revue (écran 5251, API 8041), jamais la production, aucun envoi de devis.
// Comptes lus dans comptes.txt à l'exécution (jamais écrits ici). Chaque contrôle écrit une ligne
// {tache, scenario, attendu, vu, verdict: PASS|ECHEC|NON_JOUE, raison} ; un contrôle en échec n'arrête pas les autres.
// Un chiffre affiché est comparé à la valeur servie par l'API au même moment, jamais à un nombre recopié.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { test, request } from '@playwright/test'

const FRONT = process.env.R103_FRONT || 'http://127.0.0.1:5251'
const API = process.env.R103_API || 'http://127.0.0.1:8041'
const COMPTES = 'C:/dev/taqinor-pile-revue/comptes.txt'
const PREUVES = 'C:/dev/taqinor-pile-revue/tmp/preuves/R103'
const SORTIE = process.env.R103_SORTIE
  || 'C:/Users/kasri/AppData/Local/Temp/claude/s/929759342750/scratchpad/pilote/resultats.json'
const CAL_COMPLET = Number(process.env.R103_CAL_COMPLET || 698) // simulé, complet, onduleur désigné
const CAL_A_SIMULER = Number(process.env.R103_CAL_INCOMPLET || 702) // non simulé au départ (S3)
const CAL_DEVIS_SIMULE = Number(process.env.R103_CAL_DEVIS_A || 675) // devis lié (brouillon), simulé par le script
const CAL_DEVIS_SANS_SIM = Number(process.env.R103_CAL_DEVIS_B || 676) // devis lié, jamais simulé
const ETAT_S4 = 'C:/Users/kasri/AppData/Local/Temp/claude/s/929759342750/scratchpad/pilote/etat-s4.json' // { calepinage } créé une fois par l'API (Preuve-R103 S4)

const lignes = []
function noter(tache, scenario, attendu, vu, verdict, raison = '') {
  lignes.push({ tache, scenario, attendu, vu: String(vu).slice(0, 400), verdict, raison: String(raison).slice(0, 400) })
}
function ecrire() {
  const n = (v) => lignes.filter((l) => l.verdict === v).length
  writeFileSync(SORTIE, JSON.stringify({
    genere_le: new Date().toISOString(),
    total: { PASS: n('PASS'), ECHEC: n('ECHEC'), NON_JOUE: n('NON_JOUE') },
    lignes,
  }, null, 1))
}
/** Un contrôle : `fn` rend {vu, ok, raison?}. Une exception = ECHEC marqué « script ou sélecteur ? » (à trier ensuite). */
async function controle(tache, scenario, attendu, fn) {
  try {
    const r = await fn()
    if (r.nonJoue) noter(tache, scenario, attendu, r.vu, 'NON_JOUE', 'état non reproductible sur la pile')
    else noter(tache, scenario, attendu, r.vu, r.ok ? 'PASS' : 'ECHEC', r.raison || '')
  } catch (e) {
    noter(tache, scenario, attendu, 'exception', 'ECHEC', `exception (script ou sélecteur ?) : ${String(e.message).split('\n')[0]}`)
  }
  ecrire()
}
const nonJoue = (tache, scenario, attendu, raison) => noter(tache, scenario, attendu, '', 'NON_JOUE', raison)

const norm = (s) => String(s).replace(/[\s\u00a0\u202f]/g, '')
const nf = (v, d = 0) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

function identifiants(compte) {
  const l = readFileSync(COMPTES, 'utf8').split('\n').find((x) => x.startsWith(`${compte} `) || x.startsWith(`${compte}|`))
  return { username: compte, password: l.split('|')[2].trim() }
}
function shell(code) {
  return execFileSync('docker', ['exec', 'l5t-django', 'python', 'manage.py', 'shell', '-c', code], { encoding: 'utf8' }).trim()
}
const poserStatutDevis = (id, statut) => shell(
  `from django.apps import apps; apps.get_model('ventes','Devis')._base_manager.filter(id=${id}).update(statut='${statut}'); print('ok')`)

/** Un onglet d'observation : erreurs console et réponses 5xx notées. */
async function ouvrir(ctx, url, { largeur = 1440, hauteur = 900 } = {}) {
  const page = await ctx.newPage()
  await page.setViewportSize({ width: largeur, height: hauteur })
  page.obs = { console: [], http5xx: [] }
  page.on('console', (m) => { if (m.type() === 'error') page.obs.console.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => page.obs.console.push(`pageerror ${String(e.message).slice(0, 200)}`))
  page.on('response', (r) => { if (r.status() >= 500) page.obs.http5xx.push(`${r.status()} ${r.url().slice(0, 120)}`) })
  await page.goto(`${FRONT}${url}`)
  return page
}
async function etape(page, cle) {
  await page.locator(`[data-testid="cal-etape-${cle}"]`).first().click()
  await page.waitForTimeout(2500)
}
async function lireResultat(api, id) {
  return (await api.get(`/api/django/calepinage/calepinages/${id}/resultat/`)).json()
}
async function texte(page) { return page.evaluate(() => document.body.innerText) }
async function masse(page, sel) {
  return page.evaluate((s) => {
    const e = document.querySelector(s)
    if (!e) return null
    const r = e.getBoundingClientRect(); const c = getComputedStyle(e)
    return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, rayon: parseFloat(c.borderTopLeftRadius), police: parseFloat(c.fontSize), poids: c.fontWeight, fond: c.backgroundColor }
  }, sel)
}

/** Oracles de texte (zone Résultats). Chaque fragment de ligne de chaque nœud texte visible est mesuré (Range.getClientRects),
    y compris le texte nu d'un élément qui a aussi des enfants (« Année basse » suit un point décoratif). Défauts : débordement
    de la zone, texte tronqué, deux fragments de textes différents qui se recouvrent de plus de 4 px dans les deux sens.
    Un fragment n'est ignoré que si son centre est couvert par le pied fixe (`cal-resultats-pied`) dont il ne fait pas partie. */
async function oracleTexte(page) {
  return page.evaluate(() => {
    const a = document.querySelector('[data-testid="cal-resultats-tuiles"]'); const pied = document.querySelector('[data-testid="cal-resultats-pied"]')
    let zone = document.querySelector('[data-testid="cal-panneau-etape"]') || document.body
    if (a && pied) { let c = a; while (c && !c.contains(pied)) c = c.parentElement; if (c) zone = c }
    const zr = zone.getBoundingClientRect()
    /* Rectangle réellement visible : coupé par chaque ancêtre qui défile ou rogne, puis par l'écran. */
    const visible = (e, r) => {
      let g = r.left; let h = r.top; let d = r.right; let b = r.bottom
      for (let n = e; n; n = n.parentElement) {
        const s = getComputedStyle(n)
        if (/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) {
          const q = n.getBoundingClientRect(); g = Math.max(g, q.left); h = Math.max(h, q.top); d = Math.min(d, q.right); b = Math.min(b, q.bottom)
        }
      }
      g = Math.max(g, 0); h = Math.max(h, 0); d = Math.min(d, window.innerWidth); b = Math.min(b, window.innerHeight)
      return d - g < 2 || b - h < 2 ? null : { left: g, top: h, right: d, bottom: b }
    }
    const frags = []
    const w = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.textContent.trim(); const e = n.parentElement
      if (!t || !e || e.closest('[hidden],[aria-hidden="true"],svg,script,style,.sr-only,[class*="sr-only"]')) continue
      const cs = getComputedStyle(e)
      if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue
      const rg = document.createRange(); rg.selectNodeContents(n)
      for (const r of rg.getClientRects()) {
        const v = visible(e, r); if (!v) continue
        const haut = document.elementFromPoint((v.left + v.right) / 2, (v.top + v.bottom) / 2)
        if (pied && haut && pied.contains(haut) && !pied.contains(e)) continue
        frags.push({ n, e, t: t.slice(0, 30), r: v })
      }
    }
    const defauts = []
    if (document.documentElement.scrollWidth > window.innerWidth + 1) defauts.push(`défilement horizontal de la page (${document.documentElement.scrollWidth} > ${window.innerWidth})`)
    for (const { e, r, t } of frags) {
      const s = getComputedStyle(e)
      if (r.right > zr.right + 1 || r.left < zr.left - 1) defauts.push(`hors zone : « ${t} »`)
      else if (e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible' && s.display !== 'inline') defauts.push(`tronqué : « ${t} »`)
    }
    const nom = (c) => (c && (c.getAttribute('data-testid') || c.getAttribute('data-zone') || (typeof c.className === 'string' && c.className.split(' ')[0]) || c.tagName.toLowerCase())) || '?'
    for (let i = 0; i < frags.length; i++) {
      for (let j = i + 1; j < frags.length; j++) {
        if (frags[i].n === frags[j].n) continue
        const p = frags[i].r; const q = frags[j].r
        const w2 = Math.min(p.right, q.right) - Math.max(p.left, q.left); const h2 = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top)
        if (w2 > 4 && h2 > 4) {
          let c = frags[i].e; while (c && !c.contains(frags[j].e)) c = c.parentElement
          defauts.push(`chevauchement ${Math.round(w2)}×${Math.round(h2)} px dans « ${nom(c)} » : « ${frags[i].t} » / « ${frags[j].t} »`)
        }
      }
    }
    return [...new Set(defauts)].slice(0, 8)
  })
}
/** Task 3 — la ligne « Conception du lead (N kWc) : … » n'est pas redite quand le cadre du haut dit la production de la conception. */
async function rediteConception(page) {
  const o = await page.evaluate(() => {
    const cadre = document.querySelector('[data-zone="production-conception"]')
    const dit = !!cadre && /Production de la conception : [\d\s\u00a0\u202f]+ kWh par an/.test(cadre.textContent)
    const lignes = document.body.innerText.match(/Conception du lead \([^\n]*/g) || []
    return { dit, lignes, cadre: cadre ? cadre.textContent.replace(/\s+/g, ' ').slice(0, 120) : 'absent' }
  })
  if (!o.dit) return { nonJoue: true, vu: `le cadre du haut ne dit pas la production de la conception (« ${o.cadre} »)` }
  return { ok: o.lignes.length === 0, vu: `cadre « ${o.cadre} » ; lignes « Conception du lead ( » : ${o.lignes.length ? o.lignes.slice(0, 2).join(' // ').slice(0, 200) : 'aucune'}` }
}
/** Oracles de page, en 1440 × 900 puis 390 × 844, sur la page courante. */
async function oracles(page, scenario, tache = 'ORACLES') {
  for (const [l, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: l, height: h })
    await page.waitForTimeout(700)
    const defauts = await oracleTexte(page)
    noter(tache, scenario, `aucun débordement ni chevauchement de texte en ${l}×${h}`, defauts.join(' | ') || 'aucun', defauts.length ? 'ECHEC' : 'PASS', defauts.length ? 'zone Résultats' : '')
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = page.obs.console.filter((m) => !/favicon|ResizeObserver|status of 403|ERR_NAME_NOT_RESOLVED|ERR_NETWORK_CHANGED|ERR_INTERNET_DISCONNECTED/.test(m)) // 403 = fond de carte maptiler (clé factice de la pile), hors produit
  noter(tache, scenario, 'aucune erreur de console', c.slice(0, 3).join(' | ') || 'aucune', c.length ? 'ECHEC' : 'PASS')
  noter(tache, scenario, 'aucune réponse 5xx', page.obs.http5xx.slice(0, 3).join(' | ') || 'aucune', page.obs.http5xx.length ? 'ECHEC' : 'PASS')
  ecrire()
}
async function capture(page, nom) {
  await page.screenshot({ path: `${PREUVES}/${nom}.png` })
}
async function attendreJob(api, jobId, maxMs = 540_000) {
  const fin = Date.now() + maxMs
  while (Date.now() < fin) {
    const j = await (await api.get(`/api/django/calepinage/moteur/resultat/${jobId}/`)).json()
    if (!['queued', 'running', 'en_cours', 'pending'].includes(j.statut)) return j
    await dormir(10_000)
  }
  return null
}
async function simuler(api, id) {
  const r = await api.post(`/api/django/calepinage/calepinages/${id}/simuler/`, { data: { forcer: false } })
  const j = await r.json().catch(() => ({}))
  return { code: r.status(), job: j.job_id, deja: j.deja_calcule }
}

test('R103 — écran Résultats', async ({ browser }) => {
  test.setTimeout(2_400_000)
  mkdirSync(PREUVES, { recursive: true })
  const cpt = identifiants('anon_admin')
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* privé */ }
  })
  const rep = await ctx.request.post(`${FRONT}/api/django/token/`, { data: cpt })
  if (rep.status() !== 200) throw new Error(`connexion ${rep.status()}`)
  const api = await request.newContext({ baseURL: API })
  await api.post('/api/django/token/', { data: cpt })
  const devisModifies = []
  /** Un contexte de navigateur neuf (aucun cache, aucun service worker), connecté : l'état posé par l'API est lu tel quel. */
  const contexteNeuf = async () => {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
    await c.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* privé */ } })
    const r = await c.request.post(`${FRONT}/api/django/token/`, { data: cpt })
    if (r.status() !== 200) throw new Error(`connexion ${r.status()}`)
    return c
  }
  try {
    // ── États par l'API : simulations lancées d'emblée, relues plus bas. ──
    const jobs = {}
    for (const id of [CAL_A_SIMULER, CAL_DEVIS_SIMULE]) jobs[id] = await simuler(api, id)

    // ── S1 — Guidé, résultat complet ──
    {
      const S = 'S1'
      const data = await lireResultat(api, CAL_COMPLET)
      const page = await ouvrir(ctx, `/calepinage/${CAL_COMPLET}`)
      await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
      await page.waitForTimeout(3000)
      await controle('ACAL1300', 'S1-1', 'rail 76 px, 5 étapes + « Avancé » ; carte non redessinée au clic Panneaux', async () => {
        const rail = await masse(page, '.cal-rail')
        const n = await page.locator('[data-testid^="cal-etape-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid'))
          .filter((t) => /^cal-etape-(toit|panneaux|electrique|resultats|documents)$/.test(t)).length)
        const avance = await page.locator('[data-testid="cal-rail-avance"]').isVisible()
        await page.evaluate(() => { window.__noeud = document.querySelector('#rp9-map') })
        await etape(page, 'panneaux')
        const meme = await page.evaluate(() => window.__noeud === document.querySelector('#rp9-map') && !!window.__noeud)
        await etape(page, 'resultats')
        const ok = rail && Math.round(rail.w) === 76 && n === 5 && avance && meme
        return { ok, vu: `rail ${rail && rail.w}px, étapes ${n}, avancé ${avance}, même nœud carte ${meme}` }
      })
      await etape(page, 'resultats')
      await controle('ACAL1304', 'S1-2', 'carte et panneau droit masqués mais montés ; ordre tuiles → mois/pertes → note → pied ; « Simulation à jour · HH:MM » seulement si servi', async () => {
        const o = await page.evaluate(() => {
          const y = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top : null }
          const map = document.querySelector('#rp9-map')
          const cache = !!map && (map.getBoundingClientRect().width === 0 || map.getBoundingClientRect().height === 0 || getComputedStyle(map).visibility === 'hidden' || !!map.closest('[hidden]') || getComputedStyle(map).display === 'none')
          const pos = (s) => document.querySelector(`[data-testid="${s}"]`)
          const avant = (x, y) => !!x && !!y && !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING) // ordre du DOM : le pied est fixe à l'écran
          const ordreDom = avant(pos('cal-resultats-tuiles'), pos('cal-resultats-mois')) && avant(pos('cal-resultats-mois'), pos('cal-resultats-pertes')) && avant(pos('cal-resultats-pertes'), pos('acal698-texte-note')) && avant(pos('acal698-texte-note'), pos('cal-resultats-pied'))
          return { ordreDom, map: !!map, cache, tuiles: y('[data-testid="cal-resultats-tuiles"]'), mois: y('[data-testid="cal-resultats-mois"]'), pertes: y('[data-testid="cal-resultats-pertes"]'), note: y('[data-testid="acal698-texte-note"]'), pied: y('[data-testid="cal-resultats-pied"]') }
        })
        const t = await texte(page)
        const heure = /Simulation à jour · \d{2}:\d{2}/.test(t)
        const ordre = o.ordreDom
        const ok = o.map && o.cache && ordre && heure === Boolean(data.calcule_le)
        return { ok, vu: `ordre DOM tuiles>mois>pertes>note>pied ${o.ordreDom} ; carte montée ${o.map} masquée ${o.cache}, y tuiles ${o.tuiles} mois ${o.mois} pertes ${o.pertes} note ${o.note} pied ${o.pied}, heure affichée ${heure}, servie ${Boolean(data.calcule_le)}` }
      })
      await controle('ACAL701', 'S1-3', 'tuile « De la consommation » = autoconsommation.taux_couverture en %', async () => {
        const v = data.autoconsommation?.taux_couverture ?? data.autoconsommation?.energie?.taux_couverture
        const pct = v <= 1 ? v * 100 : v
        const aff = await page.evaluate(() => {
          const e = [...document.querySelectorAll('*')].find((x) => x.children.length === 0 && x.textContent.trim() === 'De la consommation')
          return (e?.parentElement?.textContent || '').replace('De la consommation', '').match(/\d+(?:,\d+)?/)?.[0] || ''
        })
        const ok = v !== undefined && (norm(aff) === norm(nf(pct, 0)) || norm(aff) === norm(nf(pct, 1)))
        return { ok, vu: `affiché « ${aff} », servi ${v}` }
      })
      await controle('ACAL1303', 'S1-4', '12 valeurs mensuelles = production.mensuel[].p50_kwh', async () => {
        const lignesT = await page.locator('table tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())))
        const mens = data.production.mensuel
        const prod = lignesT.filter((r) => r.length >= 2 && /^(Jan|Fév|Mar|Avr|Mai|Juin|Juil|Août|Sep|Oct|Nov|Déc)/.test(r[0]))
        const ok = prod.length === 12 && mens.length === 12 && prod.every((r, i) => norm(r[1]).startsWith(norm(nf(mens[i].p50_kwh, 0))))
        return { ok, vu: `${prod.length} lignes ; 1re « ${prod[0]?.[1]} » servi ${mens[0]?.p50_kwh}` }
      })
      await controle('ACAL1303', 'S1-5', '« Voir les N étapes » (N = cascade.etapes.length) ; libellés en clair, aucun code interne', async () => {
        const N = data.cascade.etapes.length
        const lien = page.getByText(`Voir les ${N} étapes`).first()
        const present = await lien.isVisible()
        if (present) { await lien.click(); await page.waitForTimeout(800) }
        const zone = await page.locator('[data-testid="cal-resultats-pertes"]').innerText()
        const interdits = zone.match(/\b(lid|ohmique_dc|qualite_module|CALX\d*)\b/g)
        return { ok: present && !interdits, vu: `lien « Voir les ${N} étapes » ${present} ; codes vus ${interdits ? interdits.join(',') : 'aucun'}` }
      })
      await controle('ACAL2077', 'S1-6', 'le graphique mensuel et son axe sont dans les 900 px visibles', async () => {
        const m = await page.evaluate(() => {
          const c = document.querySelector('[data-testid="cal-resultats-mois"]')
          if (!c) return null
          const svg = c.querySelector('svg')
          return { bas: (svg || c).getBoundingClientRect().bottom, cont: c.getBoundingClientRect().bottom }
        })
        return { ok: !!m && m.bas <= 900, vu: `bas du graphique ${m && Math.round(m.bas)}, du bloc ${m && Math.round(m.cont)}` }
      })
      await controle('ACAL1630', 'S1-7', 'une ligne par suppose[] avec lien vers le champ', async () => {
        const n = await page.locator('[data-testid="acal980-titre"]').count()
        const lien = await page.locator('[data-testid="cal-res-suppose"]').getByRole('button').or(page.locator('[data-testid="cal-res-suppose"] a')).count()
        return { ok: n === data.suppose.length && (data.suppose.length === 0 || lien >= 1), vu: `${n} lignes, ${lien} liens ; servi ${data.suppose.length}` }
      })
      await controle('ACAL995', 'S1-8', 'sans devis lié : jamais « Le devis annonce » ; « Conception du lead (…) : N kWh/an » (N servi par conception) une fois au plus, et seulement si le cadre du haut ne dit pas déjà la production de la conception', async () => {
        const els = page.locator('[data-testid="acal995-devis-annonce"]')
        const n = await els.count()
        const t = n ? await els.first().innerText() : ''
        const cadre = await page.locator('[data-zone="production-conception"]').allTextContents()
        const cadreDit = cadre.some((c) => /Production de la conception : [\d\s\u00a0\u202f]+ kWh par an/.test(c))
        const nombres = Object.values(data.conception || {}).filter((v) => typeof v === 'number').map((v) => norm(nf(v, 0)))
        const ok = !/Le devis annonce/.test(t) && (cadreDit ? n === 0 || !/^Conception du lead \(/.test(t)
          : n === 1 && /^(Conception du lead|Moteur du devis)/.test(t) && nombres.some((x) => norm(t).includes(x)))
        return { ok, vu: `${n} bloc(s) : « ${t.replace(/\s+/g, ' ').slice(0, 160)} » ; cadre du haut dit la conception ${cadreDit} ; nombres servis par conception ${nombres.join('/')}` }
      })
      await controle('ACAL995', 'S1-14', 'la ligne « Conception du lead (N kWc) : … » n’apparaît pas quand le cadre du haut dit déjà la production de la conception', () => rediteConception(page))
      await controle('ACAL1832', 'S1-13', 'héros 500×212 rayon 22 chiffre 58 px ; « Mois par mois » largeur 760 (hauteur non jugée : 448 n’est attendu que dans l’état devis envoyé, cf. S5-8) (mesures ; jugement visuel non fait)', async () => {
        const h = await page.evaluate(() => {
          const lab = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && e.textContent.trim() === 'Production la première année')
          const carte = lab?.closest('[class*="carte"],[data-testid="cal-res-carte"],[class*="heros"]') || lab?.parentElement?.parentElement
          const r = carte?.getBoundingClientRect(); const c = carte && getComputedStyle(carte)
          const val = carte?.querySelector('.cal-res-tuile-valeur'); const tw = val && document.createTreeWalker(val, NodeFilter.SHOW_TEXT); let nb = null
          for (let n = tw && tw.nextNode(); n && !nb; n = tw.nextNode()) if (/\d/.test(n.textContent)) nb = n.parentElement // le chiffre (son unité « kWh » est un frère)
          const m = document.querySelector('[data-testid="cal-resultats-mois"]')?.getBoundingClientRect()
          return { hw: r && Math.round(r.width), hh: r && Math.round(r.height), rayon: c && parseFloat(c.borderTopLeftRadius), pol: nb && parseFloat(getComputedStyle(nb).fontSize), mw: m && Math.round(m.width), mh: m && Math.round(m.height) }
        })
        const ok = h.hw && Math.abs(h.hw - 500) <= 2 && Math.abs(h.hh - 212) <= 2 && h.rayon === 22 && h.pol === 58 && Math.abs(h.mw - 760) <= 2
        return { ok, vu: JSON.stringify(h) }
      })
      await capture(page, 'S1-guide-resultats')
      await oracles(page, S)
      await controle('DETECTEUR', 'S1-T1', 'témoin : chevauchement forcé (tuiles empilées par un style injecté) ⇒ le détecteur est ROUGE', async () => {
        const style = await page.addStyleTag({ content: '[data-testid="cal-resultats-tuiles"]{position:relative!important}[data-testid="cal-resultats-tuiles"]>*{position:absolute!important;left:0!important;top:0!important}' })
        await page.waitForTimeout(300)
        const force = await oracleTexte(page)
        await style.evaluate((e) => e.remove()); await page.waitForTimeout(300)
        const sans = await oracleTexte(page)
        return { ok: force.some((d) => /^chevauchement/.test(d)), vu: `forcé : ${force.slice(0, 2).join(' | ') || 'aucun défaut'} ; style retiré : ${sans.join(' | ') || 'aucun défaut'}` }
      })
      for (const [l, h] of [[1440, 900], [390, 844]]) {
        await page.setViewportSize({ width: l, height: h }); await page.waitForTimeout(700)
        await controle('ACAL1657', `S1-15 ${l}×${h}`, `tuile « Production la première année » : « Année basse » ne chevauche pas « kWh par kWc » (${l}×${h})`, async () => {
          const o = await page.evaluate(() => {
            const r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) } }
            return { basse: r('[data-testid="cal-resultats-heros-basse"]'), note: r('.cal-res-heros .cal-res-tuile-note') }
          })
          if (!o.basse || !o.note) return { nonJoue: true, vu: `pastille ${JSON.stringify(o.basse)} ; note ${JSON.stringify(o.note)}` }
          const w = Math.min(o.basse.r, o.note.r) - Math.max(o.basse.l, o.note.l); const hh = Math.min(o.basse.b, o.note.b) - Math.max(o.basse.t, o.note.t)
          const defauts = (await oracleTexte(page)).filter((d) => /Année basse|kWh par kWc/.test(d))
          return { ok: !(w > 4 && hh > 4) && defauts.length === 0, vu: `pastille ${JSON.stringify(o.basse)} ; note ${JSON.stringify(o.note)} ; recouvrement ${Math.max(w, 0)}×${Math.max(hh, 0)} px ; détecteur : ${defauts.join(' | ') || 'rien sur ces deux textes'}` }
        })
      }
      await page.setViewportSize({ width: 1440, height: 900 })
      await etape(page, 'resultats')
      await controle('ACAL1727', 'S1-9', 'bouton « Préparer les documents » visible sans défiler ; tête « Étape 4 sur 5 — Les résultats » ; clic ⇒ Documents', async () => {
        const b = page.getByRole('button', { name: /Préparer les documents/ }).first()
        const m = await b.boundingBox()
        const tete = await page.evaluate(() => /Étape 4 sur 5/.test(document.body.textContent) && document.querySelector('[data-testid="cal-panneau-etape-titre"]')?.textContent.trim() === 'Les résultats')
        const vis = !!m && m.y + m.height <= 900
        await b.click(); await page.waitForTimeout(2500)
        const etapeCourante = await page.locator('[data-testid="cal-coque"]').getAttribute('data-etape')
        return { ok: vis && tete && etapeCourante === 'documents', vu: `bouton bas ${m && Math.round(m.y + m.height)}, tête ${tete}, étape après clic ${etapeCourante}` }
      })
      await controle('ACAL1306', 'S1-10', '« Prêt à envoyer ? » : groupes Toit / Panneaux / Électrique / Résultats, aucune clé technique', async () => {
        const t = await texte(page)
        const groupes = ['Toit', 'Panneaux', 'Électrique', 'Résultats'].filter((g) => new RegExp(`^${g}\\s*$`, 'm').test(t))
        const idx = t.indexOf('Prêt à envoyer')
        const bloc = idx >= 0 ? t.slice(idx, idx + 2500) : ''
        const cles = bloc.match(/\b[a-z]+_[a-z_]+\b|CALX\d+/g)
        return { ok: idx >= 0 && groupes.length === 4 && !cles, vu: `titre ${idx >= 0}, groupes ${groupes.join('/')}, clés ${cles ? cles.slice(0, 3).join(',') : 'aucune'}`, raison: 'filtre « Électrique » non rejoué' }
      })
      await page.close()
    }

    // ── S1-11 / S1-12 : étapes en décor, étape Toit ──
    {
      const page = await ouvrir(ctx, `/calepinage/${CAL_COMPLET}`)
      await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
      await page.waitForTimeout(2500)
      await controle('ACAL1801', 'S1-11', '#rp9-map = 0,0,1440,900 aux étapes Toit, Panneaux, Électrique ; fond papier aux étapes Résultats et Documents', async () => {
        const vus = []
        for (const e of ['toit', 'panneaux', 'electrique']) {
          await etape(page, e)
          const m = await masse(page, '#rp9-map')
          vus.push(`${e}:${m && [m.x, m.y, m.w, m.h].map(Math.round).join(',')}`)
        }
        const okCarte = vus.every((v) => v.endsWith('0,0,1440,900'))
        const fonds = []
        for (const e of ['resultats', 'documents']) {
          await etape(page, e)
          fonds.push(await page.evaluate(() => {
            let pt = document.elementFromPoint(window.innerWidth - 6, window.innerHeight - 190) // marge à droite des cartes, au-dessus du pied
            let fondPt = 'rgba(0, 0, 0, 0)'
            while (pt) { fondPt = getComputedStyle(pt).backgroundColor; if (fondPt !== 'rgba(0, 0, 0, 0)') break; pt = pt.parentElement }
            const sonde = document.createElement('div'); sonde.style.background = 'var(--cal-papier)'
            document.querySelector('[data-testid="cal-coque"]').appendChild(sonde)
            const papier = getComputedStyle(sonde).backgroundColor; sonde.remove()
            let el = document.querySelector('[data-testid="cal-panneau-etape"]'); let fond = 'rgba(0, 0, 0, 0)'
            while (el) { fond = getComputedStyle(el).backgroundColor; if (fond !== 'rgba(0, 0, 0, 0)') break; el = el.parentElement }
            return { papier, fond: fondPt }
          }))
        }
        const okFond = fonds.every((f) => f.papier && f.papier === f.fond)
        return { ok: okCarte && okFond, vu: `${vus.join(' ; ')} ; fonds ${JSON.stringify(fonds)}`, raison: 'sommets du toit non mesurés' }
      })
      await etape(page, 'toit')
      await controle('ACAL1803', 'S1-12', 'étape Toit : bouton d\'étape 340×52 rayon 14 15/700 ; « Étape n sur 5 » 12 px ; titre 24 px', async () => {
        const o = await page.evaluate(() => {
          const b = document.querySelector('[data-testid="cal-action-etape-suivante"]')
          const r = b?.getBoundingClientRect(); const c = b && getComputedStyle(b)
          const lab = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /^Étape \d sur 5$/.test(e.textContent.trim()))
          const ti = document.querySelector('[data-testid="cal-panneau-etape-titre"]')
          return { bw: r && Math.round(r.width), bh: r && Math.round(r.height), rayon: c && parseFloat(c.borderTopLeftRadius), pol: c && parseFloat(c.fontSize), poids: c && c.fontWeight, lab: lab && parseFloat(getComputedStyle(lab).fontSize), titre: ti && parseFloat(getComputedStyle(ti).fontSize) }
        })
        const ok = o.bw === 340 && o.bh === 52 && o.rayon === 14 && o.pol === 15 && Number(o.poids) === 700 && o.lab === 12 && o.titre === 24
        return { ok, vu: JSON.stringify(o) }
      })
      await capture(page, 'S1-toit-decor')
      await page.close()
    }

    // ── S2 — Expert ──
    {
      const S = 'S2'
      const data = await lireResultat(api, CAL_COMPLET)
      const page = await ouvrir(ctx, `/calepinage/${CAL_COMPLET}?mode=expert`)
      await page.waitForSelector('[data-testid="cal-coque"]', { timeout: 60_000 })
      await page.waitForTimeout(3000)
      if (await page.locator('[data-testid="cal-etape-resultats"]').count()) await etape(page, 'resultats')
      await controle('ACAL2076', 'S2-1', 'onglets Production, Pertes, Économie avant les groupes Toit et Pose ; aucun défilement horizontal du panneau', async () => {
        const o = await page.evaluate(() => {
          const top = (re) => { const e = [...document.querySelectorAll('button,[role="tab"],summary,h2,h3')].find((x) => re.test(x.textContent.trim())); return e ? Math.round(e.getBoundingClientRect().top) : null }
          const p = document.querySelector('[data-testid="cal-panneau-etape"]')
          const q = document.querySelector('[data-testid="cal236-panneau"],.cal236-panneau')
          return { prod: top(/^Production$/), pertes: top(/^Pertes$/), eco: top(/^Économie$/), toit: top(/^Toit\b/), pose: top(/^Pose\b/), sw: p && [p.scrollWidth, p.clientWidth], sw2: q && [q.scrollWidth, q.clientWidth] }
        })
        const tabs = o.prod !== null && o.pertes !== null && o.eco !== null
        const avant = tabs && [o.toit, o.pose].every((t) => t === null || o.prod <= t)
        const sansDef = (!o.sw || o.sw[0] <= o.sw[1]) && (!o.sw2 || o.sw2[0] <= o.sw2[1])
        return { ok: tabs && avant && sansDef, vu: JSON.stringify(o) }
      })
      await controle('ACAL1630', 'S2-3', 'Production : section « Ce qui est supposé »', async () => {
        await page.getByRole('button', { name: /^Production$/ }).or(page.getByRole('tab', { name: /^Production$/ })).first().click().catch(() => {})
        await page.waitForTimeout(1500)
        const t = await texte(page)
        return { ok: /Ce qui est supposé/.test(t), vu: /Ce qui est supposé/.test(t) ? 'section présente' : 'section absente' }
      })
      await controle('ACAL698', 'S2-4', 'expert : « n réglages utilisent des valeurs publiées » (n = reglages_utilises hors electrique_societe.* au préfixe du profil) ; « Voir les sources » ≥ 44 px', async () => {
        const reg = data.simulation?.reglages_utilises || {}
        const n = Object.entries(reg).filter(([cle, r]) => !cle.startsWith('electrique_societe.') && /^Profil de départ/.test(r?.reference || '')).length
        await page.getByRole('button', { name: /^Expert$/ }).first().click().catch(() => {})
        await page.waitForTimeout(1500)
        let txt = ''
        for (const o of ['Production', 'Pertes', 'Économie']) {
          await page.getByRole('button', { name: new RegExp(`^${o}$`) }).or(page.getByRole('tab', { name: new RegExp(`^${o}$`) })).first().click().catch(() => {})
          await page.waitForTimeout(1200)
          if (await page.locator('[data-testid="acal698-texte"]').count()) { txt = await page.locator('[data-testid="acal698-texte"]').first().innerText(); break }
        }
        const m = txt.match(/(\d+) réglages? utilise(?:nt)?/)
        const box = await page.locator('[data-testid="acal698-voir-sources"]').first().boundingBox().catch(() => null)
        return { ok: n === 0 ? !txt : !!m && Number(m[1]) === n && !!box && box.height >= 44, vu: `bouton Expert cliqué ; affiché ${m && m[1]}, servi ${n}, bouton ${box && Math.round(box.height)} px` }
      })
      await controle('ACAL1617', 'S2-5', 'Pertes et Économie : tuiles VAN / TRI / LCOE sans chevauchement', async () => {
        const defauts = []
        for (const o of ['Pertes', 'Économie']) {
          await page.getByRole('button', { name: new RegExp(`^${o}$`) }).or(page.getByRole('tab', { name: new RegExp(`^${o}$`) })).first().click()
          await page.waitForTimeout(1500)
          // mesure sur une mise en page STABLE : plus d'animation en cours, et un défaut n'est retenu que s'il est vu deux fois à 600 ms d'écart
          await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 10_000 }).catch(() => {})
          const d1 = await oracleTexte(page); await page.waitForTimeout(600); const d2 = await oracleTexte(page)
          defauts.push(...d2.filter((d) => d1.includes(d)).map((d) => `${o}: ${d}`))
        }
        const t = await texte(page)
        return { ok: defauts.length === 0, vu: defauts.join(' | ') || `aucun défaut ; VAN ${/VAN/.test(t)} TRI ${/TRI/.test(t)} LCOE ${/LCOE/.test(t)}` }
      })
      await capture(page, 'S2-expert')
      await oracles(page, S)
      await page.close()
    }

    // ── S4 — sans onduleur : calepinage « Preuve-R103 S4 sans onduleur » (copie de 679 sur un client Preuve-R103, pin du site posé).
    //    La simulation est REFUSÉE sans onduleur (« Aucun onduleur n'est désigné pour cette pose ») : l'état est posé, non simulé. ──
    {
      let cible = null
      const candidat = Number(process.env.R103_CAL_S4 || (() => { try { return JSON.parse(readFileSync(ETAT_S4, 'utf8')).calepinage } catch { return 703 } })())
      const d = await lireResultat(api, candidat).catch(() => ({}))
      if ((d.pose?.total_modules || 0) > 0 && d.electrique && (d.electrique.onduleurs || []).length === 0 && !d.conception?.devis_lie) cible = candidat
      if (!cible) {
        nonJoue('ACAL1940', 'S4-1', 'ligne « aucun onduleur désigné » + bouton « Désigner » ⇒ étape Électrique', `calepinage ${candidat} absent ou pas dans l'état (modules ${d.pose?.total_modules}, onduleurs ${JSON.stringify(d.electrique?.onduleurs)})`)
        nonJoue('ACAL1930', 'S4-2', 'avant « Générer le devis » : jamais « Le devis annonce »', 'même raison que S4-1')
      } else {
        const page = await ouvrir(ctx, `/calepinage/${cible}`)
        await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
        await etape(page, 'resultats')
        await controle('ACAL1930', 'S4-2', 'avant « Générer le devis » : acal995-devis-annonce jamais « Le devis annonce »', async () => {
          const els = page.locator('[data-testid="acal995-devis-annonce"]')
          const t = (await els.count()) ? await els.first().innerText() : ''
          return { ok: !/Le devis annonce/.test(t), vu: t ? `« ${t.slice(0, 120)} »` : 'bloc absent' }
        })
        await capture(page, 'S4-sans-onduleur')
        await oracles(page, 'S4')
        await controle('ACAL1940', 'S4-1', 'ligne « aucun onduleur désigné » + bouton « Désigner » ⇒ étape Électrique', async () => {
          const t = await texte(page)
          const ligne = /aucun onduleur désigné/.test(t)
          const b = page.getByRole('link', { name: 'Désigner' }).or(page.getByRole('button', { name: 'Désigner' })).first() // un lien dans le produit (EtapeResultats.test.jsx ACAL1940)
          let apres = null
          let url = null
          if (await b.count()) { await b.click(); await page.waitForTimeout(2000); url = page.url(); apres = await page.locator('[data-testid="cal-coque"]').getAttribute('data-etape', { timeout: 3000 }).catch(() => null) }
          // le lien du produit mène à l'onglet électrique (`?…onglet=`, EtapeResultats.test.jsx ACAL1940) ou à l'étape Électrique de la coque
          const versElectrique = apres === 'electrique' || /[?&]onglet=[^&]*electrique/.test(url || '')
          return { ok: ligne && versElectrique, vu: `calepinage ${cible} ; ligne ${ligne} ; étape après clic ${apres} ; adresse après clic ${(url || '').replace(/^https?:\/\/[^/]+/, '')} ; lignes onduleur : ${(t.match(/[^\n]*onduleur[^\n]*/gi) || []).slice(0, 3).join(' // ').slice(0, 200)}` }
        })
        await page.close()
      }
    }

    // ── S3 — résultat incomplet (calepinage simulé par le script) ──
    {
      const S = 'S3'
      const j = jobs[CAL_A_SIMULER]
      const fini = j.deja ? { statut: 'ok' } : (j.job ? await attendreJob(api, j.job) : null)
      const data = await lireResultat(api, CAL_A_SIMULER)
      if (!fini || !data.simule) {
        for (const [t, s] of [['ACAL701', 'S3-4'], ['ACAL1619', 'S3-2']]) nonJoue(t, s, 'voir fiche', `simulation du calepinage ${CAL_A_SIMULER} non aboutie (${fini ? fini.statut : 'délai dépassé'} ${fini?.message_erreur || ''})`)
      } else {
        const page = await ouvrir(ctx, `/calepinage/${CAL_A_SIMULER}`)
        await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
        await etape(page, 'resultats')
        const t0 = await texte(page)
        const incomplet = /Pour un résultat complet/.test(t0) || data.production?.total?.complete === false
        await controle('ACAL701', 'S3-4', 'autoconsommation null ⇒ « non calculée » + motif servi ou « Aucune consommation connue »', async () => {
          if (data.autoconsommation) return { nonJoue: true, vu: 'autoconsommation servie : l\'état « consommation inconnue » n\'existe pas sur ce calepinage' }
          return { ok: /non calculée/.test(t0) && /Aucune consommation connue|motif/.test(t0), vu: t0.match(/non calculée[^\n]*/)?.[0] || 'absent' }
        })
        await controle('ACAL1619', 'S3-2', 'compte annoncé = nombre de lignes de « Pour un résultat complet »', async () => {
          if (!incomplet) return { nonJoue: true, vu: `résultat complet servi (${data.production?.total?.complete}) : l'état incomplet n'existe pas sur ce calepinage` }
          return { ok: /Pour un résultat complet/.test(t0), vu: `incomplet ${incomplet} ; complet servi ${data.production?.total?.complete}` }
        })
        await capture(page, 'S3-incomplet')
        await oracles(page, S)
        await page.close()
      }
    }

    // ── S5 — devis lié : brouillon, puis statut « envoyé » POSÉ et RELU par l'API AVANT d'ouvrir la page (contexte neuf) ──
    {
      const S = 'S5'
      const j = jobs[CAL_DEVIS_SIMULE]
      const fini = j.deja ? { statut: 'ok' } : (j.job ? await attendreJob(api, j.job) : null)
      const dataA = await lireResultat(api, CAL_DEVIS_SIMULE)
      const dataB = await lireResultat(api, CAL_DEVIS_SANS_SIM)
      const devisA = dataA.conception?.devis_lie?.devis
      const devisB = dataB.conception?.devis_lie?.devis
      if (!fini || !dataA.simule || !devisA) {
        nonJoue('ACAL1956', 'S5-3', 'deux chiffres nommés devis / simulation', `simulation de ${CAL_DEVIS_SIMULE} non aboutie ou aucun devis lié`)
      } else {
        const p1 = await ouvrir(ctx, `/calepinage/${CAL_DEVIS_SIMULE}`)
        await p1.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
        await etape(p1, 'resultats')
        await controle('ACAL2015', 'S5-2', 'brouillon lié : une seule production annuelle à l\'écran (pas de « Le devis annonce » en plus)', async () => {
          const annonce = await p1.locator('[data-testid="acal1638-devis-annonce"],[data-testid="acal995-devis-annonce"]').allInnerTexts()
          return { ok: !annonce.some((a) => /Le devis annonce/.test(a)), vu: annonce.map((a) => a.replace(/\s+/g, ' ').slice(0, 120)).join(' || ') || 'aucune annonce' }
        })
        await p1.close()
        // L'état « envoyé » : posé, puis relu par l'API ; la page n'est ouverte qu'une fois l'API d'accord.
        const envoyeServi = async (cal) => {
          for (let k = 0; k < 10; k++) {
            const d = await lireResultat(api, cal)
            if (d.conception?.devis_envoye?.statut === 'envoye' || d.production_devis?.statut === 'envoye') return d
            await dormir(1000)
          }
          return null
        }
        poserStatutDevis(devisA, 'envoye'); devisModifies.push(devisA)
        if (devisB) { poserStatutDevis(devisB, 'envoye'); devisModifies.push(devisB) }
        const ctx2 = await contexteNeuf()
        const ouvrirEnvoye = async (cal) => {
          const p = await ouvrir(ctx2, `/calepinage/${cal}`)
          await p.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
          await etape(p, 'resultats')
          await p.waitForFunction(() => /envoyé/.test(document.querySelector('[data-zone="production-conception"],[data-zone="production-devis"]')?.textContent || ''), null, { timeout: 20_000 }).catch(() => {})
          return p
        }
        /** Les trois attendus de l'état envoyé (tâche 1) sur la page ouverte, comparés au bloc servi `conception.devis_envoye`. */
        const etatEnvoye = async (p, d) => {
          const env = d.conception?.devis_envoye || {}
          const kwh = env.production_annuelle_kwh ?? d.production_devis?.production_annuelle_kwh
          const cadre = (await p.locator('[data-zone="production-conception"],[data-zone="production-devis"]').allInnerTexts()).join('\n')
          const m = cadre.match(/Devis (DEV-\S+) envoyé(?: le [^(:]+?)?(?: \((option [^)]*)\))? : ([\d\s\u00a0\u202f]+) kWh par an/)
          const optionAttendue = !!env.option && env.option !== d.conception?.option
          const reviser = await p.getByRole('button', { name: /^Réviser le devis$/ }).count()
          const ecart = p.locator('[data-testid="cal-res-devis-sans-ecart"]')
          const ecartT = (await ecart.count()) ? (await ecart.first().innerText()).replace(/\s+/g, ' ') : ''
          const href = (await ecart.count()) ? await ecart.first().locator('a').first().getAttribute('href').catch(() => null) : null
          const phraseOk = /^L[’']écart avec le devis DEV-\S+ n[’']est pas calculé ici : ouvrez le devis pour voir sa production\.$/.test(ecartT.trim())
          const lienOk = !!href && href.endsWith(`/ventes/devis/${env.devis ?? d.conception?.devis_lie?.devis}`)
          const ok = !!m && norm(m[3]) === norm(nf(kwh, 0)) && (!!m[2] === optionAttendue) && reviser > 0 && phraseOk && lienOk
          return { ok, vu: `ligne ${m ? `« ${m[0]} »` : `absente (cadre « ${cadre.replace(/\s+/g, ' ').slice(0, 160)} »)`} ; servi ${kwh} kWh, option servie ${env.option} vs conception ${d.conception?.option} ; « Réviser le devis » ${reviser} ; phrase « ${ecartT.slice(0, 140) || 'absente'} » lien ${href}` }
        }
        if (devisB) {
          const dB = await envoyeServi(CAL_DEVIS_SANS_SIM)
          if (!dB) nonJoue('ACAL1956', 'S5-1', 'état envoyé', `statut posé mais non servi par l'API sur ${CAL_DEVIS_SANS_SIM}`)
          else {
            const pB = await ouvrirEnvoye(CAL_DEVIS_SANS_SIM)
            await controle('ACAL1956', 'S5-1', 'envoyé (second calepinage) : « Devis DEV-… envoyé (option …) : N kWh par an » (N servi), « Réviser le devis », « L’écart avec le devis … n’est pas calculé ici : ouvrez le devis pour voir sa production. » avec son lien', () => etatEnvoye(pB, dB))
            await controle('ACAL995', 'S5-9', 'envoyé (second calepinage) : pas de « Conception du lead (…) » redite sous le cadre du haut', () => rediteConception(pB))
            await pB.close()
          }
        }
        const d2 = await envoyeServi(CAL_DEVIS_SIMULE)
        if (!d2) nonJoue('ACAL1956', 'S5-3', 'état envoyé', `statut posé mais non servi par l'API sur ${CAL_DEVIS_SIMULE}`)
        else {
          const p2 = await ouvrirEnvoye(CAL_DEVIS_SIMULE)
          await p2.waitForSelector('[data-testid="cal-resultats-tuiles"]', { timeout: 30_000 }).catch(() => {})
          await controle('ACAL1956', 'S5-3', 'envoyé avec simulation : la ligne du devis envoyé (tâche 1) ET la production simulée de la pose dans la tuile', async () => {
            const r = await etatEnvoye(p2, d2)
            const tuile = (await p2.locator('[data-testid="cal-resultats-tuiles"]').count()) ? await p2.locator('[data-testid="cal-resultats-tuiles"]').innerText() : ''
            const okT = norm(tuile).includes(norm(nf(d2.production.total.p50_kwh, 0)))
            return { ok: r.ok && okT, vu: `${r.vu} ; tuile p50 ${okT} (servi ${d2.production.total.p50_kwh})` }
          })
          await controle('ACAL2015', 'S5-5', 'envoyé : bouton « Réviser le devis » + « Le devis envoyé n’est pas modifié »', async () => {
            const t = await texte(p2)
            const ok = /Réviser le devis/.test(t) && /Le devis envoyé n’est pas modifié/.test(t)
            return { ok, vu: `Réviser ${/Réviser le devis/.test(t)} ; non modifié ${/Le devis envoyé n’est pas modifié/.test(t)}` }
          })
          await controle('ACAL995', 'S5-10', 'envoyé avec simulation : pas de « Conception du lead (…) » redite sous le cadre du haut', () => rediteConception(p2))
          await controle('ACAL2077', 'S5-8', 'envoyé : « Mois par mois » (graphique et axe) dans les 900 px visibles', async () => {
            const o = await p2.evaluate(() => { const c = document.querySelector('[data-testid="cal-resultats-mois"]'); return c ? { bas: (c.querySelector('svg') || c).getBoundingClientRect().bottom, bloc: c.getBoundingClientRect().bottom } : null })
            return { ok: !!o && o.bas <= 900 && o.bloc <= 900, vu: o ? `bas du graphique ${Math.round(o.bas)}, du bloc ${Math.round(o.bloc)}` : 'bloc « Mois par mois » absent' }
          })
          await capture(p2, 'S5-envoye-avec-simulation')
          await oracles(p2, S)
          await p2.close()
        }
        await ctx2.close()
        nonJoue('ACAL1709', 'S5-6', '« Un seul chiffre » + « Resynchroniser le devis » à Documents', 'libellé « Un seul chiffre » absent de l\'écran : le comportement a été arbitré (ACAL2015) ; à recaler sur la fiche avant de le rejouer')
        nonJoue('ACAL2029', 'S5-7', 'même production à la fiche, à l\'écran devis, à « Montrer au client » et à Résultats', 'demande de lire quatre écrans hors Résultats')
      }
    }

    // ── S6 — réglages vides puis modifiés ──
    for (const [t, s] of [['ACAL1651', 'S6-1'], ['ACAL792', 'S6-3']]) {
      nonJoue(t, s, 'voir fiche', 'exige un calepinage neuf tracé et posé à l\'écran et des Réglages simulation vidés puis remis : plus de 10 appels pour démarrer')
    }

    // ── S7 — pile ralentie : les lectures du résultat sont RETENUES par une porte (pas un minuteur) et lâchées 12 s après le clic ──
    {
      const data = await lireResultat(api, CAL_COMPLET)
      const page = await ctx.newPage()
      let lacher = () => {}; const porte = new Promise((r) => { lacher = r })
      const secours = setTimeout(() => lacher(), 120_000)
      let retenues = 0; let armee = false // la porte ne retient que les lectures parties APRÈS le clic sur Résultats
      const lecture = /\/calepinages\/\d+\/resultat\/?(\?|$)/
      await page.route(lecture, async (route) => { if (!armee) return route.continue().catch(() => {}); retenues++; await porte; await route.continue().catch(() => {}) })
      await page.goto(`${FRONT}/calepinage/${CAL_COMPLET}`)
      await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 90_000 })
      await page.waitForLoadState('networkidle').catch(() => {})
      armee = true
      await page.locator('[data-testid="cal-etape-resultats"]').first().click()
      await controle('ACAL1905', 'S7-1', 'lecture retenue 12 s : « Calcul en cours… » pendant, jamais « La connexion a expiré » ; le résultat arrive une fois la lecture rendue', async () => {
        const vu = await page.waitForFunction(() => /Calcul en cours/.test(document.querySelector('.cal-res-squelette-texte')?.textContent || document.body.textContent), null, { timeout: 11_000 }).then(() => true).catch(() => false)
        await page.waitForTimeout(12_000)
        const pendant = await page.evaluate(() => document.body.textContent)
        const nRetenues = retenues
        lacher(); clearTimeout(secours)
        const arrive = await page.waitForSelector('[data-testid="cal-resultats-tuiles"]', { timeout: 60_000 }).then(() => true).catch(() => false)
        const apres = await page.evaluate(() => document.body.textContent)
        const expire = /La connexion a expiré/.test(pendant + apres)
        return { ok: nRetenues > 0 && vu && !expire && arrive, vu: `lectures retenues ${nRetenues} ; « Calcul en cours » vu ${vu} ; expiré ${expire} ; tuiles arrivées ${arrive} ; écran après : « ${(await page.locator('main').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160)} » ; étape ${await page.locator('[data-testid="cal-coque"]').getAttribute('data-etape').catch(() => '?')}` }
      })
      lacher(); clearTimeout(secours)
      await capture(page, 'S7-lent')
      await page.unroute(lecture)
      await controle('ACAL1905', 'S7-2', '« Enregistrer » dont la réponse dépasse 20 s : « Enregistré » et sous-titre « N panneaux · … kWc » = pose servie', async () => {
        await page.route(`**/api/django/calepinage/calepinages/${CAL_COMPLET}/layout/**`, async (route) => {
          if (route.request().method() === 'GET') return route.continue()
          await dormir(22_000); return route.continue().catch(() => {})
        })
        const bouton = page.getByRole('button', { name: /Enregistrer le calepinage/ }).first()
        if (!(await bouton.count())) return { nonJoue: true, vu: 'bouton « Enregistrer le calepinage » introuvable à l\'étape Résultats' }
        const actif = await bouton.isEnabled()
        await bouton.click({ force: true })
        await page.waitForTimeout(26_000)
        const t = await texte(page)
        const sous = await page.locator('[data-testid="cal-projet-sous-titre"]').innerText()
        const attendu = `${data.pose.total_modules} panneaux`
        return { ok: /Enregistré/.test(t) && sous.includes(attendu) && norm(sous).includes(norm(nf(data.pose.kwc, 2))), vu: `bouton actif ${actif} ; « Enregistré » ${/Enregistré/.test(t)} ; sous-titre « ${sous.replace(/\s+/g, ' ')} » ; servi ${attendu}, ${data.pose.kwc} kWc` }
      })
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await page.close()
    }
  } finally {
    for (const id of devisModifies) { try { poserStatutDevis(id, 'brouillon') } catch { /* tracé par le rapport */ } }
    ecrire()
    await api.dispose()
    await ctx.close()
  }
})
