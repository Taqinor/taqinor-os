// Lot P5 — script A : ACAL2069 (fausse ombre du bâtiment sur la dalle, vue Plan) et ACAL2143 (l'obstacle qui paraît flotter en 3D).
// Cases de la copie de revue : CALEPINAGE_DALLE_1 (défaut 1980) et CALEPINAGE_DALLE_2 (défaut 2046) pour ACAL2069 (les deux
// calepinages du rejeu 13), CALEPINAGE_OBSTACLE_3D (défaut 2046) pour ACAL2143. Taille : bureau 1440 × 900 (le plan ne donne pas de taille).
// Compte : un compte de revue de la société de revue (le plan n'en nomme pas). Durée : 6 minutes. Lecture seule : le seul geste est la
// CAMÉRA de la carte (segment « Plan | 3D » de la barre d'outils, cap) ; rien n'est enregistré, aucun brouillon. Le thème est celui du
// NAVIGATEUR de rejeu (stockage local), jamais un réglage de société. NAVIGATEUR=chromium (WebGL nécessaire pour la 3D).
//
// ACAL2069 — « Given le calepinage 254 [ici 1980 et 2046] en vue Plan When on regarde le bord haut du toit Then aucune bande sombre sous le
// trait or » et « la 3D garde ses ombres », « thème clair comme sombre ». Mesure : le bord haut du toit est la plus haute arête (quasi
// horizontale) des pans du document, projetée à l'écran par la carte ; quatre colonnes (20, 40, 60, 80 % de l'arête) ; on lit les pixels de
// la capture (PNG décodé avec node:zlib, aucun module ajouté) sur 14 lignes au-dessus et 24 en dessous ; le trait or est repéré à sa
// teinte (rouge dominant, bleu faible), la dalle est la moyenne RVB des lignes 9 à 20 sous le trait (75e centile), et une « bande sombre »
// est toute ligne des 8 lignes sous le trait dont la moyenne RVB est inférieure à 65 % de la dalle. Le rejeu 13 relevait, sur 1980 et
// 2046, 2 lignes à 71 (dalle 182) en clair et à 37 (dalle 128) en sombre : c'est le défaut cherché. Épaisseur et contraste sont dans le texte lu.
// « La 3D garde ses ombres » : part de pixels sombres (< 60 % de la médiane) dans l'emprise du toit en 3D contre la même part en Plan ;
// une mesure d'ordre, jugée par un relecteur sur les captures (jamais PASS sur ce seul chiffre : NON_PROUVE avec les parts lues, sauf
// si la 3D compte au moins 2 points de plus que le Plan).
//
// ACAL2143 — « Given le calepinage 2046 When on ouvre la 3D Then on relève la position enregistrée de l'obstacle, son appartenance au
// contour, l'altitude de la boîte et le nombre d'étiquettes, la source de chacune (calque de la carte ou makeDimSprite) » ; « captures 3D
// sous deux angles et relevé des positions ». Sources : le document (GET layout/) pour la position et l'appartenance ; le crochet
// `window.__rp9EtiquettesEcran()` pour les sprites 3D (makeDimSprite, UN sprite par boîte lisible) ; le calque `rp9-obs-label` de la
// carte (queryRenderedFeatures) pour les cotes de la carte ; le calque `rp9-obs` pour les formes rouges à plat. L'altitude de la boîte
// n'est exposée par aucun crochet : le script en donne une estimation grossière (décalage écran / sin(inclinaison)) et la laisse
// NON_PROUVE. Verdict « étiquettes » : PASS = exactement une étiquette par obstacle ; FAIL = plus d'une (cote doublée).
import { rejeu, dossier, BASE_API } from './_commun.mjs'
import {
  installerSonde, theme, ouvrirAtelier, allerEtape, choisirVue, tournerCarte, tangage, lireLayout, pansDuDocument,
  projeter, emprise, bordHaut, auSommet, pixelsDeLaFenetre, profilBord, partSombre, dansPolygone, coteTexte, nu, cotesEcran,
} from './lotP5-outils.mjs'

const DALLES = [dossier('CALEPINAGE_DALLE_1', 1980), dossier('CALEPINAGE_DALLE_2', 2046)]
const OBSTACLE = dossier('CALEPINAGE_OBSTACLE_3D', 2046)
const COTE_VOULUE = '1,3 × 1,3 m'

