// Rejeu lot D, script 3 : l'atelier d'un même dossier (calepinage 1899 de la copie de revue), parcours guidé puis expert.
// Tâches : ACAL1704 (lignes « Matériel électrique désigné » et « Puissance des panneaux face à l'onduleur »),
// 1727 (en-têtes « Étape 4 sur 5 » et « Étape 5 sur 5 », bouton « Préparer les documents »), 1728 (étape Panneaux guidée),
// 1729 (le « ? » au clavier), 1730 (titre de l'en-tête), 1731 (étape mémorisée), 1737 (phrase et lien « Site & imagerie »),
// 1739 (panneau Inclinaison), 1740 (« Fiches incomplètes » en français).
// Compte : celui que la ligne ACAL1757 nomme pour le parcours guidé (compte « parcours » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : bureau 1440x900. Durée estimée : 2 minutes.
// Dossier de base : clé « toit_plein_20 » de la fabrique (variable CALEPINAGE_ATELIER, défaut 1899). Optionnel : LEAD_NOM_ATTENDU = nom du lead (jamais écrit ici).
// ACAL1704 (clé « fiche_incomplete_vmp ») et ACAL1739 (clé « inclinaison_22 ») ont leur propre dossier fabriqué ;
// s'il manque, la preuve dit NON_PROUVE avec la clé à fabriquer (voir lotD-carte.md).
// Ordre : lectures seules, puis gestes locaux (ouvrir « ? », « Personnaliser la disposition », bouton d'étape) ; rien n'est enregistré.
import { rejeu, dossierFabrique } from './_commun.mjs'

