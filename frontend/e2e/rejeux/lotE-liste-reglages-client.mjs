// Lot E — trois écrans pleine page à 1440 × 900 : la liste des calepinages, « Démarrage rapide » (réglages) et
// la présentation client. Compte de revue de la société d'essai (celui des calepinages de la revue, ligne 1915 du plan).
//
// Dossiers : CALEPINAGE_COMPLET (défaut 2013 : simulé, résultat complet) pour la planche Presentation,
//            CALEPINAGE_INCOMPLET (défaut 2004 : résultat incomplet, borne haute de P50 à 6 032 kWh) pour ACAL1840.
//            La liste et le démarrage rapide n'ont pas de dossier : la copie de revue en compte plusieurs (≥ 1 carte).
// Rejoue : ACAL1825 (clair puis sombre), ACAL1826, ACAL1840, planches Liste, DemarrageRapide, Presentation de ACAL1841.
// Ordre : tout est lecture ; le thème (préférence locale) est remis à clair à la fin. Aucun enregistrement.
// Rien n'est cliqué sur « Remplir les réglages vides » : la requête serait de toute façon coupée par le socle.
import { rejeu, dossier } from './_commun.mjs'
import { attendreEcran, boite, dire, jugerBoite, planche, poserTheme } from './lotE-outils.mjs'

const COMPLET = dossier('CALEPINAGE_COMPLET', 2013)
const INCOMPLET = dossier('CALEPINAGE_INCOMPLET', 2004)

