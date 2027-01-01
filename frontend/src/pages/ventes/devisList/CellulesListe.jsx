// Lot 7 (V-B-01), lot 8 (V-B-04) — les cellules de la LISTE des devis, de sa vue « Vieux brouillons » et de la liste
// resserrée. Chaque cellule tient sur deux lignes au plus : les rangées ont toutes la même hauteur. Ce que la maquette
// ne dessine pas est dans le panneau du devis ; une anomalie, elle, reste dans la phrase de la rangée.
import { StatusPill } from '../../../ui/index.js'
import { formatWithHijri } from '../../../lib/hijriDate.js'
import { BadgesVersion } from './CellulesFiche.jsx'
import { STATUT_DISPLAY } from './devisListConstants.js'
import { anomalies, dateComplete, dateCourte, joursDepuis, montantListe, ouEnEst } from './ouEnEst.js'

// Le nom ouvre le devis à côté de la liste ; au clavier, c'est lui qui reçoit le focus et le retrouve à la fermeture.
function CelluleClient({ d, ctx, children }) {
  return (
    <td data-label="Client" data-testid={`ref-cell-${d.id}`} className="devis-cellule-client">
      <button type="button" className="devis-nom devis-ouvrir" title={d.client_nom ?? undefined} data-devis-ouvrir={d.id}
        aria-label={`Ouvrir le devis ${d.reference}${d.client_nom ? `, ${d.client_nom}` : ''}`}
        onClick={() => ctx.ouvrirDevis(d.id)}>
        {d.client_nom ?? '—'}
      </button>
      <span className="devis-sous">{children}</span>
    </td>
  )
}

function ReferenceVille({ d, reference = true }) {
  return (
    <>
      {reference && <span className={d.ville ? 'devis-reference devis-suivi-ville' : 'devis-reference'}>{d.reference}</span>}
      {d.ville && <span className="devis-ville" title={d.ville}>{d.ville}</span>}
      <BadgesVersion d={d} />
    </>
  )
}

// Les DEUX totaux d'un devis à deux options (sans puis avec batterie), jamais un montant qui n'existe dans aucun
// document. Repli : total_affiche (option 1), puis total stocké. `data-figure` : parité liste / PDF / page / API.
export function Montant({ d }) {
  const { sans, avec } = d.comparaison_options ?? {}
  if (d.nb_options === 2 && sans?.ttc != null && avec?.ttc != null) {
    return (
      <span className="devis-montant" title="Devis à deux options — sans batterie, puis avec batterie, remise incluse">
        <span data-figure="total_ttc" data-figure-option="sans">{montantListe(sans.ttc)}</span>{' '}
        <small>ou <span data-figure="total_ttc" data-figure-option="avec">{montantListe(avec.ttc)}</span> avec batterie</small>
      </span>
    )
  }
  const total = d.total_affiche ?? d.total_ttc
  return total != null ? <span className="devis-montant" data-figure="total_affiche">{montantListe(total)}</span> : '—'
}

function CelluleTotal({ d }) {
  return <td className="devis-cellule-total ta-right tabular-nums" data-label="Total TTC"><Montant d={d} /></td>
}

function Phrase({ d, ctx }) {
  const phrase = ouEnEst(d, ctx)
  return phrase.texte ? (
    <span className={phrase.alerte ? 'devis-phrase devis-phrase-alerte' : 'devis-phrase'} title={phrase.titre}>{phrase.texte}</span>
  ) : null
}

const Etat = ({ statut: { effStatut } }) => (
  <StatusPill status={effStatut} label={STATUT_DISPLAY[effStatut] ?? STATUT_DISPLAY.brouillon} />
)

export function CellulesListe({ d, ctx, statut, afficherHegirien }) {
  return (
    <>
      <CelluleClient d={d} ctx={ctx}><ReferenceVille d={d} /></CelluleClient>
      <td data-label="Créé le" className="devis-cellule-date">
        {(afficherHegirien && formatWithHijri(d.date_creation))
          || <span title={dateComplete(d.date_creation)}>{dateCourte(d.date_creation)}</span>}
      </td>
      <td data-label="Où ça en est" className="devis-cellule-etat">
        <span className="devis-etat"><Etat statut={statut} /><Phrase d={d} ctx={ctx} /></span>
      </td>
      <CelluleTotal d={d} />
    </>
  )
}

export function CellulesBrouillon({ d, ctx }) {
  const jours = joursDepuis(d.date_modification)
  return (
    <>
      <CelluleClient d={d} ctx={ctx}>
        {anomalies(d, ctx).length > 0 ? <Phrase d={d} ctx={ctx} /> : <ReferenceVille d={d} reference={false} />}
      </CelluleClient>
      <td data-label="Référence" className="devis-cellule-ref"><span>{d.reference}</span></td>
      <td data-label="Dernière modification" className="devis-cellule-date">
        {dateComplete(d.date_modification)}
        {jours !== null && <span className="devis-jours"> ({jours} jour{jours > 1 ? 's' : ''})</span>}
      </td>
      <CelluleTotal d={d} />
    </>
  )
}

// Un devis est ouvert à côté : la liste se resserre sur le client et sa phrase, l'état, le total.
export function CellulesCompactes({ d, ctx, statut }) {
  return (
    <>
      <CelluleClient d={d} ctx={ctx}><Phrase d={d} ctx={ctx} /></CelluleClient>
      <td data-label="État" className="devis-cellule-etat"><Etat statut={statut} /></td>
      <CelluleTotal d={d} />
    </>
  )
}
