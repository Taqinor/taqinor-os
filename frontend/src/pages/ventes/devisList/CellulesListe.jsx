// Lot 7 (V-B-01) — les cellules de la LISTE des devis et de sa vue « Vieux brouillons ». Chaque cellule tient sur deux
// lignes au plus : les rangées ont toutes la même hauteur. Ce que la maquette ne dessine pas (piste du document,
// documents liés, lead, visite, lecture du client, validité, option, signature) est dans « Détails », derrière le statut.
import { AlertTriangle, Eye, Info } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent, StatusPill } from '../../../ui/index.js'
import DocumentStageTrack from '../../../ui/DocumentStageTrack'
import { DOC_STATUT_TRACK } from '../../../features/ventes/documentChain.js'
import { chantierEnCours } from '../../../features/ventes/devisStatuts.js'
import { formatMAD, formatDateTime } from '../../../lib/format.js'
import { formatWithHijri } from '../../../lib/hijriDate.js'
import { BadgesVersion, ChantierGele, DocumentsLies, OrigineLead } from './CellulesFiche.jsx'
import { engagementSummary } from './devisListHelpers.js'
import { STATUT_DISPLAY } from './devisListConstants.js'
import { dateComplete, dateCourte, joursDepuis, montantListe, ouEnEst } from './ouEnEst.js'

const aVersions = (d) => d.version > 1 || d.superseded_by_ref || d.version_parent_ref || d.a_variantes

function LienVersions({ d, ctx }) {
  if (!aVersions(d)) return null
  const ouvert = ctx.versionsOpenId === d.id
  return (
    <button type="button" className="devis-lien" onClick={() => ctx.basculerVersions(d.id)}
      title={d.superseded_by_ref ? `Remplacé par ${d.superseded_by_ref}` : undefined}>
      {ouvert ? 'Masquer les versions' : 'Voir les versions'}
    </button>
  )
}

function Ville({ d }) {
  return d.ville ? <span className="devis-ville" title={d.ville}>{d.ville}</span> : null
}

function CelluleClient({ d, ctx, reference }) {
  return (
    <td data-label="Client" data-testid={`ref-cell-${d.id}`} className="devis-cellule-client">
      <span className="devis-nom" title={d.client_nom ?? undefined}>{d.client_nom ?? '—'}</span>
      <span className="devis-sous">
        {reference && <span className={d.ville ? 'devis-reference devis-suivi-ville' : 'devis-reference'}>{d.reference}</span>}
        <Ville d={d} />
        <BadgesVersion d={d} />
        <LienVersions d={d} ctx={ctx} />
      </span>
    </td>
  )
}

// Les DEUX totaux d'un devis à deux options (« sans / avec » batterie), jamais un montant qui n'existe dans aucun
// document. Repli : total_affiche (option 1), puis total stocké. `data-figure` : parité liste / PDF / page / API.
function Montant({ d }) {
  const { sans, avec } = d.comparaison_options ?? {}
  if (d.nb_options === 2 && sans?.ttc != null && avec?.ttc != null) {
    return (
      <span className="devis-montant">
        <span data-figure="total_ttc" data-figure-option="sans">{montantListe(sans.ttc)}</span>
        {' / '}
        <span data-figure="total_ttc" data-figure-option="avec">{montantListe(avec.ttc)}</span>
      </span>
    )
  }
  const total = d.total_affiche ?? d.total_ttc
  return total != null ? <span className="devis-montant" data-figure="total_affiche">{montantListe(total)}</span> : '—'
}

function CelluleTotal({ d, ctx: { panneauVenteOpenId, setPanneauVenteOpenId } }) {
  const v = d.vente
  const prevu = v && Number(v.brouillons_ttc) > 0 ? `, prévu (brouillon) ${formatMAD(v.brouillons_ttc)}` : ''
  return (
    <td className="devis-cellule-total ta-right tabular-nums" data-label="Total TTC">
      <Montant d={d} />
      {(d.nb_options === 2 || v) && (
        <span className="devis-sous devis-sous-droite">
          {d.nb_options === 2 && (
            <span title="Devis à deux options — sans batterie / avec batterie, remise incluse">2 options</span>
          )}
          {/* ACAL1241 (D-ADEV-7) — le RESTE À PAYER servi ; payé, facturé et prévu s'ouvrent au clic. */}
          {v && (
            <button type="button" className="devis-lien" aria-expanded={panneauVenteOpenId === d.id}
              title={`Payé ${formatMAD(v.paye_ttc)}, facturé ${formatMAD(v.emis_ttc)}${prevu}`}
              aria-label={`Vente de ${d.reference} : reste à payer ${formatMAD(v.reste_a_payer_ttc)}, payé ${formatMAD(v.paye_ttc)}, facturé ${formatMAD(v.emis_ttc)}${prevu}`}
              onClick={() => setPanneauVenteOpenId?.(panneauVenteOpenId === d.id ? null : d.id)}>
              Reste à payer {montantListe(v.reste_a_payer_ttc)}
            </button>
          )}
        </span>
      )}
    </td>
  )
}

