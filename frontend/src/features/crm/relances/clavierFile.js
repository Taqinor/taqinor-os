/* L5S-179 — la file au clavier (maquette) : flèches ou J et K parcourent, Entrée ouvre, P passe, « ? » montre l'aide.
   A, I et R ouvrent le panneau d'un geste de la ligne marquée, sans rien envoyer ni composer.
   Échap ferme un panneau de la ligne (`LigneSuivi`), puis la fiche à côté. Muet dans un champ et sous une fenêtre ;
   aucune touche seule ne clôt une étape, ne classe ni n'arrête : ces gestes n'ont pas de touche. */
import { useContext, useEffect, useRef, useState } from 'react'
import { ReactReduxContext } from 'react-redux'
import { dialogueParDessus } from '../../../providers/focusedRecordShortcuts'
import { SEQUENCE_MS, dansUnChamp } from '../../taches/lib/clavierListe'
import { safeGet, safeSet } from '../../../lib/safeStorage'
import { lignesDuCadre } from './marqueSuivi'

export const TOUCHES_FILE = [
  { touches: ['↓', 'J'], effet: 'Ligne suivante' },
  { touches: ['↑', 'K'], effet: 'Ligne précédente' },
  { touches: ['Entrée'], effet: 'Ouvrir la ligne, ou la refermer' },
  { touches: ['A'], effet: 'Ouvrir l’appel' },
  { touches: ['I'], effet: 'Ouvrir « Il a répondu »' },
  { touches: ['R'], effet: 'Ouvrir « Reporter »' },
  { touches: ['P'], effet: 'Passer à la ligne suivante, sans rien noter' },
  { touches: ['Échap'], effet: 'Fermer le panneau ou la fiche ouverte à côté' },
  { touches: ['Ctrl Z'], effet: 'Annuler le dernier geste' },
  { touches: ['?'], effet: 'Montrer cette aide' },
]

const ACTIONS = { ArrowDown: 'suivante', j: 'suivante', ArrowUp: 'precedente', k: 'precedente', p: 'passer', Enter: 'ouvrir' }
const PANNEAUX = { a: 'appeler', i: 'repondu', r: 'reporter' }
// Ce qui lit déjà les flèches : un choix, des onglets, un menu, un texte qui défile, la fiche à côté.
const AUTRES = '[role="radiogroup"], [role="tablist"], [role="menu"], [role="listbox"], .cs-appel__zone, .cs-fiche'

/** Actif sauf choix contraire, gardé par personne et par appareil. */
export function useChoixClavier() {
  const personne = useContext(ReactReduxContext)?.store.getState().auth?.user?.id
  const cle = `taqinor.relance.clavier.${personne ?? 'moi'}`
  const [actif, setActif] = useState(() => safeGet(cle) !== 'non')
  const changer = (oui) => { safeSet(cle, oui ? 'oui' : 'non'); setActif(oui) }
  return [actif, changer]
}

const phraseDe = (ligne) => ligne?.querySelector('.cs-ligne__phrase')

function parcourir(cadre, depuis, sens) {
  const lignes = lignesDuCadre(cadre)
  const rang = lignes.indexOf(depuis ?? cadre.querySelector('[data-marquee]'))
  phraseDe(lignes[Math.min(Math.max(rang + sens, 0), lignes.length - 1)])?.focus()
}

/** `racine` : la disposition ; `onPasser` passe la ligne marquée ; `onPanneau` ouvre le panneau d'un de ses gestes ; `onAide` ouvre l'aide, même clavier éteint. */
export function useClavierFile({ racine, actif, onPasser, onPanneau, onAide }) {
  const rappels = useRef({})
  useEffect(() => { rappels.current = { onPasser, onPanneau, onAide } })
  useEffect(() => {
    let avant = { touche: '', instant: 0 }
    const surTouche = (e) => {
      const precedente = avant
      avant = { touche: e.key, instant: Date.now() }
      const cadre = racine.current?.querySelector('.cs-file__cadre')
      if (!cadre || typeof e.key !== 'string' || e.defaultPrevented || e.altKey || dansUnChamp(e.target) || dialogueParDessus(document.body)) return
      const faire = (geste) => { e.preventDefault(); e.stopPropagation(); geste?.() }
      if (e.ctrlKey || e.metaKey) {
        const annuler = actif && !e.shiftKey && e.key.toLowerCase() === 'z' && racine.current.querySelector('[data-annuler]:not(:disabled)')
        if (annuler) faire(() => annuler.click())
        return
      }
      if (e.key === '?') { faire(rappels.current.onAide); return }
      // La lettre qui suit « g » ou « c » appartient aux raccourcis de tout l'ERP.
      if (['g', 'c'].includes(precedente.touche) && avant.instant - precedente.instant < SEQUENCE_MS) return
      if (e.key === 'Escape') {
        const croix = racine.current.querySelector('.cs-fiche .modal-close')
        if (croix && !e.target.closest?.('.cs-fiche')) faire(() => croix.click())
        return
      }
      const action = actif && !e.shiftKey ? ACTIONS[e.key] ?? PANNEAUX[e.key] : null
      if (!action || e.target.closest?.(AUTRES)) return
      if (PANNEAUX[e.key]) faire(() => rappels.current.onPanneau(action))
      else if (action === 'ouvrir') {
        // Sur un bouton ou un lien, Entrée l'active déjà.
        if (e.target === document.body) faire(() => phraseDe(cadre.querySelector('[data-marquee]'))?.click())
      } else if (action === 'passer') faire(rappels.current.onPasser)
      else faire(() => parcourir(cadre, e.target.closest?.('.cs-ligne'), action === 'suivante' ? 1 : -1))
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [racine, actif])
}
