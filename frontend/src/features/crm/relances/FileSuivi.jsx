import { LIGNE, lignesDuCadre } from './marqueSuivi'
import { useEffect, useState } from 'react'
import { Button } from '../../../ui'
import Piece from './coque/Piece'
import PastilleFiltre from './PastilleFiltre'
import useBordsDefilement from './useBordsDefilement'
import { PAGE, canalDeLigne } from './pagesFile'
import SigneEtat from './SigneEtat'

/* L5S-134 — la file du suivi en UNE pièce blanche : ce qu'on lui confie défile dans son cadre, avec un
   pied et un fondu au bas. Elle ne lit et ne trie rien : les lignes restent dessinées par l'appelant, dans
   son ordre. Un clic ou le clavier dans une ligne la marque (`onMarquer` reçoit la touche). */

// `libelleVide` : ce que dit la liste quand le filtre est choisi et que rien n'y correspond.
const FILTRES = [
  { value: 'tout', label: 'Tout' },
  { value: 'appels', canal: 'appel', label: 'Appels', libelleVide: 'Aucun appel dans cette liste.' },
  { value: 'messages', canal: 'message', label: 'Messages', libelleVide: 'Aucun message dans cette liste.' },
  { value: 'taches', canal: 'tache', label: 'Tâches', libelleVide: 'Aucune tâche dans cette liste.' },
  { value: 'emails', canal: 'email', label: 'E-mails', libelleVide: 'Aucun e-mail dans cette liste.' },
]

// L5S-136 — l'écran montre 50 lignes, puis 50 de plus à la demande.
const TRANCHE = PAGE

/** Le filtre et la tranche d'une liste : `garde` dit si une ligne passe, `limite` combien on en montre.
    `vue` (onglet, période) : en changer repart de 50, comme changer de filtre. */
// eslint-disable-next-line react-refresh/only-export-components -- la règle du filtre vit avec ses pastilles.
export function useFiltreEtTranche(vue) {
  const [filtre, setFiltre] = useState('tout')
  const cle = `${vue}|${filtre}`
  const [tranche, setTranche] = useState({ cle, limite: TRANCHE })
  const limite = tranche.cle === cle ? tranche.limite : TRANCHE
  // Le canal du filtre, dans les mots du serveur ; null pour « Tout ».
  const canal = FILTRES.find((f) => f.value === filtre)?.canal ?? null
  return {
    filtre,
    canal,
    setFiltre: (valeur) => { setFiltre(valeur); setTranche({ cle: '', limite: TRANCHE }) },
    limite,
    garde: (etape) => (canal ? canalDeLigne(etape) === canal : !etape.horsTete),
    libelleVide: FILTRES.find((f) => f.value === filtre)?.libelleVide,
    voirSuite: () => setTranche({ cle, limite: limite + TRANCHE }),
    // Tout montrer jusqu'à la ligne de ce rang : sans filtre, par tranches entières.
    montrerJusqua: (rang) => {
      setFiltre('tout')
      setTranche({ cle: `${vue}|tout`, limite: TRANCHE * Math.ceil((rang + 1) / TRANCHE) })
    },
  }
}

/** L'en-tête de la file : UN seul nombre, celui de la pastille « Tout » (fiche d'exemple à part). Le détail par
    statut se lit sous « Afficher », jamais dans un second compte. */
export function CompteFile({ lignes }) {
  const nombre = lignes.filter((e) => !e.exemple).length
  return <>{nombre} {nombre > 1 ? 'relances' : 'relance'}</>
}

/** La rangée de filtres. Les comptes sont ceux de la liste entière chargée, jamais de la tranche ;
    la fiche d'exemple reste hors compteurs (PEM21). Compter n'est pas trier. `attente` (L5S-173) : la file
    n'est pas arrivée, les pastilles tiennent leur place sans aucun nombre. `comptes` (L5S-227) : les nombres
    servis de la file entière, `{ tout, appel, message, tache, email }`, quand `lignes` n'en est que le début. */
export function FiltresFile({ lignes, actif, onChoisir, attente = false, comptes = null }) {
  const vraies = lignes.filter((e) => !e.exemple)
  // L5S-285 — au téléphone la rangée défile de côté : elle DIT qu'il reste des pastilles (fondu du bord où
  // il en reste, `data-suite` à droite, `data-avant` à gauche). Mesuré, jamais supposé : rien si tout tient.
  const [rangee, bords] = useBordsDefilement(vraies.length)
  // L5S-135 — la pastille choisie est toujours entière sous les yeux : la rangée glisse, la page ne bouge pas.
  useEffect(() => {
    const zone = rangee.current?.getBoundingClientRect()
    const choisie = rangee.current?.querySelector('[aria-pressed="true"]')?.getBoundingClientRect()
    if (!zone || !choisie) return
    const ecart = Math.max(0, Math.ceil(choisie.right - zone.right)) || Math.min(0, Math.floor(choisie.left - zone.left))
    if (ecart) rangee.current.scrollBy?.({ left: ecart })
  }, [actif, rangee])
  return (
    <div
      className="crm-jetons cs-filtres mb-3" role="group" aria-label="Filtrer par type" ref={rangee}
      data-avant={bords.avant ? 'oui' : undefined} data-suite={bords.suite ? 'oui' : undefined}
    >
      {FILTRES.map(({ value, label, canal = 'tout' }) => (
        <PastilleFiltre
          key={value} actif={actif === value} onClick={() => onChoisir(value)}
          compte={attente ? null : comptes ? comptes[canal] : value === 'tout' ? vraies.length : vraies.filter((e) => canalDeLigne(e) === canal).length}
        >
          {label}
        </PastilleFiltre>
      ))}
    </div>
  )
}

/** Le bas de la liste : ce qui reste à montrer. `etat` : la page suivante se lit (`charge`, le bouton garde sa place
    et le clavier) ou n'est pas arrivée (`panne`) : les lignes restent, le même bouton la redemande. */
export function SuiteFile({ reste, onSuite, etat = null, onReessayer }) {
  if (reste <= 0) return null
  const charge = etat === 'charge'
  const geste = etat === 'panne' ? onReessayer : onSuite
  return (
    <div className="mt-3">
      <p role="status" className={etat === 'panne' ? 'mb-2 text-sm' : 'sr-only'}>
        {charge ? 'La suite de la file se charge.' : etat === 'panne' ? 'La suite de la file n’est pas arrivée. Ce qui est affiché reste valable.' : ''}
      </p>
      <Button type="button" variant="outline" className="w-full" aria-disabled={charge || undefined} onClick={() => { if (!charge) geste() }}>
        {etat === 'panne' ? 'Réessayer' : reste === 1 ? 'Voir la suivante' : `Voir les ${Math.min(reste, TRANCHE)} suivantes`}
      </Button>
    </div>
  )
}

export default function FileSuivi({ lignes = [], onMarquer, cadre, bandeau = null, avis = '', onAide, children, ...reste }) {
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
      {bandeau && <div className="cs-file__bandeau">{bandeau}</div>}
      <p role="status" className={avis ? 'cs-file__avis' : 'sr-only'} data-testid="avis-file">{avis}</p>
      <p className="cs-file__pied">D’après ce que vous notez : l’ERP ne lit pas WhatsApp.
        {/* L5S-286 — la légende des deux signes de la file (pas au téléphone, comme la maquette). */}
        <span className="cs-file__legende"><SigneEtat etat="regler" /><SigneEtat etat="surveiller" /></span>
        {onAide && <button type="button" className="cs-file__aide focus-ring" onClick={onAide}>Clavier : <kbd>?</kbd></button>}
      </p>
    </Piece>
  )
}
