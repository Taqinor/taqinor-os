// Lot B — pose des panneaux dans l'Expert (« Déplacer les panneaux », Structure et pose, Comparer les poses). Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1522, 1520, 1521, 1523, 1524, 1525, 1526, 1530, 1533, 1527, 1528, 1552 (ACAL1529 : glissé à la souris, non automatisé).
// Dossiers par défaut (copie de revue) : 1968 (CALEPINAGE_POSE_5 : 5 panneaux de 710 Wc, 28 × 12 m),
//   1970 (CALEPINAGE_PLAT : toit plat 20 × 12 m), 2003 (CALEPINAGE_3_PANS : trois pans).
// Dossiers SANS défaut (le plan ne donne pas de numéro ; la carte dit la forme) :
//   CALEPINAGE_PAN_EXISTANT (pan « existant » coché), CALEPINAGE_TOIT_PLAT_10X7 (lead 1 200 MAD/mois, toit plat 10 × 7),
//   CALEPINAGE_B_SEUIL98 (« calepinage B » : cheminée 1,1 m, accès solaire minimal 98 % enregistré),
//   CALEPINAGE_CHEMINEE (pan avec cheminée, lignes Portrait / Paysage).
// Tout se joue dans l'état local de la page : RIEN n'est enregistré, sauf si ENREGISTRER_POSE=oui (ACAL1552 puis ACAL1523, en dernier :
// le dossier 1970 reçoit 42 panneaux et le 1968 ses châssis 2 × 10 ; un second passage de ce script ne retrouverait plus les 5 panneaux de 1968).
import { rejeu, dossier } from './_commun.mjs'
import { optionnel, urlAtelier, dossierAbsent, nu, compter, nombre, contraste } from './lotB-outils.mjs'

const POSE_5 = dossier('CALEPINAGE_POSE_5', 1968)
const PLAT = dossier('CALEPINAGE_PLAT', 1970)
const TROIS_PANS = dossier('CALEPINAGE_3_PANS', 2003)
const PAN_EXISTANT = optionnel('CALEPINAGE_PAN_EXISTANT')
const PLAT_10X7 = optionnel('CALEPINAGE_TOIT_PLAT_10X7')
const SEUIL98 = optionnel('CALEPINAGE_B_SEUIL98')
const CHEMINEE = optionnel('CALEPINAGE_CHEMINEE')
const ENREGISTRER = optionnel('ENREGISTRER_POSE') === 'oui'

const TOGGLE = '#rp9-layout-toggle'

