// SPL211 — ligne de la liste des factures : DÉPLACEMENT VERBATIM depuis
// FactureList.jsx (move only, aucun changement de comportement). Les aides
// partagées avec l'écran vivent dans ./factureHelpers.js.
import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Download, FileWarning, MessageCircle, Code2, Check, FileText, ReceiptText, MoreHorizontal, CreditCard, ShieldCheck, Zap, Eye } from 'lucide-react'
import { Button, Badge, StatusPill, Input, Checkbox, DropdownMenuItem, Popover, PopoverTrigger, PopoverContent } from '../../../ui'
import { formatMAD, toNumber, normalizePhoneE164 } from '../../../lib/format'
import { confirmationEmission } from '../../../features/ventes/confirmationEmission'
import DocumentStageTrack from '../../../ui/DocumentStageTrack'
import MenuActionsLigne from '../../../ui/MenuActionsLigne'
import { DOC_STATUT_TRACK, factureTrack } from '../../../features/ventes/documentChain'
import { useRotatingLabel } from '../../../hooks/useRotatingLabel'
import { isOverdue, isPartiallyPaid } from './factureHelpers.js'
import HistoriqueActivitesListe from '../HistoriqueActivitesListe'
// VNT46 — dialogue d'annulation extrait ; ré-export nommé conservé (FactureList.jsx
// et FactureRowAnnulation.afac.test.jsx l'importent d'ici).
import { AnnulationFactureDialog, SuppressionBrouillonDialog } from './AnnulationFactureDialog'
import { useActionsVente } from '../../../features/ventes/vente/useActionsVente'

export { AnnulationFactureDialog }

// VX132 — chargement long conscient (voir DevisList.jsx PDF_GENERATION_LABELS) :
// libellés honnêtes côté client uniquement — le PDF facture reste le moteur
// legacy INTOUCHÉ (règle #4). Sans effet visible si la génération est brève
// (le libellé ne tourne qu'après ~2.5 s d'attente réelle).
const FACTURE_PDF_GENERATION_LABELS = [
  'Génération du PDF…',
  'Mise en forme de la facture…',
  'Finalisation du document…',
]

const STATUT_DISPLAY = {
  brouillon: 'Brouillon',
  emise:     'Émise',
  payee:     'Payée',
  en_retard: 'En retard',
  annulee:   'Annulée',
}

// N39 — statut de télédéclaration DGI (purement informatif, lecture seule).
const TELEDECLARATION_DISPLAY = {
  non_soumise: 'DGI : Non soumise',
  soumise:     'DGI : Soumise',
  validee:     'DGI : Validée',
}
const TELEDECLARATION_TONE = {
  non_soumise: 'neutral',
  soumise:     'info',
  validee:     'success',
}

// Prochaine action contextuelle (next-best-action) : clé de l'action mise en
// avant selon statut/montant dû/retard. Une brouillon → Émettre ; une émise en
// retard → Relancer ; une émise partiellement payée → Encaisser ; sinon null.
function nextBestAction(f) {
  if (f.statut === 'brouillon') return 'emettre'
  if (f.statut === 'annulee' || f.statut === 'payee') return null
  // AFAC10 — « Encaisser » n'est jamais recommandé sur une facture que le serveur
  // déclare non encaissable (champ `encaissable`, porte unique AFAC9).
  if (f.encaissable === false) return null
  if (isOverdue(f)) return 'relancer'
  if (toNumber(f.montant_paye) > 0 && toNumber(f.montant_du) > 0) return 'encaisser'
  return null
}

