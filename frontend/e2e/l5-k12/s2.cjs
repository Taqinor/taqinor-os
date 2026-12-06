// K12 — S2 : journée hors ligne. Deux visites (79, 80) menées et TERMINÉES en mode avion, navigation Ma journée ↔ visite
// sans réseau, appli fermée en fin de journée encore hors ligne, rouverte au retour du réseau.
const fs = require('fs')
const c = require('./commun.cjs')
const IDS = (process.argv[2] || '79,80').split(',').map(Number)
const NOMS = { 79: 'K12C hors ligne 2', 80: 'K12C hors ligne 3', 88: 'K12C journée chromium 1', 89: 'K12C journée chromium 2' }
const DIR = `C:/Users/kasri/AppData/Local/Temp/claude/s/303959322912/scratchpad/k12/prof-s2-${process.env.MOTEUR || 'webkit'}-${IDS.join('-')}`
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const statuts = async (p) => (await p.locator('[role=status]').allInnerTexts()).map((t) => (t || '').replace(/\s+/g, ' ').trim()).filter(Boolean)
async function etape(nom, fn) { try { await fn(); log('OK', nom) } catch (e) { log('ÉCHEC', nom, String(e.message).split('\n')[0]) } }
const MESURES = {
  toiture: { longueur_m: 12.5, largeur_m: 8, pente_deg: 15, toit_plat: false, orientation: 'sud', type_couverture: 'tuile', etat_couverture: 'bon' },
  tableau: { calibre_disjoncteur_a: 63, type_alimentation: 'mono', emplacements_libres: 4 },
  local_onduleur: { largeur_mur_cm: 200, hauteur_mur_cm: 250, profondeur_degagement_cm: 80, distance_tableau_m: 5, local_abrite: true, local_ventile: true },
}
const PNG = fs.readFileSync('C:/Users/kasri/AppData/Local/Temp/claude/s/303959322912/scratchpad/k12/photo.png')

