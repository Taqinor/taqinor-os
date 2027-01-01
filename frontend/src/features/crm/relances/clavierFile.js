import { useEffect, useRef, useState } from 'react'
import { SEQUENCE_MS, dansUnChamp } from '../../taches/lib/clavierListe'
import { LIGNE, lignesDuCadre } from './marqueSuivi'

/* L5S-179 — le clavier de la file (maquette, « Au clavier »). Une touche déplace, ouvre ou replie : aucune ne
   ferme une étape, n'archive une fiche ni n'arrête un suivi, et aucune n'enregistre une réponse. Muet dans un
   champ de saisie, sous une boîte ouverte, et pendant la séquence « g » ou « c » de l'ERP. */

/** Ce que l'aide montre, dans l'ordre de la maquette. */
export const TOUCHES = [
  ['Ligne suivante', '↓ ou J'],
  ['Ligne précédente', '↑ ou K'],
  ['Ouvrir ou replier la ligne', 'Entrée'],
  ['Ouvrir l’appel', 'A'],
  ['Ouvrir « Il a répondu »', 'I'],
  ['Ouvrir « Reporter »', 'R'],
  ['Passer à la suivante, sans rien écrire', 'P'],
  ['Replier ce qui est ouvert', 'Échap'],
  ['Cette aide', '?'],
]

const CLE = 'suivi.clavier.file'
const SEQUENCES = new Set(['g', 'c'])
const GESTES = { a: 'appeler', i: 'repondu', r: 'reporter' }
const FLECHES = { ArrowDown: 'suivante', ArrowUp: 'precedente' }
const LETTRES = { j: 'suivante', k: 'precedente', p: 'passer' }
// Là où les flèches ont déjà un sens : on ne les prend pas.
const A_FLECHES = '[role="radio"], [role="radiogroup"], [role="tab"], [role="menu"], [role="listbox"], [role="slider"], .cs-plus__menu'
const BOITE = '[role="dialog"], [role="alertdialog"]'

export function lireClavierAllume() {
  try { return window.localStorage.getItem(CLE) !== 'non' } catch { return true }
}
function garderClavier(allume) {
  try {
    if (allume) window.localStorage.removeItem(CLE)
    else window.localStorage.setItem(CLE, 'non')
  } catch { /* stockage refusé : le choix vaut pour la page ouverte */ }
}

/** L'action d'une frappe, ou `null`. Pur : ne lit que l'événement. */
export function actionDeTouche({ key, ctrlKey, metaKey, altKey, shiftKey }) {
  if (typeof key !== 'string' || ctrlKey || metaKey || altKey) return null
  if (key === '?') return 'aide'
  if (shiftKey) return null
  if (FLECHES[key]) return FLECHES[key]
  if (key === 'Enter') return 'ouvrir'
  if (key === 'Escape') return 'replier'
  const lettre = key.toLowerCase()
  return LETTRES[lettre] ?? (GESTES[lettre] ? `geste:${GESTES[lettre]}` : null)
}

// La ligne de la file qui contient `element` : un panneau ouvert sous une ligne compte pour elle.
function ligneDe(cadre, element) {
  let ligne = element?.closest?.(LIGNE)
  const dessous = ligne?.closest('[data-dessous]')
  if (dessous) ligne = dessous.closest(LIGNE)
  return ligne && cadre.contains(ligne) ? ligne : null
}
const courante = (cadre) => ligneDe(cadre, document.activeElement) ?? cadre.querySelector('li[data-marquee]')
const phrase = (ligne) => ligne?.querySelector('.cs-ligne__phrase')
const texteTape = (zone) => [...(zone?.querySelectorAll('input, textarea') ?? [])]
  .some((champ) => !['checkbox', 'radio'].includes(champ.type) && champ.value.trim() !== '')

function deplacer(cadre, sens) {
  const lignes = lignesDuCadre(cadre)
  if (!lignes.length) return false
  const rang = lignes.indexOf(courante(cadre))
  const cible = lignes[rang < 0 ? 0 : Math.min(Math.max(rang + sens, 0), lignes.length - 1)]
  phrase(cible)?.focus()
  cible.scrollIntoView?.({ block: 'nearest' })
  return true
}