await rejeu('lotP5-dalle-obstacle-3d', { taille: 'bureau' }, async (o) => {
  const { page, contexte, preuve } = o
  await installerSonde(contexte)

  /** Emprise (boîte écran) des pans projetés, élargie de `marge` px et rognée au canevas de la carte. */
  async function empriseToit(polys, marge = 60) {
    const c = await emprise(page)
    const xs = polys.flat().map((p) => p[0])
    const ys = polys.flat().map((p) => p[1])
    if (!c || !xs.length) return null
    const x = Math.max(c.x, Math.min(...xs) - marge)
    const y = Math.max(c.y, Math.min(...ys) - marge)
    const droite = Math.min(c.droite, Math.max(...xs) + marge)
    const bas = Math.min(c.bas, Math.max(...ys) + marge)
    return { x, y, droite, bas, w: droite - x, h: bas - y }
  }

  // ── ACAL2069 : bord haut de la dalle en Plan, puis ombres de la 3D, clair puis sombre ──
  for (const apparence of ['light', 'dark']) {
    await theme(o.page, apparence)
    const nomTheme = apparence === 'light' ? 'clair' : 'sombre'
    for (const id of DALLES) {
      const pret = await ouvrirAtelier(o, id)
      if (pret) await allerEtape(o, 'toit').catch(() => {})
      const doc = pret ? await lireLayout(page, BASE_API, id) : null
      const pans = pansDuDocument(doc)
      let partPlan = null
      let polysPlan = null

      await preuve('ACAL2069', `calepinage ${id}, vue Plan, thème ${nomTheme} : aucune bande sombre sous le trait or du bord haut de la dalle`, async () => {
        if (!pret) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'la carte ne s\'est pas ouverte' }
        if (!pans.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun pan lisible dans le document (GET layout/)' }
        const t = await choisirVue(o, 'plan').catch(() => null)
        if ((await tangage(page)) !== 0 && t !== 0) return { verdict: 'NON_PROUVE', texte_lu: `inclinaison ${await tangage(page)}°`, note: 'la carte n\'est pas en vue Plan' }
        polysPlan = await projeter(page, pans.map((p) => p.vertices))
        const bord = polysPlan && bordHaut(polysPlan)
        if (!bord) return { verdict: 'NON_PROUVE', texte_lu: `${pans.length} pan(s) projeté(s)`, note: 'aucune arête haute quasi horizontale (plan tourné ?) : bord haut non repérable' }
        const libres = []
        for (const c of bord.colonnes) {
          const dessus = await auSommet(page, { x: c.x, droite: c.x, y: c.y + 4, bas: c.y + 4 })
          if (dessus === 'carte') libres.push(c)
        }
        if (libres.length < 2) return { verdict: 'NON_PROUVE', texte_lu: `${libres.length} colonne(s) libre(s) sur 4`, note: 'le bord haut est recouvert par une pièce de l\'écran' }
        const { png } = await pixelsDeLaFenetre(page)
        const p = profilBord(png, libres)
        const texte = `bord haut (${bord.longueur} px, ${libres.length} colonne(s) : x ${libres.map((c) => `${Math.round(c.x)}/y ${Math.round(c.y)}`).join(', ')}) ; ${p.resume()} ; épaisseur sombre ${p.epaisseurSombre} px, contraste ${p.contraste ?? '?'}`
        if (!p.orTrouve || p.dalle == null) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'trait or ou dalle non repéré dans les pixels : à juger par un relecteur sur la capture' }
        const c = await emprise(page)
        partPlan = c ? partSombre(png, await empriseToit(polysPlan)) : null
        return { verdict: p.epaisseurSombre === 0 ? 'PASS' : 'FAIL', texte_lu: texte }
      })

      await preuve('ACAL2069', `calepinage ${id}, vue 3D, thème ${nomTheme} : la 3D garde ses ombres (part de pixels sombres du toit, contre le Plan)`, async () => {
        if (!pret) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'la carte ne s\'est pas ouverte' }
        const inc = await choisirVue(o, '3d').catch(() => null)
        const polys = await projeter(page, pans.map((p) => p.vertices))
        const zone = polys && (await empriseToit(polys))
        if (!zone) return { verdict: 'NON_PROUVE', texte_lu: `inclinaison ${inc}°`, note: 'emprise du toit non calculable' }
        const { png } = await pixelsDeLaFenetre(page)
        const part3d = partSombre(png, zone)
        const lu = `inclinaison ${inc}° ; part sombre 3D ${part3d ? (100 * part3d.part).toFixed(1) : '?'} % (médiane ${part3d?.mediane ?? '?'}) ; Plan ${partPlan ? (100 * partPlan.part).toFixed(1) : '?'} % (médiane ${partPlan?.mediane ?? '?'})`
        if (!part3d || !partPlan || !(inc > 0)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'mesure incomplète (3D non inclinée ou parts illisibles)' }
        return {
          verdict: part3d.part >= partPlan.part + 0.02 ? 'PASS' : 'NON_PROUVE', texte_lu: lu,
          note: 'mesure d\'ordre : la présence des ombres des faces est à juger sur la capture ; PASS seulement si la 3D compte au moins 2 points de pixels sombres de plus que le Plan',
        }
      })
    }

    // ── ACAL2143 : l'obstacle en 3D de 2046, deux angles ──
    const pret = await ouvrirAtelier(o, OBSTACLE)
    if (pret) await allerEtape(o, 'toit').catch(() => {})
    const doc = pret ? await lireLayout(page, BASE_API, OBSTACLE) : null
    const pans = pansDuDocument(doc)
    const tous = pans.flatMap((p) => p.obstacles.map((ob) => ({ ob, pan: p })))
    const voulus = tous.filter(({ ob }) => nu(coteTexte(ob)) === COTE_VOULUE)
    const cibles = voulus.length ? voulus : tous
    const quoi = voulus.length ? `obstacle « ${COTE_VOULUE} »` : `obstacle(s) du document (aucun « ${COTE_VOULUE} » : cote(s) ${tous.map(({ ob }) => coteTexte(ob)).join(' ; ') || 'aucune'})`
    const contour = (doc && Array.isArray(doc.outline) ? doc.outline.map((p) => [p[1], p[0]]) : null) // outline = [lat, lng]

    await preuve('ACAL2143', `calepinage ${OBSTACLE}, thème ${nomTheme} : position enregistrée de l'${quoi} et appartenance au contour`, async () => {
      if (!pret || !doc) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte ou document (GET layout/) indisponible' }
      if (!cibles.length) return { verdict: 'NON_PROUVE', texte_lu: `${pans.length} pan(s), aucun obstacle`, note: 'aucun obstacle dans le document' }
      const lignes = cibles.map(({ ob, pan }) => {
        const p = [ob.centerLng, ob.centerLat]
        const sien = dansPolygone(p, pan.vertices)
        const autres = pans.filter((q) => q.id !== pan.id && dansPolygone(p, q.vertices)).map((q) => q.id)
        const dansContour = contour ? dansPolygone(p, contour) : null
        return { texte: `obstacle ${ob.id} (${coteTexte(ob)}, hauteur ${ob.heightM ?? 'repli'} m) en lng ${ob.centerLng}, lat ${ob.centerLat} ; pan ${pan.id} (pente ${pan.pitchDeg ?? '?'}°) le contient : ${sien ? 'oui' : 'NON'}${autres.length ? `, autre(s) pan(s) : ${autres.join(', ')}` : ''} ; contour (outline) le contient : ${dansContour == null ? 'outline absent' : dansContour ? 'oui' : 'NON'}`, sien, autres, dansContour }
      })
      const texte = lignes.map((l) => l.texte).join(' || ')
      const hors = lignes.some((l) => !l.sien && l.autres.length === 0)
      return { verdict: hors ? 'FAIL' : 'PASS', texte_lu: texte, note: hors ? 'position enregistrée hors de son pan : explique une boîte « en l\'air »' : undefined }
    })

    let premier = null
    for (const [n, delta] of [[1, 0], [2, 90]]) {
      await preuve('ACAL2143', `calepinage ${OBSTACLE}, thème ${nomTheme}, 3D angle ${n} : nombre d'étiquettes de l'${quoi} et source de chacune`, async () => {
        if (!pret) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'la carte ne s\'est pas ouverte' }
        if (n === 1) await choisirVue(o, '3d').catch(() => null)
        else await tournerCarte(page, delta)
        const inc = await tangage(page)
        if (!(inc > 0)) return { verdict: 'NON_PROUVE', texte_lu: `inclinaison ${inc}°`, note: 'la carte n\'est pas en 3D' }
        const boites = (await cotesEcran(page)) || []
        const calque = await page.evaluate(() => {
          const m = window.__carte440 && window.__carte440()
          if (!m) return null
          const lire = (id) => (m.getLayer(id) ? m.queryRenderedFeatures({ layers: [id] }) : null)
          const vus = new Set()
          const dedoublonne = (fs) => (fs || []).filter((f) => { const k = `${f.properties && (f.properties.id ?? f.properties.label ?? '')}|${JSON.stringify(f.geometry && f.geometry.coordinates).slice(0, 80)}`; if (vus.has(k)) return false; vus.add(k); return true })
          const label = dedoublonne(lire('rp9-obs-label'))
          vus.clear()
          const formes = dedoublonne(lire('rp9-obs'))
          const propre = (f) => { const p = f.properties || {}; return p.label ?? p.text ?? p.dims ?? p.name ?? JSON.stringify(p).slice(0, 60) }
          return {
            existe: Boolean(m.getLayer('rp9-obs-label')), visibilite: m.getLayer('rp9-obs-label') ? m.getLayoutProperty('rp9-obs-label', 'visibility') ?? 'visible' : null,
            opacite: m.getLayer('rp9-obs-label') ? JSON.stringify(m.getPaintProperty('rp9-obs-label', 'text-opacity') ?? null) : null,
            textes: label.map(propre), formes: formes.length, cap: Math.round(m.getBearing()), zoom: Math.round(m.getZoom() * 100) / 100,
          }
        })
        if (!calque) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte illisible' }
        const sprites = boites.filter((b) => nu(b.texte) !== '')
        const total = sprites.length + calque.textes.length
        if (n === 1) premier = { boites, calque, inc }
        const lu = `inclinaison ${inc}°, cap ${calque.cap}°, zoom ${calque.zoom} ; sprites 3D (makeDimSprite, via __rp9EtiquettesEcran) : ${sprites.length} ${sprites.length ? `[${sprites.map((b) => `« ${nu(b.texte)} » à x ${Math.round(b.x)}, y ${Math.round(b.y)}, ${Math.round(b.largeur)} × ${Math.round(b.hauteur)}`).join(' ; ')}]` : ''} ; texte du calque rp9-obs-label : ${calque.textes.length} ${calque.textes.length ? `[${calque.textes.map((t) => `« ${nu(t)} »`).join(' ; ')}]` : ''} (calque ${calque.existe ? `présent, visibilité ${calque.visibilite}, text-opacity ${calque.opacite}` : 'absent'}) ; formes rouges à plat (calque rp9-obs) : ${calque.formes} ; étiquettes au total : ${total} pour ${cibles.length} obstacle(s) ciblé(s)`
        return { verdict: total === cibles.length ? 'PASS' : 'FAIL', texte_lu: lu, note: 'un seul sprite par boîte est lisible par le crochet ; deux sprites sur la même boîte ne se verraient pas : juger aussi la capture' }
      })
    }

    await preuve('ACAL2143', `calepinage ${OBSTACLE}, thème ${nomTheme}, 3D : altitude de la boîte (estimation indirecte)`, async () => {
      if (!pret || !premier) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'relevé de 3D indisponible' }
      const cible = cibles[0]
      if (!cible) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun obstacle' }
      const ground = (await projeter(page, [[[cible.ob.centerLng, cible.ob.centerLat]]]))?.[0]?.[0]
      const sprite = premier.boites.find((b) => nu(b.texte) === nu(coteTexte(cible.ob))) || premier.boites[0]
      if (!ground || !sprite) return { verdict: 'NON_PROUVE', texte_lu: `empreinte ${ground ? 'projetée' : 'non projetée'}, sprite ${sprite ? 'lu' : 'absent'}`, note: 'sprite non visible à l\'écran' }
      const dy = ground[1] - (sprite.y + sprite.hauteur / 2) // px au-dessus du centre de l'empreinte (z = 0 de la carte)
      const lat = cible.ob.centerLat
      const mpp = (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** premier.calque.zoom
      const sin = Math.sin((premier.inc * Math.PI) / 180)
      const zEtiquette = sin > 0 ? (dy * mpp) / sin : null
      const h = cible.ob.heightM ?? null
      const assise = zEtiquette != null && h != null ? zEtiquette - h - 0.65 : null // étiquette = assise + h + 0,65 m (scene3d.ts : boxH / 2 + 0.6 au-dessus du centre)
      return {
        verdict: 'NON_PROUVE',
        texte_lu: `empreinte (centre) à l'écran x ${Math.round(ground[0])}, y ${Math.round(ground[1])} ; étiquette 3D centre x ${Math.round(sprite.x + sprite.largeur / 2)}, y ${Math.round(sprite.y + sprite.hauteur / 2)} ; décalage ${Math.round(dy)} px ; ${mpp.toFixed(3)} m/px, inclinaison ${premier.inc}° ; altitude de l'étiquette ≈ ${zEtiquette == null ? '?' : zEtiquette.toFixed(1)} m, assise de la boîte ≈ ${assise == null ? '? (hauteur non saisie)' : assise.toFixed(1)} m (hauteur ${h ?? 'repli'} m)`,
        note: "estimation grossière sans perspective : aucun crochet n'expose l'altitude de la boîte ni la scène ; l'altitude se juge sur les captures 3D ; un défaut confirmé ouvre sa propre tâche",
      }
    })
  }
})
