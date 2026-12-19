// Rejeu lot D, script 7 : les preuves qui ENREGISTRENT quelque chose sur la copie de revue (à lancer en dernier).
// Tâches : ACAL1707 (« 2 pans » puis « Enregistrer le calepinage », rouvrir Panneaux), 1735 (« Confirmer » la pente puis
// « Prêt à envoyer ? »), 1710 (variantes par module : aucun rendement dans le résultat), 1714 (variantes puis rail
// « Documents »), 1738 (« Générer le devis » : le cadre « Confirmer et générer » dit la phrase une fois ; on NE confirme PAS).
// ACAL1715 (mode météo TMY de la société) n'est plus rejouée ici : c'est un réglage de société que le script ne change pas ;
// la carte (lotD-carte.md) dit quel test la couvre.
// Garde-fous : toute écriture passe par ecriture() (rien n'est joué sous SANS_ECRITURE=1) ET demande ECRITURES=oui.
// Comptes : ceux que la ligne ACAL1757 nomme pour le parcours et les couturières de la copie de revue (« parcours », « couture »),
// donnés par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : bureau 1440x900. Durée estimée : 2 à 3 minutes.
// Dossiers : clés de la fabrique (voir lotD-carte.md), un dossier absent donne NON_PROUVE.
// Tout brouillon créé (devis, variantes) est déclaré par brouillon() et listé à la fin.
import { rejeu, dossierFabrique } from './_commun.mjs'

