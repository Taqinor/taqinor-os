// Lot A — rejeu du calepinage de revue 1931 (écran Toit, atelier), fenêtre bureau 1440 x 900.
// Compte attendu : le compte de revue de la société qui porte le dossier 1931 (droit calepinage_gerer) ; les lignes
// du plan ne nomment pas de compte `rev_*`. Aucun geste d'enregistrement ici : lecture, puis gestes à l'état local
// (saisie d'une heure, bascule Guidé/Expert, thème). Le thème est remis en clair à la fin.
// Tâches : ACAL1405 1409 1421 1435 1436 1438 1442 1443 1444 1445 1446 1447.
// Le plan décrit 1931 de trois façons (« toit fermé 36 m² », « un pan », « deux pans ») : les preuves 1442 (deux pans)
// disent ce qu'elles lisent ; si le dossier n'a qu'un pan, elles le disent et restent NON_PROUVE.
import { rejeu, dossier } from './_commun.mjs'
import { mesurer, valeurChamp, styleCalcule, policeMini, poserTheme, poserMarque, marquePresente, aJuger, toutesVraies } from './lotA-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_TOIT', 1931)

await rejeu('lotA-toit-1931-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, capture }) => {
  const modeExpert = () => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Expert' })
  const modeGuide = () => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Guidé' })

  // ---------- 1. Guidé, lecture seule ----------
  await ouvrir(`/calepinage/${CALEPINAGE}`)

  await preuve('ACAL1445', 'étape Toit 1440x900 clair : carte pente (pastille de fond, boussole) à côté de Main.dc.html', async () => {
    const carte = await lire(page.getByTestId('cal-toit-pente-carte'))
    return aJuger(carte, 'à juger par un relecteur sur la capture, à côté de docs/audits/l5-calepinage/maquettes-v2/Main.dc.html')
  })

  await preuve('ACAL1409', 'objets du site relus : une ligne « nom · dimensions · hauteur » par obstacle (lecture du dossier enregistré)', async () => {
    const liste = await lire('#rp9-objets-site')
    if (liste === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'liste #rp9-objets-site absente en Guidé (repère incertain : peut exiger Expert)' }
    return juger(liste, /\S+\s*·\s*\S+.*·\s*\S+/)
  })

  // ACAL1435 — « ? » ouvre l'aide des raccourcis, Échap la ferme (Guidé puis Expert).
  const aideRaccourcis = async (mode) => {
    await page.getByTestId('cal-projet-titre').click().catch(() => {})
    await page.keyboard.press('?')
    const texte = await lire(page.getByTestId('cal-raccourcis-aide'), { delai: 4_000 })
    await page.keyboard.press('Escape')
    const encoreLa = await page.getByTestId('cal-raccourcis-aide').isVisible().catch(() => false)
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
    await page.waitForTimeout(800)
    const expert = [await visible('Exporter la 3D (glTF)'), await visible('Vidéo 10 s')]
    const sansRecharge = await marquePresente(page, '__marqueRejeuA')
    await modeGuide().click()
    await page.waitForTimeout(800)
    const retour = [await visible('Exporter la 3D (glTF)'), await visible('Vidéo 10 s')]
    const lu = `Guidé avant : glTF ${avant[0]}, vidéo ${avant[1]} ; Expert : glTF ${expert[0]}, vidéo ${expert[1]} ; page non rechargée : ${sansRecharge} ; Guidé après : glTF ${retour[0]}, vidéo ${retour[1]}`
    return toutesVraies([!avant[0], !avant[1], expert[0], expert[1], sansRecharge, !retour[0], !retour[1]], lu)
  })

  // ---------- 3. Expert, lecture ----------
  await ouvrir(`/calepinage/${CALEPINAGE}?mode=expert`)

  await preuve('ACAL1435', 'Expert : « ? » ouvre l\'aide, « Ctrl + D Dupliquer l\'obstacle sélectionné », Échap ferme', () => aideRaccourcis('Expert'))

  await preuve('ACAL1405', 'date de photo 2026-06-21, source « page du fournisseur », hauteur 6 m « mesurée au télémètre » relues', async () => {
    const date = await valeurChamp(page, '#rp9-image-date')
    const source = await valeurChamp(page, '#rp9-image-date-source')
    const hauteur = await lire(page.getByText(/Hauteur saisie\s*:/).first())
    const lu = `date « ${date} » ; source « ${source} » ; ${hauteur}`
    return toutesVraies([date === '2026-06-21', /fournisseur/i.test(source || ''), /6,0 m \(mesurée au télémètre\)/.test(hauteur || '')],
      date === null ? null : lu)
  })

  await preuve('ACAL1421', 'ligne « Image : fournisseur, résolution » sous la barre d\'adresse (Expert)', async () => {
    const ligne = await lire('#rp9-image-source')
    return juger(ligne, /Image\s*:/)
  })

  await preuve('ACAL1443', 'champs « Date de la photo » : bordure, fond, 44 px de haut', async () => {
    const s = await styleCalcule(page, '#rp9-image-date')
    if (!s) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ #rp9-image-date absent' }
    return toutesVraies([parseFloat(s.bordure) >= 1, s.fond !== 'rgba(0, 0, 0, 0)', s.hauteur >= 44], s.texte)
  })

  await preuve('ACAL1442', 'deux pans Expert 1440x900 : boutons >= 44 px, sans chevauchement dans #rp9-areas-window', async () => {
    const fenetre = page.locator('#rp9-areas-window')
    if (!(await fenetre.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'fenêtre des pans #rp9-areas-window non visible' }
    const mesure = await fenetre.evaluate((racine) => {
      const cibles = [...racine.querySelectorAll('button, input, select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
      const boites = cibles.map((e) => e.getBoundingClientRect())
      let chevauche = 0
      for (let i = 0; i < boites.length; i += 1) for (let j = i + 1; j < boites.length; j += 1) {
        const a = boites[i], b = boites[j]
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1 && !cibles[i].contains(cibles[j]) && !cibles[j].contains(cibles[i])) chevauche += 1
      }
      const petites = boites.filter((r) => r.height < 44).length
      return { n: cibles.length, chevauche, petites, hauteurMini: Math.round(Math.min(...boites.map((r) => r.height))) }
    })
    const pans = (await page.locator('#rp9-areas-window').innerText()).match(/Pan\s*\d|Zone\s*\d/gi) || []
    const lu = `${mesure.n} contrôles ; ${mesure.chevauche} chevauchements ; ${mesure.petites} sous 44 px (mini ${mesure.hauteurMini} px) ; ${pans.length} libellés de pan`
    const r = toutesVraies([mesure.chevauche === 0, mesure.petites === 0, pans.length >= 2], lu)
    return { ...r, note: 'étiquettes au-dessus des champs et 4 boutons d\'enveloppe sur deux lignes : à juger sur la capture ; 1931 doit porter deux pans' }
  })

  await preuve('ACAL1436', 'champ « Heure solaire de l\'image » : « 10,5 » + Tab donne « 10 h 30 » ; « abc » refusé', async () => {
    const champ = page.locator('#rp9-shade-hour')
    if (!(await champ.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ #rp9-shade-hour non visible (repère incertain : onglet Ombrage ?)' }
    await champ.fill('10,5')
    await page.keyboard.press('Tab')
    const bon = await lire('#rp9-shade-hour-value', { delai: 3_000 })
    await champ.fill('abc')
    await page.keyboard.press('Tab')
    const mauvais = await lire('#rp9-shade-hour-value', { delai: 3_000 })
    await champ.fill('')
    return toutesVraies([/10\s*h\s*30/.test(bon || ''), /illisible/i.test(mauvais || '')], `« 10,5 » : ${bon} ; « abc » : ${mauvais}`)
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
    const h = await lire(page.getByTestId('cal-course-soleil-hauteur-toit'))
    return toutesVraies([/6\s*m/.test(h || ''), /mesurée au télémètre/.test(h || ''), !/supposée/.test(h || '')], h)
  })

  await ouvrir(`/calepinage/${CALEPINAGE}?mode=expert&onglet=detection-toit`)
  await preuve('ACAL1446', 'onglet Détection du toit : case d\'un obstacle proposé, zone cliquable >= 44 x 44 (détection simulée par le relecteur)', async () => {
    const case_ = page.getByTestId('cal-detection-obstacle').first()
    if (!(await case_.isVisible().catch(() => false))) {
      const msg = await lire(page.getByTestId('cal-detection-panneau'))
      return { verdict: 'NON_PROUVE', texte_lu: msg, note: 'aucune proposition d\'obstacle à l\'écran : la détection doit être simulée par le relecteur (pas de clé IA sur la pile)' }
    }
    const m = await case_.evaluate((el) => { const c = el.closest('label') || el; const r = c.getBoundingClientRect(); return { l: Math.round(r.width), h: Math.round(r.height) } })
    return toutesVraies([m.l >= 44, m.h >= 44], `zone de la case : largeur ${m.l} px, hauteur ${m.h} px`)
  })

  // ---------- 4. Thème sombre (état local du navigateur), puis remise en clair ----------
  await ouvrir(`/calepinage/${CALEPINAGE}?mode=expert`)
  const sombre = await poserTheme(page, 'dark')
  await preuve('ACAL1442', 'deux pans Expert 1440x900 en thème sombre : étiquettes et boutons lisibles', async () =>
    aJuger(`thème sombre actif : ${sombre} ; ${(await lire('#rp9-areas-window')) || 'fenêtre des pans non lue'}`))
  await ouvrir(`/calepinage/${CALEPINAGE}`)
  await preuve('ACAL1445', 'étape Toit 1440x900 sombre à côté de ToitSombre.dc.html', async () =>
    aJuger(`thème sombre actif : ${await page.evaluate(() => document.documentElement.classList.contains('dark'))}`,
      'à juger par un relecteur sur la capture, à côté de docs/audits/l5-calepinage/maquettes-v2/ToitSombre.dc.html'))
  await poserTheme(page, 'light')
  await capture('theme-remis-en-clair')
})
