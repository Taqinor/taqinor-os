// Lot P5 — script B : les pièces posées sur la carte au téléphone, en 390 × 664 (ACAL1982, 2114, 2118, 2121, 2122, 2138, 2142),
// puis à 820 × 1180 pour la seconde moitié d'ACAL2118. À lancer DEUX FOIS : NAVIGATEUR=chromium puis NAVIGATEUR=webkit (les lignes
// disent « Chromium et WebKit », « WebKit iPhone » s'entendant WebKit de Playwright à 390 × 664 avec le toucher, amendement du lot 44 ;
// réserve du plan : à voir sur un vrai iPhone).
// Compte : un compte de revue de la société de revue (le plan n'en nomme pas). Durée : 12 minutes par navigateur.
// Cases de la copie de revue (défaut = le calepinage nommé par la ligne), aucune écriture, aucun brouillon : navigation du rail
// d'étapes (Toit, Panneaux, Électrique) et lecture ; le seul « geste » est le défilement de la barre d'outils d'ACAL2142 (page,
// rien d'enregistré). Aucun clic sur « Raccorder automatiquement », « Placer l'onduleur », module, envoi ou copie de lien.
//   CALEPINAGE_LEGENDE      2030  ACAL1982 (étape Panneaux), ACAL2121 (cote « 1,3 × 1,3 m »), ACAL2122
//   CALEPINAGE_PASTILLE_1   1980  ACAL2114, ACAL2138, ACAL2118 à 820 × 1180
//   CALEPINAGE_PASTILLE_2   2197  ACAL2114
//   CALEPINAGE_RACCORDE     2004  ACAL2118 à 390 × 664 (« un calepinage raccordé » : le raccordement doit déjà exister)
//   CALEPINAGE_COTE_CACHEE  2204  ACAL2121 (note : la cote cachée sous les pièces de la carte)
//   CALEPINAGE_PILE_1       2206  ACAL2122
//   CALEPINAGE_PILE_2       2161  ACAL2122
//   CALEPINAGE_BARRE        2163  ACAL2142
// Méthode de mesure (principe du relevé du lot 49) : `mesurerPieces` relève tous les boutons, champs, textes propres et pièces
// nommées de la coque, rognés par les ancêtres qui coupent ; une paire « recouvre » si les boîtes se coupent (getBoundingClientRect)
// sans que l'une contienne l'autre ; l'aire est en px² ; « coupé » = scrollWidth > clientWidth sur un élément qui coupe. La couverture
// du toit se prend sur les pans du document (GET layout/) projetés à l'écran par la carte. Les paires nommées de chaque ligne sont
// lues une à une (« A × B : n px² ») ; les autres recouvrements du relevé sont listés à la suite, sans décider du verdict, sauf
// ACAL2118 (« chaque pièce de l'étape sans en recouvrir une autre »).
import { rejeu, dossier, BASE_API } from './_commun.mjs'
import {
  installerSonde, ouvrirAtelier, allerEtape, lireLayout, pansDuDocument, projeter, mesurerPieces, aireDesPaires, piecesQui,
  lireCoupe, aireDansPolygones, sommetsDans, boiteBouton, cotesEcran, auSommet, depuisCote, inter, dit, nu,
} from './lotP5-outils.mjs'

const NAV = process.env.NAVIGATEUR || 'chromium'
const D = {
  legende: dossier('CALEPINAGE_LEGENDE', 2030), pastille1: dossier('CALEPINAGE_PASTILLE_1', 1980), pastille2: dossier('CALEPINAGE_PASTILLE_2', 2197),
  raccorde: dossier('CALEPINAGE_RACCORDE', 2004), coteCachee: dossier('CALEPINAGE_COTE_CACHEE', 2204),
  pile1: dossier('CALEPINAGE_PILE_1', 2206), pile2: dossier('CALEPINAGE_PILE_2', 2161), barre: dossier('CALEPINAGE_BARRE', 2163),
}
const T664 = { width: 390, height: 664 }
const T820 = { width: 820, height: 1180 }

