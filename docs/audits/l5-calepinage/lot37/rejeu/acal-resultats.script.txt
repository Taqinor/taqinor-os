// Pilote lot 29 — écran Résultats du calepinage, RESTES (ACAL1617, 1905, 701, 1619, 1651, 792, 1709, 2029).
// Repris du pilote R103 (acal-resultats.spec.js, 686 lignes). Pile LOCALE de revue (écran 5251, API 8041), jamais la production,
// aucun envoi de devis. Comptes lus dans comptes.txt à l'exécution (jamais écrits ici). Chaque contrôle écrit une ligne
// {tache, scenario, attendu, vu, verdict: PASS|ECHEC|NON_JOUE, raison} ; un contrôle en échec n'arrête pas les autres.
// Un chiffre affiché est comparé à la valeur servie par l'API au même moment, jamais à un nombre recopié.
// Les Réglages simulation de la société d'essai sont sauvegardés (reglages-avant.json), vidés pour S3/S6, puis REMIS
// exactement (relus, reglages-apres.json) dans `finally`.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { test, request } from '@playwright/test'

const FRONT = process.env.R103_FRONT || 'http://127.0.0.1:5251'
const API = process.env.R103_API || 'http://127.0.0.1:8041'
const COMPTES = 'C:/dev/taqinor-pile-revue/comptes.txt'
// Rejeu lot 35 : base repartie de zéro, l'état est RECRÉÉ par le script (clones des calepinages de la copie, base).
const DOSSIER = 'C:/Users/kasri/AppData/Local/Temp/claude/s/398038611002/scratchpad/rejeu35'
const PREUVES = DOSSIER
const SORTIE = process.env.R103_SORTIE || `${DOSSIER}/resultats-A.json`
const ETAT = `${DOSSIER}/etat-A.json`
const AVANT = `${DOSSIER}/reglages-avant.json`
const APRES = `${DOSSIER}/reglages-apres.json`
const etatLu = (() => { try { return JSON.parse(readFileSync(ETAT, 'utf8')) } catch { return {} } })()
// Sources de la copie : 1974 = 2 pans + 1 obstacle, simulé, onduleur désigné, sans devis, lead ; 1977 = posé, onduleur désigné.
// A_COMPLET (S1, S2, S7, S3), A_DEVIS (S5 : simulé PUIS devis généré, brouillon jamais envoyé), A_VIDES (S6-1).
const SOURCES_A = { A_COMPLET: 1974, A_DEVIS: 1974, A_VIDES: 1977 }
const E = {}
/** Clones créés une fois (ids gardés dans etat-A.json), remis à l'identique de leur source (sauf le lien au devis). */
function poserClones(ids) {
  const b64 = Buffer.from(JSON.stringify({ sources: SOURCES_A, ids }), 'utf8').toString('base64')
  const s = shell([
    'import json,base64',
    'from apps.calepinage.models import Calepinage as C',
    `d=json.loads(base64.b64decode('${b64}').decode('utf8'))`,
    'out={}',
    'for k,src in d["sources"].items():',
    '  s=C._base_manager.get(pk=src)',
    '  champs=dict(roof_layout=s.roof_layout, brouillons_atelier=s.brouillons_atelier, resultat=s.resultat, layout_hash=s.layout_hash, etat_conception=s.etat_conception, contraintes_site=s.contraintes_site)',
    '  cid=d["ids"].get(k)',
    '  if not cid or not C._base_manager.filter(pk=cid).exists():',
    '    s.pk=None; s.id=None; s.devis=None; s.titre="Rejeu35 "+k; s.save(); cid=s.pk',
    '  C._base_manager.filter(pk=cid).update(**champs)',
    '  o=C._base_manager.get(pk=cid)',
    '  out[k]={"id":cid,"source":src,"zones":len((o.roof_layout or {}).get("zones") or []),"devis":o.devis_id,"lead":o.lead_id}',
    'print("JSON="+json.dumps(out))',
  ].join('\n'))
  return JSON.parse(s.slice(s.indexOf('JSON=') + 5))
}
/** La conception que le devis a retenue, LUE par le sélecteur de ventes (production_annuelle_kwh). */
function conceptionDuDevis(devisId) {
  const s = shell(['import json', 'from apps.ventes.selectors_calepinage import conception_retenue_du_devis', 'from apps.ventes.selectors import get_devis_by_pk',
    `c=conception_retenue_du_devis(get_devis_by_pk(${Number(devisId)}))`, 'print("JSON="+json.dumps(c, default=str))'].join('\n'))
  return JSON.parse(s.slice(s.indexOf('JSON=') + 5))
}

const lignes = []
function noter(tache, scenario, attendu, vu, verdict, raison = '') {
  lignes.push({ tache, scenario, attendu, vu: String(vu).slice(0, 500), verdict, raison: String(raison).slice(0, 400) })
}
function ecrire() {
  const n = (v) => lignes.filter((l) => l.verdict === v).length
  writeFileSync(SORTIE, JSON.stringify({ genere_le: new Date().toISOString(), etat: E, total: { PASS: n('PASS'), ECHEC: n('ECHEC'), NON_JOUE: n('NON_JOUE') }, lignes }, null, 1))
}
async function controle(tache, scenario, attendu, fn) {
  try {
    const r = await fn()
    if (r.nonJoue) noter(tache, scenario, attendu, r.vu, 'NON_JOUE', r.raison || 'état non reproductible sur la pile')
    else noter(tache, scenario, attendu, r.vu, r.ok ? 'PASS' : 'ECHEC', r.raison || '')
  } catch (e) {
    noter(tache, scenario, attendu, 'exception', 'ECHEC', `exception (script ou sélecteur ?) : ${String(e.message).split('\n')[0]}`)
  }
  ecrire()
}
const nonJoue = (tache, scenario, attendu, raison) => { noter(tache, scenario, attendu, '', 'NON_JOUE', raison); ecrire() }

const norm = (s) => String(s).replace(/[\s\u00a0\u202f]/g, '')
const nf = (v, d = 0) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const BRUIT_CONSOLE = /favicon|ResizeObserver|status of 403|ERR_NAME_NOT_RESOLVED|ERR_NETWORK_CHANGED|ERR_INTERNET_DISCONNECTED|maptiler|tile/i