;(async () => {
  const r = await c.api()
  for (const id of IDS) { // décor posé en ligne : toutes les photos et mesures requises (la photo hors ligne est mesurée en S1)
    for (const [categorie, valeurs] of Object.entries(MESURES)) await r.patch(`/api/django/visites/visites/${id}/mesures/`, { data: { categorie, valeurs } })
    const v = await c.serveur(r, id)
    for (const b of v.checklist) for (const s of b.slots.filter((x) => x.requis)) for (let i = (s.photos || []).length; i < (s.min_photos || 1); i++) {
      await r.post(`/api/django/visites/visites/${id}/photos/`, { multipart: { slot_code: s.code, fichier: { name: `${s.code}-${i}.png`, mimeType: 'image/png', buffer: PNG } } })
    }
    const w = await c.serveur(r, id)
    log('décor', id, 'complet', w.completude && w.completude.complet, JSON.stringify(c.resume(w)).slice(0, 120))
  }
  let { ctx, p } = await c.ouvrir(DIR)
  await c.connecter(p)
  if (process.env.PRECHARGER) for (const id of IDS) { await p.goto(`/visites/${id}`); await c.fermerAccueil(p); await p.getByTestId('visite-entete').waitFor({ timeout: 30000 }) }
  await p.goto('/visites'); await c.fermerAccueil(p); await p.waitForTimeout(3000)
  if (process.env.SW_ATTENTE) { await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 60000 }).catch(() => log('SW non actif')); log('SW actif', await p.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller))) }
  await ctx.setOffline(true)
  log('Ma journée hors ligne', JSON.stringify(await statuts(p)))
  for (const [k, id] of IDS.entries()) {
    await etape(`ouvrir ${id} depuis Ma journée (toucher « Ouvrir la visite », sans réseau)`, async () => {
      const carte = p.locator('li, article, section, div').filter({ hasText: NOMS[id] }).filter({ has: p.getByRole('link', { name: 'Ouvrir la visite' }).or(p.getByRole('button', { name: 'Ouvrir la visite' })) }).last()
      await carte.getByText('Ouvrir la visite').click()
      await p.getByTestId('visite-entete').waitFor({ timeout: 15000 })
    })
    const barre = p.getByTestId('visite-barre-terminer')
    await etape(`${id} En route`, async () => { await barre.getByRole('button', { name: 'En route', exact: true }).click(); await p.waitForTimeout(1200) })
    await etape(`${id} Arrivé`, async () => { await barre.getByRole('button', { name: /^Arrivé/ }).click(); await p.waitForTimeout(1200) })
    await etape(`${id} mesure modifiée`, async () => {
      const toit = p.getByTestId('visite-mesures-toiture')
      await toit.getByLabel(/^Longueur de la zone utile/).fill(String(13 + k))
      await toit.getByRole('button', { name: 'Enregistrer les mesures' }).click(); await p.waitForTimeout(1200)
    })
    await etape(`${id} retour terrain`, async () => {
      await p.locator('#visite-retour-terrain').fill(`K12 S2 journée hors ligne — visite ${id}`)
      await p.getByTestId('visite-entete').click(); await p.waitForTimeout(1200)
    })
    await etape(`${id} qualification enregistrée`, async () => {
      await p.getByRole('button', { name: 'Chaud — prêt à signer' }).click()
      await p.getByLabel(/conseil pour l’appel de closing/i).fill(`K12 S2 conseil ${id}`)
      await p.getByRole('button', { name: /enregistrer la qualification/i }).click(); await p.waitForTimeout(1500)
    })
    await etape(`${id} Terminer`, async () => {
      await barre.getByRole('button', { name: 'Vérifier et terminer' }).click()
      await p.getByRole('button', { name: /^Terminer (la visite|sans qualification)$/ }).click()
      await p.getByTestId('visite-terminee-en-file').waitFor({ timeout: 10000 })
    })
    log(`${id} états`, JSON.stringify(await statuts(p)))
    log(`${id} bandeaux « Hors ligne »`, await p.locator('[role=status]').filter({ hasText: /^Hors ligne/ }).count())
    await p.screenshot({ path: `${c.SHOTS}/finale-C-s2-${id}-terminee-hors-ligne.png`, fullPage: true })
    await etape('retour à Ma journée (bouton Retour)', async () => {
      await p.getByRole('link', { name: 'Retour' }).or(p.getByRole('button', { name: 'Retour' })).first().click()
      await p.getByRole('heading', { name: 'Ma journée' }).waitFor({ timeout: 15000 })
    })
    log('Ma journée après', id, JSON.stringify(await statuts(p)))
  }
  await p.screenshot({ path: `${c.SHOTS}/finale-C-s2-journee-fin-hors-ligne.png`, fullPage: true })
  for (const id of IDS) log('serveur pendant', id, JSON.stringify(c.resume(await c.serveur(r, id))).slice(0, 160))
  await ctx.close(); log('appli fermée en fin de journée (mode avion)')

  ;({ ctx, p } = await c.ouvrir(DIR))
  await p.goto('/visites'); await c.fermerAccueil(p); await p.waitForTimeout(4000)
  log('Ma journée rouverte en ligne', JSON.stringify(await statuts(p)))
  await p.screenshot({ path: `${c.SHOTS}/finale-C-s2-journee-rouverte.png`, fullPage: true })
  for (let i = 0; i < 6; i++) {
    const etats = []
    for (const id of IDS) { const v = c.resume(await c.serveur(r, id)); etats.push(`${id}:${v.statut}/${v.toiture && v.toiture.longueur_m}/${v.qualif ? v.qualif.temperature : '-'}/${(v.retour || '').slice(-8)}`) }
    log('serveur après', etats.join('  ')); await p.waitForTimeout(10000)
  }
  log('Ma journée finale', JSON.stringify(await statuts(p)))
  await ctx.close()
})().catch((e) => { console.error(e); process.exit(1) })