// Échap : le panneau ouvert sur la ligne d'abord, puis la ligne. Un texte tapé dans un panneau le garde ouvert.
function replier(cadre) {
  if (document.querySelector('.cs-plus__menu')) return false // le menu « Plus » se ferme lui-même
  const ligne = courante(cadre)
  const hors = ligne?.querySelector(':scope > .cs-ligne__hors')
  if (hors) {
    if (texteTape(hors)) return false
    ligne.dispatchEvent(new CustomEvent('suivi:replier'))
    return true
  }
  if (phrase(ligne)?.getAttribute('aria-expanded') !== 'true') return false
  phrase(ligne).click()
  phrase(ligne).focus()
  return true
}

// A, I, R : presser le bouton de la ligne, s'il OUVRE un panneau. Un bouton qui enregistre d'un clic
// (`data-direct`), un lien d'appel (téléphone) ou un bouton éteint ne répondent à aucune touche.
function ouvrirGeste(cadre, code) {
  const bouton = courante(cadre)?.querySelector(`:scope > .cs-ligne__rang button[data-code="${code}"]`)
  if (!bouton || bouton.disabled || bouton.dataset.direct) return false
  bouton.focus()
  bouton.click()
  return true
}

function jouer(action, evenement, { cadre, lignes, passer }) {
  const cible = evenement.target
  if (action === 'suivante' || action === 'precedente') {
    if (FLECHES[evenement.key] && cible?.closest?.(A_FLECHES)) return false
    return deplacer(cadre, action === 'suivante' ? 1 : -1)
  }
  if (action === 'ouvrir') {
    // Sur un bouton ou un lien, Entrée garde son sens.
    if (cible?.closest?.('button, a, summary, [role="button"], [tabindex]:not([tabindex="-1"])')) return false
    const bouton = phrase(courante(cadre))
    bouton?.click()
    bouton?.focus()
    return Boolean(bouton)
  }
  if (action === 'replier') return replier(cadre)
  if (action === 'passer') {
    const etape = lignes[lignesDuCadre(cadre).indexOf(courante(cadre))]
    if (!passer || !etape || (etape.statut && etape.statut !== 'a_faire')) return false
    passer(etape.id)
    return true
  }
  return ouvrirGeste(cadre, action.slice('geste:'.length))
}

/**
 * Branche le clavier sur le cadre de la file. `lignes` : les étapes dessinées, dans l'ordre ; `passer(id)` : le
 * « Passer » de la disposition. Rend l'aide (`aide`, `setAide`) et le choix gardé (`allume`, `setAllume`).
 */
export function useClavierFile({ cadre, lignes, passer }) {
  const [aide, setAide] = useState(false)
  const [allume, setAllumeEtat] = useState(lireClavierAllume)
  const etat = useRef({})
  useEffect(() => { etat.current = { lignes, passer, allume } })
  const setAllume = (valeur) => { garderClavier(valeur); setAllumeEtat(valeur) }

  useEffect(() => {
    let derniere = { touche: '', instant: 0 }
    const surTouche = (e) => {
      const avant = derniere
      derniere = { touche: e.key, instant: Date.now() }
      if (e.defaultPrevented || !cadre.current?.isConnected) return
      if (SEQUENCES.has(avant.touche) && derniere.instant - avant.instant < SEQUENCE_MS) return
      if (dansUnChamp(e.target) || document.querySelector(BOITE)) return
      const action = actionDeTouche(e)
      if (!action) return
      if (action === 'aide') {
        // Avant l'écouteur de l'ERP (posé sur `window`) : dans la file, « ? » montre les touches de la file.
        e.preventDefault()
        e.stopPropagation()
        setAide(true)
        return
      }
      if (!etat.current.allume || (e.repeat && !['suivante', 'precedente'].includes(action))) return
      if (jouer(action, e, { cadre: cadre.current, ...etat.current })) e.preventDefault()
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [cadre])

  return { aide, setAide, allume, setAllume }
}
