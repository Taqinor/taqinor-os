// Lot A — rejeu du calepinage de revue 1931 (écran Toit, atelier), fenêtre bureau 1440 x 900.
// Compte attendu : le compte de revue de la société qui porte le dossier 1931 (droit calepinage_gerer) ; les lignes
// du plan ne nomment pas de compte `rev_*`. Aucun geste d'enregistrement ici : lecture, puis gestes à l'état local
// (saisie d'une heure, bascule Guidé/Expert, thème). Le thème est remis en clair à la fin.
// Tâches : ACAL1405 1409 1435 1436 1438 1442 1443 1444 1445 1447. Dossiers :
//   CALEPINAGE_TOIT (défaut 1931)            : 1435 1436 1438 1443 1444 1445 (PROUVE x2 au rejeu 17, inchangés) ;
//   « obstacles_relus » / CALEPINAGE_OBSTACLES (défaut 1931) : 1409 ;
//   « photo_datee » / CALEPINAGE_PHOTO (aucun défaut : 1931 n'a pas la date) : 1405 et 1447 ;
//   « toit_4_pans » / CALEPINAGE_DEUX_PANS (défaut 1931) : 1442.
// Un dossier absent rend la preuve NON_PROUVE (« dossier « clé » absent : lancer fabrique-dossiers.mjs »), le script continue.
// RETIRÉES de ce script (un navigateur ne les prouve pas, voir lotA-carte.md) : ACAL1446 (la détection appelle un service d'IA
// absent de la pile : test unitaire existant) et ACAL1421 (la ligne « Image : … » n'existe que si la société a un réglage
// d'imagerie, réglage de société qu'un rejeu n'écrit pas : tests unitaires existants).
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { mesurer, valeurChamp, styleCalcule, policeMini, poserTheme, poserMarque, marquePresente, aJuger, toutesVraies } from './lotA-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_TOIT', 1931)
const OBSTACLES = dossierFabrique('obstacles_relus', { variable: 'CALEPINAGE_OBSTACLES', defaut: 1931 })
const PHOTO = dossierFabrique('photo_datee', { variable: 'CALEPINAGE_PHOTO' })
const DEUX_PANS = dossierFabrique('toit_4_pans', { variable: 'CALEPINAGE_DEUX_PANS', defaut: 1931 })
const absent = (cle) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » absent : lancer fabrique-dossiers.mjs` })

await rejeu('lotA-toit-1931-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, capture }) => {
  const modeExpert = () => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Expert' })
  const modeGuide = () => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Guidé' })
  // la coque pose data-avance=1 en Expert, 0 en Guidé : on attend cet état, jamais un délai.
  const attendreMode = (avance) => page.waitForFunction((v) => document.querySelector('[data-testid="cal-coque"]')?.dataset.avance === v, avance ? '1' : '0', { timeout: 8_000 }).catch(() => {})

  // ---------- 1. Guidé, lecture seule ----------
  await preuve('ACAL1409', 'objets du site relus : une ligne « nom · dimensions · hauteur » par obstacle (lecture du dossier enregistré)', async () => {
    if (!OBSTACLES) return absent('obstacles_relus')
    await ouvrir(`/calepinage/${OBSTACLES}`)
    // Le bloc est un <details> replié (objetsSite.ts) : innerText n'en rend que le résumé. Les lignes réelles sont les boutons
    // [data-objet] « type · cotes · hauteur H · provenance · pan » : on lit leur textContent, après leur apparition.
    await page.waitForFunction(() => document.querySelectorAll('#rp9-objets-site [data-objet]').length > 0, null, { timeout: 10_000 }).catch(() => {})
    const lignes = await page.evaluate(() => [...document.querySelectorAll('#rp9-objets-site [data-objet]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()))
    if (!lignes.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: `aucune ligne [data-objet] sur le dossier ${OBSTACLES} : le produit masque le bloc tant qu'il n'y a pas d'obstacle` }
    const bonnes = lignes.filter((l) => /^\S.* · .+ · hauteur .+ · .+ · .+$/.test(l))
    return toutesVraies([bonnes.length === lignes.length], `${lignes.length} ligne(s) : ${lignes.join(' | ')}`)
  })

  await ouvrir(`/calepinage/${CALEPINAGE}`)

  await preuve('ACAL1445', 'étape Toit 1440x900 clair : carte pente (pastille de fond, boussole) à côté de Main.dc.html', async () => {
    const carte = await lire(page.getByTestId('cal-toit-pente-carte'))
    return aJuger(carte, 'à juger par un relecteur sur la capture, à côté de docs/audits/l5-calepinage/maquettes-v2/Main.dc.html')
  })

  // ACAL1435 — « ? » ouvre l'aide des raccourcis, Échap la ferme (Guidé puis Expert).
  const aideRaccourcis = async (mode) => {
    await page.getByTestId('cal-projet-titre').click().catch(() => {})
    await page.keyboard.press('?')
    const texte = await lire(page.getByTestId('cal-raccourcis-aide'), { delai: 4_000 })
    await page.keyboard.press('Escape')
    const encoreLa = !(await page.getByTestId('cal-raccourcis-aide').waitFor({ state: 'hidden', timeout: 3_000 }).then(() => true).catch(() => false))
    return toutesVraies([/Ctrl\s*\+?\s*D.*Dupliquer l.obstacle sélectionné/i.test(texte || ''), !encoreLa],
      texte === null ? null : `${mode} : ${texte}${encoreLa ? ' [aide encore visible après Échap]' : ' [fermée par Échap]'}`)
  }
  await preuve('ACAL1435', 'Guidé : « ? » ouvre l\'aide, « Ctrl + D Dupliquer l\'obstacle sélectionné », Échap ferme', () => aideRaccourcis('Guidé'))

  // ---------- 2. Guidé -> Expert sans rechargement (ACAL1438) ----------
  await preuve('ACAL1438', 'Guidé : pas d\'« Exporter la 3D (glTF) » ni « Vidéo 10 s » ; clic Expert : ils apparaissent sans rechargement ; Guidé les retire', async () => {
    const visible = async (nom) => page.getByText(nom, { exact: false }).first().isVisible().catch(() => false)
    await poserMarque(page, '__marqueRejeuA')
    const avant = [await visible('Exporter la 3D (glTF)'), await visible('Vidéo 10 s')]
    await modeExpert().click()
    await attendreMode(true)
    const expert = [await visible('Exporter la 3D (glTF)'), await visible('Vidéo 10 s')]
    const sansRecharge = await marquePresente(page, '__marqueRejeuA')
    await modeGuide().click()
    await attendreMode(false)
    const retour = [await visible('Exporter la 3D (glTF)'), await visible('Vidéo 10 s')]
    const lu = `Guidé avant : glTF ${avant[0]}, vidéo ${avant[1]} ; Expert : glTF ${expert[0]}, vidéo ${expert[1]} ; page non rechargée : ${sansRecharge} ; Guidé après : glTF ${retour[0]}, vidéo ${retour[1]}`
    return toutesVraies([!avant[0], !avant[1], expert[0], expert[1], sansRecharge, !retour[0], !retour[1]], lu)
  })

  // ---------- 3. Expert, lecture ----------
  await ouvrir(`/calepinage/${CALEPINAGE}?mode=expert`)

  await preuve('ACAL1435', 'Expert : « ? » ouvre l\'aide, « Ctrl + D Dupliquer l\'obstacle sélectionné », Échap ferme', () => aideRaccourcis('Expert'))

  await preuve('ACAL1443', 'champs « Date de la photo » : bordure, fond, 44 px de haut', async () => {
    const s = await styleCalcule(page, '#rp9-image-date')
    if (!s) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ #rp9-image-date absent' }
    return toutesVraies([parseFloat(s.bordure) >= 1, s.fond !== 'rgba(0, 0, 0, 0)', s.hauteur >= 44], s.texte)
  })

  await preuve('ACAL1436', 'champ « Heure solaire de l\'image » : « 10,5 » + Tab donne « 10 h 30 » ; « abc » refusé', async () => {
    const champ = page.locator('#rp9-shade-hour')
    if (!(await champ.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ #rp9-shade-hour non visible (repère incertain : onglet Ombrage ?)' }
    await champ.fill('10,5')
    await page.keyboard.press('Tab')
    await page.waitForFunction(() => /10\s*h\s*30/.test(document.querySelector('#rp9-shade-hour-value')?.textContent || ''), null, { timeout: 3_000 }).catch(() => {})
    const bon = await lire('#rp9-shade-hour-value', { delai: 3_000 })
    await champ.fill('abc')
    await page.keyboard.press('Tab')
    await page.waitForFunction(() => /illisible/i.test(document.querySelector('#rp9-shade-hour-value')?.textContent || ''), null, { timeout: 3_000 }).catch(() => {})
    const mauvais = await lire('#rp9-shade-hour-value', { delai: 3_000 })
    await champ.fill('')
    return toutesVraies([/10\s*h\s*30/.test(bon || ''), /illisible/i.test(mauvais || '')], `« 10,5 » : ${bon} ; « abc » : ${mauvais}`)
  })

  await preuve('ACAL1442', 'deux pans Expert 1440x900 : boutons >= 44 px, sans chevauchement dans #rp9-areas-window', async () => {
    if (!DEUX_PANS) return absent('toit_4_pans')
    await ouvrir(`/calepinage/${DEUX_PANS}?mode=expert`)
    const fenetre = page.locator('#rp9-areas-window')
    if (!(await fenetre.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'fenêtre des pans #rp9-areas-window non visible' }
    // « boutons >= 44 px » : boutons, listes et champs de saisie. Une case ou une pastille radio se touche par son <label> :
    // on mesure alors le label qui l'enveloppe (zone réellement cliquable).
    const mesure = await fenetre.evaluate((racine) => {
      const nom = (e) => (e.id ? `#${e.id}` : e.getAttribute('data-area-lock') ? `[verrou ${e.getAttribute('data-area-lock')}]` : (e.getAttribute('aria-label') || e.textContent || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 28))
      const tous = [...racine.querySelectorAll('button, select, input:not([type=hidden])')]
      const cibles = tous.map((e) => {
        const caseOuRadio = e.matches('input[type=checkbox], input[type=radio]')
        const zone = caseOuRadio ? (e.closest('label') || e) : e
        const r = zone.getBoundingClientRect()
        return { e, zone, r, nom: nom(e) }
      }).filter((c) => c.r.width > 0 && c.r.height > 0)
      let chevauche = 0
      for (let i = 0; i < cibles.length; i += 1) for (let j = i + 1; j < cibles.length; j += 1) {
        const a = cibles[i].r, b = cibles[j].r
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
          && !cibles[i].zone.contains(cibles[j].zone) && !cibles[j].zone.contains(cibles[i].zone)) chevauche += 1
      }
      const petites = cibles.filter((c) => c.r.height < 44).map((c) => `${c.nom} ${Math.round(c.r.width)}x${Math.round(c.r.height)}`)
      return { n: cibles.length, chevauche, petites, hauteurMini: Math.round(Math.min(...cibles.map((c) => c.r.height))) }
    })
    const verrous = await page.locator('[data-area-lock]').count()
    const libelles = ((await fenetre.innerText()).match(/Pan\s*\d|Zone\s*\d/gi) || []).length
    const pans = Math.max(verrous, libelles)
    const lu = `${mesure.n} contrôles ; ${mesure.chevauche} chevauchements ; ${mesure.petites.length} sous 44 px (mini ${mesure.hauteurMini} px)${mesure.petites.length ? ` : ${mesure.petites.slice(0, 8).join(', ')}` : ''} ; ${pans} pan(s) (${verrous} cadenas, ${libelles} libellés)`
    const r = toutesVraies([mesure.chevauche === 0, mesure.petites.length === 0, pans >= 2], lu)
    return { ...r, note: 'un FAIL ici est un écart du produit tant que les contrôles listés sont de vrais boutons/champs ; étiquettes au-dessus des champs et 4 boutons d\'enveloppe sur deux lignes : à juger sur la capture' }
  })

  await preuve('ACAL1405', 'date de photo 2026-06-21, source « page du fournisseur », hauteur 6 m « mesurée au télémètre » relues', async () => {
    if (!PHOTO) return absent('photo_datee')
    await ouvrir(`/calepinage/${PHOTO}?mode=expert`)
    // les deux champs sont remplis après le chargement du dossier : on attend la date, pas un délai.
    await page.waitForFunction(() => !!document.querySelector('#rp9-image-date')?.value, null, { timeout: 10_000 }).catch(() => {})
    const date = await valeurChamp(page, '#rp9-image-date')
    const source = await valeurChamp(page, '#rp9-image-date-source')
    // « Hauteur saisie : 6,0 m (mesurée au télémètre). » = batiment.ts::hauteurExtrusion, écrite dans #rp9-shade-height-note.
    const hauteur = (await lire(page.getByText(/Hauteur saisie\s*:/).first(), { delai: 4_000 }))
      ?? (await page.evaluate(() => document.querySelector('#rp9-shade-height-note')?.textContent?.replace(/\s+/g, ' ').trim() ?? null))
    const lu = `date « ${date} » ; source « ${source} » ; ${hauteur}`
    return toutesVraies([date === '2026-06-21', /fournisseur/i.test(source || ''), /6,0 m \(mesurée au télémètre\)/.test(hauteur || '')],
      date === null ? null : lu)
  })

  await ouvrir(`/calepinage/${CALEPINAGE}?mode=expert&onglet=plan`)
  await preuve('ACAL1443', 'onglet Plan importé : sélecteur de fichier « Choisir un fichier » lisible', async () => {
    const texte = await lire(page.getByTestId('cal-onglet-panneau'))
    return juger(texte, /Choisir un fichier/)
  })

  await ouvrir(`/calepinage/${CALEPINAGE}?mode=expert&onglet=course-soleil`)
  await preuve('ACAL1444', 'Course du soleil : diagramme >= 200 px de haut, étiquettes >= 12 px, axe gradué 0/30/60/90', async () => {
    const scene = page.getByTestId('cal-course-soleil')
    const texte = await lire(scene)
    const boite = await mesurer(page, '[data-testid="cal-course-soleil-scene"], [data-testid="cal-course-soleil"] svg')
    const police = await policeMini(page, '[data-testid="cal-course-soleil"]')
    const graduations = ['0', '30', '60', '90'].every((g) => new RegExp(`(^|\\s)${g}\\s*°?(\\s|$)`).test(texte || ''))
    if (!boite || texte === null) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'diagramme non trouvé (repère incertain)' }
    return toutesVraies([boite.hauteur >= 200, police !== null && police >= 12, graduations],
      `${boite.texte} ; police mini ${police} px ; graduations 0/30/60/90 lues : ${graduations} ; texte : ${texte.slice(0, 200)}`)
  })

  await preuve('ACAL1447', 'hauteur du bâtiment « 6 m (mesurée au télémètre) », jamais « supposée » quand elle est saisie', async () => {
    if (!PHOTO) return absent('photo_datee')
    await ouvrir(`/calepinage/${PHOTO}?mode=expert&onglet=course-soleil`)
    const h = await lire(page.getByTestId('cal-course-soleil-hauteur-toit'))
    return toutesVraies([/\b6\s*m/.test(h || ''), /mesurée au télémètre/.test(h || ''), !/supposée/.test(h || '')], h)
  })

  // ---------- 4. Thème sombre (état local du navigateur), puis remise en clair ----------
  if (DEUX_PANS) {
    await ouvrir(`/calepinage/${DEUX_PANS}?mode=expert`)
    const sombre = await poserTheme(page, 'dark')
    await preuve('ACAL1442', 'deux pans Expert 1440x900 en thème sombre : étiquettes et boutons lisibles', async () =>
      aJuger(`thème sombre actif : ${sombre} ; ${(await lire('#rp9-areas-window')) || 'fenêtre des pans non lue'}`))
  } else {
    await preuve('ACAL1442', 'deux pans Expert 1440x900 en thème sombre : étiquettes et boutons lisibles', async () => absent('toit_4_pans'))
  }
  await ouvrir(`/calepinage/${CALEPINAGE}`)
  const sombreToit = await poserTheme(page, 'dark')
  await preuve('ACAL1445', 'étape Toit 1440x900 sombre à côté de ToitSombre.dc.html', async () =>
    aJuger(`thème sombre actif : ${sombreToit}`,
      'à juger par un relecteur sur la capture, à côté de docs/audits/l5-calepinage/maquettes-v2/ToitSombre.dc.html'))
  await poserTheme(page, 'light')
  await capture('theme-remis-en-clair')
})