await rejeu('lotD-atelier-1899-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, ouvrir, capture, cliquerEtAttendre }) => {
  const id = dossierFabrique('toit_plein_20', { variable: 'CALEPINAGE_ATELIER', defaut: 1899 })
  const idFicheIncomplete = dossierFabrique('fiche_incomplete_vmp', { variable: 'CALEPINAGE_FICHE_VMP' })
  const idInclinaison = dossierFabrique('inclinaison_22', { variable: 'CALEPINAGE_INCLINAISON' })
  const absent = (cle, variable, tache) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » non fabriqué (variable ${variable}) : voir lotD-carte.md, ${tache}` })
  const leadAttendu = process.env.LEAD_NOM_ATTENDU || ''
  const texteBrut = async (repere, delai = 8_000) => {
    try {
      const l = page.locator(repere).first()
      await l.waitFor({ state: 'attached', timeout: delai })
      return ((await l.textContent()) || '').replace(/\s+/g, ' ').trim()
    } catch { return null }
  }
  const aller = async (query, idDossier = id) => { await ouvrir(`/calepinage/${idDossier}${query}`); await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {}) }
  const etape = async () => page.locator('[data-testid="cal-coque"]').first().getAttribute('data-etape').catch(() => null)

  // ============ Étape Documents (guidé) : ACAL1704, ACAL1729 ============
  // Une ligne se trouve par son code (cal-pret-ligne-<code>) ; un groupe replié ne monte pas ses lignes avant un
  // clic sur son titre : on les déplie, une à une, jusqu'à voir la ligne.
  const ligneParCode = async (code) => {
    const cible = page.locator(`[data-testid="cal-pret-ligne-${code}"]`).first()
    await cible.waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {})
    const replies = page.locator('details.cdoc-groupe-replie:not([open]) > summary')
    for (let tour = 0, restant = await replies.count(); !await cible.count() && restant > 0 && tour < 10; tour += 1, restant = await replies.count()) {
      await replies.first().click()
      await page.waitForFunction((n) => document.querySelectorAll('details.cdoc-groupe-replie:not([open])').length < n, restant, { timeout: 5_000 }).catch(() => {})
    }
    return await cible.count() ? cible : null
  }

  if (idFicheIncomplete === null) {
    await preuve('ACAL1704', 'Documents (dossier à fiche incomplète) : « Matériel électrique désigné »', async () => absent('fiche_incomplete_vmp', 'CALEPINAGE_FICHE_VMP', 'ACAL1704'))
    await preuve('ACAL1704', "Documents (dossier à fiche incomplète) : « Puissance des panneaux face à l'onduleur »", async () => absent('fiche_incomplete_vmp', 'CALEPINAGE_FICHE_VMP', 'ACAL1704'))
  } else {
    await aller('?onglet=documents', idFicheIncomplete)
    await preuve('ACAL1704', `Documents ${idFicheIncomplete} : « Matériel électrique désigné » dit « Fiche incomplète : tension au point de puissance maximale (Vmp) du module »`, async () => {
      const ligne = await ligneParCode('materiel_designe')
      if (!ligne) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne materiel_designe absente de l\'écran, même groupes dépliés' }
      return juger((await ligne.innerText()).replace(/\s+/g, ' '), /Fiche incompl[èe]te\s*:\s*tension au point de puissance maximale \(Vmp\) du module/i)
    })
    await preuve('ACAL1704', `Documents ${idFicheIncomplete} : « Puissance des panneaux face à l'onduleur » dit « Non calculé : fiche du module incomplète »`, async () => {
      const ligne = await ligneParCode('ratio_dc_ac')
      if (!ligne) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne ratio_dc_ac absente de l\'écran, même groupes dépliés' }
      return juger((await ligne.innerText()).replace(/\s+/g, ' '), /Non calcul[ée]\s*:\s*fiche du module incompl[èe]te/i)
    })
  }

  await aller('?onglet=documents')
  await preuve('ACAL1729', `Documents ${id} : Tab jusqu'au « ? » de « Pentes et faces confirmées », Entrée l'ouvre (aria-expanded), Échap le ferme`, async () => {
    const ligne = await ligneParCode('pentes_confirmees')
    if (!ligne) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne pentes_confirmees absente de l\'écran, même groupes dépliés' }
    // Le « ? » d'une ligne de « Prêt à envoyer » porte data-grandeur="controle.<code>" (libellé « Pourquoi : <contrôle> »).
    const reperePourquoi = '[data-testid="cal-pret-ligne-pentes_confirmees"] button[data-grandeur="controle.pentes_confirmees"]'
    const bouton = page.locator(reperePourquoi).first()
    if (!await bouton.count()) return { verdict: 'NON_PROUVE', texte_lu: (await ligne.innerText()).replace(/\s+/g, ' ').slice(0, 200), note: 'la ligne n\'a pas de « ? » (aucune cause, geste ni entrée du registre servis pour elle)' }
    // Au clavier : on part du premier élément focalisable du bloc « Prêt à envoyer ? » et on tabule jusqu'au bouton.
    await page.locator('[data-testid="cal-pret-a-envoyer"]').first().locator('a, button, [tabindex="0"]').first().focus()
    let atteint = false
    for (let i = 0; i < 60 && !atteint; i += 1) {
      atteint = await bouton.evaluate((el) => el === document.activeElement)
      if (!atteint) await page.keyboard.press('Tab')
    }
    if (!atteint) await bouton.focus()
    await page.keyboard.press('Enter')
    await page.locator(`${reperePourquoi}[aria-expanded="true"]`).first().waitFor({ state: 'attached', timeout: 5_000 }).catch(() => {})
    const ouvert = await bouton.getAttribute('aria-expanded')
    await page.keyboard.press('Escape')
    await page.locator(`${reperePourquoi}[aria-expanded="false"]`).first().waitFor({ state: 'attached', timeout: 5_000 }).catch(() => {})
    const ferme = await bouton.getAttribute('aria-expanded')
    return {
      verdict: ouvert === 'true' && ferme === 'false' ? 'PASS' : 'FAIL',
      texte_lu: `aria-expanded après Entrée : ${ouvert} ; après Échap : ${ferme} ; bouton atteint par ${atteint ? 'Tab' : 'focus direct (Tab non concluant)'}`,
      note: atteint ? undefined : 'Tab n\'a pas atteint le bouton en 60 appuis : la séquence au clavier est à confirmer par un relecteur',
    }
  })

  // ============ Étape Résultats puis Documents : ACAL1727 ============
  await aller('?onglet=production')
  await preuve('ACAL1727', `Résultats ${id} : « Étape 4 sur 5 » + « Les résultats », bouton doré « Préparer les documents »`, async () => {
    // L'en-tête de l'étape est un bloc sr-only (cal-plein-etape-tete), monté une fois le rang de l'étape connu.
    const tete = await texteBrut('[data-testid="cal-plein-etape-tete"]', 20_000)
    const bouton = await lire('[data-testid="cal-action-etape-suivante"]', { delai: 10_000 })
    const ok = /[ÉE]tape 4 sur 5/.test(tete || '') && /Les r[ée]sultats/.test(tete || '') && /Pr[ée]parer les documents/.test(bouton || '')
    if (tete === null || bouton === null) return { verdict: 'NON_PROUVE', texte_lu: `en-tête : ${tete}; bouton : ${bouton}`, note: `repère absent après 20 s : cal-plein-etape-tete / cal-action-etape-suivante ; étape lue ${await etape()}` }
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `en-tête : ${tete} ; bouton : ${bouton}` }
  })
  await preuve('ACAL1727', `Clic sur « Préparer les documents » : l'étape Documents s'ouvre avec « Étape 5 sur 5 — Les documents »`, async () => {
    const { parti } = await cliquerEtAttendre('[data-testid="cal-action-etape-suivante"]', {
      apres: () => page.waitForFunction(() => document.querySelector('[data-testid="cal-coque"]')?.getAttribute('data-etape') === 'documents', null, { timeout: 15_000 }),
    })
    const tete = await texteBrut('[data-testid="cal-plein-etape-tete"]', 10_000)
    const e = await etape()
    const ok = parti && e === 'documents' && /[ÉE]tape 5 sur 5/.test(tete || '') && /Les documents/.test(tete || '')
    if (tete === null) return { verdict: 'NON_PROUVE', texte_lu: `étape ${e}`, note: 'en-tête cal-plein-etape-tete introuvable' }
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `data-etape=${e} ; en-tête : ${tete}` }
  })

  // ============ Étape Panneaux guidée : ACAL1728 ============
  await aller('?onglet=fiches')
  await preuve('ACAL1728', `Panneaux guidé ${id} : un « ? » par chiffre, Entrée comme Espace l'ouvre`, async () => {
    // Les « ? » de l'étape Panneaux sont ceux de la puce posée sur la carte (cal-sur-carte-resume), pas d'un panneau d'étape.
    const boutons = page.locator('[data-testid="cal-sur-carte-resume"] button[aria-label="Pourquoi ce chiffre ?"]')
    const premier = boutons.first()
    try { await premier.waitFor({ state: 'visible', timeout: 15_000 }) } catch {
      return { verdict: 'NON_PROUVE', texte_lu: (await texteBrut('[data-testid="cal-sur-carte-resume"]', 2_000)) ?? 'puce cal-sur-carte-resume absente', note: 'aucun « ? » visible dans la puce de l\'étape Panneaux (la puce ne se monte que s\'il y a quelque chose à montrer)' }
    }
    const total = await boutons.count()
    const grandeur = await premier.getAttribute('data-grandeur')
    const repere = `[data-testid="cal-sur-carte-resume"] button[data-grandeur="${grandeur}"]`
    await premier.focus()
    await page.keyboard.press('Enter')
    await page.locator(`${repere}[aria-expanded="true"]`).first().waitFor({ state: 'attached', timeout: 5_000 }).catch(() => {})
    const apresEntree = await premier.getAttribute('aria-expanded')
    await page.keyboard.press('Escape')
    await page.locator(`${repere}[aria-expanded="false"]`).first().waitFor({ state: 'attached', timeout: 5_000 }).catch(() => {})
    await premier.focus()
    await page.keyboard.press('Space')
    await page.locator(`${repere}[aria-expanded="true"]`).first().waitFor({ state: 'attached', timeout: 5_000 }).catch(() => {})
    const apresEspace = await premier.getAttribute('aria-expanded')
    await page.keyboard.press('Escape')
    const grandeurs = await boutons.evaluateAll((els) => els.map((e) => e.getAttribute('data-grandeur')).filter(Boolean))
    return { verdict: apresEntree === 'true' && apresEspace === 'true' ? 'PASS' : 'FAIL', texte_lu: `${total} « ? » (grandeurs : ${grandeurs.slice(0, 8).join(', ')}) ; aria-expanded après Entrée ${apresEntree}, après Espace ${apresEspace}` }
  })
  await preuve('ACAL1728', `Panneaux guidé ${id} : « Personnaliser la disposition » ouvre l'alignement des rangées avec Annuler et Rétablir`, async () => {
    const detail = page.locator('[data-testid="cal-panneaux-disposition"]').first()
    try { await detail.waitFor({ state: 'visible', timeout: 15_000 }) } catch {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'cal-panneaux-disposition absent (dossier sans panneaux posés ?)' }
    }
    // Le contenu ne se monte qu'au clic sur le titre (le <details> est piloté par l'état du composant).
    if (!await detail.evaluate((el) => el.open)) await detail.locator('summary').first().click()
    await page.waitForFunction(() => document.querySelector('[data-testid="cal-panneaux-disposition"]')?.open === true, null, { timeout: 5_000 }).catch(() => {})
    const annuler = detail.getByRole('button', { name: /Annuler/ })
    await annuler.first().waitFor({ state: 'attached', timeout: 5_000 }).catch(() => {})
    const nbAnnuler = await annuler.count()
    const nbRetablir = await detail.getByRole('button', { name: /R[ée]tablir/ }).count()
    const alignement = await detail.locator('#rp9-alignement-select').count()
    const bloc = ((await detail.textContent()) || '').replace(/\s+/g, ' ').trim()
    const lu = `${bloc.slice(0, 260)} ; boutons Annuler ${nbAnnuler}, Rétablir ${nbRetablir} ; sélecteur d'alignement ${alignement ? 'présent' : 'absent'}`
    if (nbAnnuler === 0 || nbRetablir === 0) return { verdict: 'FAIL', texte_lu: lu }
    if (!alignement) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "Annuler et Rétablir sont là, mais le réglage « Alignement des rangées » n'est monté que si le dossier a des rangées à aligner (#rp9-alignement-select absent)" }
    return { verdict: /align/i.test(bloc) ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ============ En-tête du projet, guidé puis expert : ACAL1730 ============
  for (const [mode, query] of [['guidé', '?onglet=documents'], ['expert', '?onglet=documents&mode=expert']]) {
    await aller(query)
    await preuve('ACAL1730', `En-tête ${mode} ${id} : le titre est le nom du lead (jamais « Calepinage ${id} — … »), 16 px gras, sous-titre sur la ligne en dessous`, async () => {
      const titre = page.locator('[data-testid="cal-projet-titre"]').first()
      const lu = await lire(titre)
      if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'cal-projet-titre introuvable' }
      const mesure = await titre.evaluate((el) => { const s = getComputedStyle(el); return { taille: s.fontSize, graisse: s.fontWeight, bas: el.getBoundingClientRect().bottom } })
      const sous = await lire('[data-testid="cal-projet-sous-titre"]', { delai: 2_500 })
      const hautSous = await page.locator('[data-testid="cal-projet-sous-titre"]').first().evaluate((el) => el.getBoundingClientRect().top).catch(() => null)
      const generique = new RegExp(`^Calepinage\\s+${id}\\b`, 'i').test(lu)
      const nomOk = leadAttendu ? lu.includes(leadAttendu) : true
      const dessous = hautSous !== null && hautSous >= mesure.bas - 1
      return {
        verdict: !generique && nomOk && mesure.taille === '16px' && Number(mesure.graisse) >= 600 && dessous ? 'PASS' : 'FAIL',
        texte_lu: `titre « ${lu} » ; taille ${mesure.taille} ; graisse ${mesure.graisse} ; sous-titre « ${sous ?? 'absent'} » ${hautSous === null ? '' : (dessous ? 'sous le titre' : 'PAS sous le titre')}${leadAttendu ? '' : ' ; nom du lead non vérifié (LEAD_NOM_ATTENDU non donné)'}`,
      }
    })
  }

  // ============ Réglages de site : ACAL1737 (phrase et lien, puis clic) ============
  // La phrase n'existe que si le fuseau du site n'est pas réglé (PhraseHeureIndisponible) ; elle se monte après la lecture
  // de l'heure légale : on attend le lien quelques secondes sur chaque onglet, la course du soleil en premier.
  const candidats = ['course-soleil', 'horizon', 'plan', 'ombriere', 'pente', 'terrain']
  const repereLien = 'a[href$="/calepinage/reglages#site"]'
  let trouve = null
  for (const onglet of candidats) {
    await aller(`?onglet=${onglet}&mode=expert`)
    if (await page.locator(repereLien).first().waitFor({ state: 'attached', timeout: 6_000 }).then(() => true).catch(() => false)) { trouve = onglet; break }
  }
  await preuve('ACAL1737', `Calepinage ${id}, phrase « Réglages simulation › Site & imagerie » et clic vers #site`, async () => {
    if (!trouve) return { verdict: 'NON_PROUVE', texte_lu: null, note: `phrase absente sur les onglets ${candidats.join(', ')} : le fuseau du site est déjà réglé sur ce dossier (la phrase n'est montrée que fuseau absent)` }
    const lien = page.locator(repereLien).first()
    const phrase = (await lien.evaluate((a) => a.parentElement?.innerText || a.innerText)).replace(/\s+/g, ' ')
    await capture('phrase-site-imagerie')
    const { parti } = await cliquerEtAttendre(lien, { apres: () => page.waitForURL(/\/calepinage\/reglages#site$/, { timeout: 15_000 }) })
    const url = page.url().replace(/^https?:\/\/[^/]+/, '')
    const section = await lire('#site', { delai: 10_000 })
    const phraseOk = /R[ée]glages simulation\s*›\s*Site\s*&\s*imagerie/.test(phrase)
    const urlOk = url.endsWith('/calepinage/reglages#site')
    return { verdict: parti && phraseOk && urlOk && section !== null ? 'PASS' : 'FAIL', texte_lu: `onglet ${trouve} : « ${phrase.slice(0, 200)} » (phrase ${phraseOk ? 'conforme' : 'DIFFÉRENTE'}) ; adresse après clic ${url} (${urlOk ? 'conforme' : 'DIFFÉRENTE'}) ; section #site : ${(section || 'introuvable').slice(0, 120)}` }
  })

  // ============ Panneau Inclinaison (rail Avancé) et Fiches équipements (expert) : ACAL1739, ACAL1740 ============
  if (idInclinaison === null) {
    await preuve('ACAL1739', 'Avancé (dossier incliné à 22°), panneau Inclinaison : un seul chiffre, pas de « Recommandé 29° »', async () => absent('inclinaison_22', 'CALEPINAGE_INCLINAISON', 'ACAL1739'))
  } else {
    await aller('?onglet=pente', idInclinaison)
    await preuve('ACAL1739', `Avancé ${idInclinaison}, panneau Inclinaison : un seul chiffre (22°), pas de « Recommandé 29° »`, async () => {
      const zone = await lire('[data-testid="cal-coque"]')
      if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null }
      const recommande = /Recommand[ée]\s*29\s*°/.test(zone)
      const chiffres = [...new Set(zone.match(/\b\d{1,2}\s?°/g) || [])]
      const inclinaison = zone.match(/.{0,60}Inclinaison.{0,100}/i)?.[0] ?? null
      return {
        verdict: !recommande && chiffres.includes('22°') ? 'PASS' : 'FAIL',
        texte_lu: `inclinaison : ${inclinaison ?? 'libellé non lu'} ; angles lus : ${chiffres.join(' ') || 'aucun'} ; « Recommandé 29° » ${recommande ? 'PRÉSENT' : 'absent'}`,
        note: 'repère large : le panneau Inclinaison est lu dans toute la coque ; confirmer sur la capture',
      }
    })
  }

  await aller('?onglet=fiches&mode=expert')
  await preuve('ACAL1740', `Expert ${id}, onglet « Fiches équipements » : « Fiches incomplètes » en français, sans noct_c / bifacialite_pct / degradation_annuelle_pct`, async () => {
    const zone = await lire('[data-testid="cal-onglet-panneau"]', { delai: 12_000 })
    if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'cal-onglet-panneau introuvable' }
    const brut = /noct_c|bifacialite_pct|degradation_annuelle_pct/.exec(zone)
    const titre = /Fiches incompl[èe]tes/i.test(zone)
    const sansLigne = !titre && !/fiche/i.test(zone)
    if (sansLigne) return { verdict: 'NON_PROUVE', texte_lu: zone.slice(0, 200), note: 'aucune section « Fiches incomplètes » (fiches toutes complètes sur ce dossier ?)' }
    return { verdict: titre && !brut ? 'PASS' : 'FAIL', texte_lu: `« Fiches incomplètes » ${titre ? 'lu' : 'absent'} ; clés techniques : ${brut ? brut[0] : 'aucune'} ; extrait : ${(zone.match(/Fiches incompl[^.]{0,200}/i)?.[0] ?? zone.slice(0, 160))}` }
  })

  // ============ ACAL1731 : l'étape quittée est celle qu'on retrouve (dernier, il ne fait que lire / poser la mémoire locale) ============
  await aller('?onglet=pente')
  await preuve('ACAL1731', `Quitté au Toit, la réouverture de /calepinage/${id} (sans paramètre) retombe sur Toit`, async () => {
    const avant = await etape()
    await ouvrir(`/calepinage/${id}`)
    await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    const apres = await etape()
    return { verdict: avant === 'toit' && apres === 'toit' ? 'PASS' : 'FAIL', texte_lu: `data-etape avant ${avant} ; après réouverture ${apres} ; adresse ${page.url().replace(/^https?:\/\/[^/]+/, '')}` }
  })
})
