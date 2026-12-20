// Lot B — étape Électrique, lectures sur le calepinage 1969 (20 × Canadien 710 W, onduleur Huawei 10 kW). Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1506, 1537, 1538, 1540, 1544, 1546 (+ 1545 par l'écran), 1539, 1536.
// Dossiers (clés de la fabrique, voir lotB-carte.md ; la variable d'environnement nommée passe d'abord) :
//   elec_1969 (CALEPINAGE_ELEC, défaut 1969)   fort_courant_13a5 (CALEPINAGE_FORT_COURANT)
//   non_raccordes (CALEPINAGE_NON_RACCORDES)   plan_importe_a_completer (CALEPINAGE_PLAN_A_COMPLETER)
//   sans_module_electrique (CALEPINAGE_SANS_MODULE)
// ACAL1540 : la phrase sans norme n'existe que si la société n'a choisi AUCUNE norme (réglage de société, non fabricable) :
//   sans elle, 0 occurrence = donnée absente (NON_PROUVE), jamais un défaut.
// Rien n'est enregistré, sauf « Raccorder automatiquement » (ACAL1536), joué EN DERNIER dans `ecriture()` sur un dossier sans module.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { urlAtelier, dossierAbsent, nu, texteCorps, compter, suivreReponse } from './lotB-outils.mjs'

const ELEC = dossierFabrique('elec_1969', { variable: 'CALEPINAGE_ELEC', defaut: 1969 })
const FORT_COURANT = dossierFabrique('fort_courant_13a5', { variable: 'CALEPINAGE_FORT_COURANT' })
const NON_RACCORDES = dossierFabrique('non_raccordes', { variable: 'CALEPINAGE_NON_RACCORDES' })
const PLAN_A_COMPLETER = dossierFabrique('plan_importe_a_completer', { variable: 'CALEPINAGE_PLAN_A_COMPLETER' })
const SANS_MODULE = dossierFabrique('sans_module_electrique', { variable: 'CALEPINAGE_SANS_MODULE' })

const PHRASE_SANS_NORME = /Aucune norme [ée]lectrique n.est choisie/
const RAIL_ELEC = '[data-testid="cal-etape-electrique"]'
const SYNTHESE = '[data-testid="cal-electrique-synthese"]'

/** Phrase lue dans la page entière : le morceau qui correspond, avec un peu de contexte. */
async function extrait(page, expression) {
  const texte = await texteCorps(page)
  const m = texte.match(expression)
  return m ? texte.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40) : null
}

/** Choisit dans une liste l'option dont le libellé correspond ; rend le libellé choisi (ou null). */
async function choisir(page, selecteur, expression) {
  const options = await page.locator(`${selecteur} option`).evaluateAll((liste) => liste.map((o) => ({ valeur: o.value, texte: o.textContent })))
  const option = options.find((o) => o.valeur && expression.test(o.texte))
  if (!option) return null
  await page.locator(selecteur).selectOption(option.valeur)
  return option.texte
}

/** Attend (état, pas délai) que le rail ne dise plus « lecture… » : le compte « N à régler » est alors le vrai. */
async function attendreRailLu(page) {
  await page.waitForFunction((r) => {
    const rail = document.querySelector(r)
    return !!rail && !rail.querySelector('[data-lecture]')
  }, RAIL_ELEC, { timeout: 20_000 }).catch(() => {})
}