function identifiants(compte) {
  const l = readFileSync(COMPTES, 'utf8').split('\n').find((x) => x.startsWith(`${compte} `) || x.startsWith(`${compte}|`))
  return { username: compte, password: l.split('|')[2].trim() }
}
function shell(code) {
  return execFileSync('docker', ['exec', 'l5t-django', 'python', 'manage.py', 'shell', '-c', code], { encoding: 'utf8' }).trim()
}
// ── Réglages simulation de la société d'essai : lus et posés par la base (valeur exacte, sans validateur ni journal). ──
const PREAMBULE = "import json,base64\nfrom django.contrib.auth import get_user_model\nfrom apps.calepinage.models import ParametresCalepinage as P\n"
  + "c=get_user_model().objects.get(username='anon_admin').company_id\n"
function lireReglagesBase() {
  const s = shell(`${PREAMBULE}print('JSON='+json.dumps(P._base_manager.get(company_id=c).simulation, sort_keys=True))`)
  return JSON.parse(s.slice(s.indexOf('JSON=') + 5))
}
function poserReglagesBase(valeur) {
  const b64 = Buffer.from(JSON.stringify(valeur), 'utf8').toString('base64')
  return shell(`${PREAMBULE}P._base_manager.filter(company_id=c).update(simulation=json.loads(base64.b64decode('${b64}').decode('utf8')))\nprint('ok')`)
}
const egal = (a, b) => JSON.stringify(trier(a)) === JSON.stringify(trier(b))
function trier(v) {
  if (Array.isArray(v)) return v.map(trier)
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, trier(v[k])]))
  return v
}

async function ouvrir(ctx, url, { largeur = 1440, hauteur = 900 } = {}) {
  const page = await ctx.newPage()
  await page.setViewportSize({ width: largeur, height: hauteur })
  page.obs = { console: [], http5xx: [], http4xx: [] }
  page.on('console', (m) => { if (m.type() === 'error') page.obs.console.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => page.obs.console.push(`pageerror ${String(e.message).slice(0, 200)}`))
  page.on('response', (r) => {
    const u = r.url(); if (!/127\.0\.0\.1|localhost/.test(u)) return // fond de carte et services tiers ignorés
    if (r.status() >= 500) page.obs.http5xx.push(`${r.status()} ${r.request().method()} ${u.slice(0, 120)}`)
    else if (r.status() >= 400) page.obs.http4xx.push(`${r.status()} ${r.request().method()} ${u.slice(0, 120)}`)
  })
  page.on('dialog', (d) => d.dismiss().catch(() => {}))
  await page.goto(`${FRONT}${url}`)
  return page
}
async function etape(page, cle) {
  const b = page.locator(`[data-testid="cal-etape-${cle}"]`).first()
  // le rail s'anime à l'ouverture (vu en mode expert) : un second essai après 3 s avant d'abandonner
  await b.click().catch(async () => { await page.waitForTimeout(3000); await b.click({ timeout: 15_000 }) })
  await page.waitForTimeout(2500)
}
async function lireResultat(api, id) { return (await api.get(`/api/django/calepinage/calepinages/${id}/resultat/`)).json() }
async function texte(page) { return page.evaluate(() => document.body.innerText) }

/** Détecteur de texte (repris du modèle R103) : débordement, troncature, deux fragments de texte qui se recouvrent > 4 px. */
async function oracleTexte(page) {
  return page.evaluate(() => {
    const a = document.querySelector('[data-testid="cal-resultats-tuiles"]'); const pied = document.querySelector('[data-testid="cal-resultats-pied"]')
    let zone = document.querySelector('[data-testid="cal-panneau-etape"]') || document.body
    if (a && pied) { let c = a; while (c && !c.contains(pied)) c = c.parentElement; if (c) zone = c }
    const zr = zone.getBoundingClientRect()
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
          const bx = (r) => `[${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`
          defauts.push(`chevauchement ${Math.round(w2)}×${Math.round(h2)} px dans « ${nom(c)} » : « ${frags[i].t} » ${bx(p)} / « ${frags[j].t} » ${bx(q)}`)
        }
      }
    }
    return [...new Set(defauts)].slice(0, 8)
  })
}
async function attendreJob(api, jobId, maxMs = 540_000) {
  const fin = Date.now() + maxMs
  while (Date.now() < fin) {
    const j = await (await api.get(`/api/django/calepinage/moteur/resultat/${jobId}/`)).json()
    if (!['queued', 'running', 'en_cours', 'pending'].includes(j.statut)) return j
    await dormir(6_000)
  }
  return null
}
async function simuler(api, id, forcer = false) {
  const r = await api.post(`/api/django/calepinage/calepinages/${id}/simuler/`, { data: { forcer } })
  const j = await r.json().catch(() => ({}))
  return { code: r.status(), job: j.job_id, deja: j.deja_calcule, corps: JSON.stringify(j).slice(0, 200) }
}
async function simulerEtAttendre(api, id, forcer = false) {
  const s = await simuler(api, id, forcer)
  if (s.deja || (s.code === 200 && !s.job)) return { statut: 'deja', ...s }
  if (!s.job) return { statut: `refus ${s.code}`, ...s }
  const j = await attendreJob(api, s.job)
  return { statut: j ? j.statut : 'délai dépassé', message: j?.message_erreur || '', ...s }
}
/** Un onglet d'onglets Expert (Production / Pertes / Économie). */
async function onglet(page, nom) {
  await page.getByRole('button', { name: new RegExp(`^${nom}$`) }).or(page.getByRole('tab', { name: new RegExp(`^${nom}$`) })).first().click()
  await page.waitForTimeout(1500)
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 10_000 }).catch(() => {})
}
/** Une vraie modification de la scène (un champ numérique de l'étape, +1) pour faire paraître « Enregistrer le calepinage ». */
async function modifierUnChamp(page, delta = 1) {
  for (const e of ['toit', 'panneaux', 'electrique']) {
    await etape(page, e)
    const champs = page.locator('[data-testid="cal-panneau-etape"] input:is([type="number"],[inputmode="decimal"],[inputmode="numeric"]):visible:not([disabled]):not([readonly])')
    const n = await champs.count()
    for (let i = 0; i < n; i++) {
      const c = champs.nth(i); const v = await c.inputValue()
      if (v === '' || Number.isNaN(Number(v))) continue
      await c.fill(String(Number(v) + delta)); await c.press('Tab'); await page.waitForTimeout(800)
      if (await sale(page)) return { etape: e, champ: await c.getAttribute('id') || await c.getAttribute('name') || `#${i}`, avant: v, locator: c }
      await c.fill(v); await c.press('Tab'); await page.waitForTimeout(400)
    }
    const listes = page.locator('[data-testid="cal-panneau-etape"] select:visible:not([disabled])')
    for (let i = 0; i < await listes.count(); i++) {
      const l = listes.nth(i); const v = await l.inputValue()
      const autre = await l.evaluate((x, cur) => [...x.options].find((o) => !o.disabled && o.value && o.value !== cur)?.value ?? null, v)
      if (autre === null) continue
      await l.selectOption(autre); await page.waitForTimeout(800)
      if (await sale(page)) return { etape: e, champ: `liste ${await l.getAttribute('id') || await l.getAttribute('aria-label') || i}`, avant: v, locator: l, liste: true }
      await l.selectOption(v); await page.waitForTimeout(400)
    }
  }
  return null
}
const bouton = (page) => page.locator('button[data-testid="cal-enregistrer-calepinage"], [data-testid="cal-enregistrer-calepinage"] button').first()
const sale = async (page) => (await bouton(page).isVisible().catch(() => false)) || (await page.locator('[data-testid="cal-etat-enregistrement"]').isVisible().catch(() => false))
function teinte(rgb) {
  const m = String(rgb).match(/[\d.]+/g); if (!m) return null
  const [r, g, b] = m.slice(0, 3).map((x) => Number(x) / 255); const mx = Math.max(r, g, b); const mn = Math.min(r, g, b)
  if (mx - mn < 0.05) return null
  let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4
  h *= 60; return h < 0 ? h + 360 : h
}

