import { LIGNE, lignesDuCadre } from './marqueSuivi'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../ui'
import Piece from './coque/Piece'
import PastilleFiltre from './PastilleFiltre'
import { familleCanal } from './parcours'
import { libelleFaiteParPlanification } from './visiteGuidance'

/* L5S-134 — la file du suivi en UNE pièce blanche : ce qu'on lui confie défile dans son cadre, avec un
   pied et un fondu au bas. Elle ne lit et ne trie rien : les lignes restent dessinées par l'appelant, dans
   son ordre. Un clic ou le clavier dans une ligne la marque (`onMarquer` reçoit la touche). */

// `libelleVide` : ce que dit la liste quand le filtre est choisi et que rien n'y correspond.
const FILTRES = [
  { value: 'tout', label: 'Tout' },
  { value: 'appels', label: 'Appels', libelleVide: 'Aucun appel dans cette liste.' },
  { value: 'messages', label: 'Messages', libelleVide: 'Aucun message dans cette liste.' },
  { value: 'taches', label: 'Tâches', libelleVide: 'Aucune tâche dans cette liste.' },
  { value: 'emails', label: 'E-mails', libelleVide: 'Aucun e-mail dans cette liste.' },
]

/** La catégorie d'une ligne : une TÂCHE d'abord (`est_tache`, servi), sinon le canal. */
function categorie(etape) {
  if (etape.est_tache) return 'taches'
  if (etape.canal === 'email') return 'emails'
  return familleCanal(etape.canal) === 'message' ? 'messages' : 'appels'
}

// L5S-136 — le serveur ne pagine pas encore : l'écran montre 50 lignes, puis 50 de plus à la demande.
const TRANCHE = 50

/** Le filtre et la tranche d'une liste : `garde` dit si une ligne passe, `limite` combien on en montre.
    `vue` (onglet, période) : en changer repart de 50, comme changer de filtre. */
// eslint-disable-next-line react-refresh/only-export-components -- la règle du filtre vit avec ses pastilles.
export function useFiltreEtTranche(vue) {
  const [filtre, setFiltre] = useState('tout')
  const cle = `${vue}|${filtre}`
  const [tranche, setTranche] = useState({ cle, limite: TRANCHE })
  const limite = tranche.cle === cle ? tranche.limite : TRANCHE
  return {
    filtre,
    setFiltre: (valeur) => { setFiltre(valeur); setTranche({ cle: '', limite: TRANCHE }) },
    limite,
    garde: (etape) => filtre === 'tout' || categorie(etape) === filtre,
    libelleVide: FILTRES.find((f) => f.value === filtre)?.libelleVide,
    voirSuite: () => setTranche({ cle, limite: limite + TRANCHE }),
  }
}

// Les statuts autres que « à faire », avec les mots de l'écran. « En retard » est une part de « à faire ».
const AUTRES_STATUTS = [
  ['fait', 'faite', 'faites'],
  ['sautee', 'sautée', 'sautées'],
  ['annulee', 'annulée (moteur)', 'annulées (moteur)'],
]

/** L'en-tête de la file : les populations des MÊMES lignes que la pastille « Tout » (fiche d'exemple à part).
    Un statut sans ligne ne s'écrit pas ; « à faire » se dit toujours. Une visite planifiée se lit « Faite ». */
export function CompteFile({ lignes }) {
  const statuts = lignes.filter((e) => !e.exemple)
    .map((e) => (libelleFaiteParPlanification(e) ? 'fait' : e.statut))
  const nombre = (statut) => statuts.filter((s) => s === statut).length
  const aFaire = nombre('a_faire')
  return (
    <>
      {aFaire} <span className="cs-suivi-compte__mot">{aFaire > 1 ? 'relances' : 'relance'} </span>à faire
      {AUTRES_STATUTS.map(([statut, un, plusieurs]) => nombre(statut) > 0 && (
        <span key={statut} className="cs-suivi-compte__autre"> · {nombre(statut)} {nombre(statut) > 1 ? plusieurs : un}</span>
      ))}
    </>
  )
}

/** La rangée de filtres. Les comptes sont ceux de la liste entière chargée, jamais de la tranche ;
    la fiche d'exemple reste hors compteurs (PEM21). Compter n'est pas trier. */
export function FiltresFile({ lignes, actif, onChoisir }) {
  const vraies = lignes.filter((e) => !e.exemple)
  // L5S-285 — au téléphone la rangée défile de côté : elle DIT qu'il reste des pastilles (fondu du bord où
  // il en reste, `data-suite` à droite, `data-avant` à gauche). Mesuré, jamais supposé : rien si tout tient.
  const rangee = useRef(null)
  const [bords, setBords] = useState({ avant: false, suite: false })
  useEffect(() => {
    const el = rangee.current
    if (!el) return undefined
    const mesurer = () => {
      const parcouru = Math.abs(el.scrollLeft)
      const neuf = { avant: parcouru > 1, suite: el.scrollWidth - el.clientWidth - parcouru > 1 }
      setBords((b) => (b.avant === neuf.avant && b.suite === neuf.suite ? b : neuf))
    }
    el.addEventListener('scroll', mesurer, { passive: true })
    const veille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mesurer)
    veille?.observe(el)
    const image = requestAnimationFrame(mesurer)
    return () => { el.removeEventListener('scroll', mesurer); veille?.disconnect(); cancelAnimationFrame(image) }
  }, [vraies.length])
  return (
    <div
      className="crm-jetons cs-filtres mb-3" role="group" aria-label="Filtrer par type" ref={rangee}
      data-avant={bords.avant ? 'oui' : undefined} data-suite={bords.suite ? 'oui' : undefined}
    >
      {FILTRES.map(({ value, label }) => (
        <PastilleFiltre
          key={value} actif={actif === value} onClick={() => onChoisir(value)}
          compte={value === 'tout' ? vraies.length : vraies.filter((e) => categorie(e) === value).length}
        >
          {label}
        </PastilleFiltre>
      ))}
    </div>
  )
}

/** Le bas de la liste : ce qui reste à montrer. */
export function SuiteFile({ reste, onSuite }) {
  if (reste <= 0) return null
  return (
    <Button type="button" variant="outline" className="mt-3 w-full" onClick={onSuite}>
      {reste === 1 ? 'Voir la suivante' : `Voir les ${Math.min(reste, TRANCHE)} suivantes`}
    </Button>
  )
}

export default function FileSuivi({ lignes = [], onMarquer, cadre, children, ...reste }) {
  const marquer = (evenement) => {
    let ligne = evenement.target.closest?.(LIGNE)
    const dessous = ligne?.closest('[data-dessous]')
    if (dessous) ligne = dessous.closest(LIGNE)
    if (!ligne) return
    // Les lignes sont dessinées dans l'ordre de `lignes` : le rang suffit, sans toucher à la ligne.
    const rang = lignesDuCadre(evenement.currentTarget).indexOf(ligne)
    if (lignes[rang]) onMarquer?.(lignes[rang].id)
  }
  return (
    <Piece className="cs-file" aria-label="File du suivi" {...reste}>
      <div className="cs-file__cadre" ref={cadre} onClickCapture={marquer} onFocusCapture={marquer}>
        {children}
      </div>
      <p className="cs-file__pied">D’après ce que vous notez : l’ERP ne lit pas WhatsApp.</p>
    </Piece>
  )
}
