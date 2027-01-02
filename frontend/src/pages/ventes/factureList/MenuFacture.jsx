// Gestes d'une facture, hors de la liste elle-même : l'action du moment (un seul
// bouton), le menu « … » qui porte tous les autres, et les deux dialogues que ce menu
// ouvre. La ligne (FactureRow) et la fiche de côté (FacturePanneau) s'en servent.
import { useState } from 'react'
import { Download, MessageCircle, Code2, Check, FileText, ReceiptText, MoreHorizontal, CreditCard, ShieldCheck, Eye, Pencil } from 'lucide-react'
import { Button, DropdownMenuItem } from '../../../ui'
import { toNumber, normalizePhoneE164 } from '../../../lib/format'
import { confirmationEmission } from '../../../features/ventes/confirmationEmission'
import MenuActionsLigne from '../../../ui/MenuActionsLigne'
import { useRotatingLabel } from '../../../hooks/useRotatingLabel'
import { isOverdue } from './factureHelpers.js'
import { statutAffiche } from './vueFactures.js'
import { AnnulationFactureDialog, SuppressionBrouillonDialog } from './AnnulationFactureDialog'
import { useActionsVente } from '../../../features/ventes/vente/useActionsVente'

// VX132 — chargement long conscient (voir DevisList.jsx PDF_GENERATION_LABELS) :
// libellés honnêtes côté client uniquement — le PDF facture reste le moteur
// legacy INTOUCHÉ (règle #4). Sans effet visible si la génération est brève
// (le libellé ne tourne qu'après ~2.5 s d'attente réelle).
const FACTURE_PDF_GENERATION_LABELS = [
  'Génération du PDF…',
  'Mise en forme de la facture…',
  'Finalisation du document…',
]

const EMISES = ['emise', 'payee', 'en_retard']

/** Une facture émise garde son formulaire : conditions, numéro de commande du client, note
    interne, pièces jointes, retenue de garantie. L'argent et les lignes y sont verrouillés. */
// eslint-disable-next-line react-refresh/only-export-components -- règle partagée par le menu et la fiche
export const ouvreFormulaire = (ctx, f) => f.statut !== 'brouillon' && (ctx.peutModifier || ctx.peutEncaisser)

/** « Voir le PDF » s'il existe déjà, sinon « Générer le PDF » (moteur legacy, inchangé). */
export function BoutonPdfFacture({ f, ctx, variant = 'outline' }) {
  const enCours = !!ctx.pdfGenerating[f.id]
  const libelle = useRotatingLabel(FACTURE_PDF_GENERATION_LABELS, { active: enCours })
  if (!ctx.peutPdf) return null
  if (f.fichier_pdf) {
    return <Button variant={variant} onClick={() => ctx.openPreview(f)}>Voir le PDF</Button>
  }
  return (
    <Button variant={variant} loading={enCours} onClick={() => ctx.handleGenererPdf(f)}>
      {enCours ? libelle : 'Générer le PDF'}
    </Button>
  )
}

/** Le geste du moment : émettre un brouillon, encaisser ce qui reste dû, sinon le PDF.
    AFAC10 — « Encaisser » n'est offert que si le serveur dit la facture encaissable. */
export function ActionDuMoment({ f, ctx, principal = false }) {
  const variant = principal ? 'default' : 'outline'
  if (ctx.peutEncaisser && f.statut === 'brouillon') {
    return (
      <Button variant={variant} loading={ctx.actionId === f.id} title={f.motif_non_encaissable || undefined}
        onClick={() => ctx.doAction(ctx.emettreFacture, f.id, confirmationEmission(f))}>
        Émettre
      </Button>
    )
  }
  if (ctx.peutEncaisser && f.encaissable !== false && !['payee', 'annulee'].includes(f.statut)) {
    return <Button variant={variant} onClick={() => ctx.openPayModal(f)}>Encaisser</Button>
  }
  return <BoutonPdfFacture f={f} ctx={ctx} variant="outline" />
}