await rejeu('lotE-liste-reglages-client', { taille: 'bureau' }, async (o) => {
  const { page, preuve, lire } = o

  /**
   * Fond de la page = `--cal-papier` : le premier fond peint en remontant depuis `depart`, contre le jeton résolu DANS `depart`.
   * Le jeton n'existe que sous un porteur (`.cliste`, `.cal-reglages`, `.cal-coque`...) : une sonde posée sur `body` rend
   * « transparent » et tous les fonds paraissent faux. `depart` est ici le porteur lui-même ou un de ses descendants.
   */
  async function fondPapier(depart) {
    return page.evaluate((sel) => {
      const depart = document.querySelector(sel)
      if (!depart) return { fond: null, papier: null, bon: false }
      const sonde = document.createElement('i')
      sonde.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;background-color:var(--cal-papier, transparent)'
      depart.appendChild(sonde)
      const papier = getComputedStyle(sonde).backgroundColor
      sonde.remove()
      let e = depart
      while (e) {
        const f = getComputedStyle(e).backgroundColor
        if (f && f !== 'rgba(0, 0, 0, 0)' && f !== 'transparent') return { fond: f, papier, bon: f === papier }
        e = e.parentElement
      }
      return { fond: null, papier, bon: false }
    }, depart)
  }

  async function mesuresListe(theme) {
    await o.ouvrir('/calepinage')
    await attendreEcran(page, { repere: '.cliste-carte' })
    await preuve('ACAL1825', `${theme} · fond de la page = --cal-papier`, async () => {
      const r = await fondPapier('.cliste-page')
      return r.fond ? { verdict: r.bon ? 'PASS' : 'FAIL', texte_lu: `fond ${r.fond}, --cal-papier lu dans la page ${r.papier}` } : { verdict: 'NON_PROUVE', texte_lu: null }
    })
    // Défaut de produit connu (constats-17) : dans l'ERP, la barre latérale prend 240 px et la carte sert 365×305 au lieu de
    // 435×334. La mesure n'est pas retouchée : la preuve reste FAIL tant que la mise en page n'est pas corrigée.
    await preuve('ACAL1825', `${theme} · carte de calepinage 435×334 rayon 20`, async () =>
      jugerBoite(await boite(page, '.cliste-carte'), { l: 435, h: 334, rayon: 20 }))
    await preuve('ACAL1825', `${theme} · « Nouveau calepinage » 190×46 rayon 13, poids 700`, async () =>
      jugerBoite(await boite(page, '.cliste-action'), { l: 190, h: 46, rayon: 13, poids: 700 }))
    await preuve('ACAL1825', `${theme} · puces de filtre d'état d'au moins 44 px de haut`, async () => {
      const r = await page.evaluate(() => [...document.querySelectorAll('[data-testid="cal-liste-filtres-etat"] button, [data-testid="cal-liste-filtres-etat"] [role="button"]')]
        .map((e) => ({ t: (e.textContent || '').replace(/\s+/g, ' ').trim(), h: Math.round(e.getBoundingClientRect().height) })))
      if (!r.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune puce lue' }
      return { verdict: r.every((c) => c.h >= 44) ? 'PASS' : 'FAIL', texte_lu: r.map((c) => `« ${c.t} » ${c.h} px`).join(' ; ') }
    })
    await preuve('ACAL1825', `${theme} · aucune indication « Ctrl K » ; états servis conservés`, async () => {
      const texte = await lire('.cliste-page')
      if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
      const ctrl = /Ctrl\s*\+?\s*K|⌘\s*K/i.test(texte)
      const puces = await lire('[data-testid="cal-liste-filtres-etat"]')
      return { verdict: ctrl ? 'FAIL' : 'PASS', texte_lu: `${ctrl ? 'raccourci présent' : 'aucun raccourci « Ctrl K »'} ; puces d'état lues : ${puces}` }
    })
  }

  // ===== Liste, clair =====
  await poserTheme(o, 'clair')
  await mesuresListe('clair')
  await planche(o, 'Liste', { blocs: {} })

  // ===== Démarrage rapide, clair =====
  await o.ouvrir('/calepinage/reglages/demarrage-rapide')
  await attendreEcran(page, { repere: '[data-testid="acal405-demarrage"]' })
  await planche(o, 'DemarrageRapide', { blocs: {} })
  // Le bouton du pied dit « Remplir les N réglages vides » quand la copie a des réglages à remplir, « Aucun réglage à remplir »
  // sinon : 264 px et la carte de 579 px (5 lignes) ne valent que dans le premier cas. Les réglages sont ceux de la société :
  // le script n'en pose aucun (donnée non fabricable), il dit alors NON_PROUVE avec la raison.
  const texteBouton = await lire('[data-testid="acal405-appliquer"]')
  const bouton5 = /^Remplir les 5 réglages vides/.test(texteBouton || '')
  const boutonAvecVides = /^Remplir les \d+ réglages? (vides?|cochés?)/.test(texteBouton || '')
  const raisonVide = `donnée absente : le bouton dit « ${texteBouton ?? 'introuvable'} » (aucun réglage vide dans la copie ; non fabricable, c'est un réglage de société)`
  await preuve('ACAL1826', 'carte du tableau 1408×579 rayon 22 (579 = cinq lignes de réglages vides)', async () => {
    const j = jugerBoite(await boite(page, '[data-testid="acal405-demarrage"]'), { l: 1408, h: 579, rayon: 22 })
    if (j.verdict === 'PASS' || bouton5) return { ...j, texte_lu: `${j.texte_lu} ; bouton « ${texteBouton} »` }
    if (j.verdict === 'NON_PROUVE') return j
    const largeurEtRayon = jugerBoite(await boite(page, '[data-testid="acal405-demarrage"]'), { l: 1408, rayon: 22 })
    if (largeurEtRayon.verdict === 'FAIL') return { ...largeurEtRayon, texte_lu: `${largeurEtRayon.texte_lu}` }
    return { verdict: 'NON_PROUVE', texte_lu: `${j.texte_lu} ; bouton « ${texteBouton} »`, note: `largeur et rayon conformes ; la hauteur dépend du nombre de lignes : ${raisonVide}` }
  })
  await preuve('ACAL1826', 'barre du pied 1408×76 rayon 20', async () =>
    jugerBoite(await boite(page, '[data-testid="acal405-pied"]'), { l: 1408, h: 76, rayon: 20 }))
  await preuve('ACAL1826', 'bouton « Remplir… » 264×52 rayon 14, poids 700', async () => {
    const b = await boite(page, '[data-testid="acal405-appliquer"]')
    if (!boutonAvecVides) return { verdict: 'NON_PROUVE', texte_lu: b ? dire(b) : null, note: raisonVide }
    return { ...jugerBoite(b, { l: 264, h: 52, rayon: 14, poids: 700 }), }
  })
  await preuve('ACAL1826', 'en-tête 1408×56 rayon 16 et fil « Réglages / Calepinage / Démarrage rapide »', async () => {
    const b = await boite(page, 'nav[aria-label="Fil d’Ariane"]')
    const texte = await lire('nav[aria-label="Fil d’Ariane"]')
    const j = jugerBoite(b, { l: 1408, h: 56, rayon: 16 })
    if (!b || texte === null) return j
    const fil = /Réglages\s*\/\s*Calepinage\s*\/\s*Démarrage rapide/.test(texte)
    return { verdict: j.verdict === 'PASS' && fil ? 'PASS' : 'FAIL', texte_lu: `${dire(b)} ; fil « ${texte} »` }
  })
  await preuve('ACAL1826', 'pastille « valeur publiée, non mesurée » à l\'écran', async () => {
    const texte = await page.locator('body').innerText().catch(() => null)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const m = texte.replace(/\s+/g, ' ').match(/.{0,30}valeur publiée, non mesurée.{0,10}/)
    return m ? { verdict: 'PASS', texte_lu: m[0] } : { verdict: 'FAIL', texte_lu: 'phrase absente' }
  })
  await preuve('ACAL1826', 'pas de barre latérale de l\'ERP (240 px) et fond papier', async () => {
    const r = await page.evaluate(() => {
      const haut = document.elementFromPoint(20, 450)
      const dedans = !!haut?.closest('[data-testid="cal-demarrage-rapide"]')
      const c = document.querySelector('[data-testid="cal-demarrage-rapide"]')?.getBoundingClientRect()
      return { dedans, x: c ? Math.round(c.x) : null, l: c ? Math.round(c.width) : null }
    })
    const papier = await fondPapier('[data-testid="cal-demarrage-rapide"]')
    if (r.l === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: r.dedans && r.x === 0 && r.l === 1440 && papier.bon ? 'PASS' : 'FAIL',
      texte_lu: `page à x ${r.x}, largeur ${r.l} px, l'élément à x=20 appartient à l'écran : ${r.dedans} ; fond ${papier.fond}, --cal-papier ${papier.papier}` }
  })

  // ===== Présentation client, résultat complet (planche) =====
  await o.ouvrir(`/calepinage/${COMPLET}/client`)
  await attendreEcran(page, { repere: '[data-testid="client-projet"]' })
  await planche(o, 'Presentation', { blocs: {} })

  // ===== ACAL1840 : résultat incomplet, jamais deux productions différentes =====
  await o.ouvrir(`/calepinage/${INCOMPLET}/client`)
  await attendreEcran(page, { repere: '[data-testid="client-projet"]' })
  await o.capture('client-incomplet')
  await preuve('ACAL1840', `vue client du calepinage ${INCOMPLET} : jamais deux chiffres de production différents`, async () => {
    const r = await page.evaluate(() => {
      const zone = document.querySelector('[data-testid="cal-vue-client"]') || document.body
      const texte = (zone.innerText || '').replace(/\s+/g, ' ')
      const valeurs = [...texte.matchAll(/(\d[\d\s  .]*\d|\d)\s*kWh(?!\s*\/\s*kWc)/g)].map((m) => m[1].replace(/[\s  .]/g, ''))
      const tuiles = [...document.querySelectorAll('[data-testid^="client-tuile-"]')].map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim())
      return { valeurs, tuiles }
    })
    if (!r.tuiles.length && !r.valeurs.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune tuile ni chiffre lu' }
    const distincts = [...new Set(r.valeurs)]
    return { verdict: distincts.length <= 1 ? 'PASS' : 'FAIL', texte_lu: `chiffres en kWh lus : ${r.valeurs.join(' | ') || 'aucun'} ; tuiles : ${r.tuiles.join(' | ')}`, note: 'le libellé de la tuile (nature du chiffre) est à confirmer sur la capture, selon la réponse D-ACAL-88' }
  })
  // La tuile de production dit la nature du chiffre : la pastille « Estimation » (résultat complet) ou « Estimation de la
  // pose » (D-ACAL-88, résultat incomplet) ; sans tuile kWh, la page dit « Production : calculée à la mise à jour de la
  // conception. ». Textes servis par `vueClient.helpers.js` (ETIQUETTE_SIMULATION, ETIQUETTE_ESTIMATION, PRODUCTION_A_LA_MISE_A_JOUR).
  await preuve('ACAL1840', 'tuile de production nommée par la nature du chiffre (texte lu)', async () => {
    const r = await page.evaluate(() => {
      const tuile = document.querySelector('[data-testid="client-tuile-kwh"]')
      const page = (document.querySelector('[data-testid="cal-vue-client"]') || document.body).innerText.replace(/\s+/g, ' ')
      return {
        tuile: tuile ? (tuile.innerText || '').replace(/\s+/g, ' ').trim() : null,
        pilule: tuile ? (tuile.querySelector('.cal-client-pilule')?.textContent || '').trim() : null,
        miseAJour: /Production : calculée à la mise à jour de la conception\./.test(page),
      }
    })
    if (r.tuile !== null) {
      const nommee = /^(Estimation|Simulation partielle|Estimation de la pose)$/.test(r.pilule || '')
      return { verdict: nommee ? 'PASS' : 'FAIL', texte_lu: `tuile « ${r.tuile} » ; pastille « ${r.pilule || 'absente'} »` }
    }
    if (r.miseAJour) return { verdict: 'PASS', texte_lu: 'aucune tuile kWh ; la page dit « Production : calculée à la mise à jour de la conception. »' }
    return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ni tuile kWh ni phrase « calculée à la mise à jour » : calcul en cours ou résultat sans production' }
  })

  // ===== Liste, sombre =====
  await poserTheme(o, 'sombre')
  await mesuresListe('sombre')
  await o.capture('liste-sombre')
  await poserTheme(o, 'clair')
})
