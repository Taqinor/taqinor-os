import { useSelector } from 'react-redux'
import { Checkbox } from '../../../ui/index.js'
// NTI18N12 — calendrier hégirien EN PLUS de la date grégorienne (jamais en remplacement, jamais stocké), uniquement
// quand locale=ar ET la préférence de l'utilisateur est active.
import { shouldShowHijri } from '../../../lib/hijriDate.js'
import { useI18n } from '../../../i18n/index.js'
import { NOMBRE_COLONNES } from './devisListConstants.js'
import { ActionsFiche, ActionsLigne } from './ActionsDevis.jsx'
import CellulesFiche from './CellulesFiche.jsx'
import { CellulesBrouillon, CellulesCompactes, CellulesListe } from './CellulesListe.jsx'
import PanneauxDevis from './PanneauxDevis.jsx'
import { detailsStatut, pisteDocument } from './StatutDevis.jsx'

// Lot 7 — une rangée, plusieurs dispositions ; le nombre de colonnes règle la largeur des lignes dépliées.
const CELLULES = { fiche: CellulesFiche, liste: CellulesListe, brouillons: CellulesBrouillon, compacte: CellulesCompactes }
const INTERACTIF = 'a, button, input, label, select, textarea, [role="checkbox"]'

const Depliee = (colonnes) => function LigneDepliee({ cle, children }) {
  return <tr><td colSpan={colonnes} className={cle === 'conflit' ? undefined : 'bg-muted/30'}>{children}</td></tr>
}
const DEPLIEES = Object.fromEntries(Object.entries(NOMBRE_COLONNES).map(([cle, n]) => [cle, Depliee(n)]))

// ── ARC49 — Une ligne de la liste des devis. Tout l'état et tous les gestes viennent du parent par `ctx`. Le tableau
// reste `table.data-table` (carte sur téléphone).
// Lot 8 (V-B-04, V-B-07) — dans la liste : deux lignes de texte au plus, UNE action et un menu ; un clic ouvre le devis
// à côté. Sur la fiche, les gestes restent en clair et ce qui s'ouvre se déplie sous la ligne.
export default function DevisRow({ d, ctx }) {
  const { selectedIds, toggleSelected, highlightId, superieurStatus, ouvrirDevis, disposition = 'fiche', enAttente } = ctx
  const { locale } = useI18n()
  const calendrierHegirien = useSelector((s) => s.auth.user?.calendrier_hegirien)
  const afficherHegirien = shouldShowHijri({ locale, calendrierHegirien })
  const fiche = disposition === 'fiche'
  const compacte = disposition === 'compacte'
  const ouvert = !fiche && highlightId === d.id
  const Cellules = CELLULES[disposition] ?? CellulesFiche
  // Expiration calculée à la volée (T7) : « Expiré » s'affiche sans changer le statut stocké ni l'étape du lead.
  const effStatut = d.is_expired ? 'expire' : d.statut
  const { courante, bloquees } = pisteDocument(d)
  // Le clic d'un bouton, d'une case ou d'un menu (rendu ailleurs dans la page) garde son geste.
  const auClic = (e) => {
    if (e.currentTarget.contains(e.target) && !e.target.closest(INTERACTIF)) ouvrirDevis(d.id)
  }
  return (
    <>
      {/* QX12 — lien profond ?devis=<pk> : la ligne ciblée porte un id ancrable, et le devis s'ouvre à côté. */}
      <tr id={`devis-row-${d.id}`} inert={enAttente} aria-current={ouvert ? 'true' : undefined} onClick={fiche ? undefined : auClic}
        className={fiche ? undefined : `devis-ligne${highlightId === d.id ? ' devis-ligne-ouverte' : ''}`}>
        {!compacte && (
          <td>
            <Checkbox checked={selectedIds.includes(d.id)} onCheckedChange={() => toggleSelected(d.id)}
              aria-label={`Sélectionner ${d.reference}`} />
          </td>
        )}
        <Cellules d={d} ctx={ctx} afficherHegirien={afficherHegirien} statut={{
          effStatut, docTrackCurrent: courante, docTrackBlocked: bloquees,
          statutDetails: fiche ? detailsStatut(d, superieurStatus) : [],
        }} />
        {!compacte && (
          <td className={fiche ? undefined : 'devis-cellule-actions'}>
            {fiche ? <ActionsFiche d={d} ctx={ctx} /> : <ActionsLigne d={d} ctx={ctx} />}
          </td>
        )}
      </tr>
      {!ouvert && <PanneauxDevis d={d} ctx={ctx} refus={fiche ? undefined : 'seul'} enveloppe={DEPLIEES[disposition] ?? DEPLIEES.fiche} />}
    </>
  )
}