// Pièces, par motif de leur étiquette de relevé (`mesurerPieces` : « libellé nommé (id «texte») » ou « id «texte» »).
const RE = {
  statut: /pastille d’état|note satellite|rp9-status|cal-coque-statut/i,
  barre: /barre d’outils/,
  legende: /légende du soleil|cal-pan-legende/,
  ensoleillement: /Ensoleillement de chaque panneau/i,
  hiver: /«Hiver/, ete: /«Été/, journee: /«Lire la journée/i,
  titre: /titre du panneau|cal-panneau-etape-titre/, suivante: /bouton d’étape suivante|cal-action-etape-suivante/,
  actions: /actions de la carte|cal-elec-actions-carte/, raccorder: /«Raccorder automatiquement/, modifier: /«Modifier une chaîne/,
  onduleur: /«Placer l’onduleur|«Placer l'onduleur/, annuler: /«Annuler/, resultats: /«Voir les résultats/, poignee: /poignée du tiroir|cal-tiroir-poignee/,
  zoom: /zoom [+−]/, zoomMoins: /zoom −/, plein: /bouton plein écran|rp9-plein-ecran-toggle/, boussole: /boussole|rp9-compass/,
  consigne: /bulle de consigne|consigne #rp9-etat-vide|Localisez le toit|Touchez la carte/,
  chiffres: /chiffres|cal-sur-carte-resume/, chaines: /légende des chaînes|cel-legende|Couleurs des chaînes|Chaîne \d · entrée \d/,
  couleurs: /Couleurs des chaînes/, chaine1: /Chaîne \d · entrée \d/, cheminement: /tracé sur ce plan|aucun cheminement/,
  tension: /«Tension/, courant: /«Courant/, nbChaines: /\d+ × \d+ panneaux/, kw: /\d+(?:,\d+)? kW/,
}
const PIECES_ETAPE_2118 = new RegExp([RE.chaines, RE.statut, RE.cheminement, RE.actions, RE.raccorder, RE.modifier, RE.onduleur, RE.annuler, RE.poignee, RE.resultats, RE.zoom, RE.plein, RE.nbChaines, RE.kw, RE.tension, RE.courant, /«Chaînes|Onduleur|Câble côté panneaux/].map((r) => r.source).join('|'), 'i')

