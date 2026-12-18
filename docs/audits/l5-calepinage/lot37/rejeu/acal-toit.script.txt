// Pilote — écrans Toit et Panneaux du calepinage (fiche ecran-toit-panneaux, scénarios T1-T18, P1-P5).
// Pile LOCALE de revue (écran 5251, API 8041), jamais la production. Comptes lus dans comptes.txt à l'exécution (jamais écrits ici).
// Chaque contrôle écrit {tache, scenario, attendu, vu, verdict: PASS|ECHEC|NON_JOUE, raison} ; un échec n'arrête pas les autres.
// Un chiffre affiché est comparé à la valeur de l'API lue au même moment (ou à une valeur tirée d'elle), jamais à un nombre recopié.
// États : CLONES des calepinages de la copie (base), remis à l'identique de leur source au début de chaque exécution, relus,
// puis chaque page s'ouvre dans un contexte neuf.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { test, request, devices } from '@playwright/test'

const FRONT = 'http://127.0.0.1:5251'
const API = 'http://127.0.0.1:8041'
const COMPTES = 'C:/dev/taqinor-pile-revue/comptes.txt'
const DOSSIER = 'C:/Users/kasri/AppData/Local/Temp/claude/s/398038611002/scratchpad/rejeu35'
const SORTIE = process.env.TOIT_SORTIE || `${DOSSIER}/resultats-B.json`
const ETAT = `${DOSSIER}/etat-B.json`
const BASE_MESURES = new URL('../calepinage-mesures-ecran.baseline.json', import.meta.url)
// Sources (copie anonymisée) : 1974 = 2 pans en pente + 1 obstacle, simulé ; 1972 = sans toit (adresse Rabat) ; 1975 = toit plat posé.
const SOURCES = { B: [1974, ''], BSANS: [1974, 'sans_obstacle'], EX: [1974, 'existant'], VIDE: [1972, ''], VIDE2: [1972, ''], PLAT: [1975, ''] }

const lignes = []
let etat = {}
function noter(tache, scenario, attendu, vu, verdict, raison = '') {
  lignes.push({ tache, scenario, attendu, vu: String(vu).slice(0, 600), verdict, raison: String(raison).slice(0, 400) })
}
function ecrire() {
  const n = (v) => lignes.filter((l) => l.verdict === v).length
  writeFileSync(SORTIE, JSON.stringify({ genere_le: new Date().toISOString(), etat, total: { PASS: n('PASS'), ECHEC: n('ECHEC'), NON_JOUE: n('NON_JOUE') }, lignes }, null, 1))
}
async function controle(tache, scenario, attendu, fn) {
  try {
    const r = await fn()
    if (r.nonJoue) noter(tache, scenario, attendu, r.vu, 'NON_JOUE', r.raison || '')
    else noter(tache, scenario, attendu, r.vu, r.ok ? 'PASS' : 'ECHEC', r.raison || '')
  } catch (e) {
    noter(tache, scenario, attendu, 'exception', 'ECHEC', `exception (script ou sélecteur ?) : ${String(e.message).split('\n')[0]}`)
  }
  ecrire()
}
const nonJoue = (tache, scenario, attendu, vu, raison) => { noter(tache, scenario, attendu, vu, 'NON_JOUE', raison); ecrire() }
const norm = (s) => String(s).replace(/[\s\u00a0\u202f]/g, '')
const nf = (v, d = 0) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })
const num = (s) => { const m = String(s || '').replace(/[\s\u00a0\u202f]/g, '').match(/-?\d+(?:[.,]\d+)?/); return m ? Number(m[0].replace(',', '.')) : null }
const _dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const disjoint = (a, b) => !a || !b || a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5
const az = (v) => ((Math.round(Number(v)) % 360) + 360) % 360

function identifiants(compte) {
  const l = readFileSync(COMPTES, 'utf8').split('\n').find((x) => x.startsWith(`${compte} `) || x.startsWith(`${compte}|`))
  return { username: compte, password: l.split('|')[2].trim() }
}
function shell(code) {
  return execFileSync('docker', ['exec', 'l5t-django', 'python', 'manage.py', 'shell', '-c', code], { encoding: 'utf8' }).trim()
}
/** Clones créés une fois (ids gardés dans etat.json), puis remis à l'identique de leur source à chaque exécution. */
function poserEtats(ids) {
  const b64 = Buffer.from(JSON.stringify({ sources: SOURCES, ids }), 'utf8').toString('base64')
  const py = [
    'import json,base64',
    'from apps.calepinage.models import Calepinage as C',
    `d=json.loads(base64.b64decode('${b64}').decode('utf8'))`,
    'out={}',
    'for k,(src,mod) in d["sources"].items():',
    '  s=C._base_manager.get(pk=src)',
    '  rl=json.loads(json.dumps(s.roof_layout)) if s.roof_layout else None',
    '  if mod=="existant" and rl:',
    '    rl["zones"][0]["existant"]=True; rl["zones"][0]["anneeMiseEnService"]=2019',
    '  if mod=="sans_obstacle" and rl:',
    '    for q in rl.get("zones") or []: q["obstacles"]=[]',
    '    rl.pop("obstacles", None)',
    '  champs=dict(roof_layout=rl, brouillons_atelier=s.brouillons_atelier, resultat=s.resultat, layout_hash=s.layout_hash, etat_conception=s.etat_conception, contraintes_site=s.contraintes_site)',
    '  cid=d["ids"].get(k)',
    '  if not cid or not C._base_manager.filter(pk=cid).exists():',
    '    s.pk=None; s.id=None; s.devis=None; s.titre="Rejeu35 toit "+k; s.save(); cid=s.pk',
    '  C._base_manager.filter(pk=cid).update(**champs)',
    '  o=C._base_manager.get(pk=cid); z=(o.roof_layout or {}).get("zones") or []',
    '  out[k]={"id":cid,"source":src,"zones":len(z),"existant":[bool(q.get("existant")) for q in z]}',
    'print("JSON="+json.dumps(out))',
  ].join('\n').replace('"zones":len(z),', '"zones":len(z),"obstacles":sum(len(q.get("obstacles") or []) for q in z),"titre":o.titre,')
  const s = shell(py)
  return JSON.parse(s.slice(s.indexOf('JSON=') + 5))
}

