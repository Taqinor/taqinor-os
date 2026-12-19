// Lot A — gestes de dessin sur un calepinage NEUF, fenêtre bureau 1440 x 900.
// Compte attendu : compte de revue de la société du lead (droit calepinage_gerer) ; le plan ne nomme pas de compte `rev_*`.
// Dossier : le lead de la clé « lead_neuf » de la fabrique (fabrique-dossiers.mjs) = un lead résidentiel SANS calepinage ;
// la variable LEAD_SANS_CALEPINAGE (id d'un lead) la remplace. Sans lui, chaque preuve dit NON_PROUVE (« dossier « lead_neuf »
// absent : lancer fabrique-dossiers.mjs ») et le script ne s'arrête pas. Le script crée UN calepinage par le champ « Lead » réel
// de /calepinage/nouveau (l'adresse ne lit AUCUN paramètre ?lead=), déclaré en brouillon, jamais supprimé ici.
// Variable TOIT_FINAL : « libre » (défaut) enregistre le tracé libre (preuve ACAL1429, moitié « Enregistrer, recharger ») ;
// « dimensions » enregistre le toit créé par dimensions 12,4 x 8,6 (ACAL1428 moitié enregistrée, ACAL1448). Lancer les deux
// si l'on veut les deux moitiés : chaque lancement crée son propre calepinage.
// Ordre : lecture, gestes locaux (tracé, Effacer, bascule Guidé/Expert), puis enregistrements en tout dernier.
// Tâches : ACAL1410 1415 1420 1422 1423 1428 1429 1430 1431 1448.
import { rejeu, ficheFabrique } from './_commun.mjs'
import { sondeCarte, cadrerCarte, boiteCarte, poserQuatreCoins, toutesVraies, aJuger, idLeadDeFiche, cliquerEtAttendreEcriture } from './lotA-outils.mjs'

const fiche = ficheFabrique('lead_neuf')
const LEAD = process.env.LEAD_SANS_CALEPINAGE || idLeadDeFiche(fiche)
const NOM_FICHE = fiche && typeof fiche.lead === 'object' && fiche.lead ? [fiche.lead.nom, fiche.lead.prenom].filter(Boolean).join(' ') : ''
const FINAL = process.env.TOIT_FINAL === 'dimensions' ? 'dimensions' : 'libre'

