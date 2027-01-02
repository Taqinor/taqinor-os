import { useEffect, useState } from 'react'
import { Receipt } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import {
  Badge, Button, Card, EmptyState, Spinner, toast,
} from '../../../ui'
import EchecChargement from './EchecChargement'
import { SuiteDuGeste } from './SuiteDuGeste'
import { formatMAD, formatDate } from '../../../lib/format'
import VirementEffectue, { VirementAnnonce } from './VirementEffectue'
import CommentPayer from './CommentPayer'
import useElementCherche, { CARTE_TROUVEE } from './useElementCherche'

/* ============================================================================
   NTPRT11 — « Mes commandes & factures » (portail client authentifié).
   ----------------------------------------------------------------------------
   Liste des factures + statut de règlement + bouton « Payer ». Le client règle
   par virement (D-PP-2). PT-26 : « Payer » MONTRE comment payer, dans la carte de
   la facture ; tant qu'aucun paiement en ligne n'est branché, le serveur ne crée
   rien (`paiement_id` nul). Jamais une erreur, jamais une passerelle fantôme.

   Le PDF de facture reste le PDF LEGACY facturation — séparé du moteur devis
   (règle #4, qui ne couvre que le PDF DEVIS client).
   ========================================================================== */

// Statuts de `facturation.Facture` (brouillon exclu côté serveur).
const TON_STATUT = {
  payee: 'success',
  en_retard: 'danger',
  emise: 'info',
  annulee: 'neutral',
}

export default function PortailClientFactures() {
  const [rows, setRows] = useState([])
  const [peutEcrire, setPeutEcrire] = useState(true)
  const [enLigneActif, setEnLigneActif] = useState(false)
  const [loading, setLoading] = useState(true)
  useElementCherche(!loading)
  const [erreur, setErreur] = useState(false)
  const [paiement, setPaiement] = useState(null)
  const [envoi, setEnvoi] = useState(null)

  const charger = () => {
    setLoading(true)
    portailApi.factures.liste()
      .then((r) => {
        setRows(r.data?.results ?? [])
        setEnLigneActif(!!r.data?.paiement_en_ligne_actif)
        setPeutEcrire(r.data?.peut_ecrire !== false)
        setErreur(false)
      })
      .catch(() => setErreur(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    // Différé d'un microtask : `charger` pose l'état de chargement de façon
    // synchrone, ce qui déclenche un rendu en cascade
    // (react-hooks/set-state-in-effect). Comportement inchangé.
    Promise.resolve().then(charger)
  }, [])

  const payer = async (facture) => {
    setEnvoi(facture.id)
    try {
      const r = await portailApi.factures.payer(facture.id)
      setPaiement({ ...r.data, facture: facture.id })
    } catch (err) {
      toast.error(err?.response?.data?.detail
        || "La demande de paiement n'a pas abouti.")
    } finally {
      setEnvoi(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Chargement de vos factures…
      </div>
    )
  }

  if (erreur) {
    return (
      <EchecChargement title="Factures indisponibles" quoi="Vos factures n’ont pas pu être chargées." />
    )
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <Receipt className="size-5 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-display text-xl font-semibold tracking-tight">
          Mes commandes &amp; factures
        </h1>
      </div>

      {!peutEcrire && (
        <p className="text-sm text-muted-foreground">
          Vous pouvez seulement consulter. Pour payer, adressez-vous à la personne qui vous a invité.
        </p>
      )}

      {!enLigneActif && peutEcrire && (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          Vos factures se règlent par virement : « Payer » affiche le montant,
          la référence et nos coordonnées bancaires.
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title="Aucune facture"
          description="Vous n’avez aucune facture pour le moment."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((f) => (
            <Card as="li" key={f.id} id={`facture-${f.id}`} tabIndex={-1}
                  className={`${CARTE_TROUVEE} flex flex-col gap-3 p-4`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p id={`facture-${f.id}-ref`} className="font-medium">{f.reference}</p>
                  <p className="text-xs text-muted-foreground">
                    Émise le {formatDate(f.date_emission)}
                    {f.date_echeance
                      ? ` — échéance ${formatDate(f.date_echeance)}`
                      : ''}
                  </p>
                </div>
                <Badge tone={TON_STATUT[f.statut] || 'neutral'}>
                  {f.statut_display}
                </Badge>
              </div>
              <p className="text-sm">
                <span className="text-muted-foreground">Total TTC : </span>
                <span className="font-medium">{formatMAD(f.montant_ttc)}</span>
                {f.payable && (
                  <>
                    <span className="text-muted-foreground"> — reste dû : </span>
                    <span className="font-medium">{formatMAD(f.montant_du)}</span>
                  </>
                )}
              </p>
              {f.payable && f.virement_annonce && <VirementAnnonce annonce={f.virement_annonce} facture={f}
                onAnnonce={(annonce) => setRows((avant) => avant.map((r) => (r.id === f.id ? { ...r, virement_annonce: annonce } : r)))} />}
              {f.statut !== 'annulee' && (
                <div className="flex flex-wrap gap-2">
                  {peutEcrire && f.payable && !f.virement_annonce && (
                    <Button size="sm" loading={envoi === f.id} aria-describedby={`facture-${f.id}-ref`}
                            onClick={() => payer(f)}>
                      Payer
                    </Button>
                  )}
                  <Button asChild size="sm" variant="outline">
                    <a href={portailApi.factures.pdfUrl(f.id)} target="_blank" rel="noreferrer"
                       aria-label={`Voir la facture (PDF) ${f.reference}`}>
                      Voir la facture (PDF)
                    </a>
                  </Button>
                </div>
              )}
              {paiement?.facture === f.id && !f.virement_annonce && (
                <>
                  <SuiteDuGeste><CommentPayer paiement={paiement} /></SuiteDuGeste>
                  <VirementEffectue facture={f} onAnnonce={(annonce) => setRows((avant) => avant.map(
                    (r) => (r.id === f.id ? { ...r, virement_annonce: annonce } : r)))} />
                </>
              )}
            </Card>
          ))}
        </ul>
      )}
    </>
  )
}