await rejeu('lotD-ecritures-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, cliquerEtAttendre, ouvrir, brouillon, capture, ecriture }) => {
  const ecritures = process.env.ECRITURES === 'oui'
  const idPans = dossierFabrique('deux_pans_pente_a_confirmer', { variable: 'CALEPINAGE_DEUX_PANS', defaut: 1899 })
  const idEnregistrerPans = dossierFabrique('toit_a_passer_en_deux_pans', { variable: 'CALEPINAGE_ENREGISTRER_PANS' })
  const idVariantesModules = dossierFabrique('variantes_deux_modules_complets', { variable: 'CALEPINAGE_VARIANTES_MODULES' })
  const idVariantesRail = dossierFabrique('variantes_rail', { variable: 'CALEPINAGE_VARIANTES_RAIL', defaut: 1974 })
  const idSansFacture = dossierFabrique('lead_sans_facture', { variable: 'CALEPINAGE_SANS_FACTURE' })
  const refuse = { verdict: 'NON_PROUVE', texte_lu: null, note: 'ECRITURES=oui non donné : la preuve enregistre quelque chose, elle ne tourne pas par défaut' }
  const absent = (cle, variable, tache) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » non fabriqué (variable ${variable}) : voir lotD-carte.md, ${tache}` })
  const aller = async (id, query) => {
    await ouvrir(`/calepinage/${id}${query}`)
    await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  }
  const nombrePanneaux = async () => (await lire('[data-testid="cal-coque"]'))?.match(/(\d+)\s+panneaux?/i)?.[0] ?? null
  // La boîte « Comparer d'autres modules » se monte après la lecture du stock : on l'attend, sinon on lit pourquoi elle manque.
  const boiteComparer = async () => {
    const bouton = page.locator('[data-testid="cal-comparer-modules"]').first()
    if (await bouton.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true, () => false)) return { bouton }
    const motif = await lire('[data-testid="cal-comparer-modules-absent"], [data-testid="cal-comparer-modules-lent"]', { delai: 2_000 })
    return { bouton: null, motif }
  }

  // ---- ACAL1735 : « Confirmer » la pente puis « Prêt à envoyer ? » ne dit plus « jamais confirmée » ----
  await preuve('ACAL1735', `Toit ${idPans} (deux pans à 22°) : « Confirmer » puis « Prêt à envoyer ? » sans « la pente (22°) n'a jamais été confirmée »`, async () => {
    if (!ecritures) return refuse
    return ecriture('ACAL1735 : confirmer la pente', async () => {
      await aller(idPans, '?onglet=pente')
      const confirmer = page.locator('[data-testid="cal-toit-pente-confirmer"]').first()
      const dejaConfirmee = !await confirmer.count()
      let confirmation = ''
      if (!dejaConfirmee) {
        // le bouton disparaît (ou se désactive) quand la confirmation est prise en compte
        const { parti } = await cliquerEtAttendre(confirmer, { apres: () => confirmer.waitFor({ state: 'hidden', timeout: 10_000 }) })
        confirmation = parti ? ' (le bouton a disparu)' : ' (le bouton est resté : confirmation non vue à l\'écran)'
      }
      await aller(idPans, '?onglet=documents')
      const pret = await lire('[data-testid="cal-pret-a-envoyer"]', { delai: 12_000 })
      if (pret === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « Prêt à envoyer ? » introuvable' }
      const phrase = /la pente \(\s*22\s*°\s*\) n.a jamais [ée]t[ée] confirm[ée]e/i.test(pret)
      return { verdict: phrase ? 'FAIL' : 'PASS', texte_lu: `${dejaConfirmee ? 'pente déjà confirmée avant le rejeu' : `bouton « Confirmer » cliqué${confirmation}`} ; Prêt à envoyer ? : ${pret.slice(0, 260)}` }
    })
  })

  // ---- ACAL1707 : « 2 pans » + « Enregistrer le calepinage » ne change pas le nombre de panneaux ----
  await preuve('ACAL1707', `Toit (à passer en 2 pans) : « 2 pans » puis « Enregistrer », Panneaux rouvert garde ses panneaux (jamais 15 % ni 246 %)`, async () => {
    if (!ecritures) return refuse
    if (idEnregistrerPans === null) return absent('toit_a_passer_en_deux_pans', 'CALEPINAGE_ENREGISTRER_PANS', 'ACAL1707')
    return ecriture('ACAL1707 : passer en 2 pans et enregistrer', async () => {
      await aller(idEnregistrerPans, '?onglet=fiches')
      const avant = await nombrePanneaux()
      await aller(idEnregistrerPans, '?onglet=plan')
      const tuile = page.getByRole('button', { name: /^\s*2 pans\s*$/i }).first()
      if (!await tuile.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) return { verdict: 'NON_PROUVE', texte_lu: `panneaux avant : ${avant}`, note: 'bouton « 2 pans » introuvable sur Toit (le dossier a-t-il déjà deux pans ?)' }
      await cliquer(tuile)
      // le toit modifié rend le bouton « Enregistrer le calepinage » actif
      const enregistrer = page.getByRole('button', { name: /Enregistrer le calepinage/i }).first()
      if (!await enregistrer.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)) return { verdict: 'NON_PROUVE', texte_lu: `panneaux avant : ${avant}`, note: 'bouton « Enregistrer le calepinage » absent après « 2 pans » (rien de modifié ?)' }
      const { parti } = await cliquerEtAttendre(enregistrer, {
        apres: () => page.waitForFunction(() => /Enregistr[ée]/.test(document.querySelector('[data-testid="cal-etat-enregistrement"]')?.textContent || '') && !/non enregistr/i.test(document.querySelector('[data-testid="cal-etat-enregistrement"]')?.textContent || ''), null, { timeout: 20_000 }),
      })
      await aller(idEnregistrerPans, '?onglet=fiches')
      const zone = await lire('[data-testid="cal-coque"]')
      const apres = zone?.match(/(\d+)\s+panneaux?/i)?.[0] ?? null
      const pourcents = [...new Set((zone || '').match(/\b\d{1,3}\s?%/g) || [])]
      const aberrant = pourcents.some((p) => ['15 %', '15%', '246 %', '246%'].includes(p))
      return { verdict: avant && apres && avant === apres && !aberrant ? 'PASS' : 'FAIL', texte_lu: `panneaux avant : ${avant} ; après : ${apres} ; pourcentages lus : ${pourcents.join(' ') || 'aucun'} ; enregistrement ${parti ? 'vu à l\'écran' : 'non vu à l\'écran'}` }
    })
  })

  // ---- ACAL1710 : variantes par module, sans rendement dans `result` ----
  await preuve('ACAL1710', 'Expert (deux modules complets au stock) : « Créer les variantes et comparer » ne sert aucun rendement (annualKwh, kwh, yield) dans les variantes créées', async () => {
    if (!ecritures) return refuse
    if (idVariantesModules === null) return absent('variantes_deux_modules_complets', 'CALEPINAGE_VARIANTES_MODULES', 'ACAL1710')
    return ecriture('ACAL1710 : créer des variantes par module', async () => {
      await aller(idVariantesModules, '?onglet=fiches&mode=expert')
      const { bouton, motif } = await boiteComparer()
      if (!bouton) return { verdict: 'NON_PROUVE', texte_lu: motif ?? null, note: 'cal-comparer-modules absent après 20 s : il faut au moins deux fiches « module » complètes au stock' }
      await cliquer(bouton)
      const cases = page.locator('[data-testid^="cal-comparer-module-"][type="checkbox"]')
      await cases.first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
      if (await cases.count() < 2) return { verdict: 'NON_PROUVE', texte_lu: `${await cases.count()} module(s) proposé(s)`, note: 'moins de deux modules comparables' }
      await cases.nth(0).check(); await cases.nth(1).check()
      const reponse = page.waitForResponse((r) => /variantes-par-module/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 })
      await cliquer('[data-testid="cal-comparer-modules-valider"]')
      const r = await reponse
      const corps = await r.json().catch(() => null)
      const liste = Array.isArray(corps) ? corps : (corps?.variantes ?? corps?.results ?? [])
      for (const v of liste) if (v?.id) brouillon('variante', v.id, `créée par « Créer les variantes et comparer » sur le calepinage ${idVariantesModules}`)
      const texte = JSON.stringify(liste.map((v) => v?.result ?? v?.resultat ?? null))
      const rendement = /annualKwh|"kwh"|yield|rendement/i.exec(texte)
      return { verdict: r.status() < 300 && liste.length >= 2 && !rendement ? 'PASS' : (rendement ? 'FAIL' : 'NON_PROUVE'), texte_lu: `statut ${r.status()} ; ${liste.length} variante(s) ; clés de rendement dans result : ${rendement ? rendement[0] : 'aucune'} ; result lu : ${texte.slice(0, 200)}` }
    })
  })

  // ---- ACAL1714 : variantes puis rail « Documents » : le panneau est amené dans la vue ----
  await preuve('ACAL1714', `Expert ${idVariantesRail} : deux modules cochés, variantes créées, rail « Documents » : le panneau Documents est dans la vue`, async () => {
    if (!ecritures) return refuse
    if (idVariantesRail === null) return absent('variantes_rail', 'CALEPINAGE_VARIANTES_RAIL', 'ACAL1714')
    return ecriture('ACAL1714 : créer des variantes par module', async () => {
      await aller(idVariantesRail, '?onglet=fiches&mode=expert')
      const { bouton, motif } = await boiteComparer()
      if (!bouton) return { verdict: 'NON_PROUVE', texte_lu: motif ?? null, note: 'cal-comparer-modules absent après 20 s : il faut au moins deux fiches « module » complètes au stock' }
      await cliquer(bouton)
      const cases = page.locator('[data-testid^="cal-comparer-module-"][type="checkbox"]')
      await cases.first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
      if (await cases.count() < 2) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'moins de deux modules comparables' }
      await cases.nth(0).check(); await cases.nth(1).check()
      const reponse = page.waitForResponse((r) => /variantes-par-module/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }).catch(() => null)
      await cliquer('[data-testid="cal-comparer-modules-valider"]')
      const r = await reponse
      const corps = r ? await r.json().catch(() => null) : null
      for (const v of (Array.isArray(corps) ? corps : (corps?.variantes ?? []))) if (v?.id) brouillon('variante', v.id, `créée sur le calepinage ${idVariantesRail}`)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      await cliquer('[data-testid="cal-etape-documents"]')
      const panneau = page.locator('[data-testid="cal-etape-documents-ecran"], [data-testid="cal-documents-expert"]').first()
      await panneau.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
      const m = await panneau.evaluate((el) => {
        const b = el.getBoundingClientRect()
        return { haut: Math.round(b.top), bas: Math.round(b.bottom), fenetre: window.innerHeight }
      }).catch(() => null)
      if (!m) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'panneau Documents introuvable après le clic sur le rail' }
      return { verdict: m.haut < m.fenetre && m.bas > 0 ? 'PASS' : 'FAIL', texte_lu: `panneau Documents : haut ${m.haut} px, bas ${m.bas} px, fenêtre ${m.fenetre} px ; adresse ${page.url().replace(/^https?:\/\/[^/]+/, '')}` }
    })
  })

  // ---- ACAL1738 (dernier) : « Générer le devis » sans facture : on ouvre le cadre, on ne confirme JAMAIS ----
  await preuve('ACAL1738', 'Documents (lead sans facture) : le cadre « Confirmer et générer » dit la phrase une seule fois (ni bannière, ni sous-ligne, ni toast)', async () => {
    if (!ecritures) return refuse
    if (idSansFacture === null) return absent('lead_sans_facture', 'CALEPINAGE_SANS_FACTURE', 'ACAL1738')
    return ecriture('ACAL1738 : ouvrir « Générer le devis » (sans confirmer)', async () => {
      await aller(idSansFacture, '?onglet=documents')
      const bouton = page.locator('[data-testid="cal-etape-documents-devis"] [data-testid="cal-generer-devis"], [data-testid="cal-generer-devis"]').first()
      if (!await bouton.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Générer le devis » absent' }
      await cliquer(bouton)
      const cadre = await lire('[data-testid="cal-devis-confirmation-taille"]', { delai: 12_000 })
      if (cadre === null) {
        const lie = await lire('[data-testid="cal-devis-lie-lien"], [data-testid^="cal-ouvrir-devis"]', { delai: 2_000 })
        if (lie) brouillon('devis', '?', `créé par « Générer le devis » du calepinage ${idSansFacture} (le cadre de confirmation était attendu)`)
        return { verdict: 'NON_PROUVE', texte_lu: lie, note: 'cadre « Confirmer et générer » non affiché (le lead a une facture, ou un devis a été créé : vérifier les brouillons)' }
      }
      await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
      const page_ = (await lire('body')) || ''
      const phrase = /Aucune facture ni taille souhait[ée]e sur le lead/i
      const occurrences = (page_.match(new RegExp(phrase.source, 'gi')) || []).length
      return { verdict: phrase.test(cadre) && occurrences === 1 ? 'PASS' : 'FAIL', texte_lu: `cadre : ${cadre.slice(0, 240)} ; phrase lue ${occurrences} fois dans la page entière`, note: 'le bouton de confirmation n\'est jamais cliqué' }
    })
  })
  await capture('fin-ecritures')
})