// ── ARC53 — Ligne de la liste des factures (« lignes divisées »). Extraite
// VERBATIM du corps de `filtered.map(...)` : même <tr> (classe échue conservée),
// mêmes boutons d'action VISIBLES + états loading individuels, même menu
// « Actions » (DropdownMenu queryable), même édition inline d'échéance, mêmes
// badges (DGI/mentions/next-best-action), mêmes appels API. Le PDF facture reste
// legacy et INTOUCHÉ (règle #4). Tout l'état/handlers viennent du parent via `ctx`.
export default function FactureRow({ f, ctx }) {
  const {
    selectedIds, toggleSelect,
    echeanceEditId, echeanceValue, setEcheanceValue, echeanceSaving,
    saveEcheance, setEcheanceEditId, startEditEcheance,
    dgiActif,
    actionId, pdfGenerating, pdfDownloading, waBusy, payLinkBusy, dgiBusy,
    openEdit, doAction, emettreFacture,
    openPayModal, handleLienPaiement, handleTelechargerPdf, handleGenererPdf,
    openAvoirModal, handleWhatsApp, handleUbl, handleDgiExport, handleDgiConformite,
  } = ctx
  // AERR17 — émettre attribue un numéro légal : confirmation qui nomme la facture.
  const confirmerEmission = confirmationEmission(f)
  // Déstructuration en deux temps (ACAL345 : la liste miroir de rowCtx dans
  // FactureList.jsx ne doit pas former un bloc littéral identique ≥ 6 lignes).
  const {
    histoOpenId, toggleHistorique, histoCache, histoLoadingId,
    openNoteDebit,
    // APX14 - ouvre l'apercu PDF inline de cette facture.
    openPreview,
    // EZ13 - marquage sec, relegue au menu et explique.
    openMarquerPayee,
  } = ctx
  const {
    highlightFactureId,
    // WIR183 - les quatre actions de fiche, jusqu'ici sans point d'entree.
    canManage, peutEncaisser, wir183Busy,
    handleRemettreBrouillon, handleFacturerPenalites,
    openAbandonSolde, openRetourClient,
    // ADRG18 - chaque geste suit le code de sa route.
    isAdmin, peutModifier, peutPdf, peutExporter,
    // Passe-outre du directeur (03/12/2026) - gestes gelés offerts au Directeur.
    estDirecteur,
  } = ctx
  // VNT46 - gestes de la facture (annuler / supprimer / reçu) : état local de la
  // ligne, erreur rendue SOUS la facture, aucun toast.
  const actions = useActionsVente()
  const [annulOuvert, setAnnulOuvert] = useState(false)
  const [annulMsg, setAnnulMsg] = useState(null)
  const [directiveRequise, setDirectiveRequise] = useState(false)
  const [suppOuvert, setSuppOuvert] = useState(false)
  const overdue = isOverdue(f)
  const statutKey = overdue && f.statut === 'emise' ? 'en_retard' : f.statut
  const busy = actionId === f.id
  const recusPaiements = Array.isArray(f.paiements)
    ? f.paiements.filter((p) => p && p.statut === 'encaisse')
    : []
  const isGenerating = pdfGenerating[f.id]
  const isDownloading = pdfDownloading[f.id]
  // VX132 — chargement long conscient : libellés honnêtes qui tournent
  // pendant la génération du PDF (jamais de fausse barre de progression).
  const pdfLabel = useRotatingLabel(FACTURE_PDF_GENERATION_LABELS, { active: !!isGenerating })
  const isWaBusy = waBusy[f.id]
  // L853 — téléphone client normalisable (miroir backend).
  const waPhoneOk = !!normalizePhoneE164(f.client_telephone)
  // AMSG27 — une facture contestée ne se relance plus (409 serveur, D-AFAC-89).
  const relanceSuspendue = f.statut === 'en_retard' && !!f.contestee_le
  const nba = nextBestAction(f)
  const isPayLinkBusy = payLinkBusy[f.id]
  const isDgiBusy = dgiBusy[f.id]

  const isHighlighted = String(f.id) === String(highlightFactureId)
  return (
    <Fragment key={f.id}>
    {/* VX231(a) — id d'ancrage + surbrillance temporaire pour le deep-link
        ?facture=<id> (scroll + ring depuis PaiementsPage). */}
    <tr id={`facture-row-${f.id}`}
        className={[
          overdue ? 'bg-destructive/5' : '',
          isHighlighted ? 'ring-2 ring-inset ring-primary bg-primary/5' : '',
        ].filter(Boolean).join(' ') || undefined}>
      <td>
        <Checkbox
          checked={selectedIds.includes(f.id)}
          onCheckedChange={() => toggleSelect(f.id)}
          aria-label={`Sélectionner la facture ${f.reference}`}
        />
      </td>
      <td>
        <strong>{f.reference}</strong>
        {(f.type_facture_display || toNumber(f.pourcentage) > 0) && (
          <div className="mt-0.5 text-xs text-muted-foreground">
            {f.type_facture_display}
            {toNumber(f.pourcentage) > 0
              ? ` ${Math.round(toNumber(f.pourcentage))} %` : ''}
          </div>
        )}
        {/* APX13 — l'AMONT du document, cliquable. Le lien pointait sur
            `?ref=` — un paramètre que DevisList ne lit PAS (vérifié) : il
            atterrissait sur la liste nue. Il pointe désormais sur `?devis=<id>`
            (QX12), que la liste lit déjà pour surligner + scroller jusqu'au
            devis d'origine. */}
        {f.devis_reference && f.devis && (
          <div className="mt-0.5 text-xs">
            <Link to={`/ventes/devis?devis=${encodeURIComponent(f.devis)}`}
                  className="text-primary hover:underline">
              Devis {f.devis_reference}
            </Link>
          </div>
        )}
        {/* VX52 — la liste des mentions manquantes (Art. 145) ne vivait que
            dans l'attribut `title` (survol souris) — illisible au tactile.
            Elle devient un Popover tapable qui révèle la liste au clic/tap. */}
        {Array.isArray(f.mentions_manquantes) && f.mentions_manquantes.length > 0 && (
          <Popover>
            <PopoverTrigger
              className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-md bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning"
              aria-label={`Mentions légales manquantes (Art. 145) : ${f.mentions_manquantes.join(', ')}`}
            >
              <FileWarning className="size-3" aria-hidden="true" />
              {f.mentions_manquantes.length} mention(s) manquante(s)
            </PopoverTrigger>
            <PopoverContent className="max-w-xs text-xs">
              <p className="mb-1 font-medium">Mentions légales manquantes (Art. 145)</p>
              <ul className="list-disc pl-4 text-muted-foreground">
                {f.mentions_manquantes.map((m) => <li key={m}>{m}</li>)}
              </ul>
            </PopoverContent>
          </Popover>
        )}
        {/* R5A-N7 — les mentions manquantes ÉPELÉES sous le badge (le décompte seul ne dit pas lesquelles). */}
        {Array.isArray(f.mentions_manquantes) && f.mentions_manquantes.length > 0 && (
          <div className="mt-0.5 text-xs text-warning" data-testid="mentions-manquantes-liste">
            {f.mentions_manquantes.join(' · ')}
          </div>
        )}
        {/* VX97 — journal des changements (qui/quand/ancien→nouveau), repliable. */}
        <div className="mt-0.5">
          <button
            type="button"
            className="text-xs text-primary hover:underline"
            onClick={() => toggleHistorique(f.id)}
          >
            {histoOpenId === f.id ? "Masquer l'historique" : 'Historique'}
          </button>
        </div>
        {actions.erreur && actions.erreur.factureId === f.id && actions.erreur.geste !== 'annuler' && (
          <p role="alert" data-testid="facture-erreur"
             className="mt-1 text-xs text-destructive">{actions.erreur.message}</p>
        )}
      </td>
      {/* VX7 — calm color : nom client = donnée primaire (contraste plein +
          poids medium) ; date d'émission = métadonnée secondaire (mutée). */}
      <td data-label="Client"><span className="font-medium text-foreground">{f.client_nom ?? '—'}</span></td>
      <td data-label="Émission" className="text-muted-foreground">{new Date(f.date_emission).toLocaleDateString('fr-FR')}</td>
      <td data-label="Échéance">
        {echeanceEditId === f.id ? (
          <span className="flex items-center gap-1">
            <Input type="date" className="w-36" value={echeanceValue}
                   onChange={e => setEcheanceValue(e.target.value)} />
            <Button size="sm" loading={echeanceSaving} onClick={() => saveEcheance(f)}>OK</Button>
            <Button size="sm" variant="ghost" onClick={() => setEcheanceEditId(null)}>×</Button>
          </span>
        ) : (
          <>
          {/* VX52 — l'affordance de modification d'échéance ne vivait que dans
              `title` (survol) : au tactile, un vrai bouton à label accessible.
              ADRG3 — décaler l'échéance d'une émise exige `encaisser`. */}
          {peutEncaisser && (['emise', 'en_retard'].includes(f.statut) || overdue) ? (
            <button
              type="button"
              className={`${overdue ? 'font-semibold text-destructive' : ''} cursor-pointer text-left hover:underline`}
              aria-label={`Modifier l’échéance de la facture ${f.reference}`}
              onClick={() => startEditEcheance(f)}
            >
              {f.date_echeance
                ? new Date(f.date_echeance).toLocaleDateString('fr-FR')
                : 'Définir une échéance'}
            </button>
          ) : (
            <span>
              {f.date_echeance
                ? new Date(f.date_echeance).toLocaleDateString('fr-FR')
                : '—'}
            </span>
          )}
          </>
        )}
      </td>
      <td className="ta-right tabular-nums" data-label="Total TTC">
        {f.total_ttc != null ? formatMAD(f.total_ttc) : '—'}
        {(f.montant_paye != null || f.montant_du != null) && (
          <div className="mt-0.5 text-xs text-muted-foreground">
            Payé {formatMAD(f.montant_paye)} / Dû {formatMAD(f.montant_du)}
          </div>
        )}
        {/* VNT46 — un reçu (quittance PDF) PAR paiement encaissé ; jamais pour un
            paiement rejeté. Fichier Quittance_<numero_recu>.pdf, erreur sous la facture. */}
        {recusPaiements.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1" data-testid="recus-facture">
            {recusPaiements.map((p) => (
              <Button key={p.id} size="sm" variant="outline"
                      data-testid="recu-paiement" data-paiement-id={p.id}
                      loading={actions.occupe === `recu:${p.id}`}
                      aria-label={`Reçu du paiement du ${p.date_paiement ? new Date(p.date_paiement).toLocaleDateString('fr-FR') : ''} — ${formatMAD(p.montant)}`}
                      onClick={() => actions.recu(f, p)}>
                <FileText /> Reçu
              </Button>
            ))}
          </div>
        )}
        {/* VX250(a) — PendingStepsIndicator : lecture PURE de statuts déjà
            chargés (`isPartiallyPaid`, déjà utilisé par l'onglet « Partielle »
            ci-dessus) — ne change JAMAIS un statut, ZÉRO appel réseau. Plus
            visible que la ligne « Payé/Dû » neutre au-dessus : seul un acompte
            RÉELLEMENT partiel (reste dû > 0, pas annulée) l'affiche. */}
        {isPartiallyPaid(f) && (
          <div role="status" className="mt-0.5 text-xs font-medium text-warning">
            Solde restant : {formatMAD(f.montant_du)}
          </div>
        )}
      </td>
      <td data-label="Statut">
        <StatusPill status={statutKey} label={STATUT_DISPLAY[statutKey] ?? STATUT_DISPLAY.brouillon} />
        {/* APX13 — la chaîne devis→BC→facture, visible à CETTE étape aussi
            (le stepper VX141 n'existait que sur la liste des devis : il
            disparaissait aux deux étapes suivantes du parcours). */}
        <DocumentStageTrack
          className="mt-1"
          stages={DOC_STATUT_TRACK}
          {...factureTrack(f)}
        />
        {/* VX52 — le sens « télédéclaration DGI » ne vivait que dans `title`
            (survol) : sur mobile, un préfixe explicite le rend lisible. */}
        {['emise', 'payee', 'en_retard'].includes(f.statut) && f.statut_teledeclaration && (
          <Badge
            tone={TELEDECLARATION_TONE[f.statut_teledeclaration] ?? 'neutral'}
            className="mt-1 block w-fit"
            aria-label={`Télédéclaration DGI (informatif) : ${TELEDECLARATION_DISPLAY[f.statut_teledeclaration] ?? f.statut_teledeclaration}`}
          >
            Télédéclaration : {TELEDECLARATION_DISPLAY[f.statut_teledeclaration] ?? f.statut_teledeclaration}
          </Badge>
        )}
        {/* WR2b — badge conformité DGI, visible seulement si l'interrupteur société est actif. */}
        {dgiActif && ['emise', 'payee', 'en_retard'].includes(f.statut) && (
          <Badge
            tone="info"
            className="mt-1 block w-fit cursor-pointer"
            title="Vérifier la conformité DGI (aucune transmission)"
            onClick={() => handleDgiConformite(f)}
          >
            <ShieldCheck className="size-3" /> Conformité DGI
          </Badge>
        )}
      </td>
      <td>
        {/* VX52 — « Facture échue » ne vivait que dans `title` (survol) : le
            texte devient explicite dans la carte (lisible au tactile). */}
        {nba === 'relancer' && (
          <Badge tone="warning" className="mb-1 block w-fit"
                 aria-label="Facture échue — à relancer dans Relances / Impayés">
            Facture échue — à relancer
          </Badge>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {/* VX142(b) — l'action recommandée (nextBestAction) occupe TOUJOURS
              le PREMIER slot de la rangée, icône + halo tokenisé (variant
              "default"), ordre stable — plus de position mouvante selon les
              autres boutons présents/absents. Rendue ici UNE seule fois ;
              retirée de sa position historique plus bas pour ne jamais
              apparaître deux fois. */}
          {peutEncaisser && nba === 'emettre' && (
            <Button size="sm" variant="default" loading={busy}
                    onClick={() => doAction(emettreFacture, f.id, confirmerEmission)}
                    title={f.motif_non_encaissable || 'Action recommandée'}>
              <Zap className="size-3.5" aria-hidden="true" /> Émettre
            </Button>
          )}
          {peutEncaisser && nba === 'encaisser' && (
            <Button size="sm" variant="default"
                    onClick={() => openPayModal(f)} title="Action recommandée — enregistrer un paiement">
              <Zap className="size-3.5" aria-hidden="true" /> Encaisser
            </Button>
          )}
          {peutModifier && f.statut === 'brouillon' && (
            <Button size="sm" variant="outline" onClick={() => openEdit(f)}>
              Éditer
            </Button>
          )}
          {peutEncaisser && f.statut === 'brouillon' && nba !== 'emettre' && (
            <Button size="sm" variant="outline"
                    loading={busy} onClick={() => doAction(emettreFacture, f.id, confirmerEmission)}
                    title={f.motif_non_encaissable || undefined}>
              Émettre
            </Button>
          )}
          {/* EZ13 — « ✓ Payée » ÉTAIT ICI, en `variant="success"`, juste à
              côté d'« ⚡ Encaisser ». C'est le bouton PAUVRE : marquage sec qui
              DETRUIT mode, date et référence du règlement, alors qu'Encaisser
              capture tout en 3 clics. Sur une liste chargée, le pauvre
              gagnait. Il est désormais relégué au menu ⫰ (ci-dessous), derrière
              un AlertDialog qui EXPLIQUE ce qu'on perd. « Encaisser » devient
              l'unique action rapide — avec, DANS son dialogue, l'option
              « paiement simple (sans détail) » pour qui veut vraiment aller
              vite sans rien détruire. */}
          {peutEncaisser && f.encaissable !== false && nba !== 'encaisser' && (
            <Button size="sm" variant="default"
                    onClick={() => openPayModal(f)} title="Enregistrer un paiement">
              <Zap className="size-3.5" aria-hidden="true" /> Encaisser
            </Button>
          )}
          {/* FG53/WR2b — lien « Payer en ligne » (copié au presse-papier). */}
          {/* AFAC26 — seulement si quelque chose est exigible (une facture C&I dont
              seule la retenue reste due n'a rien à payer en ligne ; « Encaisser » reste). */}
          {peutEncaisser && f.encaissable !== false
            && (f.montant_exigible == null || toNumber(f.montant_exigible) > 0) && (
            <Button size="sm" variant="outline" loading={isPayLinkBusy}
                    onClick={() => handleLienPaiement(f)} title="Créer/copier le lien de paiement en ligne">
              <CreditCard /> Payer en ligne
            </Button>
          )}
          {!peutPdf ? null : f.fichier_pdf ? (
            <Button size="sm" variant="success" loading={isDownloading}
                    onClick={() => handleTelechargerPdf(f)} title="Télécharger le PDF">
              <Download /> PDF
            </Button>
          ) : (
            <Button size="sm" variant="outline" loading={isGenerating}
                    onClick={() => handleGenererPdf(f)} title="Générer le PDF">
              <FileText /> {isGenerating ? pdfLabel : 'PDF'}
            </Button>
          )}
          {peutEncaisser && ['emise', 'payee', 'en_retard'].includes(f.statut) && (
            <Button size="sm" variant="outline" onClick={() => openAvoirModal(f)}
                    title="Créer un avoir (note de crédit)">
              Avoir
            </Button>
          )}
          {/* Actions secondaires regroupées : tiennent sans déborder
              sur écran étroit (menu compact « Actions »). */}
          {/* Passe-outre du directeur : le menu reste ouvert au Directeur sur
              une facture annulée (« Supprimer la facture », à tout statut). */}
          {(['emise', 'payee', 'en_retard'].includes(f.statut)
            || (f.statut !== 'payee' && f.statut !== 'annulee')
            || (canManage && estDirecteur)) && (
            <MenuActionsLigne declencheur={
                <Button size="sm" variant="outline" title="Plus d'actions">
                  <MoreHorizontal /> Actions
                </Button>
            }>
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
                {peutModifier && ['emise', 'payee', 'en_retard'].includes(f.statut) && (
                  <DropdownMenuItem
                    disabled={isWaBusy || !waPhoneOk || relanceSuspendue}
                    title={relanceSuspendue ? 'Facture contestée : la relance est suspendue.'
                      : !waPhoneOk ? 'Numéro invalide' : undefined}
                    onSelect={(e) => {
                      e.preventDefault()
                      // VX245(c) — une facture EN RETARD envoie le gabarit
                      // « relance » (déjà supporté par `whatsappFacture`,
                      // jamais construit ailleurs) plutôt que le gabarit
                      // générique « facture ».
                      handleWhatsApp(f, f.statut === 'en_retard' ? 'relance' : 'facture')
                    }}>
                    <MessageCircle />
                    {isWaBusy ? 'Préparation…'
                      : relanceSuspendue ? 'Relance suspendue (contestée)'
                      : !waPhoneOk ? 'WhatsApp (numéro invalide)'
                        : f.statut === 'en_retard' ? 'Relancer par WhatsApp'
                          : 'WhatsApp'}
                  </DropdownMenuItem>
                )}
                {peutExporter && ['emise', 'payee', 'en_retard'].includes(f.statut) && (
                  <DropdownMenuItem onClick={() => handleUbl(f)}>
                    <Code2 /> Aperçu UBL
                  </DropdownMenuItem>
                )}
                {/* WIR103/ZFAC4 — note de débit (pendant de l'avoir) :
                    création + PDF, jusqu'ici serveur-only sans aucune UI. */}
                {isAdmin && ['emise', 'payee', 'en_retard'].includes(f.statut) && (
                  <DropdownMenuItem onSelect={() => openNoteDebit(f)}>
                    <ReceiptText /> Note de débit
                  </DropdownMenuItem>
                )}
                {/* N105/WR2b — export DGI : masqué tant que l'interrupteur société est OFF. */}
                {peutExporter && dgiActif && ['emise', 'payee', 'en_retard'].includes(f.statut) && (
                  <DropdownMenuItem
                    disabled={isDgiBusy}
                    onSelect={(e) => { e.preventDefault(); handleDgiExport(f) }}>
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
                    onSelect={(e) => { e.preventDefault(); handleRemettreBrouillon(f) }}>
                    Remettre en brouillon
                  </DropdownMenuItem>
                )}
                {peutEncaisser && (f.statut === 'en_retard' || overdue) && (
                  <DropdownMenuItem
                    data-testid="facturer-penalites"
                    disabled={wir183Busy}
                    onSelect={(e) => { e.preventDefault(); handleFacturerPenalites(f) }}>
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
                {peutEncaisser && ['emise', 'payee', 'en_retard'].includes(f.statut) && (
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
          )}
        </div>
      </td>
    </tr>
    {/* VX97 — Panneau « Historique » : journal des changements de la facture
        (FactureActivity). Qui / quand / ancien→nouveau. `prix_achat` jamais
        rendu (le journal ne le porte pas). */}
    {histoOpenId === f.id && (
      <tr>
        <td colSpan={8} className="bg-muted/30">
          <div className="px-3 py-2">
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              Historique des modifications — {f.reference}
            </p>
            {histoLoadingId === f.id ? (
              <p className="text-xs text-muted-foreground">Chargement…</p>
            ) : (histoCache[f.id]?.length ?? 0) === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucune modification consignée.
              </p>
            ) : (
              <HistoriqueActivitesListe activites={histoCache[f.id]} />
            )}
          </div>
        </td>
      </tr>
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
    </Fragment>
  )
}
