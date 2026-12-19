// Lot E — l'atelier du calepinage à 1440 × 900, thème clair, compte de revue (celui que la ligne 1915 du plan
// donne pour les calepinages 2004, 2013 et 2030 : société d'essai, fiches complètes, pertes saisies).
//
// Dossiers : CALEPINAGE_ATELIER (défaut 2004 : 2 pans, 2 obstacles, 11 panneaux, simulé),
//            CALEPINAGE_COMPLET (défaut 2013 : un calepinage simulé dont le résultat est complet),
//            CALEPINAGE_INCOMPLET (défaut 2004 : résultat incomplet, ACAL1840 / D-ACAL-88).
// Les rôles de 2013 et 2030 ne sont pas écrits dans le plan : à confirmer, ou à remplacer par la variable.
// Rejoue : ACAL1800, ACAL1801, ACAL1802, ACAL1803, ACAL1821, ACAL1832, et les planches Main, Panneaux, Electrique,
// Schema, Resultats, ResultatsIncomplet, Documents de ACAL1841 (capture ; verdict de fidélité au relecteur).
// Ordre : lectures et captures d'abord ; la carte d'accès solaire (mode Expert imposé par l'adresse) en dernier, remise dans son état.
// Aucun enregistrement : rien à retirer ensuite.
import { rejeu, dossier } from './_commun.mjs'
import {
  atelier, attendreEcran, boite, dire, jugerBoite, motifCouleur, planche, styleCalcule,
} from './lotE-outils.mjs'

const ATELIER = dossier('CALEPINAGE_ATELIER', 2004)
const COMPLET = dossier('CALEPINAGE_COMPLET', 2013)
const INCOMPLET = dossier('CALEPINAGE_INCOMPLET', 2004)

const PAPIER = /^rgb\(245, 244, 240\)$/
const OR_ACTION = 'rgb(226, 181, 74)'

