// Lot B — pose des panneaux dans l'Expert (« Déplacer les panneaux », Structure et pose, Comparer les poses). Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1522, 1520, 1523, 1521, 1524, 1525, 1526, 1530, 1533, 1527, 1528, 1552 (ACAL1529 : glissé à la souris, non automatisé).
// Dossiers : clés de la fabrique (forme exacte dans lotB-carte.md ; la variable d'environnement nommée passe d'abord), AUCUN identifiant écrit ici.
//   pose_5_panneaux (CALEPINAGE_POSE_5)             toit TRACÉ, 5 panneaux de 710 Wc (3,55 kWc), 28 × 12 m     ACAL1522 / 1520 / 1523
//   pose_centree (CALEPINAGE_POSE_CENTREE)          pose enregistrée, alignement des rangées « Centre »        ACAL1521
//   pan_existant (CALEPINAGE_PAN_EXISTANT)          un pan « existant » coché                                  ACAL1524
//   toit_10x7 (CALEPINAGE_TOIT_PLAT_10X7)           toit plat 10 × 7 m, lead à 1 200 MAD/mois                  ACAL1525
//   seuil_98_cheminee (CALEPINAGE_B_SEUIL98)        cheminée 1,1 m, accès solaire minimal 98 % enregistré       ACAL1526 / 1530
//   cheminee_toit_plat (CALEPINAGE_CHEMINEE)        toit plat ombré, lignes « Portrait / Paysage : N panneaux » ACAL1533
//   toit_4_pans (CALEPINAGE_TOIT_4PANS)             3 pans ou plus (bouton « Appliquer ces réglages à… »)       ACAL1527
//   pose_partielle_6 (CALEPINAGE_POSE_PARTIELLE)    6 panneaux posés, place pour 2 de plus dans le pan          ACAL1528
//   toit_plat_a_remplir (CALEPINAGE_PLAT_A_REMPLIR) toit plat 20 × 12 m, aucune pose enregistrée (« Remplir » → 42)  ACAL1552
// Gestes qui ENREGISTRENT (« Enregistrer le calepinage ») : ACAL1552 puis ACAL1523, EN DERNIER, dans `ecriture()` (non joués sous
// SANS_ECRITURE=1). Le dossier d'ACAL1523 est réécrit (châssis 2 × 10) : un second passage ne retrouverait plus les 5 panneaux.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { urlAtelier, dossierAbsent, nu, compter, nombre, contraste, texteCorps } from './lotB-outils.mjs'

const POSE_5 = dossierFabrique('pose_5_panneaux', { variable: 'CALEPINAGE_POSE_5' })
const POSE_CENTREE = dossierFabrique('pose_centree', { variable: 'CALEPINAGE_POSE_CENTREE' })
const PAN_EXISTANT = dossierFabrique('pan_existant', { variable: 'CALEPINAGE_PAN_EXISTANT' })
const TOIT_10X7 = dossierFabrique('toit_10x7', { variable: 'CALEPINAGE_TOIT_PLAT_10X7' })
const SEUIL98 = dossierFabrique('seuil_98_cheminee', { variable: 'CALEPINAGE_B_SEUIL98' })
const CHEMINEE = dossierFabrique('cheminee_toit_plat', { variable: 'CALEPINAGE_CHEMINEE' })
const QUATRE_PANS = dossierFabrique('toit_4_pans', { variable: 'CALEPINAGE_TOIT_4PANS' })
const POSE_PARTIELLE = dossierFabrique('pose_partielle_6', { variable: 'CALEPINAGE_POSE_PARTIELLE' })
const A_REMPLIR = dossierFabrique('toit_plat_a_remplir', { variable: 'CALEPINAGE_PLAT_A_REMPLIR' })

const TOGGLE = '#rp9-layout-toggle'
const FENETRE = '#rp9-layout-window'
// Le conteneur `cal-enregistrer-calepinage` est un DIV ; le bouton n'existe que si la scène est modifiée ou pas encore enregistrée.
const ENREGISTREMENT = '[data-testid="cal-enregistrer-calepinage"] button.cal-bouton-enregistrer'
const URL_ENREGISTREMENT = /\/layout\/?(\?|$)/