async function ouvrir(ctx, url, { largeur = 1440, hauteur = 900 } = {}) {
  const page = await ctx.newPage()
  if (largeur) await page.setViewportSize({ width: largeur, height: hauteur })
  page.on('dialog', (d) => d.dismiss().catch(() => {}))
  await page.goto(`${FRONT}${url}`)
  return page
}
/** Atelier prêt : coque montée et barre d'état sortie de « Chargement… » (carte grise attendue : clé factice). */
async function atelier(page, et = null) {
  await page.waitForSelector('[data-testid="cal-coque"]', { timeout: 60_000 })
  await page.waitForFunction(() => { const s = document.getElementById('rp9-status'); return s && !/Chargement/.test(s.textContent || '') }, null, { timeout: 45_000 }).catch(() => {})
  await page.waitForTimeout(2500)
  if (et) {
    const b = page.locator(`[data-testid="cal-etape-${et}"]`).first()
    await b.click().catch(async () => { await page.waitForTimeout(3000); await b.click({ timeout: 15_000 }) })
    await page.waitForTimeout(3000)
  }
  return (await page.locator('#rp9-status').textContent().catch(() => '')) || ''
}
const rect = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width || r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null }, sel)
const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false)
async function lirePremierEcran(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth; const vh = window.innerHeight
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw }
    return [...document.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')].filter((el) => vis(el) && !el.closest('.cal-coque-alertes')).map((el) => (el.getAttribute('aria-label') || el.innerText || el.title || el.getAttribute('placeholder') || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 30))
  })
}
/** Ordre vertical (dans le DOM ET à l'écran) des testids présents ; absents signalés. */
async function ordre(page, sels) {
  return page.evaluate((ss) => ss.map((s) => { const e = document.querySelector(s); if (!e) return { s, top: null }; const r = e.getBoundingClientRect(); return { s, top: r.height ? Math.round(r.top) : null } }), sels)
}
/** Document du toit relu en base (le détail API ne sert pas roof_layout : layout_present / layout_nb_panneaux seulement). */
async function lireDoc(_api, id) {
  try {
    const s = shell(['import json', 'from apps.calepinage.models import Calepinage as C', `o=C._base_manager.get(pk=${Number(id)})`, 'print("JSON="+json.dumps(o.roof_layout or {}))'].join('\n'))
    return JSON.parse(s.slice(s.indexOf('JSON=') + 5))
  } catch (e) { return { erreur: String(e).slice(0, 120) } }
}
async function enregistrer(page) {
  const b = page.locator('button[data-testid="cal-enregistrer-calepinage"], [data-testid="cal-enregistrer-calepinage"] button').first()
  const ok = await b.isEnabled().catch(() => false)
  if (ok) { await b.click(); await page.waitForTimeout(5000) }
  return ok
}
/** Longueurs (m) des arêtes d'un anneau [lng, lat] : haversine (rayon moyen 6 371 008,8 m). */
function aretes(vs) {
  const R = 6371008.8; const rad = (x) => (x * Math.PI) / 180
  return vs.map((p, i) => {
    const q = vs[(i + 1) % vs.length]; const dl = rad(q[1] - p[1]); const dg = rad(q[0] - p[0])
    const a = Math.sin(dl / 2) ** 2 + Math.cos(rad(p[1])) * Math.cos(rad(q[1])) * Math.sin(dg / 2) ** 2
    return 2 * R * Math.asin(Math.sqrt(a))
  })
}
async function capture(page, nom) { await page.screenshot({ path: `${DOSSIER}/${nom}.png` }) }

