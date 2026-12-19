// Lot B — étape Électrique, lectures sur le calepinage 1969 (20 × Canadien 710 W, onduleur Huawei 10 kW). Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1506, 1537, 1538, 1540, 1544, 1546 (+ 1545 par l'écran), 1539 (1969, 1975, 1977), 1536.
// Dossiers par défaut (copie de revue) : 1969 (CALEPINAGE_ELEC), 1975 et 1977 (CALEPINAGE_ELEC_B, CALEPINAGE_ELEC_C).
//   CALEPINAGE_SANS_MODULE (sans défaut) : calepinage dont le module n'est pas désigné pour l'électrique (ACAL1536).
// Rien n'est enregistré : « Régler » ne fait que changer d'onglet, « Contrôler la chaîne » est un calcul pur.
// Le seul geste d'écriture possible est « Raccorder automatiquement » (ACAL1536), joué EN DERNIER et sur un dossier sans module.
import { rejeu, dossier } from './_commun.mjs'
import { optionnel, urlAtelier, dossierAbsent, nu, texteCorps, compter, espionReponses } from './lotB-outils.mjs'

const ELEC = dossier('CALEPINAGE_ELEC', 1969)
const ELEC_B = dossier('CALEPINAGE_ELEC_B', 1975)
const ELEC_C = dossier('CALEPINAGE_ELEC_C', 1977)
const SANS_MODULE = optionnel('CALEPINAGE_SANS_MODULE')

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