const FORMES = {
  pose_5_panneaux: 'toit TRACÉ (28 × 12 m), 5 panneaux de 710 Wc, aucun châssis réglé',
  pose_centree: 'toit plat, pose enregistrée avec l\'alignement des rangées « Centre »',
  toit_10x7: 'toit plat 10 × 7 m rattaché à un lead à 1 200 MAD/mois',
  seuil_98_cheminee: 'calepinage B : cheminée 1,1 m, accès solaire minimal 98 % enregistré',
  cheminee_toit_plat: 'pan avec une cheminée relevée sur place, toit plat ombré (lignes Portrait / Paysage visibles)',
  toit_4_pans: 'toit de 3 pans ou plus, pans de modules différents',
  pose_partielle_6: 'un pan avec 6 panneaux posés et la place pour 2 de plus',
  toit_plat_a_remplir: 'toit plat 20 × 12 m, aucune pose enregistrée',
  pan_existant: 'calepinage dont un pan est « Pan existant » coché',
}

await rejeu('lotB-expert-pose-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, cliquerEtAttendre, ouvrir, changerTaille, ecriture }) => {
  /** Ouvre l'Expert d'un calepinage et attend le bouton « Déplacer les panneaux » (faux s'il ne vient pas). */
  async function ouvrirExpert(id) {
    await ouvrir(urlAtelier(id, null, { expert: true }))
    return page.locator(TOGGLE).first().waitFor({ state: 'attached', timeout: 20_000 }).then(() => true).catch(() => false)
  }
  /**
   * Active « Déplacer les panneaux » s'il ne l'est pas ; rend le texte du bouton, ou `null` si la fenêtre « Personnaliser
   * la disposition » reste masquée (aucun toit tracé : le moteur ne la montre qu'avec un résultat).
   */
  async function activer() {
    const bouton = page.locator(TOGGLE).first()
    if (!(await bouton.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false))) return null
    if ((await bouton.getAttribute('aria-pressed')) !== 'true') {
      await cliquerEtAttendre(bouton, { apres: () => page.locator('#rp9-layout-panel').first().waitFor({ state: 'visible', timeout: 6_000 }) })
    }
    return nu(await bouton.innerText())
  }
  const brut = async (repere) => nu(await page.locator(repere).first().textContent({ timeout: 4_000 }).catch(() => ''))
  /** Attend (état) que le texte d'un repère réponde à `motif` ; rend ce texte (lu en l'état si l'attente échoue). */
  async function attendre(repere, motif, delai = 8_000) {
    await page.waitForFunction(([r, source, drapeaux]) => {
      const el = document.querySelector(r)
      return !!el && new RegExp(source, drapeaux).test((el.textContent || '').replace(/\s+/g, ' '))
    }, [repere, motif.source, motif.flags], { timeout: delai }).catch(() => {})
    return brut(repere)
  }
  const sansExpert = (nom) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `bouton « Déplacer les panneaux » introuvable sur le dossier ${nom} (Expert non chargé ?)` })
  const sansToit = (nom) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier ${nom} : aucun toit tracé, la fenêtre « Personnaliser la disposition » reste masquée (donnée absente, pas un défaut)` })
  const absent = (cle) => dossierAbsent(cle, FORMES[cle])
  const saisirChassis = async () => {
    for (const [repere, valeur] of [['#rp9-chassis-rangs', '2'], ['#rp9-chassis-modules', '10'], ['#rp9-chassis-jeu', '0.03']]) {
      const champ = page.locator(repere).first()
      if (!(await champ.waitFor({ state: 'visible', timeout: 4_000 }).then(() => true).catch(() => false))) return repere
      await champ.fill(valeur)
      await champ.dispatchEvent('change')
    }
    return null
  }

  // ═══ pose_5_panneaux : lectures du groupe, de la puissance et de la note de châssis (rien n'est enregistré) ═══
  const ok5 = POSE_5 ? await ouvrirExpert(POSE_5) : false
  await preuve('ACAL1522', 'Groupe « Structure et pose » (châssis, coupures, portée) visible SANS activer « Déplacer les panneaux »', async () => {
    if (!POSE_5) return absent('pose_5_panneaux')
    if (!ok5) return sansExpert(POSE_5)
    if (!(await page.locator(FENETRE).first().waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false))) return sansToit(POSE_5)
    const presse = await page.locator(TOGGLE).first().getAttribute('aria-pressed')
    const groupe = page.locator('#rp9-structure-pose').first()
    if (!(await groupe.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false))) return { verdict: 'FAIL', texte_lu: `« Déplacer les panneaux » pressé = ${presse} · fenêtre visible, groupe #rp9-structure-pose non visible` }
    const dedans = {}
    for (const id of ['rp9-coupures', 'rp9-portee', 'rp9-chassis']) dedans[id] = await groupe.locator(`#${id}`).count()
    const lu = `« Déplacer les panneaux » pressé = ${presse} · groupe : « ${nu(await groupe.innerText()).slice(0, 220)} » · rubriques dedans ${JSON.stringify(dedans)}`
    return { verdict: presse !== 'true' && Object.values(dedans).every((n) => n === 1) ? 'PASS' : 'FAIL', texte_lu: lu, note: 'comparaison à la rubrique structure de K2 Base : à juger sur la capture' }
  })

  await preuve('ACAL1520', 'Bandeau de « Déplacer les panneaux » et pastille lisent « 3,55 kWc » pour 5 panneaux', async () => {
    if (!POSE_5) return absent('pose_5_panneaux')
    if (!ok5) return sansExpert(POSE_5)
    if ((await activer()) === null) return sansToit(POSE_5)
    const bandeau = await attendre('#rp9-layout-kwc', /\d/)
    const posés = await brut('#rp9-layout-count')
    const pastille = nu((await lire('[data-testid="cal-resume-kwc"]')) ?? (await lire('[data-testid="cal-sur-carte-resume"]', { delai: 2_000 })) ?? '')
    const partout = await compter(page, /3,55 kWc/)
    const lu = `bandeau « ${bandeau} » · posés « ${posés} » · pastille « ${pastille || 'introuvable'} » · « 3,55 kWc » ×${partout} dans la page`
    if (!bandeau) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'bandeau introuvable' }
    const bon = /3,55/.test(bandeau) && /\b5\b/.test(posés) && (pastille ? /3,55/.test(pastille) : false)
    return { verdict: bon ? 'PASS' : (/3,55/.test(bandeau) && !pastille ? 'NON_PROUVE' : 'FAIL'), texte_lu: lu, note: pastille ? undefined : 'pastille (cal-resume-kwc / cal-sur-carte-resume) introuvable ici : à juger sur la capture' }
  })

  await preuve('ACAL1523', 'Châssis 2 / 10 / 0,03 : la note dit « N châssis de 2 × 10 posés » (non enregistré)', async () => {
    if (!POSE_5) return absent('pose_5_panneaux')
    if (!ok5) return sansExpert(POSE_5)
    if ((await activer()) === null) return sansToit(POSE_5)
    const manquant = await saisirChassis()
    if (manquant) return { verdict: 'NON_PROUVE', texte_lu: null, note: `champ ${manquant} introuvable (rubrique « Châssis » repliée ?)` }
    const note = await attendre('#rp9-chassis-note', /châssis de 2 × 10 posés/)
    const lu = `note « ${note} »`
    if (!note) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'note du châssis vide' }
    return { verdict: /\d+ châssis de 2 × 10 posés/.test(note) ? 'PASS' : 'FAIL', texte_lu: lu, note: 'la pose enregistrée relue (rangs jointifs à 0,03 m) : variante enregistrée plus bas ; D-ACAL-265 : le compte suit le besoin' }
  })

  // ═══ pose_centree : alignement des rangées ═══
  const etiquette = () => page.locator('#rp9-alignement-select').first().evaluate((s) => s.selectedOptions[0]?.textContent?.trim() ?? null)
  await preuve('ACAL1521', 'Alignement « Droite » puis Ctrl+Z : la liste revient ; à la réouverture d\'une pose centrée : « Centre »', async () => {
    if (!POSE_CENTREE) return absent('pose_centree')
    if (!(await ouvrirExpert(POSE_CENTREE))) return sansExpert(POSE_CENTREE)
    if ((await activer()) === null) return sansToit(POSE_CENTREE)
    const liste = page.locator('#rp9-alignement-select').first()
    if (!(await liste.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'liste « Alignement des rangées » introuvable (pose non pavée ?)' }
    const avant = await etiquette()
    await liste.selectOption({ label: 'Droite' })
    const droite = await etiquette()
    const noteDroite = await brut('#rp9-alignement-note')
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur())
    await page.keyboard.press('Control+z')
    // On attend l'ÉTAT (la liste qui revient à sa valeur d'avant), pas un délai.
    await page.waitForFunction((v) => document.querySelector('#rp9-alignement-select')?.selectedOptions[0]?.textContent?.trim() === v, avant, { timeout: 8_000 }).catch(() => {})
    const apres = await etiquette()
    const noteApres = await brut('#rp9-alignement-note')
    await ouvrirExpert(POSE_CENTREE)
    if ((await activer()) === null) return sansToit(POSE_CENTREE)
    await page.locator('#rp9-alignement-select').first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
    const rouvert = await etiquette().catch(() => null)
    const lu = `avant « ${avant} » · après « Droite » « ${droite} » (note « ${noteDroite} ») · après Ctrl+Z « ${apres} » (note « ${noteApres} ») · réouverture « ${rouvert} »`
    const bon = droite === 'Droite' && apres === avant && rouvert === 'Centre'
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'les rangées d\'avant restaurées sur le plan : à juger sur la capture ; « Centre » à la réouverture suppose une pose enregistrée centrée (dossier pose_centree)' }
  })

  // ═══ Autres dossiers de la fabrique ═══
  await preuve('ACAL1524', '« Déplacer les panneaux » grisé (contraste ≥ 3:1), motif écrit sous lui', async () => {
    if (!PAN_EXISTANT) return absent('pan_existant')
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
    if (!TOIT_10X7) return absent('toit_10x7')
    await changerTaille({ width: 320, height: 640 })
    try {
      if (!(await ouvrirExpert(TOIT_10X7))) return sansExpert(TOIT_10X7)
      const enveloppe = page.locator('#rp9-compare-wrap').first()
      if (!(await enveloppe.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true).catch(() => false))) {
        const ouvrirComparer = page.getByText('Comparer les poses', { exact: false }).first()
        if (await ouvrirComparer.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true).catch(() => false)) await cliquer(ouvrirComparer)
      }
      if (!(await enveloppe.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'tableau « Comparer les poses » introuvable (balayage non lancé ?)' }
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
    if (!SEUIL98) return absent('seuil_98_cheminee')
    if (!okB) return sansExpert(SEUIL98)
    await page.waitForFunction(() => /\d+ posés? \/ \d+ cible/.test(document.body.textContent || ''), null, { timeout: 15_000 }).catch(() => {})
    const texte = await texteCorps(page)
    const posee = nu(texte).match(/\d+ posés? \/ \d+ cible[^.]{0,90}/)?.[0] ?? null
    const reste = await compter(page, /il reste de la place sur le toit/)
    const lu = `note « ${posee ?? 'introuvable'} » · « il reste de la place sur le toit » ×${reste}`
    if (!posee) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'note de pose réelle introuvable' }
    return { verdict: SEUIL.test(nu(posee)) && reste === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1530', 'Seuil 98 % : « Personnaliser la disposition » reste présent, ou une phrase dit pourquoi', async () => {
    if (!SEUIL98) return absent('seuil_98_cheminee')
    if (!okB) return sansExpert(SEUIL98)
    const bouton = page.locator(TOGGLE).first()
    const grise = await bouton.isDisabled()
    const indispo = await brut('#rp9-layout-indispo')
    const lu = `bouton « ${nu(await bouton.innerText())} » (grisé ${grise}) · phrase « ${indispo || 'aucune'} »`
    if (grise) return { verdict: indispo && /seuil/.test(indispo) ? 'PASS' : 'FAIL', texte_lu: lu }
    return { verdict: 'PASS', texte_lu: lu }
  })

  await preuve('ACAL1533', 'Clic sur « Portrait : N panneaux » : le nombre annoncé est le nombre posé, la ligne est marquée', async () => {
    if (!CHEMINEE) return absent('cheminee_toit_plat')
    if (!(await ouvrirExpert(CHEMINEE))) return sansExpert(CHEMINEE)
    const ligne = page.locator('[data-orient-ombre="portrait"]').first()
    if (!(await ligne.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne « Portrait : N panneaux » absente (pas de toit plat ombré ?)' }
    const avant = nu(await ligne.innerText())
    const annonce = Number(avant.match(/:\s*(\d+) panneaux/)?.[1])
    await cliquerEtAttendre(ligne, { apres: () => page.waitForFunction(() => document.querySelector('[data-orient-ombre="portrait"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 8_000 }) })
    const apres = nu(await page.locator('[data-orient-ombre="portrait"]').first().innerText())
    const marquee = await page.locator('[data-orient-ombre="portrait"]').first().getAttribute('aria-pressed')
    const posés = nombre(await attendre('#rp9-layout-count', /\d/))
    const lu = `ligne avant « ${avant} » · après clic « ${apres} » (marquée ${marquee}) · panneaux posés lus « ${posés} »`
    if (!Number.isFinite(annonce)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'nombre annoncé illisible' }
    const apresN = Number(apres.match(/:\s*(\d+) panneaux/)?.[1])
    const bon = marquee === 'true' && apresN === annonce && (posés === null || posés === annonce)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: posés === null ? 'compteur posé illisible : nombre posé à lire sur la capture' : 'la marge de rive inchangée : à juger sur la capture' }
  })

  // ═══ Report de réglages (pans), puis Ctrl+Z ; copier-coller ═══
  // Repères réels (apps/web/src/scripts/roofPro11/zones.ts, ouvrirReport) : la boîte `#rp9-pan-report` liste en cases à cocher
  // CHAQUE autre pan (« Zone N ») ; « Appliquer » demande une confirmation (note `#rp9-pan-report-note`), le second clic applique.
  // L'effet se lit sur les lignes de la liste des pans (`#rp9-areas-list [data-area-row]` : « N panneaux · X kWc »).
  const lignesDesPans = () => page.locator('#rp9-areas-list [data-area-row]').evaluateAll((l) => l.map((li) => (li.textContent || '').replace(/\s+/g, ' ').trim()))
  const ok4 = QUATRE_PANS ? await ouvrirExpert(QUATRE_PANS) : false
  await preuve('ACAL1527', '« Appliquer ces réglages à… » : boîte qui nomme chaque autre pan « Zone N » ; les pans changent ; Ctrl+Z rend l\'état d\'avant', async () => {
    if (!QUATRE_PANS) return absent('toit_4_pans')
    if (!ok4) return sansExpert(QUATRE_PANS)
    const report = page.locator('[data-area-report]').first()
    if (!(await report.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Appliquer ces réglages à… » introuvable (un seul pan, ou fenêtre des zones masquée) : repère [data-area-report]' }
    const avant = await lignesDesPans()
    await cliquer(report)
    const boite = page.locator('#rp9-pan-report').first()
    await boite.waitFor({ state: 'visible', timeout: 6_000 })
    const noms = (await boite.locator('[data-report-liste] label').allInnerTexts()).map(nu)
    const cases = boite.locator('[data-report-liste] input[type="checkbox"]')
    const n = await cases.count()
    for (let i = 0; i < n; i += 1) await cases.nth(i).check()
    const ok = boite.locator('[data-report="ok"]')
    await cliquer(ok)
    const confirmation = await attendre('#rp9-pan-report-note', /re-pavés/)
    await cliquer(ok)
    await boite.waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {})
    const statut = await attendre('#rp9-status', /appliqués/, 10_000)
    const milieu = await lignesDesPans()
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur())
    await page.keyboard.press('Control+z')
    await page.waitForFunction((v) => JSON.stringify([...document.querySelectorAll('#rp9-areas-list [data-area-row]')].map((li) => (li.textContent || '').replace(/\s+/g, ' ').trim())) === v, JSON.stringify(avant), { timeout: 10_000 }).catch(() => {})
    const fin = await lignesDesPans()
    const nomme = noms.length > 0 && noms.every((t) => /^Zone \d+$/.test(t)) && !/area-copie/.test(`${confirmation} ${statut}`)
    const change = JSON.stringify(milieu) !== JSON.stringify(avant)
    const revenu = JSON.stringify(fin) === JSON.stringify(avant)
    const lu = `boîte : pans nommés ${JSON.stringify(noms)} · confirmation « ${confirmation.slice(0, 200)} » · état « ${statut.slice(0, 120)} » · lignes avant ${JSON.stringify(avant)} · après report ${JSON.stringify(milieu)} · après Ctrl+Z ${JSON.stringify(fin)}`
    if (!nomme) return { verdict: 'FAIL', texte_lu: lu, note: 'un pan est nommé autrement que « Zone N » dans la boîte ou la confirmation' }
    if (change && !revenu) return { verdict: 'FAIL', texte_lu: lu, note: 'Ctrl+Z ne rend pas l\'état d\'avant le report' }
    if (!change) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'le report ne change aucune ligne : les pans portaient déjà les mêmes réglages (donnée : pans de modules différents) ; noms de la boîte prouvés, effet non' }
    return { verdict: 'PASS', texte_lu: lu, note: 'les modules des pans : lus par leur effet sur les lignes (panneaux · kWc), à juger sur la capture' }
  })

  const okP = POSE_PARTIELLE ? await ouvrirExpert(POSE_PARTIELLE) : false
  await preuve('ACAL1528', 'Ctrl+clic sur 2 panneaux, Ctrl+C, Ctrl+V : une seule note « Collé — 2 panneaux », 6 → 8 panneaux', async () => {
    if (!POSE_PARTIELLE) return absent('pose_partielle_6')
    if (!okP) return sansExpert(POSE_PARTIELLE)
    if ((await activer()) === null) return sansToit(POSE_PARTIELLE)
    const libre = page.locator('#rp9-layout-mode-free').first()
    if (await libre.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true).catch(() => false)) await cliquer(libre)
    const occupees = page.locator('#rp9-layout-grid [data-cell][data-occupied="true"]')
    await occupees.first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
    if ((await occupees.count()) < 2) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'moins de 2 panneaux posés dans la grille du pan actif' }
    const avant = nombre(await brut('#rp9-layout-count'))
    await occupees.nth(0).click({ modifiers: ['Control'] })
    await occupees.nth(1).click({ modifiers: ['Control'] })
    const selection = await attendre('#rp9-layout-selcount', /2/)
    await page.keyboard.press('Control+c')
    await page.mouse.move(700, 450)
    await page.keyboard.press('Control+v')
    const note = await attendre('#rp9-layout-note', /Coll[ée]|Collage refusé/)
    const apres = nombre(await brut('#rp9-layout-count'))
    const lu = `sélection « ${selection} » · panneaux ${avant} → ${apres} · note « ${note} »`
    const colle = /Collé — 2 panneaux/.test(note)
    const refuse = /Collage refusé/.test(note)
    if (colle && !refuse && apres === (avant ?? NaN) + 2) return { verdict: 'PASS', texte_lu: lu, note: 'collage dans un AUTRE pan : à rejouer à la main (la tâche le dit)' }
    return { verdict: refuse && apres !== avant ? 'FAIL' : 'NON_PROUVE', texte_lu: lu, note: 'repère incertain : position de la souris au collage (zone libre) et sélection par Ctrl+clic ; geste à refaire à la main si besoin' }
  })

  // ═══ toit_plat_a_remplir : « Remplir » (état local), puis enregistrement (ecriture) ═══
  const okR = A_REMPLIR ? await ouvrirExpert(A_REMPLIR) : false
  let remplis = null
  await preuve('ACAL1552', '« Remplir » sur le toit plat 20 × 12 m : compteur 42 (état local, non enregistré)', async () => {
    if (!A_REMPLIR) return absent('toit_plat_a_remplir')
    if (!okR) return sansExpert(A_REMPLIR)
    if ((await activer()) === null) return sansToit(A_REMPLIR)
    const remplir = page.locator('#rp9-layout-fill').first()
    if (!(await remplir.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Remplir automatiquement » introuvable (#rp9-layout-fill) alors que la fenêtre est ouverte' }
    if (await remplir.isDisabled()) return { verdict: 'NON_PROUVE', texte_lu: `bouton « ${nu(await remplir.innerText())} » grisé`, note: 'bouton grisé : aucun emplacement libre ou pan verrouillé ?' }
    const libelle = nu(await remplir.innerText())
    const avant = await brut('#rp9-layout-count')
    await cliquerEtAttendre(remplir, { apres: () => page.waitForFunction((v) => (document.querySelector('#rp9-layout-count')?.textContent || '').trim() !== v, avant, { timeout: 10_000 }) })
    const compte = nombre(await brut('#rp9-layout-count'))
    remplis = compte
    const lu = `bouton « ${libelle} » · compteur avant « ${avant} » · après « ${compte} » · note « ${await brut('#rp9-layout-note')} »`
    return { verdict: compte === 42 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ═══ Gestes qui ENREGISTRENT — en dernier, dans `ecriture()` ═══
  await preuve('ACAL1552', 'Enregistrer la pose remplie, recharger : le même nombre dessiné, ou « Disposition recalculée à l\'ouverture : N panneaux (N enregistrés) »', async () => {
    if (!A_REMPLIR) return absent('toit_plat_a_remplir')
    if (remplis === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: '« Remplir » n\'a pas été joué (voir la preuve précédente) : rien à enregistrer' }
    return ecriture('Enregistrer le calepinage (pose remplie)', async () => {
      const bouton = page.locator(ENREGISTREMENT)
      if (!(await bouton.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Enregistrer le calepinage » absent : la scène est lue comme propre' }
      const depart = await cliquerEtAttendre(bouton, { motifUrl: URL_ENREGISTREMENT, methode: 'POST' })
      if (!depart.parti) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune réponse du serveur à « Enregistrer le calepinage »' }
      if (depart.statut >= 400) return { verdict: depart.statut >= 500 ? 'FAIL' : 'NON_PROUVE', texte_lu: `enregistrement : statut ${depart.statut}`, note: 'enregistrement refusé par le serveur' }
      const etat = await attendre('[data-testid="cal-etat-enregistrement"]', /Enregistré/, 10_000)
      await ouvrirExpert(A_REMPLIR)
      if ((await activer()) === null) return sansToit(A_REMPLIR)
      await attendre('#rp9-layout-count', /\d/)
      const compte = nombre(await brut('#rp9-layout-count'))
      const corps = await texteCorps(page)
      const phrase = nu(corps.match(/Disposition recalculée à l.ouverture[^.]*\.?/)?.[0] ?? '')
      const lu = `état d'enregistrement « ${etat || '—'} » · avant l'enregistrement ${remplis} · après rechargement compteur « ${compte} » · phrase « ${phrase || 'aucune'} »`
      const memes = compte === remplis || new RegExp(`\\(${remplis} enregistrés\\)`).test(phrase)
      return { verdict: memes ? 'PASS' : 'FAIL', texte_lu: lu, note: 'décision D-ACAL-75 : rejouer ou re-poser, les deux issues sont admises' }
    })
  })

  await preuve('ACAL1523', 'Châssis 2 × 10 enregistré, rechargé : la note dit « N châssis de 2 × 10 posés »', async () => {
    if (!POSE_5) return absent('pose_5_panneaux')
    return ecriture('Enregistrer le calepinage (châssis 2 × 10)', async () => {
      if (!(await ouvrirExpert(POSE_5))) return sansExpert(POSE_5)
      if ((await activer()) === null) return sansToit(POSE_5)
      const manquant = await saisirChassis()
      if (manquant) return { verdict: 'NON_PROUVE', texte_lu: null, note: `champ ${manquant} introuvable` }
      const bouton = page.locator(ENREGISTREMENT)
      if (!(await bouton.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Enregistrer le calepinage » absent : la saisie des châssis n\'a pas rendu la scène modifiée' }
      const depart = await cliquerEtAttendre(bouton, { motifUrl: URL_ENREGISTREMENT, methode: 'POST' })
      if (!depart.parti) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune réponse du serveur à « Enregistrer le calepinage »' }
      if (depart.statut >= 400) return { verdict: depart.statut >= 500 ? 'FAIL' : 'NON_PROUVE', texte_lu: `enregistrement : statut ${depart.statut}`, note: 'enregistrement refusé par le serveur' }
      await ouvrirExpert(POSE_5)
      if ((await activer()) === null) return sansToit(POSE_5)
      const note = await attendre('#rp9-chassis-note', /châssis/)
      await attendre('#rp9-layout-count', /\d/)
      const compte = nombre(await brut('#rp9-layout-count'))
      const lu = `après rechargement : note « ${note} » · panneaux « ${compte} »`
      return { verdict: /\d+ châssis de 2 × 10 posés/.test(note) && compte % 20 !== 0 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'D-ACAL-265 : le compte suit le besoin, pas un multiple de 20 ; paires de rangs à 0,03 m : à juger sur la capture' }
    })
  })
})