await rejeu('lotA-trace-neuf-bureau', { taille: 'bureau' }, async ({ page, contexte, preuve, juger, lire, cliquer, cliquerEtAttendre, ouvrir, api, ecriture, brouillon }) => {
  await contexte.addInitScript(sondeCarte)
  const expert = () => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Expert' })
  const guide = () => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Guidé' })
  const statut = () => lire('#rp9-status', { delai: 3_000 })
  const marqueurs = () => page.locator('.maplibregl-marker').count()
  const centre = () => page.evaluate(() => { const c = window.__carte440?.()?.getCenter(); return c ? { lng: c.lng, lat: c.lat } : null })
  // Largeur (px écran) du toit tracé, lue sur la source « rp9-pans » de la carte ; `null` tant qu'aucun toit n'est posé.
  const mesureLargeur = () => {
    const c = window.__carte440?.()
    const donnees = c?.getSource('rp9-pans')?._data
    const pts = (donnees?.features || []).flatMap((f) => (f.geometry?.coordinates || []).flat())
    if (!c || !pts.length) return null
    const xs = pts.map((p) => c.project(p).x)
    return Math.round(Math.max(...xs) - Math.min(...xs))
  }
  const largeurToitPx = () => page.evaluate(mesureLargeur)
  const attendreToit = () => page.waitForFunction(mesureLargeur, null, { timeout: 8_000 }).catch(() => {})
  const attendreMode = (avance) => page.waitForFunction((v) => document.querySelector('[data-testid="cal-coque"]')?.dataset.avance === v, avance ? '1' : '0', { timeout: 8_000 }).catch(() => {})
  const attendreStatut = (motif) => page.waitForFunction((m) => new RegExp(m).test(document.querySelector('#rp9-status')?.textContent || ''), motif.source, { timeout: 6_000 }).catch(() => {})
  const echappe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  // ---------- les preuves de ce script, pour le cas « pas de dossier » : toutes NON_PROUVE, le script continue ----------
  const TOUTES = [
    ['ACAL1410', 'création par le champ « Lead » de /calepinage/nouveau : le calepinage créé porte le lead de la clé « lead_neuf »'],
    ['ACAL1410', 'Guidé, étape Toit : champ d\'adresse visible, 44 px de haut, bouton « Localiser » ; « Agadir » + Localiser recentre la carte'],
    ['ACAL1422', 'tracé de 450 px zoomé / toit créé par dimensions'],
    ['ACAL1410', 'une fois le contour fermé, le champ d\'adresse de l\'étape Toit a disparu (Guidé)'],
    ['ACAL1429', 'tracé libre : « Toit plat — À confirmer », puis Confirmer ; enregistré puis rechargé'],
    ['ACAL1420', 'toit fermé à la main, Expert : la ligne du tableau dit la surface de l\'en-tête'],
    ['ACAL1431', 'cocher « Pan existant », année 2019 : « · Existant 2019 » dans la liste et le tableau'],
    ['ACAL1430', 'verrouiller le premier pan : cadenas « Verrouillé » et nom « Zone 1 »'],
    ['ACAL1428', 'toit créé par dimensions, Confirmer ; enregistré puis rechargé : pente confirmée'],
    ['ACAL1448', 'étape Panneaux ouverte sans rien choisir : nombre posé, carte Recommandation et état de l\'étape relus'],
    ['ACAL1423', 'fermer le toit, Effacer : le repère du lead revient (marqueurs avant/après)'],
    ['ACAL1415', 'calepinage neuf enregistré : « à confirmer » tant qu\'aucun module n\'est choisi ; module choisi, Enregistrer, recharger : « Module posé »'],
  ]
  const toutNonProuve = async (note, depuis = 0) => {
    for (const [tache, clause] of TOUTES.slice(depuis)) await preuve(tache, clause, async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note }))
  }

  if (!LEAD) {
    await toutNonProuve('dossier « lead_neuf » absent : lancer fabrique-dossiers.mjs (ou donner LEAD_SANS_CALEPINAGE = id d\'un lead sans calepinage)')
    return
  }

  // ---------- nom du lead tel que le champ « Lead » le propose (recherche serveur par nom) ----------
  let nomLead = NOM_FICHE
  if (!nomLead) {
    const lu = await api(`/api/django/crm/leads/${LEAD}/`)
    nomLead = lu.corps ? [lu.corps.nom, lu.corps.prenom].filter(Boolean).join(' ') : ''
  }
  if (!nomLead) {
    await toutNonProuve(`nom du lead ${LEAD} illisible (GET /crm/leads/${LEAD}/ sans nom) : le champ « Lead » ne peut pas être cherché`)
    return
  }

  // ---------- création du calepinage neuf, par le champ « Lead » du formulaire (geste d'écriture déclaré) ----------
  let id = null
  await preuve('ACAL1410', TOUTES[0][1], () => ecriture('création du calepinage neuf', async () => {
    await ouvrir('/calepinage/nouveau')
    await page.getByRole('tab', { name: 'Lead' }).click()
    await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
    await page.getByRole('searchbox').fill(nomLead)
    await page.getByRole('option', { name: new RegExp(echappe(nomLead)) }).first().click()
    const existant = await page.getByTestId('cal-nouveau-existant').waitFor({ state: 'visible', timeout: 2_500 }).then(() => true).catch(() => false)
    if (existant) return { verdict: 'NON_PROUVE', texte_lu: await lire(page.getByTestId('cal-nouveau-existant')), note: 'le lead de « lead_neuf » a DÉJÀ un calepinage ouvert : ce n\'est plus un lead neuf, refaire fabrique-dossiers.mjs' }
    const envoi = await cliquerEtAttendre(page.getByRole('button', { name: 'Créer le calepinage' }), { motifUrl: /\/calepinages\/depuis-modele\//, methode: 'POST', delai: 30_000 })
    await page.waitForURL(/\/calepinage\/\d+/, { timeout: 30_000 })
    id = (page.url().match(/\/calepinage\/(\d+)/) || [])[1]
    brouillon('calepinage', id, `créé par lotA-trace-neuf-bureau depuis le lead ${LEAD} (champ « Lead » de /calepinage/nouveau)`)
    const detail = await api(`/api/django/calepinage/calepinages/${id}/`)
    const lead = detail.corps && detail.corps.lead
    return toutesVraies([envoi.parti, envoi.statut >= 200 && envoi.statut < 300, !!lead && String(lead.id) === String(LEAD)],
      `POST depuis-modele : statut ${envoi.statut} ; calepinage ${id} ; lead lu sur le calepinage : ${lead ? `${lead.id} « ${lead.nom} »` : 'aucun'} ; lead demandé : ${LEAD} « ${nomLead} »`)
  }))
  if (!id) {
    await toutNonProuve('calepinage neuf non créé (voir la preuve de création) : aucun geste de dessin joué', 1)
    return
  }
  // la sonde de carte est posée à chaque chargement : on rouvre l'atelier maintenant que le calepinage existe.
  await ouvrir(`/calepinage/${id}`)

  // ---------- ACAL1410 : saisie d'adresse avant tout contour (Guidé) ----------
  await preuve('ACAL1410', TOUTES[1][1], async () => {
    const champ = page.locator('#rp9-address')
    if (!(await champ.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ #rp9-address non visible' }
    const boite = await champ.boundingBox()
    const bouton = await page.getByRole('button', { name: 'Localiser' }).first().isVisible().catch(() => false)
    const avant = await centre()
    await champ.fill('Agadir')
    await page.getByRole('button', { name: 'Localiser' }).first().click()
    // on attend que le centre de la carte quitte sa position d'avant (8 s au plus) : sans géocodeur il ne bouge pas.
    if (avant) await page.waitForFunction((a) => { const c = window.__carte440?.()?.getCenter(); return !!c && (Math.abs(c.lng - a.lng) > 0.01 || Math.abs(c.lat - a.lat) > 0.01) }, avant, { timeout: 8_000 }).catch(() => {})
    const apres = await centre()
    const bouge = !!avant && !!apres && (Math.abs(avant.lng - apres.lng) > 0.01 || Math.abs(avant.lat - apres.lat) > 0.01)
    const lu = `champ hauteur ${Math.round(boite.height)} px ; bouton Localiser visible : ${bouton} ; centre avant ${avant && avant.lat.toFixed(3)},${avant && avant.lng.toFixed(3)} puis après ${apres && apres.lat.toFixed(3)},${apres && apres.lng.toFixed(3)} ; état : ${await statut()}`
    return { ...toutesVraies([boite.height >= 44, bouton, bouge], lu), note: 'sans clé Mapbox/géocodeur sur la pile, la carte ne bouge pas : le relecteur le dit' }
  })

  // ---------- enregistrement : clic sur « Enregistrer » et attente de l'écriture réseau (geste d'écriture déclaré) ----------
  const enregistrer = async () => {
    const r = await ecriture('enregistrement du calepinage', async () => cliquerEtAttendreEcriture(page, cliquer, page.getByTestId('cal-enregistrer-calepinage')))
    if (r && r.verdict) return null // SANS_ECRITURE : non joué
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    return r
  }

  // ---------- blocs de gestes ----------
  const blocLibre = async (enregistrerApres) => {
    await cadrerCarte(page)
    const boite = await boiteCarte(page)
    await poserQuatreCoins(page, 450, 300)
    await cliquer('#rp9-finish')
    const config = await page.locator('#rp9-config').isVisible({ timeout: 8_000 }).catch(() => false)
    await attendreToit()
    await preuve('ACAL1422', 'tracé de 450 px zoomé : après « Terminer le tracé » le toit garde >= 40 % de la largeur de la carte, reste dans Plan', async () => {
      const px = await largeurToitPx()
      const etape = await page.getByTestId('cal-coque').getAttribute('data-etape')
      if (px === null) return { verdict: 'NON_PROUVE', texte_lu: `config visible : ${config} ; étape ${etape}`, note: 'largeur du toit non mesurable (source rp9-pans de la carte non lisible : repère incertain)' }
      return toutesVraies([px >= 0.4 * boite.width, config, etape === 'toit'],
        `toit large de ${px} px sur une carte de ${Math.round(boite.width)} px (${Math.round((100 * px) / boite.width)} %) ; panneau de configuration visible : ${config} ; étape : ${etape}`)
    })
    await preuve('ACAL1410', TOUTES[3][1], async () => {
      const visible = await page.locator('#rp9-address').isVisible().catch(() => false)
      return toutesVraies([!visible], `champ d'adresse visible après fermeture : ${visible}`)
    })
    await preuve('ACAL1429', 'tracé libre : « Toit plat — À confirmer », puis Confirmer', async () => {
      const avant = await lire(page.getByTestId('cal-toit-pente-carte'))
      const r1 = juger(avant, /Toit plat/)
      if (r1.verdict !== 'PASS' || !/À confirmer/.test(avant)) return { ...r1, verdict: r1.verdict === 'PASS' ? 'FAIL' : r1.verdict, note: 'attendu : « Toit plat — À confirmer »' }
      await cliquer(page.getByTestId('cal-toit-pente-confirmer'))
      const apres = await lire(page.getByTestId('cal-toit-plat-confirme'), { delai: 4_000 })
      return toutesVraies([apres !== null], `avant : ${avant} ; après Confirmer : ${apres}`)
    })
    // Expert sans rechargement : l'état du tracé reste local.
    await expert().click()
    await attendreMode(true)
    await preuve('ACAL1420', TOUTES[5][1], async () => {
      const fenetre = (await lire('#rp9-areas-window')) || ''
      const entete = (await lire(page.getByTestId('cal-barre-projet'))) || ''
      const surfaces = (fenetre.match(/\d[\d\s.,]*\s*m²/g) || []).map((s) => s.replace(/\s/g, ''))
      const enteteS = entete.replace(/\s/g, '')
      if (!surfaces.length) return { verdict: 'NON_PROUVE', texte_lu: fenetre.slice(0, 300), note: 'aucune surface lue dans le tableau (repère incertain)' }
      return toutesVraies([surfaces.some((s) => enteteS.includes(s))], `surfaces du tableau : ${surfaces.join(' / ')} ; en-tête : ${entete.slice(0, 200)}`)
    })
    await preuve('ACAL1431', TOUTES[6][1], async () => {
      const resume = page.locator('#rp9-areas-window summary', { hasText: 'Pan existant' }).first()
      if (!(await resume.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « Pan existant » non visible' }
      await resume.click()
      await page.locator('#rp9-pan-existant').check()
      await page.locator('#rp9-pan-annee').fill('2019')
      await page.keyboard.press('Tab')
      // marqueur réel posé par panStats.ts : <span data-pan-existant>· Existant 2019</span> (liste et tableau)
      await page.waitForFunction(() => document.querySelectorAll('#rp9-areas-window [data-pan-existant]').length >= 1, null, { timeout: 6_000 }).catch(() => {})
      const fenetre = (await lire('#rp9-areas-window')) || ''
      const n = (fenetre.match(/Existant 2019/g) || []).length
      return toutesVraies([n >= 2], `« Existant 2019 » lu ${n} fois dans la fenêtre des pans (liste + tableau attendus) : ${fenetre.slice(0, 260)}`)
    })
    await preuve('ACAL1430', TOUTES[7][1] + ' ; la tentative de suppression reste un geste du relecteur', async () => {
      const cadenas = page.locator('[data-area-lock]').first()
      if (!(await cadenas.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'cadenas [data-area-lock] absent (il faut >= 2 pans : « 2 pans » non créé par ce script)' }
      await cadenas.click()
      const etat = await cadenas.getAttribute('aria-pressed')
      const nom = await cadenas.getAttribute('aria-label')
      return { verdict: 'NON_PROUVE', texte_lu: `cadenas aria-pressed=${etat}, étiquette « ${nom} »`, note: 'la suppression d\'un pan verrouillé n\'est pas cliquée : le socle refuse tout clic « Supprimer » ; le relecteur tente la suppression et lit le message' }
    })
    await guide().click()
    await attendreMode(false)
    if (enregistrerApres) await enregistrerEtRecharger('libre')
  }

  const blocDimensions = async (enregistrerApres) => {
    await preuve('ACAL1422', 'créer le toit par dimensions : barre d\'état « Toit créé : 12,4 × 8,6 m. » (virgules)', async () => {
      await page.getByLabel(/Longueur/).first().fill('12,4')
      await page.getByLabel(/Largeur/).first().fill('8,6')
      await cliquer(page.getByRole('button', { name: 'Créer le toit' }))
      await attendreStatut(/Toit créé/)
      return juger(await statut(), /Toit créé\s*:\s*12,4\s*×\s*8,6\s*m\./)
    })
    await preuve('ACAL1428', 'toit créé par dimensions, Confirmer sans enregistrer : « À confirmer » disparaît', async () => {
      const avant = await lire(page.getByTestId('cal-toit-pente-carte'))
      if (!/À confirmer/.test(avant || '')) return { verdict: 'NON_PROUVE', texte_lu: avant, note: '« À confirmer » absent avant Confirmer' }
      await cliquer(page.getByTestId('cal-toit-pente-confirmer'))
      await page.waitForFunction(() => !/À confirmer/.test(document.querySelector('[data-testid="cal-toit-pente-carte"]')?.textContent || ''), null, { timeout: 6_000 }).catch(() => {})
      const apres = (await lire(page.getByTestId('cal-toit-pente-carte'))) || ''
      return toutesVraies([!/À confirmer/.test(apres)], `avant : ${avant} ; après : ${apres}`)
    })
    if (enregistrerApres) await enregistrerEtRecharger('dimensions')
  }

  const enregistrerEtRecharger = async (nature) => {
    const envoi = await enregistrer()
    if (!envoi) return // non joué (SANS_ECRITURE) : les preuves « après rechargement » restent à faire
    if (!envoi.parti || envoi.statut >= 400) {
      const note = `enregistrement non confirmé : écriture réseau partie ${envoi.parti}, statut ${envoi.statut}`
      for (const [tache, clause] of nature === 'libre' ? [TOUTES[4]] : [TOUTES[8], TOUTES[9]]) await preuve(tache, clause, async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note }))
      return
    }
    await page.reload()
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    if (nature === 'libre') {
      await preuve('ACAL1429', 'tracé libre enregistré puis rechargé : « Toit plat » confirmé, plus de « À confirmer » ; capture à côté de Main.dc.html', async () => {
        const t = (await lire(page.getByTestId('cal-toit-pente-carte'))) || (await lire(page.getByTestId('cal-toit-plat-confirme')))
        const r = toutesVraies([/Toit plat/.test(t || ''), !/À confirmer/.test(t || '')], t)
        return { ...r, note: 'fidélité à la maquette Main.dc.html : à juger par un relecteur sur la capture' }
      })
    } else {
      await preuve('ACAL1428', 'toit par dimensions enregistré puis rechargé : pente confirmée', async () => {
        const t = (await lire(page.getByTestId('cal-toit-pente-carte'))) || ''
        return toutesVraies([!/À confirmer/.test(t)], t)
      })
      await preuve('ACAL1448', TOUTES[9][1], async () => {
        await cliquer(page.getByTestId('cal-etape-panneaux'))
        return aJuger(await lire(page.getByTestId('cal-onglet-panneau').or(page.getByTestId('cal-coque'))),
          'décision D-ACAL-75/76 : le relecteur compare le nombre posé à la carte Recommandation sur la capture ; la bascule « 2 pans » n\'est pas pilotée par ce script')
      })
    }
  }

  const effacer = () => preuve('ACAL1423', TOUTES[10][1], async () => {
    const avant = await marqueurs()
    await cliquer('#rp9-clear')
    const dialogue = page.getByRole('alertdialog').or(page.getByRole('dialog')).first()
    if (await dialogue.isVisible({ timeout: 1_500 }).catch(() => false)) {
      await dialogue.getByRole('button', { name: /Effacer|Confirmer|Oui|Continuer/ }).first().click().catch(() => {})
    }
    await page.waitForFunction((n) => document.querySelectorAll('.maplibregl-marker').length > n, avant, { timeout: 6_000 }).catch(() => {})
    const apres = await marqueurs()
    const bulle = (await lire('#rp9-etat-vide', { delai: 3_000 })) || ''
    return { ...toutesVraies([apres > avant], `repères .maplibregl-marker : avant ${avant}, après ${apres} ; bulle : ${bulle}`), note: 'Effacer peut demander une confirmation : repère incertain (le socle refuse les dialogues natifs)' }
  })

  // ---------- gestes : le bloc enregistré passe en dernier ----------
  if (FINAL === 'libre') {
    await blocDimensions(false)
    await effacer()
    await blocLibre(true)
  } else {
    await blocLibre(false)
    await effacer()
    await blocDimensions(true)
  }

  // ---------- ACAL1415 : module « à confirmer » puis « Module posé » (second enregistrement, tout à la fin) ----------
  await expert().click().catch(() => {})
  await attendreMode(true)
  await preuve('ACAL1415', TOUTES[11][1], async () => {
    const avant = (await lire('#rp9-areas-window')) || ''
    const liste = page.locator('#rp9-pan-module-select').first()
    if (!(await liste.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: avant.slice(0, 300), note: 'sélecteur de module #rp9-pan-module-select non visible (repère incertain)' }
    await liste.selectOption({ index: 1 }).catch(() => {})
    const envoi = await enregistrer()
    if (!envoi) return { verdict: 'NON_PROUVE', texte_lu: avant.slice(0, 200), note: 'enregistrement non joué (SANS_ECRITURE)' }
    if (!envoi.parti || envoi.statut >= 400) return { verdict: 'NON_PROUVE', texte_lu: avant.slice(0, 200), note: `enregistrement non confirmé : statut ${envoi.statut}` }
    await page.reload()
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    const apres = (await lire('#rp9-areas-window')) || ''
    return toutesVraies([/à confirmer/i.test(avant), /Module posé/i.test(apres)], `avant : ${avant.slice(0, 200)} ; après rechargement : ${apres.slice(0, 200)}`)
  })
})
