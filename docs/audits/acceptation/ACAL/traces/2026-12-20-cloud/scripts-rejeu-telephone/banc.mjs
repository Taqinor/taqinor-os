// Banc « complet » (module + onduleur désignés, série météo synthétique, simulation) — copie de calepinage-maquettes.banc.js.
// usage : node banc.mjs <nPanneaux> <libelle> [variante releve|defaut|plat]
import { pw, login, j, BASE, CAL, OUT, documentDuBanc, nouveauCalepinage, sleep } from './lib.mjs'
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
const [n = '4', lib = 'banc', variante = 'releve'] = process.argv.slice(2)
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
function serie() { const l = ['horodatage;gi_w_m2;t2m_c;ws10m']; const d0 = Date.UTC(2020, 0, 1); for (let h = 0; h < 366 * 24; h++) { const jour = Math.floor(h / 24); const sa = 0.65 + 0.35 * Math.sin(((jour - 80) / 366) * 2 * Math.PI); const so = Math.max(0, Math.sin((((h % 24) - 6) / 12) * Math.PI)); l.push(`${new Date(d0 + h * 3600000).toISOString().replace('.000Z', 'Z')};${Math.round(950 * sa * so)};${(16 + 6 * sa + 5 * so).toFixed(1)};3.2`) } return Buffer.from(l.join('\n')) }
const out = { n: Number(n), lib, variante }
const { calId, leadId } = await nouveauCalepinage(api, { titre: lib })
out.calId = calId; out.leadId = leadId
const ee = await j(await api.get(`${BASE}${CAL}/calepinages/${calId}/entree-electrique/`), 'entree')
const module = (ee.candidats?.modules || []).find((c) => c.fiche_complete) || null
const ond = (ee.candidats?.onduleurs || []).find((c) => c.fiche_complete) || null
out.module = module?.libelle ?? null; out.onduleur = ond?.libelle ?? null
await j(await (async () => { const lu = await j(await api.get(`${BASE}${CAL}/calepinages/${calId}/layout/`), 'l'); return api.post(`${BASE}${CAL}/calepinages/${calId}/layout/`, { headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: documentDuBanc({ variante, nPanneaux: Number(n), module }) } }) })(), 'layout')
if (module && ond) {
  const r = await api.post(`${BASE}${CAL}/calepinages/${calId}/entree-electrique/`, { data: { module_produit: module.id, onduleur_produit: ond.id, optimiseur_produit: null, dc_m: 14, ac_m: 10, temperature_min_c: 0, temperature_max_c: 70, phases: 1, inclure_prise_terre: true } })
  out.designation = r.status()
}
// réglages météo de la société, posés le temps de la simulation puis remis
const reg = await j(await api.get(`${BASE}${CAL}/parametres/`), 'parametres')
const anciens = { mode_meteo: reg.simulation?.mode_meteo ?? null, fenetre_annees: reg.simulation?.fenetre_annees ?? null }
out.reglagesAvant = anciens
const ref = 'relecteur B lot 62 — série synthétique 2020 (pas une mesure)'
const dejaBon = anciens.mode_meteo?.valeur === 'pluriannuel' && JSON.stringify(anciens.fenetre_annees?.valeur) === '[2020,2020]'
out.reglagesDejaBons = dejaBon
const pose = dejaBon ? { status: () => 'non touché' } : await api.put(`${BASE}${CAL}/parametres/`, { data: { simulation: { mode_meteo: { valeur: 'pluriannuel', source: 'societe', reference: ref }, fenetre_annees: { valeur: '2020-2020', source: 'societe', reference: ref } } } })
out.reglagesPose = pose.status()
try {
  const m = await api.post(`${BASE}${CAL}/calepinages/${calId}/meteo-fichier/`, { multipart: { fichier: { name: 'b62.csv', mimeType: 'text/csv', buffer: serie() }, fournisseur: 'relecteur B (série synthétique, pas une mesure)' } })
  out.meteo = m.status()
  const lan = await api.post(`${BASE}${CAL}/calepinages/${calId}/simuler/`, { data: { forcer: true } })
  out.lancement = lan.status()
  if (lan.ok()) {
    const { job_id: job } = await lan.json(); const t0 = Date.now(); let d = null
    while (Date.now() - t0 < 240_000) { d = await (await api.get(`${BASE}${CAL}/moteur/resultat/${job}/`)).json(); if (['done', 'failed', 'error', 'erreur'].includes(d.statut)) break; await sleep(3000) }
    out.simulation = { statut: d?.statut, ms: Date.now() - t0, erreur: String(d?.message_erreur || '').slice(0, 200) }
  } else out.lancementTexte = (await lan.text()).slice(0, 300)
} finally {
  const remis = dejaBon ? { status: () => 'non touché' } : await api.put(`${BASE}${CAL}/parametres/`, { data: { simulation: anciens } })
  out.reglagesRemis = remis.status()
}
const res = await api.get(`${BASE}${CAL}/calepinages/${calId}/resultat/`)
if (res.ok()) { const d = await res.json(); out.p50 = d?.production?.total?.p50_kwh ?? null; out.perimee = d?.simulation_perimee }
const f = `${OUT}/run/bancs.json`; const tous = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []; tous.push(out); writeFileSync(f, JSON.stringify(tous, null, 2))
console.log(JSON.stringify(out)); await api.dispose()
