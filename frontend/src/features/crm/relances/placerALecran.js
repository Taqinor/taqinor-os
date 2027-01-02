import { useEffect } from 'react'

// N1 / B1 — amener un formulaire ENTIER à l'écran, du libellé de son premier champ à son dernier bouton, en
// déplaçant le cadre qui défile. Le calcul est fait ici, à la main : il rend la même place dans tous les moteurs
// (WebKit n'a pas l'ancrage de défilement, et `scrollIntoView` n'y laisse pas le formulaire au même endroit).
// Rien ne reste sous l'en-tête collant, ni sous la barre d'onglets du téléphone.
const CHAMPS = 'input, textarea, select'
const HORS_PLACEMENT = '.cs-appel__zone'
const defile = (e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)

/** Le haut et le bas de ce qui se voit vraiment dans le cadre : sous l'en-tête, au-dessus de la barre d'onglets. */
function fenetre(cadre, marge) {
  const boite = cadre === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : cadre.getBoundingClientRect()
  const entete = document.querySelector('header.header')?.getBoundingClientRect()
  const barre = document.querySelector('.bottom-tabbar')?.getBoundingClientRect()
  const sousEntete = entete?.height && entete.top <= 1 ? entete.bottom : 0
  return {
    haut: Math.max(boite.top, sousEntete, 0) + marge,
    bas: Math.min(boite.bottom, window.innerHeight, barre?.height ? barre.top : Infinity) - marge,
  }
}

export function placerALecran(debut, fin, marge = 8) {
  if (!debut || !fin) return
  let cadre = debut.parentElement
  while (cadre && !defile(cadre)) cadre = cadre.parentElement
  cadre ??= document.scrollingElement
  if (!cadre) return
  const { haut, bas } = fenetre(cadre, marge)
  const d = debut.getBoundingClientRect().top
  const f = fin.getBoundingClientRect().bottom
  // Le bas d'abord, puis le haut : un formulaire plus haut que l'écran montre son début.
  let ecart = 0
  if (f > bas) ecart = f - bas
  if (d - ecart < haut) ecart = d - haut
  if (Math.abs(ecart) >= 1) cadre.scrollTop += ecart
}

export const libelleDe = (champ, dans) => (champ.id && dans.querySelector(`label[for="${CSS.escape(champ.id)}"]`)) || champ.closest('label')

/** Place ce qui vient de s'ouvrir dans `noeud` : le nœud entier s'il tient à l'écran, sinon du libellé de son
    premier champ à son dernier bouton. Sans champ ni bouton, rien ne bouge. */
export function placerFormulaire(noeud, marge = 8) {
  if (!noeud?.isConnected) return
  const champs = [...noeud.querySelectorAll(CHAMPS)].filter((c) => c.type !== 'hidden' && c.getClientRects().length)
  if (!champs.length) return
  const boutons = [...noeud.querySelectorAll('button')].filter((b) => b.getClientRects().length
    && (champs[0].compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING))
  const libelle = libelleDe(champs[0], noeud)
  const debut = libelle && libelle.getBoundingClientRect().top < champs[0].getBoundingClientRect().top ? libelle : champs[0]
  const fin = boutons[boutons.length - 1] ?? champs[champs.length - 1]
  const entier = noeud.getBoundingClientRect()
  if (entier.height <= window.innerHeight * 0.6) placerALecran(noeud, noeud, marge)
  else placerALecran(debut, fin, marge)
}

// Le dernier geste de la personne : seul ce qu'ELLE ouvre est placé, jamais ce qu'une relecture de la file ajoute.
let dernierGeste = 0
const noterGeste = () => { dernierGeste = Date.now() }
let ecoute = false
function ecouterLesGestes() {
  if (ecoute) return
  ecoute = true
  for (const e of ['pointerdown', 'click', 'keydown']) document.addEventListener(e, noterGeste, true)
}

/** B1 — tout formulaire ou confirmation qui s'ouvre sous `ref` (une ligne du suivi, un panneau) est placé entier à
    l'écran : à son ouverture, puis une fois les replis finis (0,3 s). Une règle pour toutes les ouvertures.
    `saufSi` : une ouverture qui a déjà son propre placement (l'issue du script d'appel, N1). */
export function usePlacerFormulaires(ref, saufSi) {
  useEffect(() => {
    const racine = ref.current
    if (!racine || typeof MutationObserver === 'undefined') return undefined
    ecouterLesGestes()
    let minuteries = []
    const observateur = new MutationObserver((mutations) => {
      if (Date.now() - dernierGeste > 1500 || saufSi?.()) return
      // Ce qui arrive DANS la zone du script d'appel (phrase, questions servies, même avec un champ) n'est pas une
      // ouverture de la personne : la phrase à dire ne bouge pas de sa zone (L5S-153, D-SUIVI-6).
      const ouverts = mutations.flatMap((m) => [...m.addedNodes])
        .filter((n) => n.nodeType === 1 && (n.matches(CHAMPS) || n.querySelector(CHAMPS)) && !n.closest(HORS_PLACEMENT))
        .filter((n) => !n.querySelector(HORS_PLACEMENT))
      const noeud = ouverts[ouverts.length - 1]
      if (!noeud) return
      minuteries.forEach(clearTimeout)
      minuteries = [0, 300].map((delai) => setTimeout(() => placerFormulaire(noeud), delai))
    })
    observateur.observe(racine, { childList: true, subtree: true })
    return () => { observateur.disconnect(); minuteries.forEach(clearTimeout) }
  }, [ref, saufSi])
}
