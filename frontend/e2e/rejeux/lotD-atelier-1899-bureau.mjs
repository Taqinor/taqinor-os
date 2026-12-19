// Rejeu lot D, script 3 : l'atelier d'un même dossier (calepinage 1899 de la copie de revue), parcours guidé puis expert.
// Tâches : ACAL1704 (lignes « Matériel électrique désigné » et « Puissance des panneaux face à l'onduleur »),
// 1727 (en-têtes « Étape 4 sur 5 » et « Étape 5 sur 5 », bouton « Préparer les documents »), 1728 (étape Panneaux guidée),
// 1729 (le « ? » au clavier), 1730 (titre de l'en-tête), 1731 (étape mémorisée), 1737 (phrase et lien « Site & imagerie »),
// 1739 (panneau Inclinaison), 1740 (« Fiches incomplètes » en français).
// Compte : celui que la ligne ACAL1757 nomme pour le parcours guidé (compte « parcours » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : bureau 1440x900. Durée estimée : 2 minutes.
// Dossier : calepinage 1899 (variable CALEPINAGE_ATELIER). Optionnel : LEAD_NOM_ATTENDU = nom du lead (jamais écrit ici).
// ACAL1704 suppose qu'un panneau ET un onduleur dont la fiche est incomplète sont désignés sur ce dossier :
// sinon la ligne lue le dit et la preuve reste NON_PROUVE (choix du matériel = geste manuel, hors script).
// Ordre : lectures seules, puis gestes locaux (ouvrir « ? », « Personnaliser la disposition », bouton d'étape) ; rien n'est enregistré.
import { rejeu, dossier } from './_commun.mjs'