// Derrière le statut : tout ce qui faisait varier la hauteur de la rangée. Une anomalie (bon de commande, chantier
// gelé) ne se cache jamais : l'icône change et le dit.
function Details({ d, ctx, statut }) {
  const { docTrackCurrent, docTrackBlocked, statutDetails } = statut
  const engagement = engagementSummary(d.engagement)
  const anomalie = d.bon_commande_etat?.mismatch || chantierEnCours(d.chantier)
  const Icone = anomalie ? AlertTriangle : Info
  const nombre = statutDetails.length
  return (
    <Popover>
      <PopoverTrigger className={anomalie ? 'devis-details devis-details-alerte' : 'devis-details'}
        title={anomalie ? 'Détails — un point à vérifier' : 'Détails'}
        aria-label={`Détails du statut${nombre ? ` — ${nombre} information(s)` : ''} — ${d.reference}`}>
        <Icone className="size-4" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="max-w-xs space-y-2 text-xs">
        <DocumentStageTrack stages={DOC_STATUT_TRACK} current={docTrackCurrent} blocked={docTrackBlocked} />
        {d.date_expiration && <div>Valable jusqu’au {dateComplete(d.date_expiration)}</div>}
        {statutDetails.map((node, i) => <div key={i}>{node}</div>)}
        <ChantierGele d={d} />
        {d.deja_consulte && (
          <div className="inline-flex items-center gap-1">
            <Eye className="size-3" aria-hidden="true" />
            <span>Consulté ×{d.nombre_vues ?? 1}</span>
            {d.derniere_consultation && <span>Dernière ouverture : {formatDateTime(d.derniere_consultation)}</span>}
          </div>
        )}
        {engagement && <div title="Temps passé par section sur la proposition en ligne">{engagement}</div>}
        {d.superseded_by_ref && <div>Remplacé par {d.superseded_by_ref}</div>}
        <DocumentsLies d={d} navigate={ctx.navigate} />
        <OrigineLead d={d} navigate={ctx.navigate} canSeePublicite={ctx.canSeePublicite} />
      </PopoverContent>
    </Popover>
  )
}

export function CellulesListe({ d, ctx, statut, afficherHegirien }) {
  const { effStatut } = statut
  const phrase = ouEnEst(d)
  return (
    <>
      <CelluleClient d={d} ctx={ctx} reference />
      <td data-label="Créé le" className="devis-cellule-date">
        {(afficherHegirien && formatWithHijri(d.date_creation))
          || <span title={dateComplete(d.date_creation)}>{dateCourte(d.date_creation)}</span>}
      </td>
      <td data-label="Où ça en est" className="devis-cellule-etat">
        <span className="devis-etat">
          <StatusPill status={effStatut} label={STATUT_DISPLAY[effStatut] ?? STATUT_DISPLAY.brouillon} />
          {phrase.texte && (
            <span className={phrase.alerte ? 'devis-phrase devis-phrase-alerte' : 'devis-phrase'} title={phrase.texte}>
              {phrase.texte}
            </span>
          )}
          <Details d={d} ctx={ctx} statut={statut} />
        </span>
      </td>
      <CelluleTotal d={d} ctx={ctx} />
    </>
  )
}

export function CellulesBrouillon({ d, ctx }) {
  const jours = joursDepuis(d.date_modification)
  return (
    <>
      <CelluleClient d={d} ctx={ctx} />
      <td data-label="Référence" className="devis-cellule-ref"><span>{d.reference}</span></td>
      <td data-label="Dernière modification" className="devis-cellule-date">
        {dateComplete(d.date_modification)}
        {jours !== null && <span className="devis-jours"> ({jours} jour{jours > 1 ? 's' : ''})</span>}
      </td>
      <CelluleTotal d={d} ctx={ctx} />
    </>
  )
}