await rejeu('lotB-electrique-lecture-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, changerTaille }) => {
  // ── ACAL1506 — les trois « Régler » du « Prêt à envoyer ? » ouvrent les bons onglets ──
  const POINTS = [
    [/Dossier électrique/i, 'verdict-electrique'],
    [/Chutes? de tension des câbles/i, 'cheminement-cables'],
    [/Terre et protections/i, 'decisions-electriques'],
  ]
  for (const [libelle, onglet] of POINTS) {
    await ouvrir(urlAtelier(ELEC, 'verdict-electrique'))
    await preuve('ACAL1506', `« Régler » du point ${libelle.source} ouvre l'onglet ${onglet}`, async () => {
      const ligne = page.locator('[data-testid^="cal-pret-ligne-"]').filter({ hasText: libelle }).first()
      if (!(await ligne.isVisible({ timeout: 8_000 }).catch(() => false))) {
        return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne du point introuvable dans « Prêt à envoyer ? » (repère incertain : écran qui porte la liste)' }
      }
      const avant = nu(await ligne.innerText())
      await cliquer(ligne.locator('[data-testid^="cal-pret-regler-"]'))
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      const arrivee = new URL(page.url()).searchParams.get('onglet')
      return { verdict: arrivee === onglet ? 'PASS' : 'FAIL', texte_lu: `ligne « ${avant.slice(0, 160)} » → adresse ${page.url().replace(/^https?:\/\/[^/]+/, '')} (onglet=${arrivee})`, note: 'le champ ou la ligne du point sur l\'écran d\'arrivée : à juger sur la capture' }
    })
  }

  // ── ACAL1537 / 1538 / 1540 — onglets de l'électrique, lus dans le DOM ──
  await ouvrir(urlAtelier(ELEC, 'affectation', { expert: true }))
  await lire('[data-testid="cal234-ecran"]')
  await preuve('ACAL1537', 'Compatibilité du matériel : « Imp 17,6 A > courant d\'entrée admissible 13,5 A : ce panneau ne convient pas à cet onduleur »', async () => {
    const phrase = await extrait(page, /Imp [\d, ]+ A > courant d.entr[ée]e admissible [\d, ]+ A : ce panneau ne convient pas à cet onduleur/)
    if (phrase === null) return { verdict: 'FAIL', texte_lu: (await lire('[data-testid="cal234-verdict"]')) || null, note: 'phrase absente de l\'onglet Affectation des chaînes' }
    return juger(nu(phrase), /Imp 17,6 A > courant d'entr[ée]e admissible 13,5 A : ce panneau ne convient pas à cet onduleur/)
  })
  await preuve('ACAL1540', 'Affectation des chaînes (« Modifier une chaîne ») : la phrase « Aucune norme électrique… omises » une seule fois', async () => {
    const n = await compter(page, /Aucune norme [ée]lectrique n.est choisie : sections et chutes de tension sont omises/)
    return { verdict: n === 1 ? 'PASS' : 'FAIL', texte_lu: `${n} occurrence(s) de « Aucune norme électrique n'est choisie : sections et chutes de tension sont omises »` }
  })

  await ouvrir(urlAtelier(ELEC, 'cheminement-cables', { expert: true }))
  await lire('[data-testid="calx229-panneau"]')
  await preuve('ACAL1540', 'Cheminement & câbles : la même phrase une seule fois', async () => {
    const n = await compter(page, /Aucune norme [ée]lectrique n.est choisie : sections et chutes de tension sont omises/)
    return { verdict: n === 1 ? 'PASS' : 'FAIL', texte_lu: `${n} occurrence(s) de la phrase « Aucune norme électrique… omises »` }
  })

  await ouvrir(urlAtelier(ELEC, 'controle-chaine', { expert: true }))
  await lire('[data-testid="acal628-panneau"]')
  await preuve('ACAL1540', 'Contrôle rapide d\'une chaîne : la même phrase une seule fois', async () => {
    const n = await compter(page, /Aucune norme [ée]lectrique n.est choisie : sections et chutes de tension sont omises/)
    return { verdict: n === 1 ? 'PASS' : 'FAIL', texte_lu: `${n} occurrence(s) de la phrase « Aucune norme électrique… omises »` }
  })

  // ── ACAL1546 + ACAL1545 — Contrôle rapide : module + onduleur, 22 modules, −5 °C ──
  const reponses = espionReponses(page, /controle-chaine\/?(\?|$)/)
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
    await cliquer('[data-testid="acal628-controler"]')
    await lire('[data-testid="acal628-verdict"]')
    const titres = await page.locator('[data-testid="acal628-titre"]').allInnerTexts()
    const lu = `${titres.map(nu).join(' | ')} · température chaude saisie : « ${await page.locator('#acal628-temperature_max_c').inputValue()} »`
    const bon = titres.length === 1 && /Trop haut : 1 142 V — .*\(1 100 V\)/.test(nu(titres[0]).replace(/\u00a0/g, ' '))
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'lignes vertes sous le bloc rouge : à juger sur la capture' }
  })
  await preuve('ACAL1545', 'POST controle-chaine/ (22 modules, −5 °C) : « Voc à froid 1 142,3 V pour 1 100 V » et « 70 °C par défaut »', async () => {
    const derniere = reponses.at(-1)
    if (!derniere) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune réponse de controle-chaine/ captée (la preuve ACAL1546 n\'a pas lancé le contrôle)' }
    const brut = nu(JSON.stringify(derniere.corps))
    const lu = `statut ${derniere.statut} · ${brut.slice(0, 420)}`
    const voc = /Voc [àa] froid 1 142,3 V pour 1 100 V/.test(brut)
    const chaud = /70 °C par d[ée]faut/.test(brut)
    return { verdict: derniere.statut === 200 && voc && chaud ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1538 / 1544 — onglet Verdict électrique ──
  await ouvrir(urlAtelier(ELEC, 'verdict-electrique', { expert: true }))
  await lire('[data-testid="calx249-panneau"]')
  await preuve('ACAL1538', 'Ratio 1,42 / 0,71 : un seul verdict « Non jugé : aucune fourchette réglée », aucun « dans la fourchette »', async () => {
    const nonJuge = await compter(page, /Non jug[ée] : aucune fourchette r[ée]gl[ée]e/)
    const dans = await compter(page, /dans la fourchette/i)
    const lu = `« Non jugé : aucune fourchette réglée » ×${nonJuge} · « dans la fourchette » ×${dans}`
    if (nonJuge === 0 && dans === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'la phrase du ratio n\'est pas sur cet onglet (repère incertain : onglet Équipements électriques ?)' }
    return { verdict: nonJuge === 1 && dans === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1544', 'Tension par temps froid : « 4,18 °C » et « 18,59 A »', async () => {
    const resume = page.locator('[data-testid="acal619-tensions"] > summary')
    if (!(await resume.isVisible({ timeout: 8_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « Tension par temps froid » introuvable' }
    const ouvert = await page.locator('[data-testid="acal619-tensions"]').evaluate((d) => d.open)
    if (!ouvert) await cliquer(resume)
    const texte = await lire('[data-testid="acal619-tensions"]')
    return juger(texte === null ? null : nu(texte), /4,18 °C[\s\S]*18,59 A|18,59 A[\s\S]*4,18 °C/)
  })

  // ── ACAL1539 — rail, pastille et ligne « Dossier électrique » disent le même compte (trois dossiers) ──
  for (const id of [ELEC, ELEC_B, ELEC_C]) {
    await ouvrir(urlAtelier(id, 'verdict-electrique'))
    await preuve('ACAL1539', `Dossier ${id} : rail, pastille et ligne « Dossier électrique » au même compte`, async () => {
      const rail = await lire('[data-testid="cal-etape-electrique"]')
      const pastille = await lire('[data-testid="cal-puce-non-raccordes"], [data-testid="cal-puce-simulation-incomplete"]', { delai: 4_000 })
      const ligne = await lire(page.locator('[data-testid^="cal-pret-ligne-"]').filter({ hasText: /Dossier électrique/i }))
      const entiers = (t) => (t === null ? null : [...nu(t).matchAll(/\d+/g)].map((m) => m[0]))
      const lu = `rail « ${nu(rail ?? '—')} » · pastille « ${nu(pastille ?? '—')} » · ligne « ${nu(ligne ?? '—').slice(0, 120)} »`
      if (rail === null || ligne === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'rail ou ligne introuvable (repère incertain : le compte du rail)' }
      const a = entiers(rail)
      const b = entiers(ligne)
      if (!a.length || !b.length) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'aucun nombre dans le rail ou la ligne : à juger sur la capture' }
      const memeCompte = a.some((n) => b.includes(n)) && (pastille === null || entiers(pastille).some((n) => b.includes(n)))
      return { verdict: memeCompte ? 'PASS' : 'FAIL', texte_lu: lu, note: pastille === null ? 'pastille absente : comparaison rail / ligne seulement' : undefined }
    })
  }

  // ── ACAL1536 — DERNIER : « Raccorder automatiquement » sans module désigné ──
  await preuve('ACAL1536', '« Raccorder automatiquement » sans module : phrase « Choisissez d\'abord le module de ce toit »', async () => {
    if (!SANS_MODULE) return dossierAbsent('CALEPINAGE_SANS_MODULE', 'calepinage neuf dont le module n\'est pas désigné pour l\'électrique, onduleur Huawei 10 kW choisi')
    await ouvrir(urlAtelier(SANS_MODULE, 'verdict-electrique'))
    await cliquer(page.locator('[data-testid="cal-elec-actions-carte"] button').filter({ hasText: /Raccorder automatiquement/ }))
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    const phrase = await extrait(page, /Choisissez d.abord le module de ce toit/)
    return phrase === null
      ? { verdict: 'FAIL', texte_lu: (await lire('[data-testid="cal-elec-actions-carte"]')) || null, note: 'phrase absente après le clic (ou des chaînes sont apparues : dossier avec module ?)' }
      : { verdict: 'PASS', texte_lu: nu(phrase), note: 'phrase en gras et geste qui règle : à juger sur la capture' }
  })
  await changerTaille('bureau')
})