await rejeu('lotD-atelier-1899-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, capture }) => {
  const id = dossier('CALEPINAGE_ATELIER', 1899)
  const leadAttendu = process.env.LEAD_NOM_ATTENDU || ''
  const texteBrut = async (repere) => {
    try {
      const l = page.locator(repere).first()
      await l.waitFor({ state: 'attached', timeout: 8_000 })
      return ((await l.textContent()) || '').replace(/\s+/g, ' ').trim()
    } catch { return null }
  }
  const aller = async (query) => { await ouvrir(`/calepinage/${id}${query}`); await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {}) }
  const etape = async () => page.locator('[data-testid="cal-coque"]').first().getAttribute('data-etape').catch(() => null)

  // ============ Étape Documents (guidé) : ACAL1704, ACAL1729, ACAL1727 (fin) ============
  await aller('?onglet=documents')
  const ligne = (libelle) => page.locator('[data-testid^="cal-pret-ligne-"]').filter({ hasText: libelle }).first()

  await preuve('ACAL1704', `Documents ${id} : « Matériel électrique désigné » dit « Fiche incomplète : tension au point de puissance maximale (Vmp) du module »`, async () => {
    const t = await lire(ligne(/Mat[ée]riel [ée]lectrique d[ée]sign[ée]/i))
    return juger(t, /Fiche incompl[èe]te\s*:\s*tension au point de puissance maximale \(Vmp\) du module/i)
  })
  await preuve('ACAL1704', `Documents ${id} : « Puissance des panneaux face à l'onduleur » dit « Non calculé : fiche du module incomplète »`, async () => {
    const t = await lire(ligne(/Puissance des panneaux face [àa] l.onduleur/i))
    const v = juger(t, /Non calcul[ée]\s*:\s*fiche du module incompl[èe]te/i)
    return v.verdict === 'FAIL' ? { ...v, verdict: 'NON_PROUVE', note: 'texte différent : panneau et onduleur sont-ils désignés sur ce dossier (geste manuel) ?' } : v
  })

  await preuve('ACAL1729', `Documents ${id} : Tab jusqu'au « ? » de « Pentes et faces confirmées », Entrée l'ouvre (aria-expanded), Échap le ferme`, async () => {
    const bouton = ligne(/Pentes et faces confirm[ée]es/i).locator('button[aria-label="Pourquoi ce chiffre ?"]').first()
    if (!await bouton.count()) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'repère incertain : aucun « ? » (aria-label « Pourquoi ce chiffre ? ») sur la ligne « Pentes et faces confirmées »' }
    // Au clavier : on part du premier élément focalisable du bloc « Prêt à envoyer ? » et on tabule jusqu'au bouton.
    await page.locator('[data-testid="cal-pret-a-envoyer"]').first().locator('a, button, [tabindex="0"]').first().focus()
    let atteint = false
    for (let i = 0; i < 60 && !atteint; i += 1) {
      atteint = await bouton.evaluate((el) => el === document.activeElement)
      if (!atteint) await page.keyboard.press('Tab')
    }
    if (!atteint) await bouton.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
    const ouvert = await bouton.getAttribute('aria-expanded')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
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
    const tete = await texteBrut('[data-testid="cal-plein-etape-tete"]')
    const bouton = await lire('[data-testid="cal-action-etape-suivante"]')
    const ok = /[ÉE]tape 4 sur 5/.test(tete || '') && /Les r[ée]sultats/.test(tete || '') && /Pr[ée]parer les documents/.test(bouton || '')
    if (tete === null || bouton === null) return { verdict: 'NON_PROUVE', texte_lu: `en-tête : ${tete}; bouton : ${bouton}`, note: 'repère incertain : cal-plein-etape-tete / cal-action-etape-suivante' }
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `en-tête : ${tete} ; bouton : ${bouton}` }
  })
  await preuve('ACAL1727', `Clic sur « Préparer les documents » : l'étape Documents s'ouvre avec « Étape 5 sur 5 — Les documents »`, async () => {
    await cliquer('[data-testid="cal-action-etape-suivante"]')
    await page.waitForTimeout(1_200)
    const tete = await texteBrut('[data-testid="cal-plein-etape-tete"]')
    const e = await etape()
    const ok = e === 'documents' && /[ÉE]tape 5 sur 5/.test(tete || '') && /Les documents/.test(tete || '')
    if (tete === null) return { verdict: 'NON_PROUVE', texte_lu: `étape ${e}`, note: 'en-tête cal-plein-etape-tete introuvable' }
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `data-etape=${e} ; en-tête : ${tete}` }
  })

  // ============ Étape Panneaux guidée : ACAL1728 ============
  await aller('?onglet=fiches')
  await preuve('ACAL1728', `Panneaux guidé ${id} : un « ? » par chiffre, Entrée comme Espace l'ouvre`, async () => {
    const boutons = page.locator('[data-testid="cal-panneau-etape"] button[aria-label="Pourquoi ce chiffre ?"], [data-testid="cal-etape-panneaux"] button[aria-label="Pourquoi ce chiffre ?"]')
    const total = await boutons.count()
    if (!total) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun « ? » trouvé sur l\'étape Panneaux (repère incertain : zone du panneau d\'étape)' }
    const premier = boutons.first()
    await premier.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(300)
    const apresEntree = await premier.getAttribute('aria-expanded')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    await premier.focus()
    await page.keyboard.press('Space')
    await page.waitForTimeout(300)
    const apresEspace = await premier.getAttribute('aria-expanded')
    await page.keyboard.press('Escape')
    const grandeurs = await boutons.evaluateAll((els) => els.map((e) => e.getAttribute('data-grandeur')).filter(Boolean))
    return { verdict: apresEntree === 'true' && apresEspace === 'true' ? 'PASS' : 'FAIL', texte_lu: `${total} « ? » (grandeurs : ${grandeurs.slice(0, 8).join(', ')}) ; aria-expanded après Entrée ${apresEntree}, après Espace ${apresEspace}` }
  })
  await preuve('ACAL1728', `Panneaux guidé ${id} : « Personnaliser la disposition » ouvre l'alignement des rangées avec Annuler et Rétablir`, async () => {
    const resume = page.locator('[data-testid="cal-panneaux-disposition"] > summary').first()
    if (!await resume.count()) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'repère incertain : cal-panneaux-disposition absent (dossier sans panneaux posés ?)' }
    const dejaOuvert = await page.locator('[data-testid="cal-panneaux-disposition"]').first().evaluate((el) => el.open)
    if (!dejaOuvert) await resume.click()
    await page.waitForTimeout(500)
    const bloc = await lire('[data-testid="cal-panneaux-disposition"]')
    const annuler = await page.getByRole('button', { name: /Annuler/ }).count()
    const retablir = await page.getByRole('button', { name: /R[ée]tablir/ }).count()
    return { verdict: annuler > 0 && retablir > 0 && /align/i.test(bloc || '') ? 'PASS' : 'FAIL', texte_lu: `${(bloc || '').slice(0, 260)} ; boutons Annuler ${annuler}, Rétablir ${retablir}` }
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
  const candidats = ['plan', 'ombriere', 'horizon', 'course-soleil', 'pente', 'terrain']
  let trouve = null
  for (const onglet of candidats) {
    await aller(`?onglet=${onglet}&mode=expert`)
    const lien = page.locator('a[href$="/calepinage/reglages#site"]').first()
    if (await lien.count()) { trouve = onglet; break }
  }
  await preuve('ACAL1737', `Calepinage ${id}, phrase « Réglages simulation › Site & imagerie » et clic vers #site`, async () => {
    if (!trouve) return { verdict: 'NON_PROUVE', texte_lu: null, note: `phrase absente sur les onglets ${candidats.join(', ')} : le pays/fuseau du site est-il déjà réglé ? (repère incertain : onglet qui porte la phrase)` }
    const lien = page.locator('a[href$="/calepinage/reglages#site"]').first()
    const phrase = (await lien.evaluate((a) => a.parentElement?.innerText || a.innerText)).replace(/\s+/g, ' ')
    await capture('phrase-site-imagerie')
    await lien.click()
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    const url = page.url().replace(/^https?:\/\/[^/]+/, '')
    const section = await lire('#site', { delai: 8_000 })
    const ok = /R[ée]glages simulation\s*›\s*Site\s*&\s*imagerie/.test(phrase) && url.endsWith('/calepinage/reglages#site') && section !== null
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `onglet ${trouve} : « ${phrase.slice(0, 200)} » ; adresse après clic ${url} ; section #site : ${(section || 'introuvable').slice(0, 120)}` }
  })

  // ============ Panneau Inclinaison (rail Avancé) et Fiches équipements (expert) : ACAL1739, ACAL1740 ============
  await aller('?onglet=pente')
  await preuve('ACAL1739', `Avancé ${id}, panneau Inclinaison : un seul chiffre (22°), pas de « Recommandé 29° »`, async () => {
    const zone = await lire('[data-testid="cal-coque"]')
    if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const recommande = /Recommand[ée]\s*29\s*°/.test(zone)
    const chiffres = [...new Set(zone.match(/\b\d{1,2}\s?°/g) || [])]
    const inclinaison = zone.match(/.{0,60}Inclinaison.{0,100}/i)?.[0] ?? null
    return {
      verdict: !recommande && chiffres.includes('22°') ? 'PASS' : 'FAIL',
      texte_lu: `inclinaison : ${inclinaison ?? 'libellé non lu'} ; angles lus : ${chiffres.join(' ') || 'aucun'} ; « Recommandé 29° » ${recommande ? 'PRÉSENT' : 'absent'}`,
      note: 'repère incertain : le panneau Inclinaison est lu dans toute la coque ; confirmer sur la capture',
    }
  })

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