await rejeu('lotE-atelier-bureau', { taille: 'bureau' }, async (o) => {
  const { page, preuve, juger, lire } = o

  /** Jetons `--cal-*` lus sur la coque (ACAL1800), thème courant. */
  async function jetons(clause, tache = 'ACAL1800') {
    const noms = ['--cal-papier', '--cal-surface', '--cal-actif', '--cal-action', '--cal-filet', '--cal-ombre-posee',
      '--cal-ombre-flottante', '--cal-ombre-panneau', '--cal-rayon-piece']
    const lus = []
    for (const n of noms) lus.push(`${n} = ${await styleCalcule(page, '.cal-coque', n) ?? 'absent'}`)
    return preuve(tache, clause, async () => {
      const papier = (await styleCalcule(page, '.cal-coque', '--cal-papier') || '').toLowerCase()
      const actif = (await styleCalcule(page, '.cal-coque', '--cal-actif') || '').toLowerCase()
      const action = (await styleCalcule(page, '.cal-coque', '--cal-action') || '').toLowerCase()
      if (!papier) return { verdict: 'NON_PROUVE', texte_lu: null, note: '.cal-coque ou jeton introuvable' }
      const bon = papier === '#f5f4f0' && actif === '#0c1335' && action === '#e2b54a'
      return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lus.join(' ; ') }
    })
  }

  /** Un seul aplat `--cal-action` (or) par écran : on compte les éléments visibles peints de cette couleur. */
  async function aplatsOr() {
    return page.evaluate((couleur) => [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect()
      return r.width > 8 && r.height > 8 && getComputedStyle(e).backgroundColor === couleur
    }).length, OR_ACTION)
  }

  // ===== 1. Étape Toit (planche Main) =====
  await atelier(o, ATELIER, 'toit')
  await planche(o, 'Main')
  await jetons('jetons --cal-* en thème clair (papier #f5f4f0, actif #0c1335, action #e2b54a)')

  await preuve('ACAL1801', 'bandeau flottant 16,16 1408×56 rayon 16 (Toit)', async () =>
    jugerBoite(await boite(page, '[data-testid="cal-barre-projet"]'), { x: 16, y: 16, l: 1408, h: 56, rayon: 16 }))
  await preuve('ACAL1801', 'rail flottant 76 px de large (Toit)', async () =>
    jugerBoite(await boite(page, '[data-testid="cal-rail-etapes"]'), { l: 76 }))
  await preuve('ACAL1801', 'panneau 1040,88 384×796 rayon 20 (Toit)', async () =>
    jugerBoite(await boite(page, '[data-testid="cal-panneau-etape"]'), { x: 1040, y: 88, l: 384, h: 796, rayon: 20 }))
  await preuve('ACAL1801', 'carte #rp9-map plein cadre 1440×900 (Toit)', async () =>
    jugerBoite(await boite(page, '#rp9-map'), { x: 0, y: 0, l: 1440, h: 900 }))
  // La définition de la tâche demande des pièces flottantes AVEC flou sur la carte (bandeau et rail de l'étape Toit :
  // `--cal-flottante` translucide + `--cal-flou`), pas des pièces opaques. On lit l'alpha du fond et le filtre d'arrière-plan.
  await preuve('ACAL1801', 'pièces flottantes sur la carte : fond translucide ET flou d\'arrière-plan (bandeau et rail, Toit)', async () => {
    const lus = await page.evaluate(() => ['[data-testid="cal-barre-projet"]', '[data-testid="cal-rail-etapes"]'].map((sel) => {
      const e = document.querySelector(sel)
      if (!e) return null
      const st = getComputedStyle(e)
      const m = st.backgroundColor.match(/rgba?\(([^)]+)\)/)
      const parts = m ? m[1].split(',').map((x) => parseFloat(x)) : []
      return { fond: st.backgroundColor, alpha: parts.length > 3 ? parts[3] : 1, flou: st.backdropFilter || st.webkitBackdropFilter || 'none' }
    }))
    if (lus.some((x) => x === null)) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bandeau ou rail introuvable' }
    const bon = lus.every((x) => x.alpha > 0 && x.alpha < 1 && /blur\(/.test(x.flou))
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: `bandeau ${lus[0].fond}, filtre ${lus[0].flou} ; rail ${lus[1].fond}, filtre ${lus[1].flou}` }
  })

  // Tuile active : 60×64 SANS la ligne « N à régler » (min-height 64 ; la ligne ajoute 18 px quand elle existe, le 82 px lu
  // auparavant était la tuile avec « 2 à régler »). On masque la ligne le temps de la mesure, puis on la remet.
  await preuve('ACAL1802', 'tuile active du rail 60×64 rayon 14, fond bleu nuit #0c1335 (Toit), ligne « à régler » écartée', async () => {
    const m = await page.evaluate(() => {
      const t = document.querySelector('[data-testid^="cal-etape-"][aria-current="step"]')
      if (!t) return null
      const mesurer = () => { const r = t.getBoundingClientRect(); return { l: Math.round(r.width), h: Math.round(r.height) } }
      const avec = mesurer()
      const lignes = [...t.querySelectorAll('.cal-rail-a-regler')]
      const textes = lignes.map((x) => (x.textContent || '').trim())
      const avant = lignes.map((x) => x.style.display)
      lignes.forEach((x) => { x.style.display = 'none' })
      const sans = mesurer()
      const st = getComputedStyle(t)
      const r = t.getBoundingClientRect()
      const lu = { x: Math.round(r.x), y: Math.round(r.y), ...sans, rayon: parseFloat(st.borderTopLeftRadius) || 0, fond: st.backgroundColor, police: parseFloat(st.fontSize) || 0, poids: st.fontWeight, famille: '', ombre: st.boxShadow }
      lignes.forEach((x, i) => { x.style.display = avant[i] })
      return { lu, avec, textes }
    })
    if (!m) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'tuile active introuvable' }
    const j = jugerBoite(m.lu, { l: 60, h: 64, rayon: 14, fond: motifCouleur('#0c1335') })
    return { ...j, texte_lu: `${j.texte_lu} ; servie avec la ligne ${m.textes.length ? `« ${m.textes.join(' / ')} »` : '(aucune)'} : ${m.avec.l}×${m.avec.h} px` }
  })
  await preuve('ACAL1802', '« Générer le devis » bleu nuit 140×40 rayon 11 (Toit)', async () =>
    jugerBoite(await boite(page, '[data-testid="cal-generer-devis-haut"], [data-testid="cal-bouton-devis"]'),
      { l: 140, h: 40, rayon: 11, fond: motifCouleur('#0c1335') }))
  await preuve('ACAL1802', 'un seul aplat or --cal-action à l\'écran (Toit)', async () => {
    const n = await aplatsOr()
    return { verdict: n <= 1 ? 'PASS' : 'FAIL', texte_lu: `${n} élément(s) peint(s) en ${OR_ACTION}` }
  })

  await preuve('ACAL1803', 'progression en 5 traits, « Étape 1 sur 5 » 12 px, titre 24 px Archivo (Toit)', async () => {
    const traits = await page.evaluate(() => document.querySelector('[data-testid="cal-progression-etapes"]')?.children.length ?? null)
    const rang = await boite(page, '.cal-panneau-etape-rang')
    const titre = await boite(page, '[data-testid="cal-panneau-etape-titre"]')
    const texteRang = await lire('.cal-panneau-etape-rang')
    if (traits === null || !rang || !titre) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'en-tête introuvable' }
    const bon = traits === 5 && /Étape 1 sur 5/.test(texteRang || '') && Math.round(rang.police) === 12 && Math.round(titre.police) === 24 && /archivo/i.test(titre.famille)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: `${traits} traits ; « ${texteRang} » police ${rang.police} px ; titre police ${titre.police} px, ${titre.famille}` }
  })
  await preuve('ACAL1803', 'bouton de pied 340×52 rayon 14, 15 px / 700, ombre dorée (Toit)', async () => {
    const b = await boite(page, '[data-testid="cal-action-etape-suivante"]')
    const j = jugerBoite(b, { l: 340, h: 52, rayon: 14, police: 15, poids: 700 })
    if (b && j.verdict === 'PASS' && !/201, 154, 43/.test(b.ombre)) return { verdict: 'FAIL', texte_lu: `${dire(b)} ; ombre ${b.ombre}`, note: 'ombre dorée absente' }
    return b ? { ...j, texte_lu: `${j.texte_lu} ; ombre ${b.ombre}` } : j
  })

  // ===== 2. Étape Panneaux (planche Panneaux) =====
  await atelier(o, ATELIER, 'panneaux')
  await planche(o, 'Panneaux')
  await preuve('ACAL1801', 'panneau 1040,88 384×796 rayon 20 (Panneaux)', async () =>
    jugerBoite(await boite(page, '[data-testid="cal-panneau-etape"]'), { x: 1040, y: 88, l: 384, h: 796, rayon: 20 }))
  await preuve('ACAL1802', 'un seul aplat or --cal-action à l\'écran (Panneaux)', async () => {
    const n = await aplatsOr()
    return { verdict: n <= 1 ? 'PASS' : 'FAIL', texte_lu: `${n} élément(s) peint(s) en ${OR_ACTION}` }
  })
  await preuve('ACAL1803', '« Étape 2 sur 5 », bouton de pied 340×52 (Panneaux)', async () => {
    const t = await lire('.cal-panneau-etape-rang')
    const j = jugerBoite(await boite(page, '[data-testid="cal-action-etape-suivante"]'), { l: 340, h: 52 })
    return t === null ? { verdict: 'NON_PROUVE', texte_lu: null } : { verdict: /Étape 2 sur 5/.test(t) ? j.verdict : 'FAIL', texte_lu: `« ${t} » ; ${j.texte_lu}` }
  })

  // ===== 3. Étape Électrique (planche Electrique) =====
  await atelier(o, ATELIER, 'electrique')
  await planche(o, 'Electrique')
  await preuve('ACAL1801', 'panneau 1040,88 384×796 rayon 20 (Électrique)', async () =>
    jugerBoite(await boite(page, '[data-testid="cal-panneau-etape"]'), { x: 1040, y: 88, l: 384, h: 796, rayon: 20 }))
  await preuve('ACAL1803', '« Étape 3 sur 5 » (Électrique)', async () => juger(await lire('.cal-panneau-etape-rang'), /Étape 3 sur 5/))

  // ===== 4. Schéma (planche Schema) =====
  await o.ouvrir(`/calepinage/${ATELIER}?onglet=schema`)
  await attendreEcran(page)
  await planche(o, 'Schema')

  // ===== 5. Résultats complet (planche Resultats, ACAL1832), puis incomplet =====
  await atelier(o, COMPLET, 'resultats')
  await planche(o, 'Resultats')
  await preuve('ACAL1801', 'fond papier --cal-papier derrière Résultats', async () => {
    const coque = await page.evaluate(() => {
      const f = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null }
      return { coque: f('.cal-coque'), scene: f('#rp9-studio-scene'), studio: f('#rp9-studio') }
    })
    const vu = Object.values(coque).find((v) => v && PAPIER.test(v))
    return { verdict: vu ? 'PASS' : 'FAIL', texte_lu: `coque ${coque.coque} ; scène ${coque.scene} ; studio ${coque.studio}`, note: 'repère incertain : l\'élément qui porte le papier' }
  })
  await preuve('ACAL1803', 'en-tête du panneau lu seulement par lecteur d\'écran sur Résultats', async () => {
    const r = await page.evaluate(() => {
      const t = document.querySelector('[data-testid="cal-panneau-etape-titre"]')
      if (!t) return { present: false }
      const b = t.getBoundingClientRect()
      return { present: true, l: Math.round(b.width), h: Math.round(b.height) }
    })
    if (!r.present) return { verdict: 'PASS', texte_lu: 'titre d\'étape absent du DOM sur Résultats' }
    return { verdict: r.l <= 1 && r.h <= 1 ? 'PASS' : 'FAIL', texte_lu: `titre d'étape ${r.l}×${r.h} px` }
  })
  await preuve('ACAL1832', 'carte héros 500×212 rayon 22, chiffre 58 px Archivo 700', async () => {
    const carte = await boite(page, '.cal-res-heros')
    const chiffre = await boite(page, '.cal-res-heros .cal-res-tuile-valeur')
    const j = jugerBoite(carte, { l: 500, h: 212, rayon: 22 })
    if (!carte || !chiffre) return j
    const bon = j.verdict === 'PASS' && Math.round(chiffre.police) === 58 && Number(chiffre.poids) === 700 && /archivo/i.test(chiffre.famille)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: `héros ${dire(carte)} ; chiffre police ${chiffre.police} px, poids ${chiffre.poids}, ${chiffre.famille}`, note: 'repère incertain : la boîte qui porte la police du grand chiffre' }
  })
  await preuve('ACAL1832', 'douze mini-barres mensuelles dans le héros', async () => {
    const n = await page.evaluate(() => document.querySelector('[data-testid="cal-res-minibarres"]')?.children.length ?? null)
    return n === null ? { verdict: 'NON_PROUVE', texte_lu: null } : { verdict: n === 12 ? 'PASS' : 'FAIL', texte_lu: `${n} barre(s) lue(s)` }
  })
  await preuve('ACAL1832', 'trois autres cartes de même hauteur, rayon 22', async () => {
    const r = await page.evaluate(() => [...document.querySelectorAll('[data-testid="cal-resultats-tuiles"] .cal-res-tuile:not(.cal-res-heros)')]
      .map((e) => { const b = e.getBoundingClientRect(); return { h: Math.round(b.height), l: Math.round(b.width), rayon: parseFloat(getComputedStyle(e).borderTopLeftRadius) } }))
    if (!r.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune carte lue' }
    const memeHauteur = r.every((c) => Math.abs(c.h - r[0].h) <= 2)
    return { verdict: r.length === 3 && memeHauteur && r.every((c) => Math.round(c.rayon) === 22) ? 'PASS' : 'FAIL',
      texte_lu: `${r.length} carte(s) : ${r.map((c) => `${c.l}×${c.h} r${c.rayon}`).join(' ; ')}` }
  })
  await preuve('ACAL1832', '« Mois par mois » 760×448', async () => {
    const r = await page.evaluate(() => {
      const t = document.querySelector('.cal-res-titre')
      const carte = t?.closest('section, article, .cal-res-carte') || t?.parentElement
      if (!carte) return null
      const b = carte.getBoundingClientRect()
      return { l: Math.round(b.width), h: Math.round(b.height), titre: t.textContent }
    })
    if (!r) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: Math.abs(r.l - 760) <= 2 && Math.abs(r.h - 448) <= 2 ? 'PASS' : 'FAIL', texte_lu: `« ${r.titre} » ${r.l}×${r.h} px`, note: 'repère incertain : la carte qui porte le titre' }
  })

  await atelier(o, INCOMPLET, 'resultats')
  await planche(o, 'ResultatsIncomplet')

  // ===== 6. Documents (planche Documents) =====
  await atelier(o, ATELIER, 'documents')
  await planche(o, 'Documents')
  await preuve('ACAL1801', 'fond papier --cal-papier derrière Documents', async () => {
    const f = await page.evaluate(() => getComputedStyle(document.querySelector('.cal-coque') || document.body).backgroundColor)
    return { verdict: PAPIER.test(f) ? 'PASS' : 'FAIL', texte_lu: `fond de la coque ${f}`, note: 'repère incertain : l\'élément qui porte le papier' }
  })

  // ===== 7. Carte d'accès solaire (ACAL1821), en dernier =====
  // Le bouton et la note vivent dans l'étape Toit (masqués en vue Guidé hors de cette étape) : l'adresse impose le mode
  // Expert (`?mode=expert`, sans écrire dans le navigateur). L'étape Panneaux allume la carte d'accès à l'entrée : on ne
  // clique donc le bouton que s'il est éteint (aria-pressed=false), et on le remet dans l'état où on l'a trouvé.
  await o.ouvrir(`/calepinage/${ATELIER}?mode=expert`)
  await attendreEcran(page)
  await o.cliquer(page.getByTestId('cal-etape-toit')).catch(() => {})
  const bascule = page.locator('#rp9-heatmap-toggle')
  const presente = await bascule.first().waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false)
  const lireNote = async () => page.evaluate(() => {
    const n = document.querySelector('#rp9-heatmap-note')
    if (!n) return null
    const bornes = [...n.querySelectorAll('*')].filter((e) => e.children.length === 0 && /ombre|plein soleil/i.test(e.textContent || ''))
      .map((e) => ({ t: (e.textContent || '').trim(), x: Math.round(e.getBoundingClientRect().x) }))
    return { texte: (n.textContent || '').replace(/\s+/g, ' ').trim(), bornes }
  })
  const noteRemplie = (delai = 10_000) => page.waitForFunction(() => ((document.querySelector('#rp9-heatmap-note')?.textContent) || '').trim().length > 0, null, { timeout: delai })
  const verifierLegende = async (periode) => preuve('ACAL1821', `carte d'accès solaire (${periode}) : pas de « vert/rouge », deux bornes aux deux bouts`, async () => {
    const n = await lireNote()
    if (!n || !n.texte) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'note de la carte d\'accès absente (elle se remplit quand la carte est allumée)' }
    const ombre = n.bornes.find((b) => /ombre\s*\(0\s?%\)/i.test(b.t))
    const soleil = n.bornes.find((b) => /plein soleil\s*\(100\s?%\)/i.test(b.t))
    const sansCouleurs = !/\b(vert|rouge)\b/i.test(n.texte)
    const separees = ombre && soleil && Math.abs(soleil.x - ombre.x) >= 100
    return { verdict: sansCouleurs && ombre && soleil && separees ? 'PASS' : 'FAIL',
      texte_lu: `${n.texte.slice(0, 380)} ; bornes ${n.bornes.map((b) => `« ${b.t} » x=${b.x}`).join(' | ')}` }
  })
  if (presente) {
    const allumeeAvant = (await bascule.first().getAttribute('aria-pressed')) === 'true'
    if (!allumeeAvant) await o.cliquer(bascule)
    const remplie = await noteRemplie().then(() => true).catch(() => false)
    await verifierLegende('année entière')
    const mois = page.locator('#rp9-heatmap-month')
    if (remplie && await mois.first().isVisible().catch(() => false)) {
      const indice = await mois.first().evaluate((sel) => [...sel.options].findIndex((x) => /d[ée]cembre/i.test(x.textContent || '')))
      if (indice >= 0) {
        const avant = ((await lireNote())?.texte) || ''
        await mois.first().selectOption({ index: indice })
        // La note change avec le mois : on attend son nouveau texte, pas un délai.
        await page.waitForFunction((t) => ((document.querySelector('#rp9-heatmap-note')?.textContent) || '').replace(/\s+/g, ' ').trim() !== t, avant, { timeout: 10_000 }).catch(() => {})
      }
    }
    await verifierLegende('décembre')
    // Remet la carte d'accès dans l'état où elle était à l'arrivée.
    if (!allumeeAvant && (await bascule.first().getAttribute('aria-pressed')) === 'true') await o.cliquer(bascule)
  } else {
    await preuve('ACAL1821', 'carte d\'accès solaire : note et bornes', async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Carte d\'accès solaire » (#rp9-heatmap-toggle) introuvable dans l\'étape Toit en mode Expert' }))
  }
})
