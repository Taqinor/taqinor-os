// Lot 7 (V-F-03) — les onglets de la liste des devis : où en est le client. Le nombre de chaque onglet est compté par
// le serveur sur toute la portée, avec les mêmes filtres que la liste ; en cours de lecture « … », inconnu il est omis. Flèches : Radix.
import { useEffect, useRef } from 'react'
import { Tabs, TabsList, TabsTrigger } from '../../../ui/index.js'
import { ONGLETS_DEVIS } from './useListeUrlEtat.js'

// Ce que l'onglet compte quand son nom ne suffit pas : d'autres devis acceptés portent aussi « Facturer ».
const REGLES = { acceptes_a_facturer: 'Acceptés depuis 7 jours ou plus, sans facture.' }

export default function DevisOnglets({ actif, nombres, enLecture = false, choisir }) {
  const liste = useRef(null)
  // Au téléphone les onglets défilent : l'onglet choisi (lien, rechargement) reste visible.
  useEffect(() => {
    liste.current?.querySelector('[data-state="active"]')?.scrollIntoView?.({ inline: 'center', block: 'nearest' })
  }, [actif])
  return (
    <Tabs value={actif} onValueChange={choisir} className="devis-onglets-cadre">
      <TabsList ref={liste} aria-label="Où en sont les devis" className="devis-onglets">
        {ONGLETS_DEVIS.map(({ cle, libelle }) => (
          <TabsTrigger key={cle} value={cle} aria-controls="devis-tableau" className="devis-onglet" title={REGLES[cle]}>
            {libelle}
            {nombres?.[cle] != null && <span className="devis-nombre">{nombres[cle]}</span>}
            {!nombres && enLecture && <span className="devis-nombre" aria-hidden="true">…</span>}
          </TabsTrigger>
        ))}
      </TabsList>
      {REGLES[actif] && <p className="devis-onglet-regle">{REGLES[actif]}</p>}
    </Tabs>
  )
}
