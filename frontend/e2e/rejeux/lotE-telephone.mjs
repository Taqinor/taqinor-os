// Lot E — le téléphone : liste, relevé de visite, vue client et atelier, en 390 × 844 (et 390 × 664 pour la liste et
// le refus du relevé), tactile. À lancer avec NAVIGATEUR=webkit (les preuves ACAL1811, 1812, 1814, 1816, 1817,
// 1818, 1819 sont des preuves « WebKit iPhone » ; le socle n'émule pas `isMobile`, seulement le toucher).
// Compte de revue de la société d'essai (celui des calepinages 2004, 2013, 2030 de la ligne 1915 du plan).
//
// Dossier : CALEPINAGE_RELEVE (défaut 2004 : 2 pans, 2 obstacles, 11 panneaux ; un pan dessiné, ce qu'exige
//           l'écriture de l'orientation tapée). La liste doit compter plusieurs dizaines de calepinages (107 dans la
//           copie de revue citée par ACAL1819).
// Rejoue : ACAL1811, ACAL1812 (refus : la boussole est SIMULÉE par le script, aucune écriture), ACAL1814, ACAL1816,
//          ACAL1817 (colonne unique à 390), ACAL1818, ACAL1819, planches Telephone et TelephoneClient de ACAL1841.
// Ordre : lectures, puis le refus du relevé (état local seulement, brouillon de téléphone effacé ensuite), puis, EN DERNIER,
//   les deux gestes qui ENREGISTRENT sur le calepinage de la revue :
//     — ACAL1814 : « Terminer le relevé » avec une orientation de 160° tapée (écrit un relevé et l'orientation du pan),
//     — ACAL1816 : 10 visées d'horizon à 0° de hauteur (profil plat) puis « Enregistrer le profil ».
//   Chacun est déclaré comme brouillon à la fin.
// Écritures : TOUT geste qui peut enregistrer (le clic « Terminer le relevé » compris, même pour provoquer un refus)
//   passe par `ecriture()` du socle ; sous `SANS_ECRITURE=1` la preuve correspondante rend NON_PROUVE, rien n'est cliqué.
//   Le script ne lit pas lui-même la variable d'environnement. Le refus est de plus joué avec les écritures de la page
//   interceptées (aucune ne part, une tentative est comptée et fait échouer la preuve).
import { rejeu, dossierFabrique } from './_commun.mjs'
import { atelier, attendreEcran, boite, debordement, dire, planche } from './lotE-outils.mjs'

// Calepinage de revue avec un pan dessiné (ce qu'exige l'écriture de l'orientation tapée) ; clé de la fabrique : releve_visite.
const RELEVE = dossierFabrique('releve_visite', { variable: 'CALEPINAGE_RELEVE', defaut: 2004 })
const T664 = { width: 390, height: 664 }
const T844 = { width: 390, height: 844 }

