/* Où en est une demande de signature, dit au bureau : qui doit signer, combien
   l'ont fait, pourquoi c'est refusé, et si le lien ne marche plus. */
import { StatutSignature } from './shared.js'
import { formatDate } from '../../../lib/format'

const signataires = (demande) => (demande.signataires ?? []).filter((s) => s.role === 'signataire')

const echue = (demande) => demande.expires_at && new Date(demande.expires_at) < new Date()

function precision(demande) {
  if (demande.statut === 'refuse') {
    const refus = signataires(demande).find((s) => s.statut === 'refuse')
    return refus ? `${refus.nom} : ${refus.motif_refus}` : demande.motif_refus
  }
  if (demande.statut !== 'en_attente') return ''
  if (echue(demande)) return `Lien terminé le ${formatDate(demande.expires_at)}`
  const tous = signataires(demande)
  return tous.length ? `${tous.filter((s) => s.statut === 'signe').length} sur ${tous.length} ont signé` : ''
}

export function SuiviSignature({ demande }) {
  const texte = precision(demande)
  return (
    <span className="grid justify-items-start gap-0.5">
      <StatutSignature status={demande.statut} />
      {texte && <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{texte}</span>}
    </span>
  )
}