test('Lot 29 — écran Résultats, restes', async ({ browser }) => {
  test.setTimeout(2_400_000)
  mkdirSync(DOSSIER, { recursive: true })
  const cpt = identifiants('anon_admin')
  const contexteNeuf = async () => {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
    await c.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* privé */ } })
    const r = await c.request.post(`${FRONT}/api/django/token/`, { data: cpt })
    if (r.status() !== 200) throw new Error(`connexion ${r.status()}`)
    return c
  }
  const ctx = await contexteNeuf()
  const api = await request.newContext({ baseURL: API })
  await api.post('/api/django/token/', { data: cpt })
  // Sauvegarde des réglages (une seule fois : la valeur d'AVANT toute exécution reste celle du fichier).
  if (!existsSync(AVANT)) writeFileSync(AVANT, JSON.stringify({ lu_le: new Date().toISOString(), source: 'ParametresCalepinage.simulation (base), société de anon_admin', simulation: lireReglagesBase() }, null, 1))
  const reglagesAvant = JSON.parse(readFileSync(AVANT, 'utf8')).simulation
  let reglagesTouches = false
  try {
    // Les réglages d'avant DOIVENT être en place au départ (une exécution précédente interrompue les aurait laissés vidés).
    if (!egal(lireReglagesBase(), reglagesAvant)) { poserReglagesBase(reglagesAvant) }
    // ── États par l'API : simulations relancées (déjà à jour ⇒ rien n'est recalculé), relues avant toute page. ──
    const clones = poserClones(Object.fromEntries(Object.entries(etatLu.clones || {}).map(([k, v]) => [k, v.id])))
    E.cal_complet = clones.A_COMPLET.id; E.cal_devis = clones.A_DEVIS.id; E.cal_reglages_vides = clones.A_VIDES.id
    const etats = {}
    // Recalcul FORCÉ par le code du lot 35 (la conception du devis est faite APRÈS cette simulation).
    for (const id of [E.cal_complet, E.cal_devis]) etats[id] = await simulerEtAttendre(api, id, true)
    const rg = await api.post(`/api/django/calepinage/calepinages/${E.cal_devis}/generer-devis/`, { data: {} })
    let gen = await rg.json().catch(() => ({}))
    let premier = null
    if (rg.status() === 409 && gen.code === 'devis_existant' && gen.devis) {
      // Le lead a déjà un brouillon (créé avant ce clone) : réponse prévue par l'API, on le RATTACHE
      // (la conception du devis est alors refaite sur la simulation forcée ci-dessus).
      premier = { code: 409, reference: gen.reference }
      const r2 = await api.post(`/api/django/calepinage/calepinages/${E.cal_devis}/generer-devis/`, { data: { rattacher_devis: gen.devis, confirmer_taille: true }, timeout: 180_000 })
      gen = { ...(await r2.json().catch(() => ({}))), _code: r2.status() }
    }
    const dDevis = await lireResultat(api, E.cal_devis)
    const cal = (await (await api.get(`/api/django/calepinage/calepinages/${E.cal_devis}/`)).json())
    E.devis = gen.devis ?? dDevis.conception?.devis_lie?.devis ?? cal.devis ?? null
    E.lead_devis = cal.lead?.id ?? cal.lead ?? null
    const code = gen._code ?? rg.status()
    E.generer_devis = { premier, code, statut: gen.statut, deduplique: gen.deduplique, reference: gen.reference, corps: code >= 300 ? JSON.stringify(gen).slice(0, 300) : '' }
    writeFileSync(ETAT, JSON.stringify({ ...E, clones, simulations_au_depart: etats, note: 'clones recréés et remis à leur source ; devis généré après la simulation forcée, brouillon, jamais envoyé' }, null, 1))

    // ── S1-3 [ACAL701] Guidé, résultat complet ──
    {
      const data = await lireResultat(api, E.cal_complet)
      const page = await ouvrir(ctx, `/calepinage/${E.cal_complet}`)
      await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
      await page.waitForTimeout(2500)
      await etape(page, 'resultats')
      await page.waitForSelector('[data-testid="cal-resultats-tuiles"]', { timeout: 30_000 }).catch(() => {})
      await controle('ACAL701', 'S1-3', 'tuile « De la consommation » = autoconsommation.taux_couverture en %', async () => {
        const v = data.autoconsommation?.taux_couverture ?? data.autoconsommation?.energie?.taux_couverture
        if (v === undefined || v === null) return { nonJoue: true, vu: `taux_couverture non servi (clés ${Object.keys(data.autoconsommation || {}).join(',')})`, raison: 'la clé lue par la tuile n’est pas servie sur ce calepinage' }
        const pct = v <= 1 ? v * 100 : v
        const aff = await page.evaluate(() => {
          const e = [...document.querySelectorAll('*')].find((x) => x.children.length === 0 && x.textContent.trim() === 'De la consommation')
          return (e?.parentElement?.textContent || '').replace('De la consommation', '').match(/\d+(?:,\d+)?/)?.[0] || ''
        })
        const ok = norm(aff) === norm(nf(pct, 0)) || norm(aff) === norm(nf(pct, 1))
        return { ok, vu: `calepinage ${E.cal_complet} ; affiché « ${aff} », servi ${v}` }
      })
      await page.close()
    }

    // ── S2-5 [ACAL1617] Expert : Pertes puis Économie, sans chevauchement ; témoin forcé ROUGE ; capture de Pertes ──
    {
      const page = await ouvrir(ctx, `/calepinage/${E.cal_complet}?mode=expert`)
      await page.waitForSelector('[data-testid="cal-coque"]', { timeout: 60_000 })
      await page.waitForTimeout(3000)
      if (await page.locator('[data-testid="cal-etape-resultats"]').count()) await etape(page, 'resultats')
      await controle('ACAL1617', 'S2-5', 'Pertes et Économie : aucun chevauchement entre tuiles/cartes (défaut retenu s’il est vu deux fois à 600 ms)', async () => {
        const defauts = []; const vus = []
        for (const o of ['Pertes', 'Économie']) {
          await onglet(page, o)
          if (o === 'Pertes') await page.screenshot({ path: `${PREUVES}/S2-5-onglet-pertes.png` })
          const d1 = await oracleTexte(page); await page.waitForTimeout(600); const d2 = await oracleTexte(page)
          defauts.push(...d2.filter((d) => d1.includes(d)).map((d) => `${o}: ${d}`))
          vus.push(`${o} : ${(await texte(page)).length} car.`)
        }
        const t = await texte(page)
        return { ok: defauts.length === 0, vu: defauts.join(' | ') || `aucun défaut (${vus.join(', ')}) ; VAN ${/VAN/.test(t)} TRI ${/TRI/.test(t)} LCOE ${/LCOE/.test(t)}` }
      })
      await controle('DETECTEUR', 'S2-5-T', 'témoin : deux cartes de l’onglet Pertes empilées par un style injecté ⇒ le détecteur est ROUGE ; style retiré ⇒ retour à l’état mesuré', async () => {
        await onglet(page, 'Pertes')
        const cible = await page.evaluate(() => {
          const zone = document.querySelector('[data-testid="cal-panneau-etape"]') || document.body
          const aTexte = (e) => e.innerText && e.innerText.trim().length > 3 && e.getBoundingClientRect().height > 8
          for (const e of zone.querySelectorAll('*')) {
            const enf = [...e.children].filter(aTexte)
            if (enf.length >= 2 && e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().top < window.innerHeight - 100) { e.setAttribute('data-temoin', '1'); return e.getAttribute('data-testid') || e.className || e.tagName }
          }
          return null
        })
        if (!cible) return { ok: false, vu: 'aucun conteneur à deux enfants textuels trouvé dans l’onglet Pertes' }
        const avant = await oracleTexte(page)
        const style = await page.addStyleTag({ content: '[data-temoin]{position:relative!important}[data-temoin]>*{position:absolute!important;left:0!important;top:0!important}' })
        await page.waitForTimeout(300)
        const force = await oracleTexte(page)
        await style.evaluate((e) => e.remove()); await page.evaluate(() => document.querySelector('[data-temoin]')?.removeAttribute('data-temoin')); await page.waitForTimeout(300)
        const sans = await oracleTexte(page)
        const nouveaux = force.filter((d) => /^chevauchement/.test(d) && !avant.includes(d))
        return { ok: nouveaux.length > 0 && egal(sans, avant), vu: `conteneur « ${String(cible).slice(0, 60)} » ; forcé : ${nouveaux.slice(0, 2).join(' | ') || 'aucun nouveau défaut'} ; retiré = avant ${egal(sans, avant)}` }
      })
      await page.close()
    }

    // ── S2-7 / S6-3 [ACAL792] fenêtres de batterie, cibles ≥ 44 px, en 1440 × 900 puis 390 × 844 ──
    for (const [sc, l, h] of [['S2-7', 1440, 900], ['S6-3', 390, 844]]) {
      const page = await ouvrir(ctx, `/calepinage/${E.cal_complet}?mode=expert&onglet=batterie`, { largeur: l, hauteur: h })
      await controle('ACAL792', sc, `Batterie, « Décalage horaire », 3 fenêtres de charge : champs et boutons ≥ 44 px, aide et refus ≥ 12 px ; « Effacement de pointe » : deux champs (${l}×${h})`, async () => {
        const choix = page.locator('select:has(option[value="decalage"])').first()
        await choix.waitFor({ state: 'attached', timeout: 60_000 }).catch(() => {})
        if (!(await choix.count())) return { nonJoue: true, vu: `aucun choix de stratégie à l’onglet Batterie (texte : « ${(await texte(page)).replace(/\s+/g, ' ').slice(0, 160)} »)`, raison: 'formulaire de batterie absent sur ce calepinage' }
        await choix.scrollIntoViewIfNeeded(); await choix.selectOption('decalage'); await page.waitForTimeout(600)
        const ajouter = page.locator('[data-testid="acal792-ajouter-charge"]')
        for (let k = 0; k < 3 && (await page.locator('[data-testid="acal792-fenetre-charge"]').count()) < 3 && (await ajouter.isEnabled().catch(() => false)); k++) { await ajouter.click(); await page.waitForTimeout(300) }
        const nf3 = await page.locator('[data-testid="acal792-fenetre-charge"]').count()
        const mes = await page.evaluate(() => {
          const f = document.querySelector('[data-testid="acal792-fenetres"]'); if (!f) return null
          const cibles = [...f.querySelectorAll('input,button,select')].filter((e) => e.getBoundingClientRect().width > 0)
          const petits = cibles.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44 }).map((e) => `${e.tagName.toLowerCase()}#${e.id || e.getAttribute('data-testid') || ''} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`)
          const textes = [...f.querySelectorAll('p,label,legend,span')].filter((e) => e.innerText?.trim() && e.getBoundingClientRect().width > 0)
          const fins = textes.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => `« ${e.innerText.trim().slice(0, 30)} » ${getComputedStyle(e).fontSize}`)
          return { cibles: cibles.length, petits, textes: textes.length, fins, debord: document.documentElement.scrollWidth > window.innerWidth + 1 }
        })
        await choix.selectOption('peak_shaving'); await page.waitForTimeout(600)
        const pointe = await page.evaluate(() => {
          const f = document.querySelector('[data-testid="acal792-pointe"]'); if (!f) return null
          const ch = [...f.querySelectorAll('input')]
          return { n: ch.length, petits: ch.filter((e) => e.getBoundingClientRect().height < 44).length }
        })
        const ok = nf3 === 3 && !!mes && mes.petits.length === 0 && mes.fins.length === 0 && !!pointe && pointe.n === 2 && pointe.petits === 0
        return { ok, vu: `fenêtres de charge ${nf3} ; cibles ${mes?.cibles}, < 44 px : ${mes?.petits.slice(0, 4).join(', ') || 'aucune'} ; textes ${mes?.textes}, < 12 px : ${mes?.fins.slice(0, 3).join(', ') || 'aucun'} ; défilement horizontal ${mes?.debord} ; pointe : ${JSON.stringify(pointe)}` }
      })
      if (sc === 'S6-3') await page.screenshot({ path: `${PREUVES}/S6-3-batterie-390.png` })
      await page.close() // rien d'enregistré
    }

    // ── S5-6 [ACAL1709] et S5-7 [ACAL2029] : devis lié (brouillon), jamais envoyé ──
    {
      const data = await lireResultat(api, E.cal_devis)
      const pret = await (await api.get(`/api/django/calepinage/calepinages/${E.cal_devis}/pret-a-envoyer/`)).json().catch(() => ({}))
      const tous = [...(pret.controles || []), ...((pret.groupes || []).flatMap((g) => g.controles || []))]
      const c = tous.find((x) => x.code === 'un_seul_chiffre')
      const page = await ouvrir(ctx, `/calepinage/${E.cal_devis}`)
      await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
      await page.waitForTimeout(2000)
      await etape(page, 'documents')
      await controle('ACAL1709', 'S5-6', 'Documents › « Prêt à envoyer ? » : « Un seul chiffre » à l’état servi ; a_regler ⇒ icône svg.cdoc-ico[data-etat=a_regler] orange, bouton « Régler » sur la ligne, « Resynchroniser le devis » dans la bulle du « ? » ; ok ⇒ ligne ok', async () => {
        if (!c) return { nonJoue: true, vu: `contrôle un_seul_chiffre non servi (codes : ${tous.map((x) => x.code).join(',').slice(0, 200)})` }
        const ligne = page.locator('li[data-testid="cal-pret-ligne-un_seul_chiffre"]').first()
        // La ligne est rangée à l'étape de SA cible servie (a_regler ⇒ Documents ; ok/info ⇒ étape de production) :
        // absente de Documents, on parcourt les étapes du rail jusqu'à la trouver (étape notée).
        let etapeLigne = 'documents'
        if (!(await ligne.count())) {
          // views/pret_a_envoyer.py::PRODUCTEURS_PAR_ETAPE range controle_un_seul_chiffre à l'étape « panneaux ».
          for (const t of ['panneaux', 'resultats', 'electrique', 'toit']) {
            await etape(page, t).catch(() => {}); await page.waitForTimeout(2500)
            if (await ligne.count()) { etapeLigne = t; break }
          }
        }
        if (!(await ligne.isVisible().catch(() => false))) {
          // groupe replié (« Électrique — 4 bons ») ou « Autres contrôles » : on déplie ce qui contient la ligne
          await page.evaluate(() => { const l = document.querySelector('li[data-testid="cal-pret-ligne-un_seul_chiffre"]'); for (let e = l; e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true })
          await page.waitForTimeout(500)
        }
        const o = await page.evaluate(() => {
          const l = document.querySelector('li[data-testid="cal-pret-ligne-un_seul_chiffre"]'); if (!l) return null
          const ico = l.querySelector('svg.cdoc-ico'); const r = l.getBoundingClientRect()
          return { etatLigne: l.getAttribute('data-etat'), icone: ico ? ico.getAttribute('data-etat') : null, couleur: ico ? getComputedStyle(ico).color : null, texte: l.innerText.replace(/\s+/g, ' ').slice(0, 200), visible: r.height > 0 }
        })
        if (!o && c.etat === 'info') return { nonJoue: true, vu: `servi etat info « ${String(c.valeur_texte || '').slice(0, 80)} » ; ligne absente du DOM ; generer-devis ${JSON.stringify(E.generer_devis).slice(0, 160)}`, raison: 'le scénario exige un devis lié (ok ou a_regler) ; servi « info » = devis non rattaché à ce calepinage' }
        if (!o) return { ok: false, vu: `ligne absente du DOM à toutes les étapes du rail ; servi etat ${c.etat}, cible ${JSON.stringify(c.cible || null).slice(0, 80)}` }
        const regler = await ligne.locator('button.cdoc-regler').first().innerText().catch(() => '')
        let bulle = ''
        const aide = ligne.locator('button.cdoc-aide').first()
        if (await aide.isVisible().catch(() => false)) {
          await aide.click(); await page.waitForTimeout(800)
          bulle = (await page.locator('[data-radix-popper-content-wrapper], [role="dialog"]').last().innerText().catch(() => '')).replace(/\s+/g, ' ')
          await page.keyboard.press('Escape').catch(() => {})
        }
        const hue = teinte(o.couleur); const orange = hue !== null && hue >= 15 && hue <= 55
        const ok = c.etat === 'ok'
          ? o.etatLigne === 'ok'
          : (o.etatLigne === c.etat && o.icone === c.etat && (c.etat !== 'a_regler' || orange) && /^Régler/.test(regler.trim()) && /Resynchroniser le devis/.test(bulle))
        return { ok, vu: `servi : etat ${c.etat}, « ${String(c.valeur_texte || '').slice(0, 80)} » ; ligne trouvée à l’étape ${etapeLigne} ; écran : li data-etat ${o.etatLigne}, icône data-etat ${o.icone}, teinte ${hue && Math.round(hue)}°, ligne visible ${o.visible}, « ${o.texte} » ; bouton « ${regler.trim() || 'absent'} » ; bulle du « ? » : « ${bulle.slice(0, 160) || 'non ouverte'} »` }
      })
      await etape(page, 'resultats')
      await page.waitForSelector('[data-testid="cal-resultats-tuiles"]', { timeout: 30_000 }).catch(() => {})
      const p50 = data.production?.total?.p50_kwh
      const cherche = async (p) => { const t = await texte(p); return { a: norm(t).includes(norm(nf(p50, 0))), kwh: (t.match(/[\d\s\u00a0\u202f]{3,}(?:,\d+)?\s*kWh/g) || []).map((x) => x.replace(/\s+/g, ' ').trim()).slice(0, 4) } }
      const vus = { resultats: await cherche(page) }
      const tRes = await texte(page)
      const lignesRes = { devisAnnonce: /Le devis annonce/.test(tRes), annoncerait: /annoncerait/.test(tRes), kwhAn: [...new Set((tRes.match(/[\d\s\u00a0\u202f]{3,}(?:,\d+)?\s*kWh\/an/g) || []).map((x) => norm(x)))] }
      await page.screenshot({ path: `${PREUVES}/S5-7-resultats.png` })
      await page.close()
      await controle('ACAL2029', 'S5-7', 'devis BROUILLON lié, conception faite après le recalcul : production_annuelle_kwh de la conception du devis = production.total.p50_kwh servi = production affichée à la fiche du lead ; Résultats : une seule ligne de production (p50), aucune « Le devis annonce » (D-ACAL-275) ; écran du devis non exigé', async () => {
        if (!p50) return { nonJoue: true, vu: `p50 non servi sur ${E.cal_devis}` }
        if (!E.devis) return { nonJoue: true, vu: `aucun devis lié (generer-devis ${JSON.stringify(E.generer_devis)})`, raison: 'devis non généré' }
        const conc = conceptionDuDevis(E.devis)
        const pc = conc?.production_annuelle_kwh === null || conc?.production_annuelle_kwh === undefined ? null : Number(conc.production_annuelle_kwh)
        for (const [cle, url] of [['client', `/calepinage/${E.cal_devis}/client`], ['fiche', E.lead_devis ? `/crm/leads/${E.lead_devis}` : null]]) {
          if (!url) { vus[cle] = { a: false, kwh: ['adresse inconnue'] }; continue }
          const p = await ouvrir(ctx, url); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(4000)
          vus[cle] = await cherche(p); await p.screenshot({ path: `${PREUVES}/S5-7-${cle}.png` }); await p.close()
        }
        const egalConc = pc !== null && Math.round(pc) === Math.round(p50)
        const ok = egalConc && vus.fiche.a && vus.resultats.a && !lignesRes.devisAnnonce && !lignesRes.annoncerait
        return { ok, vu: `devis ${E.devis} (statut ${conc?.statut}, origine ${conc?.production_origine}) production_annuelle_kwh ${pc} ; servi p50 ${p50} (« ${nf(p50, 0)} ») ; ${Object.entries(vus).map(([k, v]) => `${k} ${v.a ? 'oui' : 'NON'} [${v.kwh.join(' / ')}]`).join(' ; ')} ; Résultats : « Le devis annonce » ${lignesRes.devisAnnonce}, « annoncerait » ${lignesRes.annoncerait}, valeurs kWh/an distinctes [${lignesRes.kwhAn.join(' / ')}]` }
      })
    }

    // ── S7-1 [ACAL1905] réponse lente : chaque lecture du résultat retardée de 15 s ──
    {
      const page = await ouvrir(ctx, `/calepinage/${E.cal_complet}`)
      await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 90_000 })
      await page.waitForLoadState('networkidle').catch(() => {})
      const lecture = /\/calepinages\/\d+\/resultat\/?(\?|$)/
      let retardees = 0
      await page.route(lecture, async (route) => { retardees++; await dormir(15_000); await route.continue().catch(() => {}) })
      await page.evaluate(() => { window.__pilote29 = 1 })
      await page.locator('[data-testid="cal-etape-resultats"]').first().click()
      await controle('ACAL1905', 'S7-1a', 'lectures du résultat retardées de 15 s : « Calcul en cours… » pendant, jamais « La connexion a expiré » ; les tuiles arrivent sans recharger', async () => {
        const vu = await page.waitForFunction(() => /Calcul en cours/.test(document.body.innerText), null, { timeout: 14_000 }).then(() => true).catch(() => false)
        const fin = Date.now() + 60_000; let expire = false; let arrive = false
        while (Date.now() < fin && !arrive) {
          const t = await texte(page); expire = expire || /La connexion a expiré/.test(t)
          arrive = await page.locator('[data-testid="cal-resultats-tuiles"]').isVisible().catch(() => false)
          await dormir(1000)
        }
        return { ok: retardees > 0 && vu && !expire && arrive && (await page.evaluate(() => window.__pilote29 === 1)), vu: `lectures retardées ${retardees} ; « Calcul en cours » vu ${vu} ; « expiré » vu ${expire} ; tuiles arrivées ${arrive} ; page rechargée ${!(await page.evaluate(() => window.__pilote29 === 1))}` }
      })
      await page.unroute(lecture)
      await page.screenshot({ path: `${PREUVES}/S7-1a-lent.png` })

      // S7-2 — « Enregistrer » dont la réponse dépasse 20 s (toute écriture du calepinage retardée de 22 s).
      await controle('ACAL1905', 'S7-2', '« Enregistrer » dont la réponse est retardée de 22 s : finit sur « Enregistré à HH:MM », jamais de message d’expiration (/délai|n’a pas répondu/), sous-titre « N panneaux · … kWc » = pose servie', async () => {
        const m = await modifierUnChamp(page, 1)
        if (!m) return { nonJoue: true, vu: 'aucun champ numérique d’étape ne fait paraître « Enregistrer le calepinage »', raison: 'aucune modification réversible trouvée' }
        let ecritures = 0
        await page.route(new RegExp(`/calepinages/${E.cal_complet}/`), async (route) => {
          if (route.request().method() === 'GET' || /simuler/.test(route.request().url())) return route.continue().catch(() => {})
          ecritures++; await dormir(22_000); return route.continue().catch(() => {})
        })
        const t0 = Date.now()
        await bouton(page).click()
        // Un message d'expiration vu À UN MOMENT de l'attente compte (pas seulement à la fin).
        let expire = false
        const fin2 = Date.now() + 150_000; let ok1 = false; let barre = ''
        while (Date.now() < fin2 && !ok1) {
          const t = await texte(page); expire = expire || /délai|n’a pas répondu/.test(t)
          barre = (await page.locator('[data-testid="cal-etat-enregistrement"]').innerText().catch(() => '')) || t.match(/[^\n]*Enregistr[^\n]*/)?.[0] || ''
          ok1 = /Enregistré à \d{1,2}:\d{2}/.test(barre) || /Enregistré à \d{1,2}:\d{2}/.test(t)
          if (!ok1) await dormir(1000)
        }
        const duree = Math.round((Date.now() - t0) / 1000)
        await page.unroute(new RegExp(`/calepinages/${E.cal_complet}/`))
        const data = await lireResultat(api, E.cal_complet)
        const sous = await page.locator('[data-testid="cal-projet-sous-titre"]').innerText().catch(() => '')
        const okSous = sous.includes(`${data.pose.total_modules} panneaux`) && norm(sous).includes(norm(nf(data.pose.kwc, 2)))
        // remise de la valeur d'avant (sans retard)
        await etape(page, m.etape); await (m.liste ? m.locator.selectOption(m.avant) : m.locator.fill(m.avant).then(() => m.locator.press('Tab'))); await page.waitForTimeout(800)
        const b = bouton(page)
        if (await b.isVisible().catch(() => false)) { await b.click(); await page.waitForTimeout(4000) }
        return { ok: ecritures > 0 && duree >= 20 && ok1 && !expire && okSous, vu: `champ ${m.champ} (étape ${m.etape}) ${m.avant}→+1 puis remis ; écritures retardées ${ecritures} ; « Enregistré » ${ok1} après ${duree} s ; message d’expiration ${expire} ; barre « ${barre.replace(/\s+/g, ' ').slice(0, 100)} » ; sous-titre « ${sous.replace(/\s+/g, ' ')} » ; servi ${data.pose.total_modules} panneaux, ${data.pose.kwc} kWc` }
      })
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await page.close()

      // S7-1b — coupure réseau d'un tour pendant « Simulation en cours », puis retour : le résultat arrive sans recharger.
      await controle('ACAL1905', 'S7-1b', 'simulation relancée ; une lecture coupée (réseau) pendant « Simulation en cours », puis rétablie : le résultat arrive sans recharger', async () => {
        const p = await ouvrir(ctx, `/calepinage/${E.cal_complet}`)
        await p.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 90_000 })
        await etape(p, 'resultats'); await p.evaluate(() => { window.__pilote29 = 1 })
        // Fenêtre « Simulation en cours » rendue déterministe : les DEUX premières lectures du job (moteur/resultat) sont
        // retenues 10 s (la simulation réelle peut finir en moins d'une seconde) ; la coupure se joue ensuite.
        let retenues = 0
        const lectJob = /\/moteur\/resultat\/\d+\/?(\?|$)/
        await p.route(lectJob, async (route) => { if (retenues < 2) { retenues++; await dormir(10_000) } return route.continue().catch(() => {}) })
        const s = await simuler(api, E.cal_complet, true)
        if (!s.job) { await p.close(); return { nonJoue: true, vu: `simulation non lancée (${s.code} ${s.corps})` } }
        await p.locator('[data-testid="cal-etape-panneaux"]').first().click(); await p.waitForTimeout(800)
        await p.locator('[data-testid="cal-etape-resultats"]').first().click()
        const enCours = await p.waitForFunction(() => /Simulation en cours/.test(document.body.innerText), null, { timeout: 30_000 }).then(() => true).catch(() => false)
        if (!enCours) { const st = await attendreJob(api, s.job); await p.close(); return { nonJoue: true, vu: `« Simulation en cours » jamais affiché (job ${st?.statut})`, raison: 'simulation trop rapide pour couper le réseau pendant' } }
        await p.unroute(lectJob)
        let coupees = 0
        const lect = /\/(calepinages\/\d+\/resultat|moteur\/resultat\/\d+)\/?(\?|$)/
        await p.route(lect, async (route) => { if (coupees < 1) { coupees++; return route.abort('internetdisconnected') } return route.continue().catch(() => {}) })
        await p.waitForFunction(() => true, null) // laisser partir la relecture suivante
        const fin = Date.now() + 540_000; let arrive = false; let fige = ''
        while (Date.now() < fin && !arrive) {
          arrive = await p.locator('[data-testid="cal-resultats-tuiles"]').isVisible().catch(() => false)
          if (!arrive) await dormir(3000)
        }
        if (!arrive) fige = (await texte(p)).replace(/\s+/g, ' ').slice(0, 160)
        const job = await attendreJob(api, s.job, 5_000)
        await p.screenshot({ path: `${PREUVES}/S7-1b-coupure.png` })
        const nav = (await p.evaluate(() => window.__pilote29 === 1)) ? 0 : 1
        await p.close()
        return { ok: coupees === 1 && arrive && nav === 0, vu: `job ${s.job} ${job?.statut} ; lectures coupées ${coupees} ; tuiles arrivées sans recharger ${arrive} ; page rechargée ${nav === 1}${fige ? ` ; écran resté : « ${fige} »` : ''}` }
      })
    }

    // ── S3 [ACAL1619, ACAL701] résultat incomplet : réglages RÉDUITS à la météo (mode, fenêtre), simulation du même calepinage ──
    {
      reglagesTouches = true
      const reduit = Object.fromEntries(Object.entries(reglagesAvant).filter(([k]) => ['mode_meteo', 'fenetre_annees'].includes(k)))
      poserReglagesBase(reduit)
      const st = await simulerEtAttendre(api, E.cal_complet, true)
      const data = await lireResultat(api, E.cal_complet)
      const incomplet = data.production?.total?.complete === false
      if (!data.simule || !incomplet) {
        for (const [t, s] of [['ACAL1619', 'S3-2'], ['ACAL1619', 'S3-3']]) nonJoue(t, s, 'voir fiche', `réglages réduits à ${Object.keys(reduit).join('+')} : simulation ${st.statut} ${st.message || ''}, complete servi ${data.production?.total?.complete}`)
      } else {
        const page = await ouvrir(ctx, `/calepinage/${E.cal_complet}`)
        await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
        await etape(page, 'resultats')
        await page.waitForFunction(() => /Pour un résultat complet/.test(document.body.innerText), null, { timeout: 20_000 }).catch(() => {})
        await page.screenshot({ path: `${PREUVES}/S3-incomplet.png` })
        const ar = data.cascade?.a_renseigner || {}
        await controle('ACAL1619', 'S3-2', 'compte annoncé (« N pertes ne sont pas encore comptées ») = lignes de « Pour un résultat complet » (+ « et K autres »)', async () => {
          const o = await page.evaluate(() => {
            const t = document.body.innerText
            const annonce = t.match(/(\d+)\s+pertes?\s+ne\s+(?:sont|est)\s+pas\s+encore\s+compt/)?.[1] ?? null
            const titre = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length === 0 && /^Pour un résultat complet/.test(e.textContent.trim()))
            let bloc = titre; while (bloc && bloc.querySelectorAll('li').length === 0 && bloc !== document.body) bloc = bloc.parentElement
            const li = bloc && bloc !== document.body ? [...bloc.querySelectorAll('li')].filter((e) => e.getBoundingClientRect().height > 0 && !/^\s*et \d+ autres?/.test(e.innerText) && !/^\s*Voir les étapes/.test(e.innerText)).length : 0
            const autres = Number(bloc?.innerText.match(/et (\d+) autres?/)?.[1] || 0)
            return { annonce, li, autres, voir: /Voir les étapes/.test(bloc?.innerText || '') }
          })
          const servi = Math.max((ar.etapes_a_compter ?? 0) - (ar.etapes_comptees ?? 0), (ar.lignes || []).length)
          const ok = o.annonce !== null && Number(o.annonce) === o.li + o.autres && Number(o.annonce) === servi && (o.autres === 0 || o.voir)
          return { ok, vu: `annoncé ${o.annonce} ; lignes ${o.li} + « et ${o.autres} autres » (Voir les étapes ${o.voir}) ; servi max(${ar.etapes_a_compter}−${ar.etapes_comptees}, ${(ar.lignes || []).length}) = ${servi}` }
        })
        await controle('ACAL1619', 'S3-3', 'clic « Renseigner » de la chaleur ⇒ Réglages simulation, ligne des coefficients par type de pose', async () => {
          const lien = page.locator('li', { hasText: /chaleur|thermique|temp[ée]rature des modules/i }).getByRole('link', { name: /Renseigner/ }).or(page.locator('li', { hasText: /chaleur|thermique|temp[ée]rature des modules/i }).getByRole('button', { name: /Renseigner/ })).first()
          if (!(await lien.count())) return { nonJoue: true, vu: `aucune ligne « chaleur » parmi « ${(await texte(page)).match(/Pour un résultat complet[\s\S]{0,300}/)?.[0]?.replace(/\s+/g, ' ') || 'bloc absent'} »`, raison: 'la ligne de la chaleur n’est pas servie dans cet état' }
          await lien.click(); await page.waitForTimeout(3500)
          const url = page.url().replace(/^https?:\/\/[^/]+/, '')
          const t = await texte(page)
          const ligne = /coefficient[s]?[^\n]{0,80}(type de pose|pose)/i.test(t) || /(type de pose)[^\n]{0,80}coefficient/i.test(t)
          return { ok: /\/calepinage\/reglages/.test(url) && ligne, vu: `adresse ${url} ; ligne des coefficients par type de pose ${ligne}` }
        })
        await controle('ACAL701', 'S3-4', 'autoconsommation null ⇒ « non calculée » + motif servi ou « Aucune consommation connue »', async () => {
          if (data.autoconsommation) return { nonJoue: true, vu: `autoconsommation servie (taux ${data.autoconsommation?.energie?.taux_couverture ?? data.autoconsommation?.taux_couverture}) sur ${E.cal_complet}`, raison: 'aucun calepinage simulable de la copie n’est sans consommation connue (1962 sans lead : épingle du site manquante, 409)' }
          const t = await texte(page)
          return { ok: /non calculée/.test(t) && (/Aucune consommation connue/.test(t) || (data.autoconsommation_motif && t.includes(data.autoconsommation_motif))), vu: t.match(/non calculée[^\n]*/)?.[0] || 'absent' }
        })
        await page.close()
      }
    }

    // ── S6-1 [ACAL1651] réglages VIDÉS : « Enregistrer » sans 4xx/5xx ni erreur console ; Résultats dit « Il manque une chose… » ──
    {
      poserReglagesBase({})
      const page = await ouvrir(ctx, `/calepinage/${E.cal_reglages_vides}`)
      await page.waitForSelector('[data-testid="cal-rail-etapes"]', { timeout: 60_000 })
      await page.waitForTimeout(2500)
      await controle('ACAL1651', 'S6-1', 'réglages vides : modifier puis « Enregistrer » : aucune requête 4xx/5xx, aucune erreur console ; Résultats : « Il manque une chose… » (mode météo)', async () => {
        const m = await modifierUnChamp(page, 1)
        if (!m) return { nonJoue: true, vu: 'aucune modification réversible ne fait paraître « Enregistrer le calepinage »' }
        page.obs.console.length = 0; page.obs.http4xx.length = 0; page.obs.http5xx.length = 0
        await bouton(page).click()
        await page.waitForTimeout(6000)
        await etape(page, 'resultats'); await page.waitForTimeout(3000)
        const t = await texte(page)
        const manque = t.match(/Il manque (?:une chose|ceci)[^\n]*\n?[^\n]*/)?.[0]?.replace(/\s+/g, ' ') || ''
        const errs = page.obs.console.filter((x) => !BRUIT_CONSOLE.test(x))
        const http = [...page.obs.http4xx, ...page.obs.http5xx]
        // remise du champ (réglages toujours vides : même contrôle d'erreurs couvert par la ligne ci-dessus seulement)
        await etape(page, m.etape); await (m.liste ? m.locator.selectOption(m.avant) : m.locator.fill(m.avant).then(() => m.locator.press('Tab'))); await page.waitForTimeout(800)
        const b = bouton(page)
        if (await b.isVisible().catch(() => false)) { await b.click(); await page.waitForTimeout(4000) }
        return { ok: http.length === 0 && errs.length === 0 && /Il manque (une chose|ceci) pour que la simulation parte seule/.test(manque) && /météo/i.test(t), vu: `calepinage ${E.cal_reglages_vides}, champ ${m.champ} (${m.etape}) +1 puis remis ; requêtes 4xx/5xx : ${http.slice(0, 3).join(' | ') || 'aucune'} ; console : ${errs.slice(0, 2).join(' | ') || 'aucune'} ; Résultats : « ${manque.slice(0, 160) || 'phrase absente'} » ; « météo » dit ${/météo/i.test(t)}` }
      })
      await page.close()
    }
  } finally {
    // Remise EXACTE des réglages, relue par la base et par l'API.
    let relu = null; let api2 = null
    try {
      poserReglagesBase(reglagesAvant)
      relu = lireReglagesBase()
      const r = await api.get('/api/django/calepinage/parametres/'); api2 = (await r.json()).simulation
      writeFileSync(APRES, JSON.stringify({ lu_le: new Date().toISOString(), touches_pendant_l_execution: reglagesTouches, egal_base: egal(relu, reglagesAvant), egal_api_mode_meteo: api2?.mode_meteo?.valeur === reglagesAvant.mode_meteo?.valeur, cles_base: Object.keys(relu).length, cles_avant: Object.keys(reglagesAvant).length, simulation: relu }, null, 1))
      noter('REGLAGES', 'remise', 'Réglages simulation relus = valeur d’avant (base)', `égal ${egal(relu, reglagesAvant)} ; ${Object.keys(relu).length} clés`, egal(relu, reglagesAvant) ? 'PASS' : 'ECHEC')
      // Le calepinage complet est recalculé avec les réglages remis (l'exécution suivante part du même état).
      if (reglagesTouches) {
        const st = await simulerEtAttendre(api, E.cal_complet, true)
        const d = await lireResultat(api, E.cal_complet)
        noter('ETAT', 'remise', `calepinage ${E.cal_complet} recalculé complet`, `${st.statut} ; complete ${d.production?.total?.complete} ; p50 ${d.production?.total?.p50_kwh}`, d.production?.total?.complete ? 'PASS' : 'ECHEC')
      }
    } catch (e) { noter('REGLAGES', 'remise', 'remise des réglages', `exception ${String(e.message).slice(0, 200)}`, 'ECHEC') }
    ecrire()
    await api.dispose()
    await ctx.close()
  }
})