await rejeu('lotB-electrique-lecture-bureau', { taille: 'bureau' }, async ({
  page, preuve, juger, lire, cliquer, cliquerEtAttendre, ouvrir, changerTaille, ecriture,
}) => {
  // ── ACAL1506 — les trois « Régler » du « Prêt à envoyer ? » ouvrent les bons onglets ──
  // « Régler » n'existe que sur une ligne À RÉGLER ou BLOQUANTE : le point « Dossier électrique » d'un dossier prêt n'en porte pas.
  // On essaie donc, dans l'ordre, les dossiers où cette ligne peut être à régler (le 1969, puis le plan importé à compléter).
  const POINTS = [
    [/Dossier électrique/i, 'verdict-electrique', [ELEC, PLAN_A_COMPLETER]],
    [/Chutes? de tension des câbles/i, 'cheminement-cables', [ELEC]],
    [/Terre et protections/i, 'decisions-electriques', [ELEC]],
  ]
  for (const [libelle, onglet, candidats] of POINTS) {
    await preuve('ACAL1506', `« Régler » du point ${libelle.source} ouvre l'onglet ${onglet}`, async () => {
      const lus = []
      for (const id of candidats.filter(Boolean)) {
        await ouvrir(urlAtelier(id, 'verdict-electrique'))
        const ligne = page.locator('[data-testid^="cal-pret-ligne-"]').filter({ hasText: libelle }).first()
        await ligne.waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {})
        if (!(await ligne.count())) { lus.push(`dossier ${id} : ligne absente`); continue }
        const avant = nu(await ligne.textContent())
        const regler = ligne.locator('[data-testid^="cal-pret-regler-"]')
        if (!(await regler.count())) { lus.push(`dossier ${id} : « ${avant.slice(0, 80)} » sans bouton Régler (point non à régler)`); continue }
        const { parti } = await cliquerEtAttendre(regler, {
          apres: () => (onglet === 'verdict-electrique'
            ? page.waitForSelector('[data-testid="calx249-panneau"]', { state: 'visible', timeout: 10_000 })
            : page.waitForURL((u) => u.searchParams.get('onglet') === onglet, { timeout: 10_000 })),
        })
        const arrivee = new URL(page.url()).searchParams.get('onglet')
        const lu = `dossier ${id} : ligne « ${avant.slice(0, 160)} » → adresse ${page.url().replace(/^https?:\/\/[^/]+/, '')} (onglet=${arrivee})`
        // Déjà sur le Verdict : « Régler » ne change pas l'adresse, il montre le panneau Verdict.
        const ouvert = onglet === 'verdict-electrique' ? parti && (arrivee === onglet || arrivee === null) : arrivee === onglet
        return { verdict: ouvert ? 'PASS' : 'FAIL', texte_lu: lu, note: 'le champ ou la ligne du point sur l\'écran d\'arrivée : à juger sur la capture' }
      }
      return { verdict: 'NON_PROUVE', texte_lu: lus.join(' · ') || null, note: 'aucun dossier fourni où ce point est à régler : clé « plan_importe_a_completer »' }
    })
  }

  // ── ACAL1537 / 1540 — onglets de l'électrique, lus dans le DOM ──
  await preuve('ACAL1537', 'Compatibilité du matériel : « Imp 17,6 A > courant d\'entrée admissible 13,5 A : ce panneau ne convient pas à cet onduleur »', async () => {
    if (!FORT_COURANT) return dossierAbsent('fort_courant_13a5', 'panneau Imp 17,6 A sur un onduleur à 13,5 A d\'entrée')
    await ouvrir(urlAtelier(FORT_COURANT, 'affectation', { expert: true }))
    await lire('[data-testid="cal234-ecran"]')
    const phrase = await extrait(page, /Imp [\d, ]+ A > courant d.entr[ée]e admissible [\d, ]+ A : ce panneau ne convient pas à cet onduleur/)
    if (phrase === null) return { verdict: 'FAIL', texte_lu: (await lire('[data-testid="cal234-verdict"]')) || null, note: 'phrase absente de l\'onglet Affectation des chaînes' }
    return juger(nu(phrase), /Imp 17,6 A > courant d'entr[ée]e admissible 13,5 A : ce panneau ne convient pas à cet onduleur/)
  })

  /** Une seule fois, sur l'onglet ouvert : 0 = la société a une norme (donnée absente), 1 = bon, plus = défaut. */
  const uneSeuleFois = async (clause) => {
    const n = await compter(page, PHRASE_SANS_NORME)
    const lu = `${n} occurrence(s) de « Aucune norme électrique n'est choisie… » (${clause})`
    if (n === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'une norme est choisie par la société : la phrase n\'existe pas (réglage de société, non fabricable)' }
    return { verdict: n === 1 ? 'PASS' : 'FAIL', texte_lu: lu }
  }
  await ouvrir(urlAtelier(ELEC, 'affectation', { expert: true }))
  await lire('[data-testid="cal234-ecran"]')
  await preuve('ACAL1540', 'Affectation des chaînes : la phrase « Aucune norme électrique n\'est choisie… » une seule fois', () => uneSeuleFois('affectation'))

  await ouvrir(urlAtelier(ELEC, 'cheminement-cables', { expert: true }))
  await lire('[data-testid="calx229-panneau"]')
  await preuve('ACAL1540', 'Cheminement & câbles : la même phrase une seule fois', () => uneSeuleFois('cheminement'))

  await ouvrir(urlAtelier(ELEC, 'controle-chaine', { expert: true }))
  await lire('[data-testid="acal628-panneau"]')
  await preuve('ACAL1540', 'Contrôle rapide d\'une chaîne : la même phrase une seule fois', () => uneSeuleFois('contrôle rapide'))

  // ── ACAL1546 + ACAL1545 — Contrôle rapide : module + onduleur, 22 modules, −5 °C ──
  const controle = suivreReponse(page, /controle-chaine\/?(\?|$)/)
  const choisis = {}
  await preuve('ACAL1546', 'Contrôle rapide 22 modules à −5 °C : un seul bloc rouge « Trop haut : 1 142 V — … (1 100 V) », aucune température chaude exigée', async () => {
    choisis.module = await choisir(page, '#acal628-module_produit', /710/)
    choisis.onduleur = await choisir(page, '#acal628-onduleur_produit', /Huawei.*10|10.*Huawei/i)
    if (!choisis.module || !choisis.onduleur) {
      return { verdict: 'NON_PROUVE', texte_lu: JSON.stringify(choisis), note: 'module « 710 » ou onduleur « Huawei 10 kW » introuvable dans les listes (libellés à adapter)' }
    }
    await page.locator('#acal628-nombre_modules').fill('22')
    await page.locator('#acal628-temperature_min_c').fill('-5')
    await page.locator('#acal628-temperature_max_c').fill('').catch(() => {})
    const { parti } = await cliquerEtAttendre('[data-testid="acal628-controler"]', { motifUrl: /controle-chaine\/?(\?|$)/, methode: 'POST' })
    if (!parti) return { verdict: 'NON_PROUVE', texte_lu: JSON.stringify(choisis), note: 'le contrôle n\'est pas parti (aucune réponse de controle-chaine/)' }
    await lire('[data-testid="acal628-verdict"]')
    const titres = await page.locator('[data-testid="acal628-titre"]').allInnerTexts()
    const lu = `${titres.map(nu).join(' | ')} · température chaude saisie : « ${await page.locator('#acal628-temperature_max_c').inputValue()} »`
    const bon = titres.length === 1 && /Trop haut : 1 142 V — .*\(1 100 V\)/.test(nu(titres[0]).replace(/\u00a0/g, ' '))
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'lignes vertes sous le bloc rouge : à juger sur la capture' }
  })
  await preuve('ACAL1545', 'POST controle-chaine/ (22 modules, −5 °C) : « voc_froid » à 1 142,3 V pour la borne de 1 100 V, et la mention « 70 °C par défaut » sur les contrôles qui lisent le chaud', async () => {
    if (!controle.reponse) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune réponse de controle-chaine/ captée (la preuve ACAL1546 n\'a pas lancé le contrôle)' }
    const corps = await controle.reponse.json().catch(() => null)
    const controles = Array.isArray(corps?.controles) ? corps.controles : []
    const voc = controles.find((c) => c.code === 'voc_froid')
    const chauds = controles.filter((c) => /70 °C par d[ée]faut/.test(nu(c.source)))
    const lu = `statut ${controle.reponse.status()} · voc_froid : ${voc ? `${String(voc.valeur).replace('.', ',')} V, borne « ${nu(voc.borne)} »` : 'absent'} · contrôles qui annoncent le 70 °C par défaut : ${chauds.map((c) => c.code).join(', ') || 'aucun'}`
    if (!voc) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'réponse sans contrôle voc_froid (fiche incomplète ?)' }
    const bon = controle.reponse.status() === 200 && Math.abs(voc.valeur - 1142.3) < 0.15 && /1 100 V/.test(nu(voc.borne)) && chauds.length > 0
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1538 / 1544 — onglet Verdict électrique ──
  await ouvrir(urlAtelier(ELEC, 'verdict-electrique', { expert: true }))
  await lire('[data-testid="calx249-panneau"]')
  await preuve('ACAL1538', 'Ratio 1,42 : UN seul verdict, jugé par la borne qui le juge (ni « Non jugé : aucune fourchette réglée », ni « dans la fourchette » pour un ratio au-dessus)', async () => {
    // Depuis ACAL1954 / D-ACAL-91 le ratio est jugé par la borne du devis quand la société n'a pas réglé de fourchette :
    // le « Non jugé » d'ACAL1538 n'existe plus. La phrase servie dit la valeur, la borne et SA source (ratio_devis.detail_ratio).
    const nonJuge = await compter(page, /Non jug[ée] : aucune fourchette r[ée]gl[ée]e/)
    const dans = await compter(page, /dans la fourchette/i)
    const phrase = await extrait(page, /(ratio DC\/AC de )?1,42[^.]{0,60}(au plus|au-dessus de la borne|au-del[àa] de la capacit[ée])[^.]{0,120}/)
    const lu = `« Non jugé : aucune fourchette réglée » ×${nonJuge} · « dans la fourchette » ×${dans} · phrase du ratio : « ${nu(phrase ?? '—')} »`
    if (phrase === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'la phrase du ratio 1,42 n\'est pas sur cet onglet : ouvrir « Équipements électriques » et juger sur la capture' }
    return { verdict: nonJuge === 0 && dans === 0 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'verdict jugé par la règle du devis (D-ACAL-91, à confirmer par le fondateur) : à juger sur la capture' }
  })
  await preuve('ACAL1544', 'Tension par temps froid : « 4,18 °C » et « 18,59 A »', async () => {
    const resume = page.locator('[data-testid="acal619-tensions"] > summary')
    if (!(await resume.isVisible({ timeout: 8_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « Tension par temps froid » introuvable' }
    const ouvert = await page.locator('[data-testid="acal619-tensions"]').evaluate((d) => d.open)
    if (!ouvert) await cliquer(resume)
    const texte = await lire('[data-testid="acal619-tensions"]')
    return juger(texte === null ? null : nu(texte), /4,18 °C[\s\S]*18,59 A|18,59 A[\s\S]*4,18 °C/)
  })

  // ── ACAL1539 — rail et pastille « Prêt à envoyer ? » de l'étape Électrique disent le même compte (trois dossiers) ──
  for (const [cle, id] of [['elec_1969', ELEC], ['non_raccordes', NON_RACCORDES], ['plan_importe_a_completer', PLAN_A_COMPLETER]]) {
    await preuve('ACAL1539', `Dossier « ${cle} » : rail Électrique et pastille « Prêt à envoyer ? » au même compte`, async () => {
      if (!id) return dossierAbsent(cle, 'dossier dont l\'étape Électrique a des points à régler')
      await ouvrir(urlAtelier(id, 'verdict-electrique'))
      await attendreRailLu(page)
      const rail = await page.locator(RAIL_ELEC).first().textContent().catch(() => null)
      const pastille = await page.locator(SYNTHESE).first().textContent().catch(() => null)
      const ligne = await page.locator('[data-testid^="cal-pret-ligne-"]').filter({ hasText: /Dossier électrique/i }).first().textContent().catch(() => null)
      const lu = `rail « ${nu(rail ?? '—')} » · pastille « ${nu(pastille ?? '—')} » · ligne « ${nu(ligne ?? '—').slice(0, 120)} »`
      if (rail === null || pastille === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'rail ou pastille introuvable sur cet écran' }
      const duRail = nu(rail).match(/(\d+) à régler/)
      const dela = nu(pastille).match(/\d+/)
      if (!duRail && !dela) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'aucun compte ni dans le rail ni dans la pastille : dossier sans point à régler, à juger sur la capture' }
      return { verdict: duRail && dela && duRail[1] === dela[0] ? 'PASS' : 'FAIL', texte_lu: lu, note: 'la ligne « Dossier électrique » (son détail) : à juger sur la capture' }
    })
  }

  // ── ACAL1536 — DERNIER : « Raccorder automatiquement » sans module désigné (écrit : joué dans `ecriture`) ──
  await preuve('ACAL1536', '« Raccorder automatiquement » sans module : phrase « Choisissez d\'abord le module de ce toit »', async () => {
    if (!SANS_MODULE) return dossierAbsent('sans_module_electrique', 'calepinage neuf dont le module n\'est pas désigné pour l\'électrique, onduleur Huawei 10 kW choisi')
    return ecriture('Raccorder automatiquement', async () => {
      await ouvrir(urlAtelier(SANS_MODULE, 'verdict-electrique'))
      const bouton = page.locator('[data-testid="cal-elec-actions-carte"] button').filter({ hasText: /Raccorder automatiquement/ })
      const { parti } = await cliquerEtAttendre(bouton, {
        apres: () => page.waitForFunction(() => /Choisissez d.abord|Aucune chaîne n.a pu être formée|Aucun onduleur n.est choisi/.test(document.body.textContent || ''), null, { timeout: 15_000 }),
      })
      const phrase = await extrait(page, /Choisissez d.abord le module de ce toit/)
      if (phrase !== null) return { verdict: 'PASS', texte_lu: nu(phrase), note: 'phrase en gras et geste qui règle : à juger sur la capture' }
      const carte = (await lire('[data-testid="cal-elec-actions-carte"]')) || null
      return { verdict: parti ? 'FAIL' : 'NON_PROUVE', texte_lu: carte, note: parti ? 'une autre cause est dite : le module est-il vraiment non désigné sur ce dossier ?' : 'aucune cause dite après le clic (ou bouton en attente de confirmation)' }
    })
  })
  await changerTaille('bureau')
})
