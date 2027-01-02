// Lot 7 (V-E-08, V-B-01) — les en-têtes du tableau des devis. Le tri part au SERVEUR : il ordonne toutes les pages,
// pas seulement la page affichée. Rend les cellules ; la rangée <tr> est celle du tableau.
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { Checkbox } from '../../../ui/index.js'

// [clé de tri du serveur | null, libellé, classe, sens du premier clic]
const COLONNES = {
  liste: [
    ['client', 'Client', 'devis-col-client', ''], ['date_creation', 'Créé le', 'devis-col-date', '-'],
    [null, 'Où ça en est', 'devis-col-etat'], ['total', 'Total TTC', 'devis-col-total ta-right', '-'],
  ],
  brouillons: [
    ['client', 'Client', 'devis-col-client', ''], [null, 'Référence', 'devis-col-ref'],
    ['modification', 'Dernière modification', 'devis-col-modif', ''], ['total', 'Total TTC', 'devis-col-total ta-right', '-'],
  ],
  compacte: [
    ['client', 'Client', 'devis-col-client', ''], [null, 'État', 'devis-col-etat'],
    ['total', 'Total TTC', 'devis-col-total ta-right', '-'],
  ],
}
// L'ordre servi sans choix : les derniers créés d'abord, ou les brouillons touchés il y a le plus longtemps.
const PAR_DEFAUT = { liste: '-date_creation', brouillons: 'modification', compacte: '-date_creation' }

function EnteteTri({ cle, libelle, classe, premierSens, courant, trier }) {
  const actif = courant === cle || courant === `-${cle}`
  const descendant = courant === `-${cle}`
  const Icone = !actif ? ChevronsUpDown : descendant ? ArrowDown : ArrowUp
  const suivant = !actif ? `${premierSens}${cle}` : descendant ? cle : `-${cle}`
  return (
    <th className={classe} aria-sort={!actif ? 'none' : descendant ? 'descending' : 'ascending'}>
      <button type="button" className="devis-tri" onClick={() => trier(suivant)}>
        {libelle} <Icone className="size-4" aria-hidden="true" />
      </button>
    </th>
  )
}

export default function EntetesTableau({ disposition, tri, trier, toutCoche, basculerTout, enAttente }) {
  const caseTout = (
    <th className="w-8">
      <Checkbox checked={toutCoche} onCheckedChange={basculerTout} disabled={enAttente} aria-label="Tout sélectionner" />
    </th>
  )
  if (disposition === 'fiche') {
    return (
      <>
        {caseTout}
        <th>Référence</th>
        <th>Client</th>
        <th>Créé le</th>
        <th>Validité</th>
        <th className="ta-right">Total TTC</th>
        <th>Statut</th>
        <th>Actions</th>
      </>
    )
  }
  const courant = tri || PAR_DEFAUT[disposition]
  return (
    <>
      {disposition !== 'compacte' && caseTout}
      {COLONNES[disposition].map(([cle, libelle, classe, premierSens]) => (cle
        ? <EnteteTri key={libelle} {...{ cle, libelle, classe, premierSens, courant, trier }} />
        : <th key={libelle} className={classe}>{libelle}</th>
      ))}
      {disposition !== 'compacte' && <th className="devis-col-actions"><span className="sr-only">Actions</span></th>}
    </>
  )
}