await rejeu('lotP5-telephone', { taille: T664, tactile: true }, async (o) => {
  const { page, contexte, preuve } = o
  await installerSonde(contexte)

  let etat = { id: null, etape: null, pret: false, doc: null, echec: null }
  /** Ouvre `id` (si ce n'est pas déjà fait), va à l'étape, rend carte, pans projetés et relevé des pièces. */
  async function sur(id, etape, { force = false } = {}) {
    if (force || etat.id !== id) {
      etat = { id, etape: null, pret: await ouvrirAtelier(o, id), doc: null, echec: null }
      if (etat.pret) etat.doc = await lireLayout(page, BASE_API, id)
    }
    if (etat.pret && etat.etape !== etape) {
      try { await allerEtape(o, etape); etat.etape = etape; etat.echec = null } catch (e) { etat.echec = `étape « ${etape} » inaccessible : ${String(e.message).split('\n')[0]}` }
    }
    const pans = pansDuDocument(etat.doc)
    const polys = etat.pret && pans.length ? await projeter(page, pans.map((p) => p.vertices)) : null
    const m = etat.pret ? await mesurerPieces(page) : null
    return { ...etat, pans, polys, m }
  }

  const nonPret = (s) => (!s.pret ? { verdict: 'NON_PROUVE', texte_lu: null, note: 'la carte ne s\'est pas ouverte' } : s.echec ? { verdict: 'NON_PROUVE', texte_lu: null, note: s.echec } : null)
  /** « A × B » : lignes {na, nb, trouvA, trouvB, aire}. */
  const lignesPaires = (m, specs) => specs.map(([na, ra, nb, rb]) => ({ na, nb, trouvA: piecesQui(m, ra).length, trouvB: piecesQui(m, rb).length, aire: aireDesPaires(m, ra, rb) }))
  const ditPaires = (ls) => ls.map((l) => `${l.na} × ${l.nb} : ${l.trouvA && l.trouvB ? `${l.aire} px²` : `non relevée (${!l.trouvA ? l.na : l.nb} absente de cette étape)`}`).join(' ; ')
  const verdictPaires = (ls) => (ls.some((l) => l.trouvA && l.trouvB && l.aire > 0) ? 'FAIL' : ls.some((l) => l.trouvA && l.trouvB) ? 'PASS' : 'NON_PROUVE')
  const autres = (m) => {
    const ps = m?.paires || []
    return ps.length ? ps.slice(0, 12).map((p) => `${p.a} × ${p.b} = ${p.aire} px²`).join(' ; ') + (ps.length > 12 ? ` ; … (${ps.length} paires)` : '') : 'aucune'
  }
  /** Pour chaque pièce correspondant à `re` : aire de son rectangle dans les pans projetés (toit) et sommets du toit qu'elle couvre. */
  const couverture = (m, polys, re) => piecesQui(m, re).map((p) => ({ etiquette: p.etiquette, boite: p, aire: aireDansPolygones(p, polys), sommets: sommetsDans(p, polys) }))
  const ditCouverture = (cs) => (cs.length ? cs.map((c) => `${c.etiquette} (${dit(c.boite)}) couvre ${c.aire} px² du toit et ${c.sommets} sommet(s)`).join(' ; ') : 'pièce absente')
  const ditCoupes = (cs) => cs.map((c) => `${c.etiquette} : scrollWidth ${c.scrollWidth} > clientWidth ${c.clientWidth}${c.title ? ` (title ${c.title.length} car.)` : ' (sans title)'}`).join(' ; ')

  // ───────────── ACAL1982 : 2030, étape Panneaux, 390 × 664 ─────────────
  await preuve('ACAL1982', `${NAV}, calepinage ${D.legende} à 390 × 664, étape Panneaux : ni la légende (196 × 86) ni la note « Imagerie satellite indisponible » ne recouvrent le toit`, async () => {
    const s = await sur(D.legende, 'panneaux')
    const np = nonPret(s)
    if (np) return np
    if (!s.polys) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun pan lisible dans le document : couverture du toit non calculable' }
    const leg = couverture(s.m, s.polys, RE.legende)
    const note = couverture(s.m, s.polys, RE.statut)
    const texteNote = await page.evaluate(() => (document.querySelector('#rp9-status')?.textContent || '').replace(/\s+/g, ' ').trim())
    const texte = `légende : ${ditCouverture(leg)} ; note d'état « ${texteNote.slice(0, 80)} » : ${ditCouverture(note)} ; relevé ${s.m.n} pièces ; recouvrements du relevé : ${autres(s.m)}`
    if (!leg.length && !note.length) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'ni légende ni note relevées à cette étape' }
    const couvre = [...leg, ...note].some((c) => c.aire > 0)
    return { verdict: couvre ? 'FAIL' : 'PASS', texte_lu: texte, note: /Imagerie satellite indisponible/.test(texteNote) ? undefined : 'la note « Imagerie satellite indisponible » n\'est pas affichée sur cette pile (fond de carte disponible) : la partie « note » n\'est pas prouvée' }
  })

  // ───────────── ACAL2114 et ACAL2138 : 1980 et 2197, 390 × 664 ─────────────
  for (const id of [D.pastille1, D.pastille2]) {
    for (const etape of ['toit', 'panneaux', 'electrique']) {
      await preuve('ACAL2114', `${NAV}, calepinage ${id} à 390 × 664, étape ${etape === 'toit' ? 'Toit (ouverture)' : etape === 'panneaux' ? 'Panneaux' : 'Électrique'} : pastille d'état et barre d'outils disjointes, aucune ne couvre un sommet du toit${etape === 'electrique' ? ', pastille entière, ni actions de la carte ni « Raccorder automatiquement »' : ''}`, async () => {
        const s = await sur(id, etape)
        const np = nonPret(s)
        if (np) return np
        const specs = [['pastille', RE.statut, 'barre d’outils', RE.barre]]
        if (etape === 'panneaux') specs.push(['pastille', RE.statut, 'Ensoleillement de chaque panneau', RE.ensoleillement], ['pastille', RE.statut, 'Hiver', RE.hiver], ['pastille', RE.statut, 'Lire la journée', RE.journee], ['pastille', RE.statut, 'titre d’étape', RE.titre], ['pastille', RE.statut, 'bouton d’étape suivante', RE.suivante], ['zoom', RE.zoom, 'barre d’actions', RE.actions])
        if (etape === 'electrique') specs.push(['pastille', RE.statut, 'actions de la carte', RE.actions], ['pastille', RE.statut, 'Raccorder automatiquement', RE.raccorder], ['pastille', RE.statut, 'Modifier une chaîne', RE.modifier], ['pastille', RE.statut, 'titre d’étape', RE.titre], ['pastille', RE.statut, 'bouton d’étape suivante', RE.suivante], ['zoom', RE.zoom, 'actions de la carte', RE.actions])
        const ls = lignesPaires(s.m, specs)
        const coupe = await lireCoupe(page, '#rp9-status')
        const cov = s.polys ? [...couverture(s.m, s.polys, RE.statut), ...couverture(s.m, s.polys, RE.barre)] : null
        const entiere = coupe ? coupe.scrollWidth <= coupe.clientWidth || Boolean(coupe.title && coupe.title.includes(coupe.texte)) : null
        const texte = `${ditPaires(ls)} ; pastille ${coupe ? `scrollWidth ${coupe.scrollWidth} / clientWidth ${coupe.clientWidth}, title ${coupe.title ? 'oui' : 'non'}, « ${coupe.texte.slice(0, 70)} »` : 'absente'} ; toit : ${cov ? ditCouverture(cov) : 'pans non lisibles'} ; recouvrements du relevé : ${autres(s.m)}`
        let verdict = verdictPaires(ls)
        if (cov && cov.some((c) => c.sommets > 0)) verdict = 'FAIL'
        if (etape === 'electrique' && coupe && !entiere) verdict = 'FAIL'
        if (verdict === 'PASS' && !cov) verdict = 'NON_PROUVE'
        return { verdict, texte_lu: texte, note: !cov ? 'toit non projeté : couverture d\'un sommet non prouvée' : undefined }
      })
    }
  }

  await preuve('ACAL2138', `${NAV}, calepinage ${D.pastille1} à 390 × 664, étape Panneaux : la pastille se lit entière (scrollWidth ≤ clientWidth) ou son title est entier, et la carte résumé montre ses trois valeurs sans carte par-dessus`, async () => {
    const s = await sur(D.pastille1, 'panneaux')
    const np = nonPret(s)
    if (np) return np
    const coupe = await lireCoupe(page, '#rp9-status')
    const resume = await page.evaluate(() => {
      const r = document.querySelector('[data-testid="cal-sur-carte-resume"]')
      if (!r) return null
      const feuilles = [...r.querySelectorAll('*')].filter((e) => e.children.length === 0 && (e.textContent || '').trim())
      return {
        texte: (r.innerText || '').replace(/\s+/g, ' ').trim(),
        feuilles: feuilles.map((e) => {
          const b = e.getBoundingClientRect()
          const t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
          const dessus = t && !r.contains(t) ? String(t.getAttribute('data-testid') || t.id || (typeof t.className === 'string' ? t.className : '') || t.tagName).slice(0, 40) : null
          return { texte: e.textContent.trim().slice(0, 30), vu: b.width > 1 && b.height > 1 && Boolean(t) && r.contains(t), dessus }
        }),
      }
    })
    const recouvrement = (s.m?.paires || []).filter((p) => RE.chiffres.test(p.a) || RE.chiffres.test(p.b)).map((p) => `${p.a} × ${p.b} = ${p.aire} px²`)
    const entiere = coupe ? coupe.scrollWidth <= coupe.clientWidth || Boolean(coupe.title && coupe.title.includes(coupe.texte)) : null
    const chiffres = resume ? resume.feuilles.filter((f) => /\d/.test(f.texte)) : []
    const texte = `pastille ${coupe ? `scrollWidth ${coupe.scrollWidth} / clientWidth ${coupe.clientWidth}, title ${coupe.title ? `« ${coupe.title.slice(0, 90)} »` : 'absent'}, texte « ${coupe.texte.slice(0, 90)} »` : 'absente'} ; carte résumé ${resume ? `« ${resume.texte.slice(0, 90)} », valeurs : ${resume.feuilles.map((f) => `« ${f.texte} » ${f.vu ? 'visible' : `CACHÉE${f.dessus ? ` sous ${f.dessus}` : ''}`}`).join(' ; ')}` : 'absente'} ; recouvrements de la carte résumé : ${recouvrement.length ? recouvrement.join(' ; ') : 'aucun'}`
    if (!coupe || !resume) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'pastille ou carte résumé absente du relevé' }
    const ok = entiere && chiffres.length >= 3 && resume.feuilles.every((f) => f.vu) && recouvrement.length === 0
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: texte, note: chiffres.length < 3 ? 'moins de trois valeurs chiffrées lues dans la carte résumé (valeur non calculée ou cachée)' : undefined }
  })

  // ───────────── ACAL2121 : cote « 1,3 × 1,3 m » traversée par le repère rouge (2030, Panneaux) ─────────────
  async function coteEtRepere() {
    const cotes = (await cotesEcran(page)) || []
    const cote = cotes.find((c) => nu(c.texte) === '1,3 × 1,3 m') || cotes.find((c) => /\d,\d × \d,\d m/.test(nu(c.texte))) || null
    const reperes = await page.evaluate(() => {
      const m = window.__carte440 && window.__carte440()
      if (!m) return null
      const c = m.getContainer().getBoundingClientRect()
      const ids = (m.getStyle().layers || []).map((l) => l.id).filter((id) => /^rp9-obs/.test(id) && id !== 'rp9-obs-label')
      const segs = []
      const vus = new Set()
      for (const id of ids) {
        const lw = m.getPaintProperty(id, 'line-width')
        const larg = typeof lw === 'number' ? lw : 2
        for (const f of m.queryRenderedFeatures({ layers: [id] })) {
          const g = f.geometry
          const anneaux = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []
          for (const r of anneaux) {
            const pts = r.map(([lng, lat]) => { const p = m.project([lng, lat]); return [p.x + c.left, p.y + c.top] })
            const cle = id + JSON.stringify(pts.map((p) => p.map(Math.round)))
            if (vus.has(cle)) continue
            vus.add(cle)
            segs.push({ calque: id, larg, pts })
          }
        }
      }
      return { ids, segs }
    })
    return { cote, reperes, tous: cotes }
  }
  const traverses = (b, segs) => {
    let n = 0
    for (const { larg, pts } of segs) {
      const demi = Math.max(larg, 2) / 2
      for (let i = 0; i + 1 < pts.length; i += 1) {
        const [x1, y1] = pts[i]
        const [x2, y2] = pts[i + 1]
        const long = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1)))
        for (let k = 0; k <= long; k += 1) {
          const x = x1 + ((x2 - x1) * k) / long
          const y = y1 + ((y2 - y1) * k) / long
          if (x >= b.x - demi && x <= b.droite + demi && y >= b.y - demi && y <= b.bas + demi) n += 1
        }
      }
    }
    return n
  }

  await preuve('ACAL2121', `${NAV}, calepinage ${D.legende} à 390 × 664, étape Panneaux : la cote « 1,3 × 1,3 m » de l'obstacle n'est coupée par aucun trait du repère rouge`, async () => {
    const s = await sur(D.legende, 'panneaux')
    const np = nonPret(s)
    if (np) return np
    const { cote, reperes, tous } = await coteEtRepere()
    if (!reperes) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte illisible' }
    if (!cote) return { verdict: 'NON_PROUVE', texte_lu: `cotes lues : ${tous.map((c) => `« ${nu(c.texte)} »`).join(' ; ') || 'aucune'} ; calques ${reperes.ids.join(', ')}`, note: 'aucune cote d\'obstacle à l\'écran (obstacle hors cadre ou aucune cote affichée)' }
    const b = depuisCote(cote)
    const n = traverses(b, reperes.segs)
    const dessous = await auSommet(page, b)
    return {
      verdict: n === 0 ? 'PASS' : 'FAIL',
      texte_lu: `cote « ${nu(cote.texte)} » (${dit(b)}) ; ${reperes.segs.length} contour(s) du repère (calques ${reperes.ids.join(', ')}) ; points du trait dans la boîte de la cote (marge de la demi-largeur du trait) : ${n} ; élément au sommet au centre de la cote : ${dessous}`,
      note: 'le repère rouge est lu comme les contours des calques rp9-obs (formes à plat) ; un repère en icône ponctuelle n\'est pas mesuré ; juger aussi la capture',
    }
  })

  await preuve('ACAL2121', `${NAV}, calepinage ${D.coteCachee} à 390 × 664, étape Panneaux (note du lot 47 : la cote est cachée sous les pièces posées sur la carte)`, async () => {
    const s = await sur(D.coteCachee, 'panneaux')
    const np = nonPret(s)
    if (np) return np
    const { cote, tous } = await coteEtRepere()
    if (!cote) return { verdict: 'NON_PROUVE', texte_lu: `cotes lues : ${tous.map((c) => `« ${nu(c.texte)} »`).join(' ; ') || 'aucune'}`, note: 'aucune cote d\'obstacle à l\'écran' }
    const b = depuisCote(cote)
    const dessus = (s.m?.pieces || []).map((p) => ({ e: p.etiquette, a: Math.round(inter(b, p)) })).filter((x) => x.a > 0)
    const sommet = await auSommet(page, b)
    return {
      verdict: dessus.length === 0 && sommet === 'carte' ? 'PASS' : 'FAIL',
      texte_lu: `cote « ${nu(cote.texte)} » (${dit(b)}) ; élément au sommet au centre : ${sommet} ; pièces qui la recouvrent : ${dessus.length ? dessus.map((x) => `${x.e} ${x.a} px²`).join(' ; ') : 'aucune'}`,
    }
  })

  // ───────────── ACAL2122 : pile de zoom et boussole, étapes Toit puis Panneaux ─────────────
  for (const id of [D.pile1, D.pile2, D.legende]) {
    for (const etape of ['toit', 'panneaux']) {
      await preuve('ACAL2122', `${NAV}, calepinage ${id} à 390, étape ${etape === 'toit' ? 'Toit' : 'Panneaux'} : la pile de zoom (+ / − / plein écran) et la boussole ne recouvrent ni la consigne, ni « Annuler »${etape === 'panneaux' ? ', ni « Été »' : ''}`, async () => {
        const s = await sur(id, etape)
        const np = nonPret(s)
        if (np) return np
        const specs = []
        for (const [nom, re] of [['zoom +', /zoom \+/], ['zoom −', RE.zoomMoins], ['plein écran', RE.plein], ['boussole', RE.boussole]]) {
          specs.push([nom, re, 'consigne', RE.consigne], [nom, re, 'Annuler', RE.annuler])
          if (etape === 'panneaux') specs.push([nom, re, 'Été', RE.ete])
        }
        const ls = lignesPaires(s.m, specs)
        const pile = piecesQui(s.m, RE.zoom).length + piecesQui(s.m, RE.plein).length + piecesQui(s.m, RE.boussole).length
        return {
          verdict: pile === 0 ? 'NON_PROUVE' : verdictPaires(ls),
          texte_lu: `${ditPaires(ls)} ; pile et boussole relevées : ${pile} pièce(s) ; recouvrements du relevé : ${autres(s.m)}`,
          note: etape === 'toit' && !piecesQui(s.m, RE.consigne).length ? 'aucune consigne affichée (toit déjà tracé) : la paire consigne n\'est pas relevable sur ce calepinage' : undefined,
        }
      })
    }
  }

  // ───────────── ACAL2118 : étape Raccordement (390 × 664 sur 2004, 820 × 1180 sur 1980) ─────────────
  async function etapeRaccordement(id, taille) {
    const s = await sur(id, 'electrique')
    const np = nonPret(s)
    if (np) return np
    const m = s.m
    const texteEtape = await page.evaluate(() => (document.querySelector('[data-testid="cal-panneau-etape"]')?.innerText || '').replace(/\s+/g, ' ').trim())
    const raccorde = /Chaîne \d/.test(texteEtape) || piecesQui(m, RE.chaine1).length > 0
    const nommees = taille === 'telephone'
      ? [['poignée du tiroir', RE.poignee, 'Voir les résultats', RE.resultats], ['« 1 × 6 panneaux »', RE.nbChaines, '« 5 kW »', RE.kw], ['zoom +', RE.zoom, 'actions de la carte', RE.actions], ['Couleurs des chaînes', RE.couleurs, 'actions de la carte', RE.actions], ['Chaîne 1 · entrée 1', RE.chaine1, 'actions de la carte', RE.actions], ['note satellite', RE.statut, 'actions de la carte', RE.actions]]
      : [['Placer l’onduleur', RE.onduleur, 'Tension… forte chaleur', RE.tension], ['Courant…', RE.courant, 'Voir les résultats', RE.resultats], ['note satellite', RE.statut, 'Raccorder automatiquement', RE.raccorder], ['« aucun cheminement tracé sur ce plan »', RE.cheminement, 'zoom +', RE.zoom], ['Couleurs des chaînes', RE.couleurs, 'actions de la carte', RE.actions], ['Chaîne 1 · entrée 1', RE.chaine1, 'actions de la carte', RE.actions], ['note satellite', RE.statut, 'actions de la carte', RE.actions]]
    const ls = lignesPaires(m, nommees)
    const generales = (m.paires || []).filter((p) => PIECES_ETAPE_2118.test(p.a) && PIECES_ETAPE_2118.test(p.b))
    const cote = ((await cotesEcran(page)) || []).find((c) => /\d,\d × \d,\d m/.test(nu(c.texte)))
    const surCote = cote ? (m.pieces || []).map((p) => ({ e: p.etiquette, a: Math.round(inter(depuisCote(cote), p)) })).filter((x) => x.a > 0) : []
    const coupes = (m.coupes || []).filter((c) => !c.title)
    const texte = `taille ${taille} ; raccordé : ${raccorde ? 'oui' : 'NON (aucune « Chaîne n » lue)'} ; paires nommées : ${ditPaires(ls)} ; toutes les paires entre pièces de l'étape : ${generales.length ? generales.map((p) => `${p.a} × ${p.b} = ${p.aire} px²`).join(' ; ') : 'aucune'} ; cote ${cote ? `« ${nu(cote.texte)} » recouverte par : ${surCote.length ? surCote.map((x) => `${x.e} ${x.a} px²`).join(' ; ') : 'aucune pièce'}` : 'absente de l\'écran'} ; textes coupés sans title : ${coupes.length ? ditCoupes(coupes) : 'aucun'} ; recouvrements du relevé : ${autres(m)}`
    if (!raccorde) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'le calepinage n\'est pas raccordé : l\'étape Raccordement n\'a pas ses pièces (la ligne demande « un calepinage raccordé » ; raccorder à la main, le script n\'écrit rien)' }
    const faux = ls.some((l) => l.trouvA && l.trouvB && l.aire > 0) || generales.length > 0 || surCote.length > 0 || coupes.length > 0
    return { verdict: faux ? 'FAIL' : ls.some((l) => l.trouvA && l.trouvB) ? 'PASS' : 'NON_PROUVE', texte_lu: texte }
  }
  await preuve('ACAL2118', `${NAV}, calepinage ${D.raccorde} à 390 × 664, étape Raccordement : aucune boîte (carte « Chaînes », note satellite, titre « …tracé sur ce plan », légende « Chaîne 1 · entrée 1 », cote 1,3 m, menu) n'en recouvre une autre ; valeurs entières ; poignée du tiroir × « Voir les résultats » ; zoom et « Couleurs des chaînes » × actions`, () => etapeRaccordement(D.raccorde, 'telephone'))

  // ───────────── ACAL2142 : la barre d'outils du Toit au doigt (2163) ─────────────
  await preuve('ACAL2142', `${NAV}, calepinage ${D.barre} à 390 × 664, étape Toit : un geste au doigt sur la barre d'outils amène « Rétablir » dans l'écran (scrollLeft et position de « Rétablir » relevés)`, async () => {
    const s = await sur(D.barre, 'toit', { force: true })
    const np = nonPret(s)
    if (np) return np
    const lireBarre = async () => ({ barre: await lireCoupe(page, '[data-testid="cal-barre-outils-carte"]'), retablir: await boiteBouton(page, 'Rétablir') })
    const dans = (r, e) => Boolean(r && e && r.x >= e.x - 1 && r.droite <= e.x + e.w + 1 && r.droite <= 390)
    const avant = await lireBarre()
    if (!avant.barre) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'barre d\'outils absente' }
    const css = await page.evaluate(() => { const b = document.querySelector('[data-testid="cal-barre-outils-carte"]'); const c = getComputedStyle(b); return `overflow-x ${c.overflowX}, touch-action ${c.touchAction}, scroll-snap-type ${c.scrollSnapType}` })
    const dit2 = (x) => `scrollLeft ${x.barre.scrollLeft}, scrollWidth ${x.barre.scrollWidth}, clientWidth ${x.barre.clientWidth}, « Rétablir » ${x.retablir ? `x ${Math.round(x.retablir.x)} à ${Math.round(x.retablir.droite)}` : 'absent'} ${dans(x.retablir, x.barre) ? '(dans l\'écran)' : '(HORS de l\'écran)'}`
    const lu = [`avant le geste : ${dit2(avant)} ; ${css}`]
    const cx = Math.round(avant.barre.x + avant.barre.w / 2)
    const cy = Math.round(avant.barre.y + avant.barre.h / 2)
    if (NAV === 'chromium') {
      const cdp = await contexte.newCDPSession(page)
      await cdp.send('Input.synthesizeScrollGesture', { x: cx, y: cy, xDistance: -220, yDistance: 0, speed: 600, gestureSourceType: 'touch' })
      await page.waitForTimeout(700)
      const apres = await lireBarre()
      lu.push(`après un glissement tactile (CDP Input.synthesizeScrollGesture, source « touch », 220 px vers la gauche) : ${dit2(apres)}`)
      return {
        verdict: dans(apres.retablir, apres.barre) ? 'PASS' : 'FAIL',
        texte_lu: lu.join(' ; '),
        note: 'geste tactile sous CHROMIUM : la ligne demande WebKit ; sous WebKit un glissement au doigt n\'est pas automatisable (voir le passage NAVIGATEUR=webkit)',
      }
    }
    // WebKit : Playwright n'a ni balayage tactile ni CDP ; la molette (refusée en iPhone, essayée ici) et le défilement par programme sont relevés.
    let molette = 'molette acceptée'
    try { await page.mouse.move(cx, cy); await page.mouse.wheel(220, 0); await page.waitForTimeout(500) } catch (e) { molette = `molette refusée : ${String(e.message).split('\n')[0].slice(0, 90)}` }
    const apresMolette = await lireBarre()
    lu.push(`${molette} ; après : ${dit2(apresMolette)}`)
    await page.evaluate(() => { const b = document.querySelector('[data-testid="cal-barre-outils-carte"]'); b.scrollTo({ left: b.scrollWidth, behavior: 'instant' }) })
    await page.waitForTimeout(400)
    const apresProg = await lireBarre()
    lu.push(`après défilement par programme jusqu'à la fin : ${dit2(apresProg)}`)
    return {
      verdict: 'NON_PROUVE', texte_lu: lu.join(' ; '),
      note: 'AUCUN geste au doigt n\'a été fait : Playwright WebKit n\'a pas de balayage tactile ; le relevé ne dit que scrollLeft et la place de « Rétablir » avant et après la molette et le défilement par programme ; le geste au doigt reste à faire sur un vrai iPhone ou un simulateur',
    }
  })

  // ───────────── ACAL2118 (suite) : 1980 à 820 × 1180 ─────────────
  await o.changerTaille(T820)
  await preuve('ACAL2118', `${NAV}, calepinage ${D.pastille1} à 820 × 1180, étape Raccordement : « Placer l'onduleur » × « Tension… forte chaleur », « Courant… » × « Voir les résultats », note satellite × carte « Raccorder automatiquement », et chaque pièce de l'étape sans en recouvrir une autre`, async () => {
    etat = { id: null, etape: null, pret: false, doc: null, echec: null }
    return etapeRaccordement(D.pastille1, 'tablette')
  })
  await o.changerTaille(T664)
})