export default function MenuFacture({ f, ctx }) {
  const {
    dgiActif, pdfGenerating, pdfDownloading, waBusy, payLinkBusy, dgiBusy,
    openEdit, handleLienPaiement, handleTelechargerPdf, handleGenererPdf,
    openAvoirModal, handleWhatsApp, handleUbl, handleDgiExport, handleDgiConformite,
    openNoteDebit, openPreview, openMarquerPayee,
  } = ctx
  const {
    // WIR183 - les quatre actions de fiche, chacune au droit de sa route (ADRG18).
    canManage, peutEncaisser, wir183Busy, handleRemettreBrouillon, handleFacturerPenalites,
    openAbandonSolde, openRetourClient, isAdmin, peutModifier, peutPdf, peutExporter,
    // Passe-outre du directeur (03/12/2026) - gestes gelés offerts au Directeur.
    estDirecteur,
  } = ctx
  // VNT46 - annuler / supprimer : état local, erreur rendue ICI, aucun toast ;
  // après un geste l'écran relit sa liste (`relire`).
  const actions = useActionsVente({ onSucces: ctx.relire })
  const [annulOuvert, setAnnulOuvert] = useState(false)
  const [annulMsg, setAnnulMsg] = useState(null)
  const [directiveRequise, setDirectiveRequise] = useState(false)
  const [suppOuvert, setSuppOuvert] = useState(false)
  const overdue = isOverdue(f)
  const isWaBusy = waBusy[f.id]
  // L853 — téléphone client normalisable (même règle que le serveur).
  const waPhoneOk = !!normalizePhoneE164(f.client_telephone)
  // AMSG27 — une facture contestée ne se relance plus (409 serveur, D-AFAC-89).
  const enRetard = statutAffiche(f).cle === 'en_retard'
  const relanceSuspendue = enRetard && !!f.contestee_le
  const isDgiBusy = dgiBusy[f.id]
  // Une facture annulée n'a plus de geste, sauf pour le Directeur (passe-outre).
  if (f.statut === 'annulee' && !(canManage && estDirecteur)) return null

  return (
    <>
      <MenuActionsLigne declencheur={
        <Button size="icon" variant="ghost" className="max-md:min-w-11" title="Plus d'actions"
          aria-label={`Autres actions pour ${f.client_nom || f.reference}`}>
          <MoreHorizontal />
        </Button>
      }>
        {peutModifier && f.statut === 'brouillon' && (
          <DropdownMenuItem onSelect={() => openEdit(f)}><Pencil /> Éditer</DropdownMenuItem>
        )}
        {ouvreFormulaire(ctx, f) && (
          <DropdownMenuItem onSelect={() => openEdit(f)}><FileText /> Conditions, note et pièces jointes</DropdownMenuItem>
        )}
        {/* FG53/AFAC26 — lien « Payer en ligne » copié au presse-papier, seulement si
            quelque chose est exigible (une retenue de garantie seule ne l'est pas). */}
        {peutEncaisser && f.encaissable !== false && f.statut !== 'brouillon'
          && (f.montant_exigible == null || toNumber(f.montant_exigible) > 0) && (
          <DropdownMenuItem disabled={!!payLinkBusy[f.id]} onSelect={() => handleLienPaiement(f)}>
            <CreditCard /> Payer en ligne
          </DropdownMenuItem>
        )}
        {peutPdf && !f.fichier_pdf && (
          <DropdownMenuItem disabled={!!pdfGenerating[f.id]} onSelect={() => handleGenererPdf(f)}>
            <FileText /> Générer le PDF
          </DropdownMenuItem>
        )}
        {peutPdf && f.fichier_pdf && (
          <DropdownMenuItem disabled={!!pdfDownloading[f.id]} onSelect={() => handleTelechargerPdf(f)}>
            <Download /> Télécharger le PDF
          </DropdownMenuItem>
        )}
        {peutEncaisser && EMISES.includes(f.statut) && (
          <DropdownMenuItem onSelect={() => openAvoirModal(f)}>
            <ReceiptText /> Créer un avoir
          </DropdownMenuItem>
        )}
        {dgiActif && EMISES.includes(f.statut) && (
          <DropdownMenuItem onSelect={() => handleDgiConformite(f)}>
            <ShieldCheck /> Conformité DGI
          </DropdownMenuItem>
        )}
        {/* EZ13 — le marquage sec « Payée » vit ICI désormais, jamais
            plus à côté d'Encaisser. Il DETRUIT mode/date/référence du
            règlement : la confirmation l'explique au lieu de demander
            « êtes-vous sûr ? ». */}
        {isAdmin && (f.statut === 'emise' || f.statut === 'en_retard' || overdue) && (
          <DropdownMenuItem
            data-testid="marquer-payee"
            onSelect={() => openMarquerPayee(f)}>
            <Check /> Marquer payée (sans détail)
          </DropdownMenuItem>
        )}
        {/* APX14 — aperçu du PDF SANS quitter l'écran. ADRG128 — route `ventes_pdf`. */}
        {peutPdf && f.fichier_pdf && (
          <DropdownMenuItem onSelect={() => openPreview(f)}>
            <Eye /> Aperçu du PDF
          </DropdownMenuItem>
        )}
        {peutModifier && EMISES.includes(f.statut) && (
          <DropdownMenuItem
            disabled={isWaBusy || !waPhoneOk || relanceSuspendue}
            title={relanceSuspendue ? 'Facture contestée : la relance est suspendue.'
              : !waPhoneOk ? 'Numéro invalide' : undefined}
            // VX245(c) — une facture en retard envoie le modèle « relance ».
            onSelect={() => handleWhatsApp(f, enRetard ? 'relance' : 'facture')}>
            <MessageCircle />
            {isWaBusy ? 'Préparation…'
              : relanceSuspendue ? 'Relance suspendue (contestée)'
              : !waPhoneOk ? 'WhatsApp (numéro invalide)'
                : enRetard ? 'Relancer par WhatsApp'
                  : 'WhatsApp'}
          </DropdownMenuItem>
        )}
        {peutExporter && EMISES.includes(f.statut) && (
          <DropdownMenuItem onClick={() => handleUbl(f)}>
            <Code2 /> Aperçu UBL
          </DropdownMenuItem>
        )}
        {/* WIR103/ZFAC4 — note de débit (pendant de l'avoir) :
            création + PDF, jusqu'ici serveur-only sans aucune UI. */}
        {isAdmin && EMISES.includes(f.statut) && (
          <DropdownMenuItem onSelect={() => openNoteDebit(f)}>
            <ReceiptText /> Note de débit
          </DropdownMenuItem>
        )}
        {/* N105/WR2b — export DGI : masqué tant que l'interrupteur société est OFF. */}
        {peutExporter && dgiActif && EMISES.includes(f.statut) && (
          <DropdownMenuItem
            disabled={isDgiBusy}
            onSelect={() => handleDgiExport(f)}>
            <ShieldCheck /> Export DGI
          </DropdownMenuItem>
        )}
        {/* ── WIR183 — les quatre actions de FICHE, jusqu'ici sans
            aucun point d'entrée (ZFAC1 / XFAC6 / XFAC13 / XPOS7).
            Gestes d’argent : droit `encaisser` (ASEC64), comme le serveur. ── */}
        {/* Passe-outre du directeur (03/12/2026) : aussi en retard ou
            payée ; le refus du serveur passe par le dialogue commun. */}
        {canManage && peutEncaisser && (f.statut === 'emise'
          || (estDirecteur && ['en_retard', 'payee'].includes(f.statut))) && (
          <DropdownMenuItem
            data-testid="remettre-brouillon"
            disabled={wir183Busy}
            onSelect={() => handleRemettreBrouillon(f)}>
            Remettre en brouillon
          </DropdownMenuItem>
        )}
        {peutEncaisser && (f.statut === 'en_retard' || overdue) && (
          <DropdownMenuItem
            data-testid="facturer-penalites"
            disabled={wir183Busy}
            onSelect={() => handleFacturerPenalites(f)}>
            Facturer les pénalités de retard
          </DropdownMenuItem>
        )}
        {peutEncaisser && f.statut !== 'annulee'
          && parseFloat(f.montant_du ?? 0) > 0 && (
          <DropdownMenuItem
            data-testid="abandonner-solde"
            onSelect={() => openAbandonSolde(f)}>
            Abandonner le solde…
          </DropdownMenuItem>
        )}
        {peutEncaisser && EMISES.includes(f.statut) && (
          <DropdownMenuItem
            data-testid="retour-client"
            onSelect={() => openRetourClient(f)}>
            Retour client…
          </DropdownMenuItem>
        )}
        {/* VNT46 — annulation en 1 clic (avoir automatique) : palier
            responsable/admin, comme le serveur (PEUT_ANNULER). */}
        {canManage && f.statut !== 'annulee'
          && (peutEncaisser || String(f.reference || '').startsWith('BROUILLON-')) && (
          <DropdownMenuItem
            data-testid="annuler-facture"
            onClick={() => {
              actions.effacerErreur(); setAnnulMsg(null)
              setDirectiveRequise(false); setAnnulOuvert(true)
            }}>
            Annuler la facture
          </DropdownMenuItem>
        )}
        {/* VNT46 — seul un BROUILLON-<id> se supprime (un numéro légal
            s'annule : le serveur répond 409 reference_legale sinon). */}
        {canManage && f.statut === 'brouillon'
          && String(f.reference || '').startsWith('BROUILLON-') && (
          <DropdownMenuItem
            data-testid="supprimer-brouillon"
            onClick={() => { actions.effacerErreur(); setSuppOuvert(true) }}>
            Supprimer le brouillon
          </DropdownMenuItem>
        )}
        {/* Passe-outre du directeur (règle fondateur du 03/12/2026) : le
            Directeur supprime une facture à TOUT statut. La requête part ;
            le serveur répond par le refus de l'équipe, marqué, que le
            dialogue commun (api/axios.js) lui présente avec ce qui part
            avec elle — aucun dialogue propre à cet écran. */}
        {canManage && estDirecteur
          && !(f.statut === 'brouillon'
            && String(f.reference || '').startsWith('BROUILLON-')) && (
          <DropdownMenuItem
            data-testid="supprimer-facture-directeur"
            disabled={actions.factureEnVol === f.id}
            onClick={() => { actions.effacerErreur(); actions.supprimer(f) }}>
            Supprimer la facture
          </DropdownMenuItem>
        )}
      </MenuActionsLigne>
      {actions.erreur && actions.erreur.factureId === f.id && actions.erreur.geste !== 'annuler' && (
        <p role="alert" data-testid="facture-erreur" className="text-xs text-destructive">{actions.erreur.message}</p>
      )}
      {annulOuvert && (
        <AnnulationFactureDialog
          facture={f}
          factures={ctx.factures ?? actions.facturesChargees()}
          busy={actions.occupe === `annuler:${f.id}`}
          erreur={annulMsg}
          directiveRequise={directiveRequise}
          onClose={() => setAnnulOuvert(false)}
          onConfirm={async (directive) => {
            setAnnulMsg(null)
            const r = await actions.annuler(f, directive)
            if (r.ok) { setAnnulOuvert(false); return }
            setAnnulMsg(r.message)
            if (r.code === 'directive_acompte_requise') setDirectiveRequise(true)
          }} />
      )}
      {suppOuvert && (
        <SuppressionBrouillonDialog
          facture={f}
          busy={actions.occupe === `supprimer:${f.id}`}
          onClose={() => setSuppOuvert(false)}
          onConfirm={async () => { await actions.supprimer(f); setSuppOuvert(false) }} />
      )}
    </>
  )
}
