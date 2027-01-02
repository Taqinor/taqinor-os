import { useState } from 'react'
import portailApi from '../../../api/portailApi'
import { formatDate, formatMAD } from '../../../lib/format'
import { useT } from '../../lien/langueLien'
import { Badge } from '../../../ui/Badge'
import { Button } from '../../../ui/Button'
import { useSuivreFocus } from '../../lien/useSuivreFocus'
import CommentPayer from '../client/CommentPayer'
import VirementEffectue, { VirementAnnonce } from '../client/VirementEffectue'

/* PT-24 — la facture se lit dans la page (total, déjà reçu, reste), puis en PDF. Les
   montants sont ceux du serveur : la page n'en calcule aucun. */
function Ligne({ nom, montant, fort = false }) {
  const t = useT()
  return (
    <div className={`flex flex-wrap justify-between gap-x-3 ${fort ? 'font-semibold' : ''}`}>
      <dt>{t(nom)}</dt>
      <dd className="ms-auto whitespace-nowrap tabular-nums"><bdi>{formatMAD(montant)}</bdi></dd>
    </div>
  )
}

function FactureDossier({ token, facture: f, onAnnonce }) {
  const t = useT()
  const [annonce, setAnnonce] = useState(f.virement_annonce)
  const [payer, setPayer] = useState(false)
  const zone = useSuivreFocus(annonce ? 'annonce' : payer ? 'payer' : 'lecture')
  return (
    <li ref={zone} id={`facture-${f.id}`} className="ch-suivi__carte flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{f.reference}</p>
          {f.lieu && <p>{t(`Chantier ${f.lieu}`)}</p>}
          <p className="text-xs text-muted-foreground">
            {t(`Du ${formatDate(f.date_emission)}${f.payable && f.date_echeance
              ? `, à régler avant le ${formatDate(f.date_echeance)}` : ''}`)}
          </p>
        </div>
        {/* PAR-5 — virement annoncé : sa carte dit « en vérification », « À régler » la contredirait. */}
        {!annonce && <Badge tone={f.statut === 'payee' ? 'success' : f.statut === 'en_retard' ? 'danger' : 'neutral'}>{t(f.payable && f.statut === 'emise' ? 'À régler' : f.statut_display)}</Badge>}
      </div>
      {f.payable && (
        <p>
          <span className="block font-semibold text-muted-foreground">{t('Reste à payer')}</span>{' '}
          <bdi className="text-3xl font-bold tabular-nums">{formatMAD(f.montant_du)}</bdi>
        </p>
      )}
      {f.statut !== 'annulee' && (
        <dl className="flex flex-col gap-1 text-sm">
          <Ligne nom="Total" montant={f.montant_ttc} />
          {f.reglements.map((r, i) => (
            <Ligne key={`${r.date}-${i}`} nom={`Reçu le ${formatDate(r.date)} (${r.mode.toLowerCase()})`} montant={r.montant} />
          ))}
          {!f.payable && <Ligne nom="Reste à payer" montant={f.montant_du} fort />}
        </dl>
      )}
      {payer && !annonce && f.virement && (
        <div data-suite="" tabIndex={-1}>
          <CommentPayer paiement={{ montant: f.montant_exigible, reference: f.reference, virement: f.virement }} />
        </div>
      )}
      {annonce && <VirementAnnonce annonce={annonce} facture={f} onAnnonce={setAnnonce}
        annoncer={(id, avis) => portailApi.dossier.annoncerVirement(token, id, avis)} />}
      <div className="flex flex-wrap gap-2">
        {f.payable && !payer && !annonce && <Button size="sm" className="bg-[var(--ch-navy)] text-[var(--ch-navy-texte)] hover:bg-[var(--ch-navy)]/90" onClick={() => setPayer(true)}>{t('Payer par virement')}</Button>}
        {f.statut !== 'annulee' && (
          <Button asChild size="sm" variant="outline">
            <a href={portailApi.dossier.facturePdfUrl(token, f.id)} target="_blank" rel="noopener noreferrer">
              {t('Ouvrir le PDF')}<span className="sr-only"> {t(`de la facture ${f.reference}`)}</span>
            </a>
          </Button>
        )}
      </div>
      {f.payable && !annonce && (
        <VirementEffectue facture={f} principal={payer} onAnnonce={(avis) => { setAnnonce(avis); onAnnonce(f.id) }}
          annoncer={(id, avis) => portailApi.dossier.annoncerVirement(token, id, avis)} />
      )}
    </li>
  )
}

export default function FacturesDossier({ token, factures, onAnnonce }) {
  const t = useT()
  return (
    <section id="factures" aria-label={t('Vos factures')} className="flex flex-col gap-3">
      <h2 className="ch-suivi__h2">{t('Vos factures')}</h2>
      {factures.length === 0
        ? <p className="text-sm text-muted-foreground">{t('Aucune facture pour le moment.')}</p>
        : <ul className="flex flex-col gap-3">{factures.map((f) => <FactureDossier key={f.id} token={token} facture={f} onAnnonce={onAnnonce} />)}</ul>}
    </section>
  )
}