await rejeu('lotE-telephone', { taille: 'telephone', tactile: true }, async (o) => {
  const { page, preuve, lire, cliquer, ecriture } = o
  if (RELEVE === null) {
    await preuve('ACAL1812', 'téléphone : dossier de relevé', async () => ({
      verdict: 'NON_PROUVE', texte_lu: null, note: 'dossier « releve_visite » absent : lancer fabrique-dossiers.mjs' }))
    return
  }

  const BLOCS_RELEVE = {
    projet: '[data-testid="releve-projet"]', carte: '[data-testid="releve-carte-toit"]', mesures: '[data-testid="releve-mesures"]',
    pied: '.cal-tel-pied',
  }
  const ouvrirReleve = async () => { await o.ouvrir(`/calepinage/${RELEVE}/releve`); await attendreEcran(page, { repere: '[data-testid="releve-projet"]' }) }

  // ===== 1. Liste à 390 × 664 (ACAL1819) =====
  await o.changerTaille(T664)
  await o.ouvrir('/calepinage')
  await attendreEcran(page, { repere: '.cliste-carte' })
  await preuve('ACAL1819', 'liste à 390×664 : le nom de la première carte passe sous le pli, carte haute ≤ 300 px', async () => {
    const carte = await boite(page, '.cliste-carte')
    const nom = await boite(page, '.cliste-nom')
    const compteur = await lire('[data-testid="liste-compteur"]')
    if (!carte || !nom) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'première carte introuvable' }
    return { verdict: nom.y + nom.h <= 664 && carte.y <= 300 ? 'PASS' : 'FAIL',
      texte_lu: `compteur « ${compteur} » ; première carte à y ${carte.y} (${carte.l}×${carte.h}) ; son nom à y ${nom.y}, bas ${nom.y + nom.h} px pour une fenêtre de 664 px` }
  })
  await preuve('ACAL1819', 'liste : bouton « + » 44×44, recherche et « Filtres » sur une rangée', async () => {
    const plus = await boite(page, '.cliste-action')
    const recherche = await boite(page, '.cliste-recherche')
    const filtres = await boite(page, '[data-testid="acal957-filtres-basculer"]')
    if (!plus || !recherche || !filtres) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'élément introuvable' }
    const centre = (b) => b.y + b.h / 2
    const unRang = Math.abs(centre(recherche) - centre(filtres)) <= 12
    return { verdict: plus.l === 44 && plus.h === 44 && unRang ? 'PASS' : 'FAIL',
      texte_lu: `« + » ${plus.l}×${plus.h} px ; recherche à y ${recherche.y} (h ${recherche.h}) ; « Filtres » à y ${filtres.y} (${filtres.l}×${filtres.h})` }
  })
  await preuve('ACAL1819', 'liste : les puces d\'état sont derrière « Filtres » (repliées au départ)', async () => {
    const etat = await page.evaluate(() => {
      const bouton = document.querySelector('[data-testid="acal957-filtres-basculer"]')
      const puces = document.querySelector('[data-testid="cal-liste-filtres-etat"]')
      const visible = puces ? puces.getBoundingClientRect().width > 0 && puces.getBoundingClientRect().height > 0 : false
      return { aria: bouton?.getAttribute('aria-expanded') ?? null, puces: !!puces, visible }
    })
    if (etat.aria === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: etat.aria === 'false' ? 'PASS' : 'FAIL', texte_lu: `aria-expanded = ${etat.aria} ; puces d'état présentes : ${etat.puces}, visibles : ${etat.visible}`, note: 'repère incertain : les puces d\'état (cal-liste-filtres-etat) peuvent rester visibles hors du tiroir « Filtres »' }
  })

  // ===== 2. Relevé à 390 × 844 : planche Telephone, ACAL1811, ACAL1817 =====
  await o.changerTaille(T844)
  await ouvrirReleve()
  await planche(o, 'Telephone', { blocs: BLOCS_RELEVE })
  await preuve('ACAL1817', '390 px inchangé : colonne unique, barre du pied sur toute la largeur', async () => {
    const carte = await boite(page, '[data-testid="releve-carte-toit"]')
    const mesures = await boite(page, '[data-testid="releve-mesures"]')
    const pied = await boite(page, '.cal-tel-pied')
    if (!carte || !mesures || !pied) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'élément introuvable' }
    const empile = mesures.y >= carte.y + carte.h - 2 || Math.abs(mesures.x - carte.x) <= 4
    return { verdict: empile && pied.l === 390 ? 'PASS' : 'FAIL', texte_lu: `carte ${carte.x},${carte.y} ${carte.l}×${carte.h} ; mesures ${mesures.x},${mesures.y} ${mesures.l}×${mesures.h} ; pied ${pied.l} px de large` }
  })
  await preuve('ACAL1811', '« Voir en 3D » mène à la vue client, « Retour au relevé » revient au relevé', async () => {
    const lien = page.getByTestId('releve-voir-3d')
    const href = await lien.getAttribute('href').catch(() => null)
    if (!href) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'lien « Voir en 3D » introuvable' }
    await cliquer(lien)
    await page.waitForURL(/\/client/, { timeout: 15_000 }).catch(() => {})
    const aller = page.url().replace(/^https?:\/\/[^/]+/, '')
    await attendreEcran(page, { repere: '[data-testid="client-projet"]' })
    const retour = page.getByTestId('client-retour-releve')
    const present = await retour.isVisible().catch(() => false)
    if (!present) return { verdict: 'NON_PROUVE', texte_lu: `aller : ${href} → ${aller}`, note: 'lien « Retour au relevé » introuvable (repère client-retour-releve absent)' }
    await retour.click()
    await page.waitForURL(/\/releve/, { timeout: 15_000 }).catch(() => {})
    const revenu = page.url().replace(/^https?:\/\/[^/]+/, '')
    return { verdict: /\/client/.test(aller) && /\/releve/.test(revenu) ? 'PASS' : 'FAIL', texte_lu: `aller : ${href} → ${aller} ; retour → ${revenu}` }
  })

  // ===== 3. Vue client à 390 × 844 : planche TelephoneClient, ACAL1818 =====
  await o.ouvrir(`/calepinage/${RELEVE}/client`)
  await attendreEcran(page, { repere: '[data-testid="client-projet"]' })
  await planche(o, 'TelephoneClient', { blocs: { projet: '[data-testid="client-projet"]', tuiles: '[data-testid="client-tuiles"]', pied: '.cal-tel-pied' } })
  await preuve('ACAL1818', 'vue client : la zone de toucher du curseur d\'heure fait au moins 44 px de haut', async () => {
    const b = await boite(page, '.cal-pan-heure')
    if (!b) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'curseur d\'heure introuvable' }
    return { verdict: b.h >= 44 ? 'PASS' : 'FAIL', texte_lu: `curseur « Heure du soleil » ${b.l}×${b.h} px à y ${b.y}` }
  })
  await atelier(o, RELEVE, 'panneaux')
  await preuve('ACAL1818', 'étape Panneaux : la zone de toucher du curseur d\'heure fait au moins 44 px de haut', async () => {
    const b = await boite(page, '.cal-pan-heure')
    if (!b) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'curseur d\'heure introuvable à 390 px (repli du panneau ?)' }
    return { verdict: b.h >= 44 ? 'PASS' : 'FAIL', texte_lu: `curseur « Heure du soleil » ${b.l}×${b.h} px à y ${b.y}` }
  })


  // ===== 4. Relevé à 390 × 664 : le refus (ACAL1812) =====
  await o.changerTaille(T664)
  await ouvrirReleve()
  await page.getByTestId('releve-pente-bouton').click().catch(() => {})
  const pente = page.getByTestId('releve-pente-main')
  const penteLue = await pente.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
  if (penteLue) await pente.fill('22')
  // La boussole : le navigateur sans capteur n'en a pas ; le script en simule une (événements `deviceorientation`).
  await page.evaluate(() => {
    if (!window.DeviceOrientationEvent) window.DeviceOrientationEvent = function DeviceOrientationEvent() {}
    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') window.DeviceOrientationEvent.requestPermission = async () => 'granted'
    window.__capteurTest = setInterval(() => {
      const e = new Event('deviceorientation')
      Object.assign(e, { alpha: 200, beta: 80, gamma: 0 })
      window.dispatchEvent(e)
    }, 100)
  })
  await page.getByTestId('releve-orientation-bouton').click().catch(() => {})
  // Le champ de précision n'apparaît que lorsque la boussole a rendu un azimut : on l'attend, on ne temporise pas.
  const champPrecision = page.getByTestId('releve-precision')
  const precision = await champPrecision.first().waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false)
  await page.evaluate(() => clearInterval(window.__capteurTest))
  // Précision déjà remplie ⇒ « Terminer » enregistrerait : on ne clique pas, la preuve le dit.
  const precisionVide = precision && await page.evaluate(() => {
    const e = document.querySelector('[data-testid="releve-precision"], #releve-precision')
    const champ = e && (e.matches('input, select, textarea') ? e : e.querySelector('input, select, textarea'))
    return !champ || champ.value === ''
  })
  await preuve('ACAL1812', 'le refus s\'affiche au-dessus du pied, en entier, et le champ fautif prend le focus', async () => {
    if (!precision) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'refus non provoqué : le champ de précision n\'est pas apparu (boussole simulée refusée par le navigateur ?) ; « Terminer » n\'a pas été cliqué' }
    if (!precisionVide) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'la précision est déjà remplie : « Terminer » enregistrerait, il n\'a pas été cliqué' }
    // « Terminer le relevé » peut enregistrer : le clic passe par `ecriture()` ; de plus les écritures de la page sont interceptées.
    return ecriture('« Terminer le relevé » sans précision de boussole (refus attendu)', async () => {
      const tentatives = []
      const garde = async (route) => {
        const requete = route.request()
        if (requete.method() === 'GET' || requete.method() === 'HEAD' || requete.method() === 'OPTIONS' || /\/(token|auth)\//.test(requete.url())) return route.fallback()
        tentatives.push(`${requete.method()} ${requete.url().replace(/^https?:\/\/[^/]+/, '')}`)
        return route.abort()
      }
      await page.route('**/api/**', garde)
      try {
        await page.getByTestId('releve-terminer').click()
        await page.getByTestId('releve-message').waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
        const r = await page.evaluate(() => {
          const m = document.querySelector('[data-testid="releve-message"]')
          if (!m) return null
          const b = m.getBoundingClientRect()
          const pied = document.querySelector('.cal-tel-pied')?.getBoundingClientRect()
          const actif = document.activeElement
          return { ton: m.getAttribute('data-ton'), texte: (m.textContent || '').trim(), haut: Math.round(b.top), bas: Math.round(b.bottom), piedHaut: pied ? Math.round(pied.top) : null,
            fenetre: window.innerHeight, focus: actif?.getAttribute('data-testid') || actif?.id || actif?.tagName }
        })
        if (tentatives.length) return { verdict: 'FAIL', texte_lu: `écritures tentées par « Terminer » : ${tentatives.join(' ; ')}`, note: 'le refus devait précéder toute requête' }
        if (!r) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun message affiché après « Terminer »' }
        const entier = r.haut >= 0 && r.bas <= r.fenetre && (r.piedHaut === null || r.bas <= r.piedHaut + 1)
        return { verdict: r.ton === 'refus' && entier && /releve-precision/.test(r.focus || '') ? 'PASS' : 'FAIL',
          texte_lu: `ton ${r.ton} ; message de ${r.haut} à ${r.bas} px (pied à ${r.piedHaut}, fenêtre ${r.fenetre}) ; focus sur « ${r.focus} » ; texte « ${r.texte.slice(0, 160)} »` }
      } finally {
        await page.unroute('**/api/**', garde)
      }
    })
  })
  await preuve('ACAL1812', 'la pente tapée reste lue « 22° · saisie à la main »', async () => {
    const t = await lire('[data-testid="releve-pente"]')
    if (t === null || !penteLue) return { verdict: 'NON_PROUVE', texte_lu: t, note: 'champ de pente à la main introuvable' }
    return { verdict: /22\s*°.*saisie à la main/.test(t) ? 'PASS' : 'FAIL', texte_lu: t }
  })
  // Le brouillon de téléphone de ce refus (pente 22°, boussole simulée) est effacé : il ne doit pas fausser la suite.
  await page.evaluate(() => {
    for (const s of [localStorage, sessionStorage]) {
      for (const k of Object.keys(s)) if (/relev|brouillon/i.test(k)) s.removeItem(k)
    }
  })

  // ===== 5. Les gestes qui enregistrent, en dernier : tous dans `ecriture()` =====
  await o.changerTaille(T844)

  // ACAL1814 — l'orientation tapée.
  await preuve('ACAL1814', 'orientation 160° tapée, « Terminer » sans précision, relue « Sud-sud-est · saisie à la main »', async () => ecriture('relevé avec orientation 160° tapée', async () => {
    await ouvrirReleve()
    await page.getByTestId('releve-orientation-bouton').click().catch(() => {})
    const azimut = page.getByTestId('releve-azimut-main')
    const champAzimut = await azimut.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
    if (!champAzimut) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ « Orientation saisie à la main » introuvable après « Boussole »' }
    await azimut.fill('160')
    // On attend la fin de l'enregistrement : le message de « Terminer » apparaît, ou la page change.
    const envoi = await o.cliquerEtAttendre(page.getByTestId('releve-terminer'), {
      apres: () => page.getByTestId('releve-message').waitFor({ state: 'visible', timeout: 15_000 }),
    })
    const terminee = await page.evaluate(() => ({
      url: location.pathname,
      erreurPrecision: !!document.querySelector('[data-testid="releve-erreur-precision"]'),
      message: (document.querySelector('[data-testid="releve-message"]')?.textContent || '').trim(),
    }))
    o.brouillon('relevé et orientation du pan', RELEVE, 'ACAL1814 : orientation 160° tapée et relevé enregistré ; à corriger dans l\'atelier si besoin')
    if (!envoi.parti) return { verdict: 'NON_PROUVE', texte_lu: `adresse ${terminee.url}`, note: 'aucun message après « Terminer » : enregistrement non constaté' }
    await ouvrirReleve()
    const t = await lire('[data-testid="releve-orientation"]')
    if (t === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const sansRefus = !terminee.erreurPrecision && !/précision/i.test(terminee.message)
    return { verdict: sansRefus && /Sud-sud-est.*saisie à la main/.test(t) ? 'PASS' : 'FAIL',
      texte_lu: `après « Terminer » : adresse ${terminee.url}, erreur de précision ${terminee.erreurPrecision}, message « ${terminee.message} » ; après rechargement : « ${t} »` }
  }))

  // ACAL1816 — l'horizon lointain (mode Expert imposé par l'adresse, sans toucher au réglage du navigateur).
  await preuve('ACAL1816', 'Horizon lointain : 10 visées, « Enregistrer le profil », l\'en-tête dit « Enregistré à hh:mm »', async () => ecriture('profil d\'horizon de 10 visées', async () => {
    await o.ouvrir(`/calepinage/${RELEVE}?onglet=horizon&mode=expert`)
    await attendreEcran(page)
    const present = await page.getByTestId('cal-horizon').waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false)
    if (!present) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'panneau Horizon lointain introuvable (repère incertain : Expert › Horizon lointain à 390 px)' }
    for (let i = 0; i < 10; i += 1) {
      await page.getByTestId('cal-horizon-champ-azimut').locator('input').fill(String(i * 36))
      await page.getByTestId('cal-horizon-champ-hauteur').locator('input').fill('0')
      await page.getByRole('button', { name: 'Ajouter le point' }).click()
    }
    const envoi = await o.cliquerEtAttendre(page.getByRole('button', { name: 'Enregistrer le profil' }), { motifUrl: /layout\/section/, methode: 'PATCH' })
    o.brouillon('profil d\'horizon', RELEVE, 'ACAL1816 : 10 visées à 0° de hauteur (profil plat) enregistrées ; à retirer dans Horizon lointain si besoin')
    if (!envoi.parti) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune requête d\'enregistrement du profil constatée après le clic' }
    // L'en-tête se met à jour après la réponse : on attend son texte, sans délai aveugle.
    await page.waitForFunction(() => /Enregistré à|Modifications non enregistrées/.test(document.querySelector('[data-testid="cal-etat-enregistrement"]')?.textContent || ''), null, { timeout: 8_000 }).catch(() => {})
    const enregistre = await lire('[data-testid="cal-etat-enregistrement"]', { delai: 4_000 })
    if (enregistre === null) return { verdict: 'NON_PROUVE', texte_lu: `réponse ${envoi.statut}`, note: 'état d\'enregistrement de l\'en-tête introuvable' }
    return { verdict: /Enregistré à \d{1,2}:\d{2}/.test(enregistre) && !/Modifications non enregistrées/.test(enregistre) ? 'PASS' : 'FAIL', texte_lu: `réponse ${envoi.statut} ; en-tête : « ${enregistre} »` }
  }))

  // Lecture seule : après rechargement, aucun brouillon d'horizon n'est proposé.
  await o.ouvrir(`/calepinage/${RELEVE}?onglet=horizon&mode=expert`)
  await attendreEcran(page)
  await preuve('ACAL1816', 'après rechargement, aucun brouillon n\'est proposé', async () => {
    const t = (await page.locator('body').innerText().catch(() => null))
    if (t === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const m = t.replace(/\s+/g, ' ').match(/.{0,40}brouillon.{0,60}/i)
    const mesure = await debordement(page)
    return { verdict: m ? 'FAIL' : 'PASS', texte_lu: m ? `texte lu : « ${m[0]} »` : `aucun mot « brouillon » à l'écran (page de ${mesure.defile} px de large)` }
  })
  void dire
})