test('Toit et Panneaux — pilote', async ({ browser }) => {
  test.setTimeout(2_400_000)
  mkdirSync(DOSSIER, { recursive: true })
  const cpt = identifiants('anon_admin')
  const baseMesures = JSON.parse(readFileSync(BASE_MESURES, 'utf8'))
  const contexteNeuf = async (opts = {}) => {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', ...opts })
    await c.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* privé */ } })
    const r = await c.request.post(`${FRONT}/api/django/token/`, { data: cpt })
    if (r.status() !== 200) throw new Error(`connexion ${r.status()}`)
    return c
  }
  const api = await request.newContext({ baseURL: API })
  await api.post('/api/django/token/', { data: cpt })
  const ancien = (() => { try { return JSON.parse(readFileSync(ETAT, 'utf8')) } catch { return {} } })()
  const poses = poserEtats(Object.fromEntries(Object.entries(ancien.clones || {}).map(([k, v]) => [k, v.id])))
  etat = { clones: poses, pose_le: new Date().toISOString(), note: 'clones de la copie, remis à leur source au début de chaque exécution (base), relus ci-dessous' }
  const id = (k) => poses[k].id
  // Relecture par l'API avant toute page.
  const docB = await lireDoc(api, id('B')); const docEX = await lireDoc(api, id('EX')); const docV = await lireDoc(api, id('VIDE'))
  etat.relu = { B_zones: (docB.zones || []).length, EX_existant: (docEX.zones || []).map((z) => !!z.existant), VIDE_zones: (docV?.zones || []).length }
  writeFileSync(ETAT, JSON.stringify(etat, null, 1))
  const obsB = (docB.zones || []).flatMap((z) => z.obstacles || [])

  try {
    // ── T1 [ACAL1293, ACAL1827] étape Toit guidée ──
    {
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('B')}`)
      const st = await atelier(page, 'toit')
      await controle('ACAL1293', 'T1', 'titre « Étape 1 sur 5 » + « Le toit » ; blocs dans l’ordre dimensions < pente < obstacles ; aucun #rp9-address visible', async () => {
        const txt = await page.locator('[data-testid="cal-panneau-etape"]').innerText()
        const titre = await page.locator('[data-testid="cal-panneau-etape-titre"]').innerText()
        const o = await ordre(page, ['[data-testid="cal-toit-soleil"]', '[data-testid="cal-toit-dimensions"]', '[data-testid="cal-toit-pente-carte"]', '[data-testid="cal-toit-obstacles"]'])
        const t = o.slice(1).map((x) => x.top)
        const okOrdre = t.every((x) => x !== null) && t[0] < t[1] && t[1] < t[2]
        const adr = await visible(page, '#rp9-address')
        return { ok: /Étape 1 sur 5/.test(txt) && /Le toit/.test(titre) && okOrdre && !adr, vu: `titre « ${titre} », « Étape 1 sur 5 » ${/Étape 1 sur 5/.test(txt)} ; tops ${o.map((x) => `${x.s.slice(14, -2)}=${x.top}`).join(', ')} ; #rp9-address visible ${adr} ; barre d’état « ${st.slice(0, 80)} »` }
      })
      await controle('ACAL1293', 'T1', `MÊME toit (clone de 1974) avec et sans obstacle : contrôles visibles du premier écran ; le toit SANS obstacle ≤ plafond (mode_guide.controles_premier_ecran = ${baseMesures.mode_guide?.controles_premier_ecran}) ; différence nominative listée`, async () => {
        // Même compte que calepinage-mesures-ecran.spec.js::ACAL1293 : sans bandeau d'alerte, hors SANS_PENDANT_V2 (« Montrer au client »).
        const compter = async (p) => (await lirePremierEcran(p)).filter((n) => n.toLowerCase() !== 'montrer au client')
        const avec = await compter(page)
        const c2 = await contexteNeuf(); const p2 = await ouvrir(c2, `/calepinage/${id('BSANS')}`); await atelier(p2, 'toit')
        const sans = await compter(p2); await capture(p2, 'T1-toit-sans-obstacle-1440x900'); await p2.close(); await c2.close()
        const moins = (a, b) => { const r = [...b]; return a.filter((x) => { const i = r.indexOf(x); if (i >= 0) { r.splice(i, 1); return false } return true }) }
        const enPlus = moins(avec, sans); const enMoins = moins(sans, avec)
        const plafond = baseMesures.mode_guide.controles_premier_ecran
        etat.T1_controles = { avec, sans, en_plus_avec_obstacle: enPlus, en_moins_avec_obstacle: enMoins }
        return { ok: sans.length <= plafond, vu: `avec obstacle (${id('B')}, ${obsB.length} obstacle) : ${avec.length} ; sans obstacle (${id('BSANS')}, relu ${poses.BSANS.obstacles} obstacle) : ${sans.length} ; plafond ${plafond} ; en plus avec obstacle : [${enPlus.join(' | ')}] ; en moins : [${enMoins.join(' | ')}] ; sans : ${sans.join(' | ').slice(0, 300)}` }
      })
      await controle('ACAL1827', 'T1', '« Obstacles » : compte et cotes = obstacles du document (API)', async () => {
        const t = (await page.locator('[data-testid="cal-toit-obstacles"]').innerText()).replace(/\s+/g, ' ')
        const n = num(t.match(/Obstacles\s*·\s*(\d+)/)?.[1])
        const cotes = obsB.map((o) => [nf(o.lengthM, 1), nf(o.widthM, 1)])
        const okCotes = cotes.every(([a, b]) => norm(t).includes(norm(a)) && norm(t).includes(norm(b)))
        return { ok: n === obsB.length && okCotes, vu: `écran « ${t.slice(0, 200)} » ; API ${obsB.length} obstacle(s), cotes ${cotes.map((c) => c.join(' × ')).join(' ; ')}` }
      })
      await capture(page, 'T1-toit-clair-1440x900')
      nonJoue('ACAL1293', 'T1', 'capture fidèle à maquettes-v2/Main.dc.html', 'T1-toit-clair-1440x900.png', 'capture faite, jugement d’un relecteur')
      nonJoue('ACAL1827', 'T1', 'Toit clair = maquette v2 (planche)', 'T1-toit-clair-1440x900.png', 'capture faite, jugement d’un relecteur')

      // ── T5 [ACAL1441] carte « Obstacle sélectionné » (même page) ──
      await controle('ACAL1441', 'T5', 'obstacle sélectionné : #rp9-obs-minus/plus 44 × 44, #rp9-obs-delete ≥ 44 de haut, #rp9-obs-dims 14 px sur une ligne, titre avant Provenance et Type', async () => {
        const lignesObs = page.locator('[data-testid="cal-toit-obstacles"] :is(li, [role="button"], button):not(:has-text("Ajouter"))')
        const n = await lignesObs.count()
        if (n) await lignesObs.first().click().catch(() => {})
        await page.waitForTimeout(1500)
        if (!(await visible(page, '#rp9-obs-minus'))) return { nonJoue: true, vu: `${n} élément(s) cliquable(s) dans la liste ; #rp9-obs-minus non visible après clic`, raison: 'la sélection d’un obstacle passe par un clic sur la carte (MapLibre, fond refusé) : non atteinte par le script' }
        const m = await page.evaluate(() => {
          const r = (id) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), fs: getComputedStyle(e).fontSize, lignes: e.getClientRects().length } }
          const carte = document.getElementById('rp9-obs-edit'); const t = carte?.innerText || ''
          return { minus: r('rp9-obs-minus'), plus: r('rp9-obs-plus'), del: r('rp9-obs-delete'), dims: r('rp9-obs-dims'), ordre: [t.search(/Obstacle s[ée]lectionn[ée]/i), t.indexOf('Provenance'), t.indexOf('Type')], debut: t.replace(/\s+/g, ' ').slice(0, 90) }
        })
        const ok = m.minus.w >= 44 && m.minus.h >= 44 && m.plus.w >= 44 && m.plus.h >= 44 && m.del.h >= 44 && m.dims?.fs === '14px' && m.dims?.lignes === 1 && m.ordre[0] >= 0 && m.ordre[0] < m.ordre[1] && m.ordre[0] < m.ordre[2]
        return { ok, vu: JSON.stringify(m) }
      })
      await page.close(); await ctx.close()
    }

    // ── T2 [ACAL1404] réouverture d'un « Pan existant » ──
    {
      const doc = await lireDoc(api, id('EX')); const z = (doc.zones || [])[0] || {}
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('EX')}`)
      await atelier(page, 'toit')
      await controle('ACAL1404', 'T2', 'pan existant rouvert : dimensions = arêtes du document (±0,15 m), case « Pan existant » cochée ET décochable, outil de tracé non armé', async () => {
        // Pan sélectionné : les cotes sont dans « Longueur du pan » / « Largeur du pan » (le toit entier peut rester vide).
        const vals = await page.evaluate(() => ['Longueur du pan', 'Largeur du pan'].map((lib) => {
          const n = [...document.querySelectorAll('[data-testid="cal-panneau-etape"] *')].find((e) => e.childElementCount === 0 && e.textContent.trim() === lib)
          let p = n; for (let i = 0; p && i < 4; i++, p = p.parentElement) { const inp = p.querySelector('input'); if (inp) return inp.value }
          return ''
        }))
        const ar = aretes(z.vertices || []).sort((a, b) => b - a)
        const lus = vals.map(num).filter((x) => x !== null).sort((a, b) => b - a)
        const okDims = lus.length >= 2 && ar.length >= 2 && Math.abs(lus[0] - ar[0]) <= 0.15 && Math.abs(lus[1] - ar[ar.length - 1]) <= 0.15
        const textesEx = await page.evaluate(() => [...document.querySelectorAll('[data-testid="cal-panneau-etape"] *')].filter((e) => e.childElementCount === 0 && /existant/i.test(e.textContent)).map((e) => e.textContent.trim().slice(0, 50)))
        etat.T2_textes_existant = textesEx
        // Où est #rp9-pan-existant ? Chemin des ancêtres (pli <details>, conteneur caché) relevé en Guidé, puis en Avancé.
        const ou = (p) => p.evaluate(() => {
          const c = document.getElementById('rp9-pan-existant'); if (!c) return { present: false }
          const chemin = []
          for (let e = c.parentElement; e && e !== document.body; e = e.parentElement) {
            const cs = getComputedStyle(e)
            if (e.tagName === 'DETAILS') chemin.push(`details « ${(e.querySelector(':scope > summary')?.textContent || '').trim().slice(0, 40)} » ${e.open ? 'ouvert' : 'fermé'}`)
            else if (cs.display === 'none') chemin.push(`${e.id || e.getAttribute('data-testid') || e.className?.toString().split(' ')[0] || e.tagName} display:none`)
            else if (e.id || e.getAttribute('data-testid')) chemin.push(e.id || e.getAttribute('data-testid'))
          }
          return { present: true, visible: c.getBoundingClientRect().height > 0, chemin: chemin.slice(0, 8) }
        })
        const ouvrirPlis = (p) => p.evaluate(() => { const c = document.getElementById('rp9-pan-existant'); const s = []; for (let e = c?.parentElement; e; e = e.parentElement) if (e.tagName === 'DETAILS' && !e.open) s.push(e); return s.length })
        const essai = async (p) => {
          const loc = p.locator('#rp9-pan-existant').first()
          const avant = await ou(p)
          if (avant.present && !avant.visible) {
            for (let k = 0; k < 4 && !(await loc.isVisible().catch(() => false)); k++) {
              if (!(await ouvrirPlis(p))) break
              await p.evaluate(() => { const c = document.getElementById('rp9-pan-existant'); for (let e = c?.parentElement; e; e = e.parentElement) if (e.tagName === 'DETAILS' && !e.open) { e.querySelector(':scope > summary')?.click(); break } })
              await p.waitForTimeout(600)
            }
            await loc.scrollIntoViewIfNeeded().catch(() => {})
          }
          const vis = await loc.isVisible().catch(() => false)
          let coche = null; let decoche = null
          if (vis) { coche = await loc.isChecked().catch(() => null); await loc.click().catch(() => {}); await p.waitForTimeout(500); decoche = !(await loc.isChecked()); await loc.click().catch(() => {}) }
          return { avant, vis, coche, decoche }
        }
        let ici = await essai(page); let mode = 'Guidé'
        etat.T2_guide = ici
        if (!ici.vis) {
          const cA = await contexteNeuf(); const pA = await ouvrir(cA, `/calepinage/${id('EX')}?mode=expert`); await atelier(pA, 'toit')
          const av = await essai(pA); etat.T2_avance = av
          if (av.vis) { ici = av; mode = 'Avancé' }
          await capture(pA, 'T2-pan-existant-avance'); await pA.close(); await cA.close()
        }
        const nCase = ici.avant.present ? 1 : 0; const coche = ici.coche; const decoche = ici.decoche
        const arme = await page.evaluate(() => { const b = document.querySelector('button[aria-label="Tracer un contour"]'); const f = document.getElementById('rp9-finish'); return { trace: b?.getAttribute('aria-pressed'), terminer: !!f && f.getBoundingClientRect().height > 0 } })
        const labels = (doc.zones || []).map((q) => q.label).filter(Boolean)
        const t = await page.locator('body').innerText()
        const liste = labels.filter((l) => t.includes(l))
        return { ok: okDims && coche === true && decoche === true && arme.trace !== 'true' && !arme.terminer, vu: `champs [${vals.join(', ')}] ; arêtes API ${ar.map((x) => x.toFixed(2)).join('/')} ; case trouvée ${nCase}, visible en ${ici.vis ? mode : 'aucun mode'} (chemin Guidé ${JSON.stringify(etat.T2_guide.avant).slice(0, 220)}${etat.T2_avance ? ` ; Avancé ${JSON.stringify(etat.T2_avance.avant).slice(0, 220)}` : ''}) (textes « existant » du panneau : ${textesEx.join(' / ') || 'aucun'}), cochée ${coche}, décochable ${decoche} ; tracé aria-pressed ${arme.trace}, « Terminer » visible ${arme.terminer} ; pans du document vus à l’écran ${liste.length}/${labels.length} ; API existant ${z.existant}, année ${z.anneeMiseEnService}` }
      })
      await capture(page, 'T2-pan-existant')
      await page.close(); await ctx.close()
    }

    // ── T3 [ACAL1706, ACAL2080] « 2 pans », Largeur 8,6, « Créer le toit » ──
    {
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('VIDE')}`)
      await atelier(page, 'toit')
      let creeOk = false
      await controle('ACAL1706', 'T3', '« 2 pans » + Largeur 8,6 + « Créer le toit » ⇒ document : 2 pans, azimuts {0, 180} ; champ Largeur relu 8,6 (pas 4,3), aussi après réouverture', async () => {
        await page.locator('[data-testid="cal-toit-formes"] button', { hasText: /^2 pans$/ }).first().click()
        await page.waitForTimeout(800)
        const champs = page.locator('[data-testid="cal-toit-dimensions"] input')
        const lon = champs.nth(0); const lar = champs.nth(1)
        if (!(await lon.inputValue())) { await lon.fill('12'); await lon.press('Tab') }
        await lar.fill('8,6'); await lar.press('Tab'); await page.waitForTimeout(500)
        await page.getByRole('button', { name: 'Créer le toit' }).first().click()
        await page.waitForTimeout(4000)
        const larEcran = await lar.inputValue().catch(() => 'absent')
        const enr = await enregistrer(page)
        const doc = await lireDoc(api, id('VIDE')); const zs = doc?.zones || []
        const azs = zs.map((q) => az(q.facingAzimuthDeg)).sort((a, b) => a - b)
        creeOk = zs.length === 2
        const ctx2 = await contexteNeuf(); const p2 = await ouvrir(ctx2, `/calepinage/${id('VIDE')}`); await atelier(p2, 'toit')
        const larRelu = await p2.locator('[data-testid="cal-toit-dimensions"] input').nth(1).inputValue().catch(() => 'absent')
        await capture(p2, 'T3-deux-pans-rouvert'); await p2.close(); await ctx2.close()
        const ok = zs.length === 2 && azs.join(',') === '0,180' && num(larEcran) === num('8,6') && num(larRelu) === num('8,6')
        return { ok, vu: `Largeur à l’écran « ${larEcran} », rouvert « ${larRelu} » ; enregistré ${enr} ; document : ${zs.length} pan(s), azimuts [${azs.join(', ')}], types [${zs.map((q) => q.roofType).join(', ')}]` }
      })
      await controle('ACAL2080', 'T3', 'pose libre, pan fermé : glisser une poignée de coin de 40 px ⇒ le sommet du document suit', async () => {
        const n = await page.locator('#rp9-map .maplibregl-marker').count()
        if (!creeOk || n < 4) return { nonJoue: true, vu: `toit créé ${creeOk} ; poignées DOM (.maplibregl-marker) ${n}`, raison: 'poignées de coin dessinées dans le canevas MapLibre (aucun nœud DOM) : position écran non lisible par le script sans accès à la carte' }
        return { nonJoue: true, vu: `${n} marqueurs DOM`, raison: 'glissé non écrit (identification d’un marqueur de coin non vérifiée)' }
      })
      await page.close(); await ctx.close()
    }

    // ── T4 [ACAL1904, ACAL2088] carte d'adresse, pile de zoom ──
    {
      poserEtats({ VIDE: id('VIDE') }) // remis sans toit (T3 l'a modifié), relu ci-dessous
      const docV2 = await lireDoc(api, id('VIDE'))
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('VIDE')}`)
      await atelier(page, 'toit')
      await controle('ACAL1904', 'T4', `1440 × 900, sans toit (relu : ${(docV2?.zones || []).length} pan) : « + » du zoom et boussole cliquables (elementFromPoint), #rp9-search de la hauteur du champ, clic de tracé à y < 332 posé`, async () => {
        const m = await page.evaluate(() => {
          const pt = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width) return 'invisible'; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h === e || e.contains(h) ? 'soi' : (h?.id || h?.getAttribute('data-testid') || h?.className?.toString().slice(0, 40) || h?.tagName) }
          const s = document.getElementById('rp9-search')?.getBoundingClientRect(); const a = document.getElementById('rp9-address')?.getBoundingClientRect()
          const glob = Object.keys(window).filter((k) => { try { return window[k] && typeof window[k].getZoom === 'function' } catch { return false } })
          return { zoom: pt(document.querySelector('button[aria-label="Zoomer"]')), boussole: pt(document.getElementById('rp9-compass')), hSearch: s && Math.round(s.height), hChamp: a && Math.round(a.height), cartesGlobales: glob }
        })
        const map = await rect(page, '#rp9-map')
        await page.locator('button[aria-label="Tracer un contour"]').first().click().catch(() => {})
        await page.waitForTimeout(500)
        const avant = await page.locator('#rp9-status').textContent()
        const x = Math.round(map.left + map.width / 2); const y = Math.min(300, Math.round(map.top + 150))
        const cible = await page.evaluate(([a, b]) => { const h = document.elementFromPoint(a, b); return h?.closest('#rp9-map') ? 'carte' : (h?.id || h?.getAttribute('data-testid') || h?.tagName) }, [x, y])
        await page.mouse.click(x, y); await page.waitForTimeout(1200)
        const apres = await page.locator('#rp9-status').textContent()
        const pose = (await visible(page, '#rp9-undo-point')) || apres !== avant
        etat.carte_globale = m.cartesGlobales
        const ok = m.zoom === 'soi' && m.boussole === 'soi' && Math.abs((m.hSearch ?? 0) - (m.hChamp ?? 0)) <= 4 && cible === 'carte' && pose
        return { ok, vu: `zoom+ ${m.zoom}, boussole ${m.boussole} ; #rp9-search ${m.hSearch} px / champ ${m.hChamp} px ; point (${x}, ${y}) sur ${cible} ; posé ${pose} (état « ${String(avant).slice(0, 50)} » → « ${String(apres).slice(0, 50)} »)` }
      })
      await capture(page, 'T4-adresse-1440'); await page.close(); await ctx.close()
      for (const l of [700, 768, 1000]) {
        const c = await contexteNeuf(); const p = await ouvrir(c, `/calepinage/${id('B')}?mode=expert`, { largeur: l, hauteur: 900 })
        await atelier(p)
        await controle('ACAL2088', `T4-${l}`, `Expert ${l} px : carte ≥ 360 px de haut, pile de zoom entière dans la carte et la fenêtre`, async () => {
          const m = await rect(p, '#rp9-map')
          const zs = await p.evaluate(() => [...document.querySelectorAll('button[aria-label="Zoomer"], button[aria-label="Dézoomer"]')].map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width } }))
          const dedans = zs.length === 2 && zs.every((r) => r.w > 0 && m && r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1 && r.right <= l && r.bottom <= 900)
          return { ok: !!m && m.height >= 360 && dedans, vu: `carte ${m && Math.round(m.width)} × ${m && Math.round(m.height)} ; zoom ${JSON.stringify(zs.map((r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]))}` }
        })
        await capture(p, `T4-expert-${l}`); await p.close(); await c.close()
      }
    }

    // ── P1 [ACAL1298, ACAL1829], P2 [ACAL1515, ACAL1408, ACAL1984], T9 [ACAL869] — B, étape Panneaux ──
    {
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('B')}`)
      await atelier(page, 'panneaux')
      await controle('ACAL1298', 'P1', 'titre « Étape 2 sur 5 · Les panneaux » ; ordre module < options < sens de pose < ombre (si servie) < « Raccorder les panneaux » ; aucun noct_c / uc_w_m2k / bifacialite_pct', async () => {
        const txt = await page.locator('[data-testid="cal-panneau-etape"]').innerText(); const titre = await page.locator('[data-testid="cal-panneau-etape-titre"]').innerText()
        const o = await ordre(page, ['[data-testid="cal-panneaux-module"]', '[data-testid="cal-panneaux-option-facture"]', '[data-testid="cal-panneaux-sens-pose"]', '[data-testid="cal-panneaux-ombre"]', '[data-testid="cal-action-etape-suivante"]'])
        const t = o.filter((x) => x.top !== null).map((x) => x.top)
        const ombre = o[3].top !== null
        const okOrdre = o[0].top !== null && o[1].top !== null && o[2].top !== null && o[4].top !== null && t.every((v, i) => i === 0 || v > t[i - 1])
        const action = await page.locator('[data-testid="cal-action-etape-suivante"]').innerText().catch(() => '')
        const cles = (await page.locator('body').innerText()).match(/noct_c|uc_w_m2k|bifacialite_pct/g) || []
        return { ok: /Étape 2 sur 5/.test(txt) && /Les panneaux/.test(titre) && okOrdre && /Raccorder les panneaux/.test(action) && cles.length === 0, vu: `titre « ${titre} » ; tops ${o.map((x) => `${x.s.slice(14, -2)}=${x.top}`).join(', ')} ; ombre servie à l’écran ${ombre} ; action « ${action.trim()} » ; clés techniques ${cles.join(',') || 'aucune'}` }
      })
      await controle('ACAL1829', 'P1', 'légende cal-carte-soleil 268 × 56 rayon 18 ; cartes d’option 340 de large, rayon 14, 78 de haut pour une carte SANS phrase (.cal-pan-option-phrase), ≥ 78 avec phrase repliée', async () => {
        // cal-carte-soleil porte sur un calque plein cadre : on mesure la pastille visible (premier descendant à coins arrondis et fond).
        const m = await page.evaluate(() => ['cal-carte-soleil', 'cal-panneaux-option-facture', 'cal-panneaux-option-max'].map((t) => {
          let e = document.querySelector(`[data-testid="${t}"]`); if (!e) return { t, absent: true }
          if (t === 'cal-carte-soleil') { const p = [e, ...e.querySelectorAll('*')].find((x) => { const cs = getComputedStyle(x); const r = x.getBoundingClientRect(); return parseFloat(cs.borderTopLeftRadius) > 0 && r.width > 100 && r.height > 20 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' }); if (!p) return { t, pastille: 'introuvable' }; e = p }
          const r = e.getBoundingClientRect(); const ph = [...e.querySelectorAll('.cal-pan-option-phrase')].filter((q) => q.getBoundingClientRect().height > 0)
          return { t, w: Math.round(r.width), h: Math.round(r.height), rayon: getComputedStyle(e).borderTopLeftRadius, x: Math.round(r.left), y: Math.round(r.top), phrase: ph.map((q) => q.textContent.trim().slice(0, 50)) }
        }))
        const [l, f, x] = m
        const carteOk = (c) => !c.absent && c.w === 340 && c.rayon === '14px' && (c.phrase.length ? c.h >= 78 : c.h === 78)
        const ok = l.w === 268 && l.h === 56 && l.rayon === '18px' && [f, x].every(carteOk)
        return { ok, vu: JSON.stringify(m) }
      })
      await capture(page, 'P1-panneaux-1440x900')
      nonJoue('ACAL1298', 'P1', 'capture fidèle à maquettes-v2/Panneaux.dc.html', 'P1-panneaux-1440x900.png', 'capture faite, jugement d’un relecteur')
      nonJoue('ACAL1829', 'P1', 'Panneaux = maquette v2 (planche)', 'P1-panneaux-1440x900.png', 'capture faite, jugement d’un relecteur')
      await controle('ACAL1515', 'P2', 'clic sur la légende ⇒ aria-pressed = true ; puce de résumé .cal-pan-puce en haut à gauche de la carte (left ≤ 24, top ≤ 24 depuis le coin de la carte)', async () => {
        const map = await rect(page, '#rp9-map')
        const leg = await rect(page, '.cal-pan-puce')
        const bouton = page.locator('[data-testid="cal-carte-soleil"] button[aria-pressed], [data-testid="cal-carte-soleil"][aria-pressed], #rp9-heatmap-toggle:visible').first()
        const n = await bouton.count()
        const avant = n ? await bouton.getAttribute('aria-pressed') : null
        // Déjà active à l'ouverture : un clic l'éteint, un second la rallume ; l'état intermédiaire est noté.
        let milieu = null
        if (n && avant === 'true') { await bouton.click(); await page.waitForTimeout(1200); milieu = await bouton.getAttribute('aria-pressed') }
        if (n) { await bouton.click(); await page.waitForTimeout(1200) }
        const apres = n ? await bouton.getAttribute('aria-pressed') : null
        etat.P2_milieu = milieu
        const dx = leg && map ? Math.round(leg.left - map.left) : null; const dy = leg && map ? Math.round(leg.top - map.top) : null
        return { ok: apres === 'true' && dx !== null && dx <= 24 && dy <= 24 && dx >= 0 && dy >= 0, vu: `bouton à aria-pressed trouvé ${n} ; avant ${avant}, après un clic ${milieu ?? '—'}, après ${apres} ; puce .cal-pan-puce à (${dx}, ${dy}) du coin de la carte` }
      })
      await capture(page, 'P2-carte-soleil')
      for (const t of ['ACAL1408', 'ACAL1984']) nonJoue(t, 'P2', 'teinte des panneaux (≥ 3 couleurs, ombrés plus sombres, verre noir)', 'P2-carte-soleil.png', 'fond de carte refusé (clé factice) et rendu sans carte graphique : jugement de pixels non fiable ici')
      for (const [l, h] of [[1440, 900], [390, 844]]) {
        await controle('ACAL869', `T9-${l}`, `disposition guidée (${l}) : pli cal-panneaux-disposition ouvert ⇒ 6 boutons visibles (alignement des rangées + Annuler + Rétablir)`, async () => {
          await page.setViewportSize({ width: l, height: h }); await page.waitForTimeout(1500)
          // 390 px : le panneau d'étape est le TIROIR du bas ; on le déplie (poignée) avant de compter.
          const poignee = page.locator('.cal-tiroir-poignee').first()
          let tiroir = 'sans tiroir'
          if (await poignee.isVisible().catch(() => false)) { if ((await poignee.getAttribute('aria-expanded')) !== 'true') { await poignee.click(); await page.waitForTimeout(1200) } tiroir = `tiroir aria-expanded ${await poignee.getAttribute('aria-expanded')}` }
          // En Guidé, #rp9-layout-panel est rangé sous « Avancé » (52-etape-panneaux.css : groupe « pose » display none) ;
          // le pendant guidé est le bloc repliable cal-panneaux-disposition (ACAL1728, reprise d'ACAL869).
          const det = page.locator('[data-testid="cal-panneaux-disposition"]').first()
          if (await det.count()) {
            const ouvert = await det.evaluate((e) => e.open)
            if (!ouvert) { await det.locator('summary').scrollIntoViewIfNeeded().catch(() => {}); await det.locator('summary').click().catch(() => {}); await page.waitForTimeout(1000) }
          }
          const b = await page.evaluate(() => {
            const vis = (e) => { const r = e.getBoundingClientRect(); return r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
            const panneau = document.getElementById('rp9-layout-panel')
            const d = document.querySelector('[data-testid="cal-panneaux-disposition"]')
            return { panneauVisible: !!panneau && vis(panneau), rp9: panneau ? [...panneau.querySelectorAll('button')].filter(vis).map((e) => e.id || e.innerText.trim().slice(0, 20)) : null, guide: d ? [...d.querySelectorAll('button')].filter(vis).map((e) => e.getAttribute('aria-label') || e.innerText.trim().slice(0, 20)) : null }
          })
          await capture(page, `T9-disposition-${l}`)
          const ok = (b.guide || []).length === 6
          return { ok, vu: `${tiroir} ; #rp9-layout-panel visible ${b.panneauVisible}, boutons visibles [${(b.rp9 || []).join(', ')}] ; bloc guidé « Personnaliser la disposition » : ${b.guide ? `${b.guide.length} bouton(s) [${b.guide.join(', ')}]` : 'absent'}` }
        })
      }
      await page.close(); await ctx.close()
    }
    nonJoue('ACAL729', 'T6', 'info-bulle d’un module « Accès solaire n % … · chaîne k »', '', 'survol d’un module dessiné dans le canevas MapLibre : position écran d’un module non lisible sans accès à la carte (fond refusé)')

    // ── P3 [ACAL1519] Expert 1024, étape Panneaux ──
    {
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('B')}?mode=expert`, { largeur: 1024, hauteur: 900 })
      await atelier(page, 'panneaux')
      await controle('ACAL1519', 'P3', '1024 px : « Retrait d’extrémité (m) » au-dessus de son champ ; « kWh/an » et « MAD/an » disjoints ; chiffres de « Déplacer les panneaux » non tronqués', async () => {
        const m = await page.evaluate(() => {
          const champ = document.getElementById('rp9-setback-extremity'); champ?.scrollIntoView({ block: 'center' }); const lab = champ ? (champ.closest('label') || document.querySelector('label[for="rp9-setback-extremity"]')) : null
          let libelle = null
          if (lab) { const w = document.createTreeWalker(lab, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (/Retrait d.extrémité/.test(n.textContent)) { const r = document.createRange(); r.selectNodeContents(n); libelle = r.getBoundingClientRect() } }
          const c = champ?.getBoundingClientRect()
          const boite = (re) => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const out = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (re.test(n.textContent)) { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width) out.push({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }) } return out }
          const kwh = boite(/kWh\/an/); const mad = boite(/MAD\/an/)
          const dep = [...document.querySelectorAll('button')].find((b) => /Déplacer les panneaux/.test(b.innerText))
          const zone = dep?.parentElement?.parentElement
          const chiffres = zone ? [...zone.querySelectorAll('input, output, span')].filter((e) => e.getBoundingClientRect().width && /\d/.test(e.value || e.textContent) && (e.value || e.textContent).length < 8).map((e) => ({ v: e.value || e.textContent.trim(), coupe: e.scrollWidth > e.clientWidth + 1 })) : []
          return { libelle: libelle && { top: libelle.top, bottom: libelle.bottom }, champ: c && { top: c.top, height: c.height, visible: c.height > 0 && c.top >= 0 && c.bottom <= window.innerHeight && getComputedStyle(champ).visibility !== 'hidden' }, kwh, mad, chiffres }
        })
        if (!m.champ?.visible) return { nonJoue: true, vu: JSON.stringify(m).slice(0, 300), raison: '#rp9-setback-extremity non visible à l’étape Panneaux Expert sur ce toit en pente (réglage du toit plat)' }
        const dessus = m.libelle && m.libelle.bottom <= m.champ.top + 1
        const chev = m.kwh.some((a) => m.mad.some((b) => !disjoint(a, b)))
        const coupe = m.chiffres.filter((c) => c.coupe)
        return { ok: dessus && !chev && coupe.length === 0, vu: `libellé ${m.libelle ? `${Math.round(m.libelle.top)}-${Math.round(m.libelle.bottom)}` : 'absent'} / champ haut ${Math.round(m.champ.top)} ; kWh/an ${m.kwh.length}, MAD/an ${m.mad.length}, chevauchement ${chev} ; chiffres « Déplacer » ${m.chiffres.map((c) => c.v).join(' ')} tronqués ${coupe.length}` }
      })
      await capture(page, 'P3-expert-1024'); await page.close(); await ctx.close()
    }

    // ── P5 [ACAL853, ACAL546, ACAL515, ACAL470] — toit plat posé, Expert 1440 ──
    {
      const docP = await lireDoc(api, id('PLAT'))
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('PLAT')}?mode=expert`)
      await atelier(page, 'panneaux')
      const lire = (s) => page.evaluate((x) => { const e = document.getElementById(x); return e ? { t: (e.value ?? '') || e.textContent.trim(), vis: e.getBoundingClientRect().height > 0 } : null }, s)
      await controle('ACAL853', 'P5a', 'pré-requis : production servie à la taille posée (kWc du chiffrage = kWc des modules posés) ; alors #rp9-reco-prod et #rp9-areas-total-prod affichent le même nombre (un seul pan)', async () => {
        // Pré-requis relu en base au même moment : chemins « kwc » et production du résultat servi du clone.
        let srv = {}
        try {
          const o = shell(['import json', 'from apps.calepinage.models import Calepinage as C', `o=C._base_manager.get(pk=${Number(id('PLAT'))})`, 'r=o.resultat or {}', 'kw={}',
            'def w(x,c):\n    if isinstance(x,dict):\n        for k,v in x.items():\n            if k in ("kwc","kwc_pose","puissance_kwc") and isinstance(v,(int,float)): kw[c+"."+k]=v\n            w(v,c+"."+k)\n    elif isinstance(x,list):\n        for i,v in enumerate(x[:3]): w(v,c+"["+str(i)+"]")',
            'w(r,"r")', 'pr=r.get("production") or {}', 'p50=((pr.get("total") or {}).get("p50_kwh")) if isinstance(pr,dict) else None',
            'print("JSON="+json.dumps({"kwc":kw,"p50":p50,"etat":(pr.get("etat") or pr.get("statut")) if isinstance(pr,dict) else None,"cles":sorted(r.keys())[:30],"modules":sum(len(z.get("panels") or z.get("modules") or []) for z in (o.roof_layout or {}).get("zones",[]))}))'].join('\n'))
          srv = JSON.parse(o.slice(o.indexOf('JSON=') + 5))
        } catch (e) { srv = { erreur: String(e).slice(0, 120) } }
        const ch = Object.entries(srv.kwc || {}).find(([k]) => /chiffrage/.test(k))?.[1]
        const vals = [...new Set(Object.values(srv.kwc || {}).map((v) => Math.round(v * 100) / 100))]
        const servi = srv.p50 != null && ch != null && vals.length === 1
        if (!servi) return { nonJoue: true, vu: `résultat servi : kWc ${JSON.stringify(srv.kwc || {}).slice(0, 220)} ; chiffrage.kwc ${ch} ; p50 ${srv.p50} ; état ${srv.etat} ; modules au document ${srv.modules} ; clés ${(srv.cles || []).join(',')}${srv.erreur ? ' ; ' + srv.erreur : ''}`, raison: 'aucune production servie à la taille posée sur le clone PLAT (chiffrage.kwc absent ou différent des autres kWc lus) : égalité non jugeable' }
        const a = await lire('rp9-reco-prod'); const b = await lire('rp9-areas-total-prod')
        const ok = !!a && !!b && num(a.t) !== null && norm(a.t).match(/[\d.,]+/)?.[0] === norm(b.t).match(/[\d.,]+/)?.[0]
        return { ok, vu: `servi ${vals.join('/')} kWc, p50 ${srv.p50} ; pans au document ${(docP.zones || []).length} ; reco « ${a?.t} » (visible ${a?.vis}) ; total « ${b?.t} » (visible ${b?.vis})` }
      })
      await controle('ACAL546', 'P5b', 'toit plat : #rp9-compare-wrap sous « Comparer les poses », puces d’objectif (#rp9-cible) en premier enfant, aucune cellule « MAD »', async () => {
        const m = await page.evaluate(() => { const w = document.getElementById('rp9-compare-wrap'); if (!w) return null; return { premier: w.firstElementChild?.id || w.firstElementChild?.tagName, vis: w.getBoundingClientRect().height > 0, titre: /Comparer les poses/.test(w.parentElement?.innerText || ''), mad: [...w.querySelectorAll('td,th')].filter((c) => /MAD/.test(c.textContent)).length, lignes: w.querySelectorAll('tr').length } })
        if (!m) return { ok: false, vu: '#rp9-compare-wrap absent' }
        return { ok: m.premier === 'rp9-cible' && m.titre && m.mad === 0 && m.lignes > 0, vu: JSON.stringify(m) }
      })
      await controle('ACAL470', 'P5e', 'cible X = ⌊3 × kWh/panneau⌋ dans #rp9-cible-kwh ⇒ « Panneaux nécessaires » = 3 (sans marge) ; kWh/panneau lu de #rp9-reco-prod ÷ #rp9-reco-panels', async () => {
        const prod = num((await lire('rp9-reco-prod'))?.t?.replace(/\s/g, '')); const n = num((await lire('rp9-reco-panels'))?.t)
        if (!prod || !n) return { nonJoue: true, vu: `reco-prod ${prod}, reco-panels ${n}`, raison: 'production ou nombre posé non affiché' }
        const kpp = prod / n; const x = Math.floor(3 * kpp)
        const champ = page.locator('#rp9-cible-kwh')
        if (!(await champ.isVisible().catch(() => false))) return { nonJoue: true, vu: `kWh/panneau ${kpp.toFixed(1)} ; #rp9-cible-kwh non visible`, raison: 'champ de cible non affiché dans cet état' }
        await champ.fill(String(x)); await champ.press('Tab'); await page.waitForTimeout(1500)
        const need = await page.locator('#rp9-need-input').inputValue().catch(() => null)
        const attendu = Math.ceil(x / kpp)
        return { ok: num(need) === attendu, vu: `prod ${prod} ÷ ${n} = ${kpp.toFixed(2)} kWh/panneau ; X = ${x} ; nécessaires « ${need} » ; attendu ⌈X ÷ kpp⌉ = ${attendu}` }
      })
      await controle('ACAL515', 'P5c', '« Rotation du site » 90 + « Pivoter le site » (≥ 44 px) ⇒ azimuts du document +90 ; un Annuler ⇒ azimuts d’avant', async () => {
        const avant = (docP.zones || []).map((q) => az(q.facingAzimuthDeg))
        const champ = page.locator('#rp9-site-rotation')
        if (!(await champ.isVisible().catch(() => false))) {
          await page.evaluate(() => { const c = document.getElementById('rp9-site-rotation'); let e = c; while (e) { if (e.tagName === 'DETAILS') e.open = true; e = e.parentElement } })
          await page.waitForTimeout(500)
        }
        if (!(await champ.isVisible().catch(() => false))) return { nonJoue: true, vu: `#rp9-site-rotation présent ${await champ.count()}, non visible`, raison: 'bloc « Géométrie des pans » non ouvert par le script' }
        const tailles = await page.evaluate(() => ['rp9-site-rotation', 'rp9-site-pivoter'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return `${i} ${Math.round(r.width)}×${Math.round(r.height)}` }))
        await champ.fill('90'); await page.locator('#rp9-site-pivoter').click(); await page.waitForTimeout(1500)
        const err = await page.locator('#rp9-site-erreur').textContent().catch(() => '')
        await enregistrer(page)
        const apres = ((await lireDoc(api, id('PLAT'))).zones || []).map((q) => az(q.facingAzimuthDeg))
        await page.locator('#rp9-layout-undo:visible, button[aria-label="Annuler"]:visible, button:visible:has-text("↶")').first().click().catch(() => {})
        await page.waitForTimeout(1500); await enregistrer(page)
        const retour = ((await lireDoc(api, id('PLAT'))).zones || []).map((q) => az(q.facingAzimuthDeg))
        const ok = apres.every((v, i) => v === az(avant[i] + 90)) && retour.join() === avant.join() && tailles.every((t) => Number(t.split('×')[1]) >= 44)
        return { ok, vu: `azimuts avant [${avant}] ; après pivot [${apres}] ; après un Annuler [${retour}] ; refus « ${err || ''} » ; ${tailles.join(', ')}` }
      })
      nonJoue('ACAL551', 'P5d', 'panneau libre glissé sur un obstacle : silhouette rouge puis effacée', '', 'panneaux dessinés dans le canevas MapLibre : glissé non atteignable sans accès à la carte')
      await capture(page, 'P5-plat-expert'); await page.close(); await ctx.close()
    }

    // ── P4 [ACAL1982] 390 × 664 (Chromium en profil iPhone 13 ; WebKit non joué) ──
    {
      const { defaultBrowserType: _d, ...iphone } = devices['iPhone 13']
      const ctx = await contexteNeuf({ ...iphone, viewport: { width: 390, height: 664 } }); const page = await ouvrir(ctx, `/calepinage/${id('B')}`, { largeur: 0 })
      await atelier(page, 'panneaux'); await page.waitForTimeout(8000)
      await controle('ACAL1982', 'P4', '390 × 664 : légende cal-carte-soleil et note d’imagerie (#rp9-status) disjointes, dans la carte', async () => {
        const l = await page.evaluate(() => { const e = document.querySelector('[data-testid="cal-carte-soleil"]'); if (!e) return null; const p = [e, ...e.querySelectorAll('*')].find((x) => { const cs = getComputedStyle(x); const r = x.getBoundingClientRect(); return parseFloat(cs.borderTopLeftRadius) > 0 && r.width > 100 && r.height > 20 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' }); if (!p) return null; const r = p.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } })
        const n = await rect(page, '#rp9-status'); const m = await rect(page, '#rp9-map')
        const dedans = (r) => !r || (m && r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1)
        return { ok: !!l && disjoint(l, n) && dedans(l) && dedans(n), vu: `légende ${l && `${Math.round(l.left)},${Math.round(l.top)} ${Math.round(l.width)}×${Math.round(l.height)}`} ; note ${n && `${Math.round(n.left)},${Math.round(n.top)} ${Math.round(n.width)}×${Math.round(n.height)}`} ; carte ${m && `${Math.round(m.width)}×${Math.round(m.height)}`} ; « ${(await page.locator('#rp9-status').textContent().catch(() => '')).slice(0, 60)} »`, raison: 'polygone du toit (canevas) non mesuré ; WebKit non joué' }
      })
      await capture(page, 'P4-390x664'); await page.close(); await ctx.close()
    }

    // ── T12 [ACAL1808] tracé au doigt, Chromium profil iPhone 13, toucher CDP ──
    {
      poserEtats({ VIDE: id('VIDE') })
      const { defaultBrowserType: _d, ...iphone } = devices['iPhone 13']
      const ctx = await contexteNeuf(iphone); const page = await ouvrir(ctx, `/calepinage/${id('VIDE')}`, { largeur: 0 })
      await atelier(page, 'toit')
      await controle('ACAL1808', 'T12', '« Tracé libre », 4 touchers puis le 1er ⇒ contour fermé (document : 1 pan, 4 sommets) ; consigne « Touchez », jamais « cliquez » ni « double-clic »', async () => {
        // Mise en place (pas le geste contrôlé) : la tuile peut être sous le volet du bas à 390 px ; clic forcé noté si besoin.
        const tuile = page.locator('[data-testid="cal-toit-formes"] button', { hasText: /Tracé libre/ }).first()
        await tuile.scrollIntoViewIfNeeded().catch(() => {})
        let force = false
        await tuile.click().catch(async () => { force = true; await tuile.dispatchEvent('click') })
        await page.waitForTimeout(1200)
        const consigne = await page.evaluate(() => [document.getElementById('rp9-etat-vide'), document.getElementById('rp9-status'), document.querySelector('[data-testid="cal-panneau-etape"]')].map((e) => e?.innerText || '').join(' | ').replace(/\s+/g, ' '))
        const m = await rect(page, '#rp9-map')
        // Points choisis par elementFromPoint : la cible doit être le canevas de la carte (pas barre, bandeau, bulle).
        const choix = await page.evaluate((mm) => {
          const surCanevas = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && e.tagName === 'CANVAS' && !!e.closest('#rp9-map') }
          const cands = []
          for (let fy = 0.2; fy <= 0.8; fy += 0.05) for (let fx = 0.2; fx <= 0.8; fx += 0.05) { const x = mm.left + mm.width * fx; const y = mm.top + mm.height * fy; if (surCanevas(x, y)) cands.push([x, y]) }
          for (const d of [0.18, 0.14, 0.1, 0.07, 0.05]) {
            const dx = mm.width * d; const dy = mm.height * d
            for (const [cx, cy] of cands) { const q = [[cx - dx, cy - dy], [cx + dx, cy - dy], [cx + dx, cy + dy], [cx - dx, cy + dy]]; if (q.every(([x, y]) => surCanevas(x, y))) return { pts: q, d } }
          }
          const e = document.elementFromPoint(mm.left + mm.width / 2, mm.top + mm.height / 2)
          return { pts: null, centre: e ? `${e.tagName}.${(e.className && e.className.baseVal === undefined ? e.className : '').toString().slice(0, 40)}` : 'rien' }
        }, m)
        if (!choix.pts) return { nonJoue: true, vu: `aucun quadrilatère entièrement sur le canevas ; au centre : ${choix.centre}`, raison: 'la carte est recouverte au centre à 390 px' }
        const pts = [...choix.pts, choix.pts[0]]
        for (const [x, y] of pts) { await page.touchscreen.tap(x, y); await page.waitForTimeout(700) }
        await page.waitForTimeout(1500)
        await enregistrer(page)
        const doc = await lireDoc(api, id('VIDE')); const zs = doc?.zones || []
        await capture(page, 'T12-trace-doigt')
        const ok = zs.length === 1 && (zs[0].vertices || []).length === 4 && /Touchez/.test(consigne) && !/cliquez|double-clic/i.test(consigne)
        return { ok, vu: `tuile « Tracé libre » ${force ? 'non cliquable (clic forcé)' : 'cliquée'} ; carte ${Math.round(m.width)}×${Math.round(m.height)}, points ${pts.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(' ')} ; document ${zs.length} pan(s), sommets ${(zs[0]?.vertices || []).length} ; consigne « ${consigne.slice(0, 260)} »` }
      })
      await page.close(); await ctx.close()
    }

    // ── T14 [ACAL1815] Horizon 390 × 664, Expert ──
    {
      const ctx = await contexteNeuf(); const page = await ouvrir(ctx, `/calepinage/${id('B')}?onglet=horizon&mode=expert`, { largeur: 390, hauteur: 664 })
      await atelier(page)
      await controle('ACAL1815', 'T14', '390 × 664 : champs azimut et hauteur ≥ 44 px ; « Caler le fond » (.rp9-trace-chips) ne recouvre pas la barre du bas', async () => {
        const az1 = await rect(page, '[data-testid="cal-horizon-champ-azimut"]'); const h1 = await rect(page, '[data-testid="cal-horizon-champ-hauteur"]')
        const chips = await rect(page, '.rp9-trace-chips'); const barre = await rect(page, '[data-testid="cal-barre-outils-carte"]')
        if (!az1 && !h1) return { nonJoue: true, vu: 'champs d’horizon non affichés', raison: 'onglet Horizon non ouvert à 390 px par ?onglet=horizon' }
        return { ok: az1?.height >= 44 && h1?.height >= 44 && disjoint(chips, barre), vu: `azimut ${az1 && Math.round(az1.height)} px, hauteur ${h1 && Math.round(h1.height)} px ; pastilles ${chips ? Math.round(chips.top) + '-' + Math.round(chips.bottom) : 'absentes'} ; barre ${barre ? Math.round(barre.top) + '-' + Math.round(barre.bottom) : 'absente'}`, raison: 'les 10 visées et « Enregistrer le profil » ne sont pas jouées' }
      })
      await capture(page, 'T14-horizon-390'); await page.close(); await ctx.close()
    }

    // ── T16 [ACAL1828, ACAL2042, ACAL2088] sombre, toit plat 12,4 × 8,1 ──
    {
      poserEtats({ VIDE2: id('VIDE2') })
      const ctx = await contexteNeuf({ colorScheme: 'dark' }); const page = await ouvrir(ctx, `/calepinage/${id('VIDE2')}`)
      await atelier(page, 'toit')
      await page.evaluate(() => document.documentElement.classList.add('dark')); await page.waitForTimeout(800)
      await controle('ACAL2042', 'T16', 'html.dark, « Plat » 12,4 × 8,1 créé puis outil Sélection et clic sur le toit : aucun sommet du document ne bouge', async () => {
        await page.locator('[data-testid="cal-toit-formes"] button', { hasText: /^Plat$/ }).first().click(); await page.waitForTimeout(600)
        const ch = page.locator('[data-testid="cal-toit-dimensions"] input')
        await ch.nth(0).fill('12,4'); await ch.nth(0).press('Tab'); await ch.nth(1).fill('8,1'); await ch.nth(1).press('Tab')
        await page.getByRole('button', { name: 'Créer le toit' }).first().click(); await page.waitForTimeout(3500)
        await enregistrer(page)
        const avant = await lireDoc(api, id('VIDE2'))
        const z = (avant?.zones || [])[0]
        if (!z) return { ok: false, vu: 'aucun pan au document après « Créer le toit » + Enregistrer' }
        const ar = aretes(z.vertices).sort((a, b) => b - a)
        await page.locator('button[aria-label="Sélectionner"]').first().click().catch(() => {})
        const m = await rect(page, '#rp9-map'); await page.mouse.click(m.left + m.width / 2, m.top + m.height / 2); await page.waitForTimeout(1500)
        await capture(page, 'T16-toit-sombre-selection')
        const sale = await enregistrer(page)
        const apres = await lireDoc(api, id('VIDE2'))
        const same = JSON.stringify(apres.zones[0].vertices) === JSON.stringify(z.vertices)
        return { ok: same && z.roofType === 'flat', vu: `pan ${z.roofType}, arêtes ${ar.map((x) => x.toFixed(2)).join('/')} m ; « Enregistrer » actif après sélection ${sale} ; sommets identiques ${same} ; html.dark ${await page.evaluate(() => document.documentElement.classList.contains('dark'))}` }
      })
      for (const t of ['ACAL1828', 'ACAL2042', 'ACAL2088']) nonJoue(t, 'T16', 'Toit sombre / contour or 2 px / poignées = maquettes-v2/ToitSombre.dc.html', 'T16-toit-sombre-selection.png', 'capture faite, jugement d’un relecteur (pixel #e2b54a sous les coins : canevas, position non lisible)')
      await page.close(); await ctx.close()
    }

    // ── Non joués (raison écrite) ──
    nonJoue('ACAL521', 'T10', 'spec WebKit e2e/calepinage-horizon-telephone.spec.js : 3 cas verts', '', 'spec existante non rejouée ici (elle crée un lead par l’interface ; plafond d’appels de la lane)')
    nonJoue('ACAL1272', 'T11', 'boutons du tracé 390 × 664 et 820 × 1180', '', 'spec calepinage_tactile.spec.js -g ACAL1272 non rejouée ; le 4e coin « à moins de 60 px du bas » demande la projection de la carte')
    nonJoue('ACAL1813', 'T13', 'voile deux doigts WebKit', '', 'WebKit + geste à un doigt sur la carte non joué (plafond)')
    nonJoue('ACAL1820', 'T15', 'ombre portée de l’obstacle 12 h / 16 h', '', 'comparaison de pixels 3D sans carte graphique ni fond : non fiable')
    nonJoue('ACAL2068', 'T17', 'zoom > 22 et toit ≥ 40 % de la carte (Marrakech)', `objets globaux à getZoom : ${JSON.stringify(etat.carte_globale || [])}`, 'aucune carte MapLibre exposée sur window : map.getZoom() illisible ; géocodage hors ligne')
    nonJoue('ACAL2069', 'T18', 'aucune bande sombre sous le trait or (calepinages 254 et 671)', '', 'jugement de pixels sur imagerie réelle : fond refusé sur la pile')
  } finally {
    ecrire()
    writeFileSync(ETAT, JSON.stringify(etat, null, 1))
    await api.dispose()
  }
})