await rejeu('lotB-expert-pose-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir, changerTaille }) => {
  /** Ouvre l'Expert d'un calepinage et attend le bouton « Déplacer les panneaux » (faux s'il ne vient pas). */
  async function ouvrirExpert(id) {
    await ouvrir(urlAtelier(id, null, { expert: true }))
    return page.locator(TOGGLE).first().waitFor({ state: 'attached', timeout: 20_000 }).then(() => true).catch(() => false)
  }
  /** Active « Déplacer les panneaux » s'il ne l'est pas ; rend le texte du bouton. */
  async function activer() {
    const bouton = page.locator(TOGGLE).first()
    if ((await bouton.getAttribute('aria-pressed')) !== 'true') await cliquer(bouton)
    await page.locator('#rp9-layout-panel').first().waitFor({ state: 'visible', timeout: 6_000 }).catch(() => {})
    return nu(await bouton.innerText())
  }
  const brut = async (repere) => nu(await page.locator(repere).first().textContent({ timeout: 4_000 }).catch(() => ''))
  const sansExpert = (nom) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `bouton « Déplacer les panneaux » introuvable sur le dossier ${nom} (Expert non chargé ?)` })

  // ═══ 1968 : lectures du groupe et de la puissance ═══
  const ok1968 = await ouvrirExpert(POSE_5)
  await preuve('ACAL1522', 'Groupe « Structure et pose » (châssis, coupures, portée) visible SANS activer « Déplacer les panneaux »', async () => {
    if (!ok1968) return sansExpert(POSE_5)
    const presse = await page.locator(TOGGLE).first().getAttribute('aria-pressed')
    const groupe = page.locator('#rp9-structure-pose').first()
    if (!(await groupe.isVisible({ timeout: 6_000 }).catch(() => false))) return { verdict: 'FAIL', texte_lu: `« Déplacer les panneaux » pressé = ${presse} · groupe #rp9-structure-pose non visible` }
    const dedans = {}
    for (const id of ['rp9-coupures', 'rp9-portee', 'rp9-chassis']) dedans[id] = await groupe.locator(`#${id}`).count()
    const lu = `« Déplacer les panneaux » pressé = ${presse} · groupe : « ${nu(await groupe.innerText()).slice(0, 220)} » · rubriques dedans ${JSON.stringify(dedans)}`
    return { verdict: presse !== 'true' && Object.values(dedans).every((n) => n === 1) ? 'PASS' : 'FAIL', texte_lu: lu, note: 'comparaison à la rubrique structure de K2 Base : à juger sur la capture' }
  })

  await preuve('ACAL1520', 'Bandeau de « Déplacer les panneaux » et pastille lisent « 3,55 kWc » pour 5 panneaux', async () => {
    if (!ok1968) return sansExpert(POSE_5)
    await activer()
    const bandeau = nu(await lire('#rp9-layout-kwc') ?? '')
    const posés = nu(await lire('#rp9-layout-count') ?? '')
    const pastille = nu(await lire('[data-testid="cal-sur-carte-resume"]') ?? await lire('[data-testid="cal-resume-kwc"]') ?? '')
    const partout = await compter(page, /3,55 kWc/)
    const lu = `bandeau « ${bandeau} » · posés « ${posés} » · pastille « ${pastille || 'introuvable'} » · « 3,55 kWc » ×${partout} dans la page`
    if (!bandeau) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'bandeau introuvable' }
    const bon = /3,55/.test(bandeau) && /\b5\b/.test(posés) && (pastille ? /3,55/.test(pastille) : false)
    return { verdict: bon ? 'PASS' : (/3,55/.test(bandeau) && !pastille ? 'NON_PROUVE' : 'FAIL'), texte_lu: lu, note: pastille ? undefined : 'repère incertain : pastille (cal-sur-carte-resume / cal-resume-kwc) introuvable ici, à juger sur la capture' }
  })

  await preuve('ACAL1523', 'Châssis 2 / 10 / 0,03 : la note dit « N châssis de 2 × 10 posés » (non enregistré)', async () => {
    if (!ok1968) return sansExpert(POSE_5)
    await activer()
    const champs = [['#rp9-chassis-rangs', '2'], ['#rp9-chassis-modules', '10'], ['#rp9-chassis-jeu', '0.03']]
    for (const [repere, valeur] of champs) {
      const champ = page.locator(repere).first()
      if (!(await champ.isVisible({ timeout: 4_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: `champ ${repere} introuvable (rubrique « Châssis » repliée ?)` }
      await champ.fill(valeur)
      await champ.dispatchEvent('change')
    }
    const note = await brut('#rp9-chassis-note')
    const lu = `note « ${note} »`
    if (!note) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'note du châssis vide' }
    return { verdict: /\d+ châssis de 2 × 10 posés/.test(note) ? 'PASS' : 'FAIL', texte_lu: lu, note: 'le layout enregistré relu (rangs jointifs à 0,03 m) : non rejoué sans ENREGISTRER_POSE=oui ; D-ACAL-265 : le compte suit le besoin' }
  })

  // ═══ 1970 : alignement des rangées ═══
  const ok1970 = await ouvrirExpert(PLAT)
  const etiquette = () => page.locator('#rp9-alignement-select').first().evaluate((s) => s.selectedOptions[0]?.textContent?.trim() ?? null)
  await preuve('ACAL1521', 'Alignement « Droite » puis Ctrl+Z : la liste revient ; à la réouverture d\'une pose centrée : « Centre »', async () => {
    if (!ok1970) return sansExpert(PLAT)
    await activer()
    const liste = page.locator('#rp9-alignement-select').first()
    if (!(await liste.isVisible({ timeout: 6_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'liste « Alignement des rangées » introuvable (pose non pavée ?)' }
    const avant = await etiquette()
    await liste.selectOption({ label: 'Droite' })
    const droite = await etiquette()
    const noteDroite = await brut('#rp9-alignement-note')
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur())
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(600)
    const apres = await etiquette()
    const noteApres = await brut('#rp9-alignement-note')
    await ouvrir(urlAtelier(PLAT, null, { expert: true }))
    await page.locator(TOGGLE).first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {})
    await activer()
    const rouvert = await etiquette().catch(() => null)
    const lu = `avant « ${avant} » · après « Droite » « ${droite} » (note « ${noteDroite} ») · après Ctrl+Z « ${apres} » (note « ${noteApres} ») · réouverture « ${rouvert} »`
    const bon = droite === 'Droite' && apres === avant && rouvert === 'Centre'
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'les rangées d\'avant restaurées sur le plan : à juger sur la capture ; « Centre » à la réouverture suppose une pose enregistrée centrée' }
  })

  // ═══ Dossiers donnés par variable d'environnement ═══
  await preuve('ACAL1524', '« Déplacer les panneaux » grisé (contraste ≥ 3:1), motif écrit sous lui', async () => {
    if (!PAN_EXISTANT) return dossierAbsent('CALEPINAGE_PAN_EXISTANT', 'calepinage dont un pan est « Pan existant » coché')
    if (!(await ouvrirExpert(PAN_EXISTANT))) return sansExpert(PAN_EXISTANT)
    const bouton = page.locator(TOGGLE).first()
    const grise = await bouton.isDisabled()
    const motif = await brut('#rp9-layout-indispo')
    const phrase = motif || nu((await page.locator('#rp9-layout-panel, #rp9-layout-window, body').first().textContent().catch(() => '')) || '').match(/[^.]*pan existant[^.]*\./i)?.[0] || ''
    const rapport = await contraste(page, TOGGLE)
    const lu = `bouton « ${nu(await bouton.innerText())} » · grisé ${grise} · contraste ${rapport}:1 · motif « ${nu(phrase).slice(0, 220) || 'introuvable'} »`
    if (!grise) return { verdict: 'FAIL', texte_lu: lu }
    return { verdict: rapport >= 3 && phrase ? 'PASS' : (phrase ? 'FAIL' : 'NON_PROUVE'), texte_lu: lu, note: 'motif nommant le pan : repère incertain (phrase cherchée dans #rp9-layout-indispo puis dans le texte « pan existant »)' }
  })

  await preuve('ACAL1525', '« Comparer les poses » dans 320 px : kWh/an et % du besoin sans défilement horizontal ; « — » sans cible', async () => {
    if (!PLAT_10X7) return dossierAbsent('CALEPINAGE_TOIT_PLAT_10X7', 'toit plat 10 × 7 m rattaché à un lead à 1 200 MAD/mois')
    await changerTaille({ width: 320, height: 640 })
    try {
      if (!(await ouvrirExpert(PLAT_10X7))) return sansExpert(PLAT_10X7)
      const enveloppe = page.locator('#rp9-compare-wrap').first()
      if (!(await enveloppe.isVisible({ timeout: 5_000 }).catch(() => false))) {
        const ouvrirComparer = page.getByText('Comparer les poses', { exact: false }).first()
        if (await ouvrirComparer.isVisible({ timeout: 3_000 }).catch(() => false)) await cliquer(ouvrirComparer)
      }
      if (!(await enveloppe.isVisible({ timeout: 8_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'tableau « Comparer les poses » introuvable (balayage non lancé ?)' }
      const mesure = await enveloppe.evaluate((el) => ({ defile: el.scrollWidth > el.clientWidth + 1, scroll: el.scrollWidth, client: el.clientWidth, page: document.documentElement.scrollWidth, fenetre: window.innerWidth }))
      const texte = nu(await enveloppe.innerText())
      const tirets = (texte.match(/—/g) || []).length
      const lu = `fenêtre ${mesure.fenetre} px · tableau ${mesure.client}/${mesure.scroll} px · page ${mesure.page} px · en-têtes « kWh/an » ${/kWh\/an/.test(texte)} · « % du besoin » ${/% du besoin/.test(texte)} · « — » ×${tirets} · texte « ${texte.slice(0, 200)} »`
      const entetes = /kWh\/an/.test(texte) && /% du besoin/.test(texte)
      if (!entetes) return { verdict: 'FAIL', texte_lu: lu }
      return { verdict: mesure.defile || mesure.page > mesure.fenetre + 1 ? 'FAIL' : 'PASS', texte_lu: lu, note: 'les puces d\'objectif séparées et la valeur « — » sans cible : à juger sur la capture (la cible dépend du lead)' }
    } finally {
      await changerTaille('bureau')
    }
  })

  const SEUIL = /3 posés \/ 6 cible — 4 emplacements écartés par le seuil d'accès solaire/
  const okB = SEUIL98 ? await ouvrirExpert(SEUIL98) : false
  await preuve('ACAL1526', 'Seuil 98 % : la note sous « Panneaux nécessaires » dit « 3 posés / 6 cible — 4 emplacements écartés… »', async () => {
    if (!SEUIL98) return dossierAbsent('CALEPINAGE_B_SEUIL98', 'calepinage B : cheminée 1,1 m, accès solaire minimal 98 % enregistré')
    if (!okB) return sansExpert(SEUIL98)
    const texte = nu(await page.evaluate(() => document.body.textContent || ''))
    const posee = texte.match(/\d+ posés? \/ \d+ cible[^.]{0,90}/)?.[0] ?? null
    const reste = await compter(page, /il reste de la place sur le toit/)
    const lu = `note « ${posee ?? 'introuvable'} » · « il reste de la place sur le toit » ×${reste}`
    if (!posee) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'note de pose réelle introuvable' }
    return { verdict: SEUIL.test(nu(posee)) && reste === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1530', 'Seuil 98 % : « Personnaliser la disposition » reste présent, ou une phrase dit pourquoi', async () => {
    if (!SEUIL98) return dossierAbsent('CALEPINAGE_B_SEUIL98', 'calepinage B : cheminée 1,1 m, accès solaire minimal 98 % enregistré')
    if (!okB) return sansExpert(SEUIL98)
    const bouton = page.locator(TOGGLE).first()
    const grise = await bouton.isDisabled()
    const indispo = await brut('#rp9-layout-indispo')
    const lu = `bouton « ${nu(await bouton.innerText())} » (grisé ${grise}) · phrase « ${indispo || 'aucune'} »`
    if (grise) return { verdict: indispo && /seuil/.test(indispo) ? 'PASS' : 'FAIL', texte_lu: lu }
    return { verdict: 'PASS', texte_lu: lu }
  })

  await preuve('ACAL1533', 'Clic sur « Portrait : N panneaux » : le nombre annoncé est le nombre posé, la ligne est marquée', async () => {
    if (!CHEMINEE) return dossierAbsent('CALEPINAGE_CHEMINEE', 'pan avec une cheminée relevée sur place, toit plat ombré (lignes Portrait / Paysage visibles)')
    if (!(await ouvrirExpert(CHEMINEE))) return sansExpert(CHEMINEE)
    const ligne = page.locator('[data-orient-ombre="portrait"]').first()
    if (!(await ligne.isVisible({ timeout: 8_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne « Portrait : N panneaux » absente (pas de toit plat ombré ?)' }
    const avant = nu(await ligne.innerText())
    const annonce = Number(avant.match(/:\s*(\d+) panneaux/)?.[1])
    await ligne.click()
    await page.waitForTimeout(800)
    const apres = nu(await page.locator('[data-orient-ombre="portrait"]').first().innerText())
    const marquee = await page.locator('[data-orient-ombre="portrait"]').first().getAttribute('aria-pressed')
    const posés = nombre(await brut('#rp9-layout-count'))
    const lu = `ligne avant « ${avant} » · après clic « ${apres} » (marquée ${marquee}) · panneaux posés lus « ${posés} »`
    if (!Number.isFinite(annonce)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'nombre annoncé illisible' }
    const apresN = Number(apres.match(/:\s*(\d+) panneaux/)?.[1])
    const bon = marquee === 'true' && apresN === annonce && (posés === null || posés === annonce)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: posés === null ? 'compteur posé illisible : nombre posé à lire sur la capture' : 'la marge de rive inchangée : à juger sur la capture' }
  })

  // ═══ Trois pans : report de réglages, puis Ctrl+Z ; copier-coller ═══
  const ok3 = await ouvrirExpert(TROIS_PANS)
  await preuve('ACAL1527', '« Appliquer ces réglages à… » sur Zone 1 → 2 pans : boîte nommant Zone 2 / Zone 3 ; Ctrl+Z rend l\'état d\'avant', async () => {
    if (!ok3) return sansExpert(TROIS_PANS)
    const report = page.locator('[data-area-report]').first()
    if (!(await report.isVisible({ timeout: 8_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Appliquer ces réglages à… » introuvable (repère : [data-area-report])' }
    const avant = { canadien: await compter(page, /Canadien/), jinko: await compter(page, /Jinko/) }
    await report.click()
    const boite = page.locator('#rp9-pan-report').first()
    await boite.waitFor({ state: 'visible', timeout: 6_000 })
    const cases = boite.locator('[data-report-liste] input[type="checkbox"]')
    const n = await cases.count()
    for (let i = 0; i < n; i += 1) await cases.nth(i).check()
    await boite.locator('[data-report="ok"]').click()
    const confirmation = nu(await boite.innerText())
    await boite.locator('[data-report="ok"]').click()
    await page.waitForTimeout(1_000)
    const milieu = { canadien: await compter(page, /Canadien/), jinko: await compter(page, /Jinko/) }
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur())
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(1_000)
    const fin = { canadien: await compter(page, /Canadien/), jinko: await compter(page, /Jinko/) }
    const nomme = /Zone 2/.test(confirmation) && /Zone 3/.test(confirmation) && !/area-copie/.test(confirmation)
    const lu = `boîte « ${confirmation.slice(0, 260)} » · Canadien/Jinko avant ${JSON.stringify(avant)} · après report ${JSON.stringify(milieu)} · après Ctrl+Z ${JSON.stringify(fin)}`
    const revenu = fin.canadien === avant.canadien && fin.jinko === avant.jinko && (milieu.canadien !== avant.canadien || milieu.jinko !== avant.jinko)
    return { verdict: nomme && revenu ? 'PASS' : (nomme || revenu ? 'NON_PROUVE' : 'FAIL'), texte_lu: lu, note: 'comptes lus sur le texte de la page (noms de modules) : repère incertain ; les modules des zones 2 et 3 à juger sur la capture' }
  })

  await ouvrirExpert(TROIS_PANS)
  await preuve('ACAL1528', 'Ctrl+clic sur 2 panneaux, Ctrl+C, Ctrl+V : une seule note « Collé — 2 panneaux », 6 → 8 panneaux', async () => {
    if (!ok3) return sansExpert(TROIS_PANS)
    await activer()
    const libre = page.locator('#rp9-layout-mode-free').first()
    if (await libre.isVisible({ timeout: 2_000 }).catch(() => false)) await libre.click()
    const occupees = page.locator('#rp9-layout-grid [data-cell][data-occupied="true"]')
    if ((await occupees.count()) < 2) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'moins de 2 panneaux posés dans la grille du pan actif' }
    const avant = nombre(await brut('#rp9-layout-count'))
    await occupees.nth(0).click({ modifiers: ['Control'] })
    await occupees.nth(1).click({ modifiers: ['Control'] })
    const selection = nu(await brut('#rp9-layout-selcount'))
    await page.keyboard.press('Control+c')
    await page.mouse.move(700, 450)
    await page.keyboard.press('Control+v')
    await page.waitForTimeout(800)
    const note = await brut('#rp9-layout-note')
    const apres = nombre(await brut('#rp9-layout-count'))
    const lu = `sélection « ${selection} » · panneaux ${avant} → ${apres} · note « ${note} »`
    const colle = /Collé — 2 panneaux/.test(note)
    const refuse = /Collage refusé/.test(note)
    if (colle && !refuse && apres === (avant ?? NaN) + 2) return { verdict: 'PASS', texte_lu: lu, note: 'collage dans un AUTRE pan : à rejouer à la main (la tâche le dit)' }
    return { verdict: refuse && apres !== avant ? 'FAIL' : 'NON_PROUVE', texte_lu: lu, note: 'repère incertain : position de la souris au collage (zone libre) et sélection par Ctrl+clic ; geste à refaire à la main si besoin' }
  })

  // ═══ 1970 : « Remplir » (état local) ═══
  const ok1970b = await ouvrirExpert(PLAT)
  await preuve('ACAL1552', '« Remplir » sur 1970 : compteur 42 (état local, non enregistré)', async () => {
    if (!ok1970b) return sansExpert(PLAT)
    await activer()
    const remplir = page.locator('#rp9-layout-fill').first()
    if (!(await remplir.isVisible({ timeout: 5_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Remplir automatiquement » introuvable (#rp9-layout-fill)' }
    const libelle = nu(await remplir.innerText())
    await remplir.click()
    await page.waitForTimeout(800)
    const compte = nombre(await brut('#rp9-layout-count'))
    const lu = `bouton « ${libelle} » · compteur « ${compte} » · note « ${await brut('#rp9-layout-note')} »`
    return { verdict: compte === 42 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ═══ Geste qui ENREGISTRE — en dernier, seulement avec ENREGISTRER_POSE=oui ═══
  await preuve('ACAL1552', 'Enregistrer 42 panneaux, recharger : 42 dessinés, ou « Disposition recalculée à l\'ouverture : N panneaux (42 enregistrés) »', async () => {
    if (!ENREGISTRER) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'geste qui enregistre non lancé : ENREGISTRER_POSE=oui pour le jouer (écrit 42 panneaux dans le dossier 1970)' }
    await cliquer('[data-testid="cal-enregistrer-calepinage"]')
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    const etat = await lire('[data-testid="cal-etat-enregistrement"]')
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator(TOGGLE).first().waitFor({ state: 'attached', timeout: 15_000 })
    await activer()
    const compte = nombre(await brut('#rp9-layout-count'))
    const phrase = nu((await page.evaluate(() => document.body.textContent || '')).match(/Disposition recalculée à l.ouverture[^.]*\.?/)?.[0] ?? '')
    const lu = `état d'enregistrement « ${etat ?? '—'} » · après rechargement compteur « ${compte} » · phrase « ${phrase || 'aucune'} »`
    return { verdict: compte === 42 || /\(42 enregistrés\)/.test(phrase) ? 'PASS' : 'FAIL', texte_lu: lu, note: 'décision D-ACAL-75 : rejouer ou re-poser, les deux issues sont admises ; le second « Enregistrer » sans rien changer n\'est pas joué' }
  })

  await preuve('ACAL1523', 'Châssis 2 × 10 enregistré sur 1968, rechargé : la note dit « N châssis de 2 × 10 posés »', async () => {
    if (!ENREGISTRER) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'geste qui enregistre non lancé : ENREGISTRER_POSE=oui pour le jouer (réécrit la pose du dossier 1968)' }
    if (!(await ouvrirExpert(POSE_5))) return sansExpert(POSE_5)
    await activer()
    for (const [repere, valeur] of [['#rp9-chassis-rangs', '2'], ['#rp9-chassis-modules', '10'], ['#rp9-chassis-jeu', '0.03']]) {
      const champ = page.locator(repere).first()
      await champ.fill(valeur)
      await champ.dispatchEvent('change')
    }
    await cliquer('[data-testid="cal-enregistrer-calepinage"]')
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator(TOGGLE).first().waitFor({ state: 'attached', timeout: 15_000 })
    await activer()
    const note = await brut('#rp9-chassis-note')
    const compte = nombre(await brut('#rp9-layout-count'))
    const lu = `après rechargement : note « ${note} » · panneaux « ${compte} »`
    return { verdict: /\d+ châssis de 2 × 10 posés/.test(note) && compte % 20 !== 0 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'D-ACAL-265 : le compte suit le besoin, pas un multiple de 20 ; paires de rangs à 0,03 m : à juger sur la capture' }
  })
})
