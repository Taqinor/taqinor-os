// Lot 8 (V-E-10) — les boutons visibles d'un devis. Dans la liste : UNE action, choisie par l'état
// (`actionPrincipale.js`), puis le menu. Sur la fiche d'un devis, les gestes restent écrits en clair.
import { Check, FileText, MessageCircle, Receipt, Send, X } from 'lucide-react'
import { Badge, Button } from '../../../ui/index.js'
import { useRotatingLabel } from '../../../hooks/useRotatingLabel.js'
import { peutEditerDevis } from '../../../features/ventes/devisStatuts.js'
import { actionPrincipale, attendReponse } from './actionPrincipale.js'
import { estDevisExemple } from './devisListHelpers.js'
import { INDICE_FACTURER } from './actionsDevis.js'
import MenuDevis from './MenuDevis.jsx'

// VX132 — la génération du PDF premium est l'attente la plus longue de l'application : des libellés honnêtes tournent,
// jamais une fausse barre de progression.
const PDF_GENERATION_LABELS = [
  'Génération du PDF…',
  'Mise en page des schémas…',
  'Calcul du système…',
  'Finalisation du document…',
]

const ICONES = { envoyer: Send, relancer: MessageCircle, facturer: Receipt, pdf: FileText }
const TITRES = {
  envoyer: 'Envoyer par WhatsApp (message + lien de proposition) — le devis passe « Envoyé » quand vous ouvrez WhatsApp',
  relancer: 'Relancer ce devis par WhatsApp (message de rappel + note au chatter)',
  facturer: 'Acompte, totalité ou solde — montants lus du serveur',
  pdf: 'Générer le PDF (choix du format)',
}

// Un bouton par clé d'action : mêmes gestes, mêmes attentes et mêmes repères de prise en main partout.
function BoutonAction({ action, d, ctx, variant = 'outline', size = 'sm', icone = false }) {
  const genere = !!ctx.pdfGenerating?.[d.id]
  const libellePdf = useRotatingLabel(PDF_GENERATION_LABELS, { active: genere && action.cle === 'pdf' })
  const Icone = ICONES[action.cle]
  const faire = {
    envoyer: () => ctx.handleEnvoyer(d),
    // VX222 — « Relancer » : pendant devis de la relance facture. Rouvre WhatsApp en mode rappel (aperçu puis clic,
    // jamais d'envoi automatique) et consigne la relance au fil du devis.
    relancer: () => ctx.handleRelancer(d),
    facturer: () => ctx.setFacturerTarget(d),
    pdf: () => ctx.openPdfModal(d),
  }[action.cle]
  const attente = action.cle === 'pdf' ? genere : action.cle !== 'facturer' && ctx.statutActionId === d.id
  return (
    <Button size={size} variant={variant} loading={attente} title={TITRES[action.cle]} onClick={faire}
      data-aide={action.cle === 'envoyer' ? ctx.repere?.('geste-envoyer-devis', estDevisExemple(d)) : undefined}>
      {icone && <Icone />} {action.cle === 'pdf' && genere ? libellePdf : action.libelle}
    </Button>
  )
}

export function BoutonPrincipal({ d, ctx, ...rendu }) {
  const action = actionPrincipale(d, ctx)
  return action ? <BoutonAction action={action} d={d} ctx={ctx} {...rendu} /> : null
}

// La rangée de la liste ; « Vieux brouillons » y reprend le brouillon dans l'éditeur.
export function ActionsLigne({ d, ctx }) {
  const reprendre = ctx.disposition === 'brouillons'
  return (
    <div className="devis-actions">
      {!reprendre && <BoutonPrincipal d={d} ctx={ctx} />}
      {reprendre && ctx.peutModifier && peutEditerDevis(d, { estDirecteur: ctx.estDirecteur }) && (
        <Button size="sm" variant="ghost" onClick={() => ctx.openEdit(d)}>Reprendre</Button>
      )}
      <MenuDevis d={d} ctx={ctx} />
    </div>
  )
}

// QX21 — passé 30 s, le suivi du PDF continue : le badge reste tant que la page vérifie.
export function BadgesPdf({ d, ctx: { pdfSuivi, pdfSlowPoll } }) {
  if (pdfSlowPoll?.[d.id]) {
    return (
      <Badge tone="warning" title="Le PDF est toujours en cours de génération côté serveur — la page continue de vérifier automatiquement.">
        PDF toujours en cours…
      </Badge>
    )
  }
  return pdfSuivi?.[d.id] ? (
    <Badge tone="neutral" title="La demande est acceptée : la page vérifie automatiquement quand le PDF est prêt.">
      PDF en cours de génération…
    </Badge>
  ) : null
}

export function ActionsFiche({ d, ctx }) {
  const action = actionPrincipale(d, ctx)
  const reponse = attendReponse(d) && ctx.canValiderVente
  return (
    <div className="flex flex-wrap items-center gap-2">
      {ctx.peutPdf !== false && <BoutonAction action={{ cle: 'pdf', libelle: 'PDF' }} d={d} ctx={ctx} icone />}
      <BadgesPdf d={d} ctx={ctx} />
      {/* ADEV8 — une version REMPLACÉE est en lecture seule : on dit par laquelle. */}
      {d.statut === 'envoye' && d.is_active === false && (
        <span className="text-xs text-muted-foreground" data-testid="devis-remplacee-par">
          Remplacée par {d.superseded_by_ref || 'une version plus récente'}
        </span>
      )}
      {action && action.cle !== 'pdf' && <BoutonAction action={action} d={d} ctx={ctx} icone />}
      {reponse && (
        <>
          <Button size="sm" title="Marquer accepté (date + nom + option) — déclenche la création du chantier"
            onClick={() => ctx.openAcceptModal(d)}>
            <Check /> Accepter
          </Button>
          <Button size="sm" variant="outline" onClick={() => ctx.openRefusModal(d)}
            className="border-destructive/40 text-destructive hover:bg-destructive/10"
            title="Marquer ce devis comme refusé (motif obligatoire)">
            <X /> Refuser
          </Button>
        </>
      )}
      {d.statut !== 'accepte' && (
        <div className="flex flex-col gap-0.5">
          <Button size="sm" variant="outline" disabled>Générer facture</Button>
          <span className="max-w-[190px] text-xs leading-tight text-muted-foreground">{INDICE_FACTURER}</span>
        </div>
      )}
      <MenuDevis d={d} ctx={ctx} />
    </div>
  )
}
