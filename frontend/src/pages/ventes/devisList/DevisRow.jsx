import { Fragment } from 'react'
import { useSelector } from 'react-redux'
import {
  Plus, FileText, FileDown, Check, ArrowRight, HardHat,
  Copy, Send, X, Eye, AlertTriangle, Box, ExternalLink,
  Link2, Link2Off, MoreHorizontal, Bell, Share2,
} from 'lucide-react'
import { rafraichirDevis } from '../../../features/ventes/store/ventesSlice.js'
import ventesApi from '../../../api/ventesApi.js'
import {
  Button, Badge, Checkbox, Textarea,
  DropdownMenuItem, DropdownMenuLabel,
  toast,
} from '../../../ui/index.js'
import { estDevisExemple, frenchError } from './devisListHelpers.js'
import { formatMAD, formatDateTime } from '../../../lib/format.js'
// NTI18N12 — calendrier hégirien EN PLUS de la date grégorienne (jamais en
// remplacement, jamais stocké), uniquement quand locale=ar ET la préférence
// utilisateur est active.
import { shouldShowHijri } from '../../../lib/hijriDate.js'
import { useI18n } from '../../../i18n/index.js'
import { useRotatingLabel } from '../../../hooks/useRotatingLabel.js'
import RoofViewer from '../RoofViewer'
// ANALYT1 — panneau « Lecture par le client » (visites par section + friction).
import DevisSuiviPartagePanel from '../DevisSuiviPartagePanel'
// PV43 — panneau « Conception électrique » (chaînes/conformité/schéma/surcharges).
import ConceptionElectrique from '../../../features/ventes/ConceptionElectrique'
// PV76 — carte « Étude bancable » (P50/P90/PR/cascade/payback/VAN/TRI).
import EtudeBancable from '../../../features/ventes/EtudeBancable'
import { peutEditerDevis, peutReviserDevis, chantierEnCours } from '../../../features/ventes/devisStatuts.js'
// VNT79 — la vente LUE de `d.vente` (VNT68) : puce de résumé + sous-ligne.
import PanneauVente from '../../../features/ventes/vente/PanneauVente'
import { peutFacturerAcompte, peutFacturerSolde, peutFacturerComplete } from '../../../features/ventes/vente/venteEtat.js'
import { reviserEtOuvrir } from '../../../features/ventes/reviserDevis.js'
import CellulesFiche from './CellulesFiche.jsx'
import { CellulesBrouillon, CellulesListe } from './CellulesListe.jsx'
import HistoriqueActivitesListe from '../HistoriqueActivitesListe'
import { TableauLignes } from '../../../ui/TableauDefilant'
import MenuActionsLigne from '../../../ui/MenuActionsLigne'

// VX132 — chargement long CONSCIENT : la génération du devis PDF premium est
// la latence connue la plus longue de l'app (schémas, produits, chiffrage) ;
// un spinner MUET pendant tout ce temps ne dit rien d'utile. Libellés
// honnêtes qui tournent pendant l'attente — ne touche QUE ce bouton côté
// client, jamais le moteur `apps/ventes/quote_engine/` (règle #4).
const PDF_GENERATION_LABELS = [
  'Génération du PDF…',
  'Mise en page des schémas…',
  'Calcul du système…',
  'Finalisation du document…',
]

// Lot 7 — une rangée, trois dispositions ; le nombre de colonnes règle la largeur des panneaux dépliés.
const CELLULES = { fiche: CellulesFiche, liste: CellulesListe, brouillons: CellulesBrouillon }
const NOMBRE_COLONNES = { fiche: 8, liste: 6, brouillons: 6 }

// ── ARC49 — Ligne de la liste des devis (« lignes divisées »). Extraite VERBATIM
// du corps de `filteredDevis.map(...)` : mêmes `<tr>`, mêmes `data-label`, mêmes
// boutons d'action VISIBLES (états `loading` individuels), mêmes deux panneaux
// dépliables (versions / design 3D), mêmes appels API. Tout l'état et les
// handlers viennent du parent via `ctx` — aucune logique n'est déplacée ni
// modifiée. Le tableau reste `table.data-table` (contrat de test + carte mobile).
export default function DevisRow({ d, ctx }) {
  const {
    selectedIds, toggleSelected,
    versionsOpenId, roofOpenId, setRoofOpenId,
    // WIR225 - comparaison des variantes servie par le serveur.
    variantesEtat,
    histoOpenId, toggleHistorique, histoCache, histoLoadingId,
    // WIR274 - composeur de note manuelle sur le panneau Historique.
    peutNoter, noteBrouillon, ecrireNote, publierNote, noteBusyId,
    suiviOpenId, toggleSuiviPartage,
    lectureClientCache, canSeeLectureClient,
    conceptionOpenId, setConceptionOpenId,
    etudeOpenId, setEtudeOpenId,
    navigate, dispatch,
    role, canDelete, estDirecteur = false, canValiderVente, highlightId,
    peutCreer = true, peutModifier = true, peutPdf = true,
    deletingId, statutActionId, superieurBusyId, superieurStatus, shareBusyId, previewingId,
    pdfGenerating, pdfDownloading, pdfSlowPoll, pdfSuivi, convertingId, chantierBusy, setFacturerTarget,
    panneauVenteOpenId,
    conflitLigne, setConflitLigne, ouvrirDevis,
    disposition = 'fiche', openEdit, openVarianteModal, openGammeModal, handleDelete, handleEnvoyer, handleRelancer,
    handleContacterSuperieur,
    openEmailModal, handleCopierLienProposition, handleCopierApercuInterne, copierLienInterne, handlePreview, openPdfModal,
    handleTelechargerPdf, handlePartagerPdf, openAcceptModal, openRefusModal, handleConvertBC,
    handleProformaPdf, handleBonCommandePdf,
    handleChantier, handleRevoquerLienPublic, confirm,
  } = ctx
  // VNT79 — gestes de facturation dits par le serveur (`vente.peut`), jamais
  // sur une version remplacée ; plus aucune comparaison de compteurs.
  const venteTete = !!d.vente && d.vente.est_tete !== false && d.is_active !== false
  const peutFacturer = venteTete
    && (peutFacturerAcompte(d) || peutFacturerSolde(d) || peutFacturerComplete(d))
  // NTI18N12 — calendrier hégirien EN PLUS de la date grégorienne (jamais en
  // remplacement, jamais stocké) : uniquement quand locale=ar ET la
  // préférence utilisateur `calendrier_hegirien` est active.
  const { locale } = useI18n()
  const calendrierHegirien = useSelector((s) => s.auth.user?.calendrier_hegirien)
  const afficherHegirien = shouldShowHijri({ locale, calendrierHegirien })
  // Expiration calculée à la volée (T7) : un devis en attente dont la
  // date de validité est dépassée s'affiche « Expiré » sans changer
  // son statut stocké ni l'étape du lead.
  const effStatut = d.is_expired ? 'expire' : d.statut
  // T4-X4-005 — la ligne LÉGÈRE dit qu'un plan existe (`a_plan_toiture`) sans
  // le transporter ; un devis complet (détail relu) le porte (`roof_layout`).
  const aPlanToiture = d.a_plan_toiture ?? !!d.roof_layout
  // Les panneaux qui lisent le devis COMPLET (plan, lignes, étude) attendent
  // sa relecture (DevisList la lance à l'ouverture) au lieu d'un rendu vide.
  const attenteDetail = d.detail_partiel === true
  // VX141 — parcours DOCUMENT (règle #4) affiché par <DocumentStageTrack> à
  // côté du StatusPill : brouillon/envoyé sont pilotés par `d.statut` ; passé
  // l'acceptation, `d.statut` reste figé à 'accepte' (règle #4 — les statuts
  // Devis/BC/Facture sont préservés 1:1) donc la piste avance via la présence
  // du BC / d'une facture liée / d'un chantier, jamais via `d.statut` lui-même.
  // refuse/expire = statuts terminaux NÉGATIFS : la piste s'arrête au dernier
  // jalon positif (envoyé) sans jamais franchir « Accepté ».
  const docTrackCurrent = (d.statut === 'refuse' || d.statut === 'expire' || d.is_expired)
    ? 'envoye'
    : d.statut === 'brouillon' ? 'brouillon'
      : d.statut === 'envoye' ? 'envoye'
        : chantierEnCours(d.chantier) ? 'chantier'
          : (d.factures_liees?.length > 0) ? 'facture'
            : d.bon_commande_etat?.exists ? 'bc'
              : 'accepte'
  const docTrackBlocked = d.bon_commande_etat?.mismatch ? ['bc'] : []

  // APX17 — les signaux SECONDAIRES du statut, rassemblés au lieu d'être
  // empilés dans la cellule (hauteur de ligne stable + scroll juste au-delà
  // de ~100 devis). Aucun signal n'est perdu : ils sont tous dans le Popover
  // « Détails », et l'anomalie de BC reste visible sur la ligne elle-même.
  const statutDetails = [
    d.statut === 'accepte' && d.option_acceptee ? (
      <span className="text-success">
        Option : {d.option_acceptee === 'avec_batterie' ? 'Avec batterie' : 'Sans batterie'}
      </span>
    ) : null,
    /* QJ22 — un DevisSignature (loi 53-05) existe : signé par le client, ou
       acceptation saisie au bureau (`signee_par_client` servi à false). */
    d.est_signe ? (
      <span className="inline-flex items-center gap-1 font-medium text-success">
        <Check className="size-3" aria-hidden="true" />
        {d.signature_info?.signee_par_client === false
          ? 'Acceptation saisie par l’équipe' : 'Proposition signée'}
        {d.signature_info?.signataire_nom ? ` — ${d.signature_info.signataire_nom}` : ''}
        {d.signature_info?.signed_at ? ` le ${formatDateTime(d.signature_info.signed_at)}` : ''}
      </span>
    ) : null,
    /* U8 — état du bon de commande lié (lecture seule, OneToOne existant). */
    d.bon_commande_etat?.exists ? (
      <span className="text-muted-foreground">BC : {d.bon_commande_etat.statut_display}</span>
    ) : null,
    d.bon_commande_etat?.mismatch ? (
      <span className="inline-flex items-start gap-1 font-medium text-warning">
        <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        {d.bon_commande_etat.exists
          ? 'Devis accepté mais BC annulé'
          : 'Devis accepté sans bon de commande'}
      </span>
    ) : null,
    /* VX215 — boucle « pris en charge » après « Contacter mon supérieur ». */
    superieurStatus[d.id]?.requested ? (
      <span
        data-testid={`superieur-status-${d.id}`}
        className={`inline-flex items-center gap-1 font-medium ${
          superieurStatus[d.id].seen ? 'text-success' : 'text-muted-foreground'
        }`}
      >
        {superieurStatus[d.id].seen ? <Check className="size-3 shrink-0" aria-hidden="true" /> : null}
        {superieurStatus[d.id].seen
          ? `Pris en charge${superieurStatus[d.id].seen_by?.[0] ? ' par ' + superieurStatus[d.id].seen_by[0] : ''}`
          : 'Avis demandé — en attente'}
      </span>
    ) : null,
  ].filter(Boolean)

  const Cellules = CELLULES[disposition] ?? CellulesFiche
  const colonnes = NOMBRE_COLONNES[disposition] ?? NOMBRE_COLONNES.fiche
  const isGenerating = pdfGenerating[d.id]
  // VX132 — chargement long conscient : libellés honnêtes qui tournent
  // pendant la génération du PDF premium (jamais de fausse barre de progression).
  const pdfLabel = useRotatingLabel(PDF_GENERATION_LABELS, { active: !!isGenerating })
  const isDownloading = pdfDownloading[d.id]
  // QX21 — passé 30 s, on n'abandonne plus le suivi : ce badge reste visible
  // tant que le polling se poursuit (aucun second job n'est jamais relancé
  // en dessous).
  const isSlowPolling = !!pdfSlowPoll[d.id]
  const isSuivi = !!pdfSuivi?.[d.id] && !isSlowPolling
  // VX20 — menu « Plus » unique : regroupe TOUTES les actions
  // secondaires (précédemment jusqu'à 10 boutons par ligne).
  const menuPlus = (
    <MenuActionsLigne declencheur={
        <Button size="sm" variant="ghost" aria-label={`Plus d'actions — ${d.reference}`}>
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </Button>
    }>
        <DropdownMenuLabel>Plus d'actions</DropdownMenuLabel>
        {disposition === 'brouillons' && peutModifier && (
          <DropdownMenuItem disabled={statutActionId === d.id} onSelect={() => handleEnvoyer(d)}>
            <Send className="size-3.5" aria-hidden="true" />
            Envoyer
          </DropdownMenuItem>
        )}
        {peutModifier && <DropdownMenuItem
          disabled={!peutEditerDevis(d, { estDirecteur })}
          onSelect={() => openEdit(d)}
        >
          Éditer
        </DropdownMenuItem>}
        {/* D3 (relecture lot 5) — un devis fermé dit pourquoi ICI, avant
            l'éditeur (raison servie par le serveur). */}
        {peutModifier && !peutEditerDevis(d, { estDirecteur }) && d.raison_non_modifiable && (
          <DropdownMenuLabel className="max-w-[240px] text-xs font-normal text-muted-foreground">
            {d.raison_non_modifiable}
          </DropdownMenuLabel>
        )}
        {/* VX79 — « Copier le lien interne » : URL de l'ERP partageable
            (/ventes/devis?devis=<pk>) à envoyer à un collègue. Distinct
            du lien PUBLIC de proposition (règle #4) plus bas — celui-ci
            ouvre le devis DANS l'ERP, toujours disponible quel que soit
            le statut. */}
        <DropdownMenuItem onSelect={() => copierLienInterne(d)}>
          <Link2 className="size-3.5" aria-hidden="true" />
          Lien interne
        </DropdownMenuItem>
        {peutPdf && <DropdownMenuItem
          disabled={previewingId === d.id}
          onSelect={() => handlePreview(d)}
        >
          <Eye className="size-3.5" aria-hidden="true" />
          {previewingId === d.id ? 'Aperçu du PDF…' : 'Aperçu du PDF'}
        </DropdownMenuItem>}
        {d.fichier_pdf && (
          <DropdownMenuItem
            disabled={isDownloading}
            onSelect={() => handleTelechargerPdf(d)}
          >
            <FileDown className="size-3.5" aria-hidden="true" />
            {isDownloading ? 'Téléchargement…' : 'Télécharger le dernier PDF'}
          </DropdownMenuItem>
        )}
        {/* VX44 — partage natif du PDF (feuille de partage iOS/Android →
            WhatsApp/e-mail), repli téléchargement. */}
        {d.fichier_pdf && (
          <DropdownMenuItem
            disabled={isDownloading}
            onSelect={() => handlePartagerPdf(d)}
          >
            <Share2 className="size-3.5" aria-hidden="true" />
            Partager le PDF
          </DropdownMenuItem>
        )}
        {/* WR2/QJR531 — Copier le lien de proposition (share_link) :
            copier le lien CLIENT vaut envoi (D-QJR5-3). ADRG127 — POST share-link : peutModifier. */}
        {peutModifier && (d.statut === 'brouillon' || d.statut === 'envoye') && d.is_active !== false && (
          <DropdownMenuItem
            disabled={shareBusyId === d.id}
            onSelect={() => handleCopierLienProposition(d)}
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            Copier le lien de la proposition{shareBusyId === d.id ? '…' : ''}
          </DropdownMenuItem>
        )}
        {/* L-INTPREV/QJ1bis — même page, jeton INTERNE : vérifier la
            proposition sans déclencher la notification d'ouverture
            ni aucune trace. Jamais à envoyer au client. */}
        {peutModifier && (d.statut === 'brouillon' || d.statut === 'envoye') && d.is_active !== false && (
          <DropdownMenuItem
            disabled={shareBusyId === d.id}
            onSelect={() => handleCopierApercuInterne(d)}
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            Copier l&rsquo;aperçu interne (sans notification){shareBusyId === d.id ? '…' : ''}
          </DropdownMenuItem>
        )}
        {/* QG10/QJ15 — « Variante » : ouvre une modale pour
            confirmer/éditer le pourcentage (défaut = config société),
            créer les 3 variantes puis router vers la comparaison
            côte-à-côte. */}
        {d.statut === 'brouillon' && peutModifier && (
          <DropdownMenuItem onSelect={() => openVarianteModal(d)}>
            <Copy className="size-3.5" aria-hidden="true" />
            Variante
          </DropdownMenuItem>
        )}
        {/* GAMMES — « Créer une variante de gamme » : crée le devis
            FRÈRE d'une seconde gamme (composition et prix propres, à
            retoucher ensuite). Le libellé est libre — aucune marque
            codée en dur ; défauts proposés : Essentielle / Premium. */}
        {d.statut === 'brouillon' && peutModifier && (
          <DropdownMenuItem onSelect={() => openGammeModal(d)}>
            <Copy className="size-3.5" aria-hidden="true" />
            Créer une variante de gamme
          </DropdownMenuItem>
        )}
        {/* PV23 — porte d'entrée du CALEPINAGE depuis la liste. Un devis
            encore ouvert (brouillon / envoyé) se CONÇOIT — l'écran de
            conception resynchronise ses lignes (PV21). Un devis figé ne
            se conçoit plus : il se CONSULTE, et seulement s'il porte
            réellement un plan (`roof_layout`, exposé par le serializer —
            aucun champ backend ajouté pour cette entrée). */}
        {(effStatut === 'brouillon' || effStatut === 'envoye') && (
          <DropdownMenuItem
            onSelect={() => navigate(`/ventes/devis/${d.id}/design`)}
            aria-label={`Concevoir la toiture 3D de ${d.reference}`}
          >
            <Box className="size-3.5" aria-hidden="true" />
            Concevoir en 3D
          </DropdownMenuItem>
        )}
        {effStatut !== 'brouillon' && effStatut !== 'envoye' && aPlanToiture && (
          <DropdownMenuItem
            onSelect={() => navigate(`/ventes/devis/${d.id}/3d`)}
            aria-label={`Voir le design 3D de ${d.reference}`}
          >
            <Box className="size-3.5" aria-hidden="true" />
            Voir le design 3D
          </DropdownMenuItem>
        )}
        {/* QG11/QG12 — « Voir le design 3D » : ouvre le plan de toiture
            (roof_layout) en lecture seule dans le détail, ou dans une
            fenêtre séparée. N'apparaît que si un plan existe. */}
        {aPlanToiture && (
          <DropdownMenuItem onSelect={() => setRoofOpenId(
            roofOpenId === d.id ? null : d.id)}>
            <Box className="size-3.5" aria-hidden="true" />
            Design 3D
          </DropdownMenuItem>
        )}
        {aPlanToiture && (
          <DropdownMenuItem
            onSelect={() => window.open(`/ventes/devis/${d.id}/3d`, '_blank', 'noopener')}
            aria-label={`Ouvrir le design 3D de ${d.reference} dans une fenêtre`}
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            Design 3D — nouvelle fenêtre
          </DropdownMenuItem>
        )}
        {d.statut === 'accepte' && peutCreer && (
          <DropdownMenuItem
            disabled={convertingId === d.id}
            onSelect={() => handleConvertBC(d)}
          >
            <ArrowRight className="size-3.5" aria-hidden="true" />
            Convertir en bon de commande
          </DropdownMenuItem>
        )}
        {d.statut === 'accepte' && (
          <DropdownMenuItem
            disabled={chantierBusy === d.id}
            onSelect={() => handleChantier(d)}
          >
            <HardHat className="size-3.5" aria-hidden="true" />
            {d.chantier ? `Voir le chantier ${d.chantier.reference}` : 'Créer le chantier'}
          </DropdownMenuItem>
        )}
        {/* ADOC131 (D-ADOC-4) — le lien public d'un devis accepté vit
            jusqu'à la réception du chantier + 90 jours ; le responsable
            peut le couper (confirmation) : proposition ET suivi → 404. */}
        {d.statut === 'accepte' && peutModifier && (
          <DropdownMenuItem onSelect={() => handleRevoquerLienPublic(d)}>
            <Link2Off className="size-3.5" aria-hidden="true" />
            Révoquer le lien client
          </DropdownMenuItem>
        )}
        {/* VX97 — journal des changements (qui/quand/ancien→nouveau),
            section repliable ; distinct de la chaîne de versions. */}
        <DropdownMenuItem onSelect={() => toggleHistorique(d.id)}>
          {histoOpenId === d.id ? "Masquer l'historique" : "Historique des modifications"}
        </DropdownMenuItem>
        {/* WIR103/XFAC10 — proforma PDF (aucun impact comptable). */}
        {peutPdf && <DropdownMenuItem onSelect={() => handleProformaPdf(d)}>
          Proforma (PDF)
        </DropdownMenuItem>}
        {/* ZSAL8 — PDF du bon de commande lié (client `getBonCommandePdf`
            déjà présent dans ventesApi.js, jamais appelé). Endpoint BC
            distinct, ne touche pas au rendu /proposal du devis (règle #4). */}
        {peutPdf && d.bon_commande_etat?.exists && (
          <DropdownMenuItem onSelect={() => handleBonCommandePdf(d)}>
            Bon de commande (PDF)
          </DropdownMenuItem>
        )}
        {/* ANALYT1 — lecture par le client (visites par section de la
            proposition web + alerte de friction). */}
        <DropdownMenuItem onSelect={() => toggleSuiviPartage(d.id)}>
          {suiviOpenId === d.id ? 'Masquer la lecture par le client' : 'Lecture par le client'}
        </DropdownMenuItem>
        {/* PV43 — étude électrique agrégée (chaînes/conformité/schéma
            unifilaire/surcharges DC-AC-phases), calculée depuis les
            lignes + le calepinage du devis. */}
        <DropdownMenuItem onSelect={() => setConceptionOpenId(
          conceptionOpenId === d.id ? null : d.id)}>
          {conceptionOpenId === d.id
            ? 'Masquer la conception électrique' : 'Conception électrique'}
        </DropdownMenuItem>
        {/* PV76 — carte « Étude bancable » (P50/P90/PR/cascade des
            pertes/payback/VAN/TRI), lecture de `etude_params.simulation`. */}
        <DropdownMenuItem onSelect={() => setEtudeOpenId(
          etudeOpenId === d.id ? null : d.id)}>
          {etudeOpenId === d.id ? "Masquer l'étude bancable" : 'Étude bancable'}
        </DropdownMenuItem>
        {/* QX27 — actions historiquement dans « Autres actions » :
            Réviser, Approuver remise, Contacter mon supérieur, Email. */}
        {peutReviserDevis(d) && peutCreer && (
          <DropdownMenuItem onSelect={() => {
            // QJR533 — UN seul geste (features/ventes/reviserDevis) :
            // avertit si chantier en cours (VX216(a)), dit le résultat,
            // ouvre la V2 en Édition complète.
            reviserEtOuvrir({
              devis: d, navigate, onApres: () => dispatch(rafraichirDevis(d.id)),
              // VNT80 — un refus qui nomme un autre devis : sous la ligne.
              onConflit: setConflitLigne && ((c) => setConflitLigne({ devisId: d.id, ...c })),
            })
          }}>
            Réviser (nouvelle version)
          </DropdownMenuItem>
        )}
        {role === 'admin' && d.statut === 'brouillon'
          && parseFloat(d.remise_globale) > 0 && !d.remise_approuvee && (
          <DropdownMenuItem onSelect={async () => {
            // AERR16 — geste d'argent : confirmation qui nomme le devis et la remise.
            if (confirm && !(await confirm({ title: `Approuver la remise de ${parseFloat(d.remise_globale)} % du devis ${d.reference} ?`,
              confirmLabel: 'Approuver la remise', destructive: false }))) return
            ventesApi.approuverRemise(d.id)
              .then(() => { toast.success('Remise approuvée.'); dispatch(rafraichirDevis(d.id)) })
              .catch(err => toast.error(frenchError(err, 'Approbation de la remise impossible.')))
          }}>
            Approuver la remise
          </DropdownMenuItem>
        )}
        {(d.statut === 'brouillon' || d.statut === 'envoye') && peutModifier && (
          <DropdownMenuItem
            disabled={superieurBusyId === d.id}
            onSelect={() => handleContacterSuperieur(d)}
          >
            Contacter mon supérieur
          </DropdownMenuItem>
        )}
        {(d.statut === 'brouillon' || d.statut === 'envoye') && peutModifier && (
          <DropdownMenuItem onSelect={() => openEmailModal(d)}>
            Envoyer par email
          </DropdownMenuItem>
        )}
        {/* QJR639/QJR661 — seul un brouillon se supprime ; tout autre
            statut s'archive (409 serveur « archivez-le »). Passe-outre
            du directeur (03/12/2026) : le Directeur se voit offrir
            « Supprimer » à tout statut sur la version en vigueur. */}
        {((canDelete && d.statut === 'brouillon')
          || (estDirecteur && d.is_active !== false)) && (
          <DropdownMenuItem
            destructive
            disabled={deletingId === d.id}
            onSelect={() => handleDelete(d)}
          >
            Supprimer
          </DropdownMenuItem>
        )}
    </MenuActionsLigne>
  )
  return (
    <Fragment key={d.id}>
    {/* QX12 — deep-link ?devis=<pk> : la ligne ciblée porte un id ancrable et
        un surlignage temporaire (l'effet de page scrolle jusqu'à cet id). */}
    <tr id={`devis-row-${d.id}`} className={disposition === 'fiche' ? undefined : 'devis-ligne'}
        style={highlightId === d.id
          ? { outline: '2px solid var(--color-primary, #2563eb)', outlineOffset: '-2px' }
          : undefined}>
      <td>
        <Checkbox
          checked={selectedIds.includes(d.id)}
          onCheckedChange={() => toggleSelected(d.id)}
          aria-label={`Sélectionner ${d.reference}`}
        />
      </td>
      {/* Les cellules dépendent de l'endroit : la fiche d'un devis, la liste, ou la vue « Vieux brouillons ». Les
          actions et les panneaux dépliés ci-dessous sont les mêmes partout. */}
      <Cellules d={d} ctx={ctx} afficherHegirien={afficherHegirien}
        statut={{ effStatut, docTrackCurrent, docTrackBlocked, statutDetails }} />
      {disposition === 'brouillons' ? (
        <td className="devis-cellule-actions">
          <div className="devis-actions">
            {peutModifier && peutEditerDevis(d, { estDirecteur }) && (
              <Button size="sm" variant="outline" onClick={() => openEdit(d)}>Reprendre</Button>
            )}
            {menuPlus}
          </div>
        </td>
      ) : (
      <td className={disposition === 'fiche' ? undefined : 'devis-cellule-actions'}>
        <div className={disposition === 'fiche' ? 'flex flex-wrap items-center gap-2' : 'devis-actions'}>
          {/* VX20 — « soupe d'actions » réduite : 2-3 actions primaires
              contextuelles restent des boutons directs (PDF, Envoyer/
              Accepter/Refuser selon statut, Générer facture) ; tout le reste
              (Éditer, Lien interne, Variante, Supprimer, Copier le lien,
              Design 3D, Aperçu, Télécharger, BC, Chantier, Créer projet, +
              l'ancien menu « Autres actions ») vit dans UN SEUL menu « ⋯ ».
              Anatomie de rangée Linear/Attio — actions révélées, jamais
              empilées. Hauteur de ligne stable, aucun bouton perdu. */}
          {peutPdf && <Button
            size="sm"
            variant="outline"
            onClick={() => openPdfModal(d)}
            data-aide={ctx.repere?.('geste-voir-pdf-devis', estDevisExemple(d))}
            loading={isGenerating}
            title="Générer le PDF (choix du format)"
          >
            <FileText /> {isGenerating ? pdfLabel : 'PDF'}
          </Button>}
          {/* QX21 — passé 30 s, on n'abandonne plus le suivi : ce badge reste
              visible tant que le polling se poursuit (aucun second job
              n'est jamais relancé en dessous). */}
          {isSuivi && (
            <Badge tone="neutral" title="La demande est acceptée : la page vérifie automatiquement quand le PDF est prêt.">
              PDF en cours de génération…
            </Badge>
          )}
          {isSlowPolling && (
            <Badge tone="warning" title="Le PDF est toujours en cours de génération côté serveur — la page continue de vérifier automatiquement.">
              PDF toujours en cours…
            </Badge>
          )}

          {d.statut === 'brouillon' && peutModifier && (
            <Button
              size="sm"
              variant="outline"
              loading={statutActionId === d.id}
              onClick={() => handleEnvoyer(d)}
              data-aide={ctx.repere?.('geste-envoyer-devis', estDevisExemple(d))}
              title="Envoyer par WhatsApp (message + lien de proposition) — le devis passe « Envoyé » quand vous ouvrez WhatsApp"
            >
              <Send /> Envoyer
            </Button>
          )}
          {/* ADEV8 — une version REMPLACÉE (is_active=false) est en lecture
              seule : aucun geste Relancer / Accepter / Refuser / Copier le
              lien ; on indique à la place par quelle version elle a été remplacée. */}
          {d.statut === 'envoye' && d.is_active === false && (
            <span className="text-xs text-muted-foreground" data-testid="devis-remplacee-par">
              Remplacée par {d.superseded_by_ref || 'une version plus récente'}
            </span>
          )}
          {/* VX222 — « Relancer » : pendant devis de la relance facture. Rouvre
              le flux WhatsApp EXISTANT en mode rappel (aperçu-puis-clic, jamais
              d'envoi auto) + consigne la relance au chatter. N'apparaît que sur
              un devis « Envoyé ». */}
          {d.statut === 'envoye' && d.is_active !== false && peutModifier && !estDevisExemple(d) && (
            <Button
              size="sm"
              variant="outline"
              loading={statutActionId === d.id}
              onClick={() => handleRelancer(d)}
              title="Relancer ce devis par WhatsApp (message de rappel + note au chatter)"
            >
              <Bell /> Relancer
            </Button>
          )}
          {d.statut === 'envoye' && d.is_active !== false && canValiderVente && (
            <Button
              size="sm"
              title="Marquer accepté (date + nom + option) — déclenche la création du chantier"
              onClick={() => openAcceptModal(d)}
              data-aide={ctx.repere?.('geste-noter-decision', false)}
            >
              <Check /> Accepter
            </Button>
          )}
          {d.statut === 'envoye' && d.is_active !== false && canValiderVente && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openRefusModal(d)}
              className="border-destructive/40 text-destructive hover:bg-destructive/10"
              title="Marquer ce devis comme refusé (motif obligatoire)"
            >
              <X /> Refuser
            </Button>
          )}

          {/* « Générer facture » TOUJOURS visible, pour montrer que
              c'est ici qu'un devis devient des factures. Désactivé
              tant que le devis n'est pas « Accepté », avec un indice
              VISIBLE (pas seulement au survol → lisible sur mobile). */}
          {d.statut !== 'accepte' ? (
            <div className="flex flex-col gap-0.5">
              <Button size="sm" variant="outline" disabled
                title={disposition === 'fiche' ? undefined : 'Passez le devis en « Accepté » pour générer les factures.'}>
                Générer facture
              </Button>
              <span className="devis-indice max-w-[190px] text-xs leading-tight text-muted-foreground">
                Passez le devis en « Accepté » pour générer les factures.
              </span>
            </div>
          ) : peutFacturer ? (
            <Button size="sm" onClick={() => setFacturerTarget(d)}
                    title="Acompte, totalité ou solde — montants lus du serveur">
              Facturer…
            </Button>
          ) : null}

          {menuPlus}
        </div>
      </td>
      )}
    </tr>
    {versionsOpenId === d.id && (
      <tr>
        <td colSpan={colonnes} className="bg-muted/30">
          {/* WIR225 — comparaison des variantes, servie par le SERVEUR
              (`getVariantes`) : la chaîne reconstruite localement ignorait
              toute variante absente de la page courante. */}
          <div className="px-3 py-2">
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              Comparaison des variantes
            </p>
            {variantesEtat.loading ? (
              <p className="text-xs text-muted-foreground">Chargement…</p>
            ) : variantesEtat.error ? (
              <p className="text-xs text-muted-foreground">
                Comparaison indisponible pour le moment.
              </p>
            ) : variantesEtat.rows.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Ce devis n’appartient à aucun groupe de variantes.
              </p>
            ) : (
              <TableauLignes enveloppe="overflow-x-auto" className="w-full border-collapse text-sm"
                     aria-label={`Comparaison des variantes de ${d.reference}`}
                tete={(
                  <thead>
                    <tr className="border-b border-border">
                      <th scope="col" className="px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">Référence</th>
                      <th scope="col" className="px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">Libellé</th>
                      <th scope="col" className="px-2 py-1 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">Total HT</th>
                      <th scope="col" className="px-2 py-1 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">Total TTC</th>
                    </tr>
                  </thead>
                )}>
                {variantesEtat.rows.map(v => (
                  <tr key={v.id}
                      data-source={v.id === d.id ? 'true' : undefined}
                      className="border-b border-border/60 last:border-b-0">
                    <td className="px-2 py-1">
                      <strong>{v.reference}</strong>
                      {v.id === d.id && (
                        <span className="ml-2 text-xs text-primary">(source)</span>
                      )}
                    </td>
                    <td className="px-2 py-1 text-muted-foreground">
                      {/* Aucun libellé n'est INVENTÉ : le nom de gamme s'il
                          existe, sinon le rang de version servi par le
                          serveur. */}
                      {v.etude_params?.gamme?.nom || `v${v.version || 1}`}
                    </td>
                    <td className="px-2 py-1 text-right tabular-nums">
                      {v.total_ht != null ? formatMAD(v.total_ht) : '—'}
                    </td>
                    <td className="px-2 py-1 text-right tabular-nums">
                      {(v.total_affiche ?? v.total_ttc) != null
                        ? formatMAD(v.total_affiche ?? v.total_ttc)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </TableauLignes>
            )}
          </div>
        </td>
      </tr>
    )}
    {/* VX97 — Panneau « Historique » : journal des changements du devis
        (DevisActivity). Qui / quand / ancien→nouveau. `prix_achat` jamais
        rendu (le journal ne le porte pas). */}
    {histoOpenId === d.id && (
      <tr>
        <td colSpan={colonnes} className="bg-muted/30">
          <div className="px-3 py-2">
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              Historique des modifications — {d.reference}
            </p>
            {histoLoadingId === d.id ? (
              <p className="text-xs text-muted-foreground">Chargement…</p>
            ) : (histoCache[d.id]?.length ?? 0) === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucune modification consignée.
              </p>
            ) : (
              <HistoriqueActivitesListe activites={histoCache[d.id]} />
            )}
            {/* ── WIR274 — Composeur de note manuelle ──────────────────────
                `noterDevis` n'était appelé que par l'auto-note de relance
                WhatsApp (VX222, intacte) : personne ne pouvait écrire une
                note à la main. Le fil est RECHARGÉ DU SERVEUR après l'envoi —
                jamais un ajout optimiste local. */}
            {peutNoter && (
              <div className="mt-2 flex flex-col gap-1.5">
                <label htmlFor={`note-devis-${d.id}`} className="sr-only">
                  Ajouter une note — {d.reference}
                </label>
                <Textarea
                  id={`note-devis-${d.id}`}
                  rows={2}
                  placeholder="Ajouter une note au fil du devis…"
                  value={noteBrouillon[d.id] ?? ''}
                  onChange={(e) => ecrireNote(d.id, e.target.value)}
                />
                <div className="flex justify-end">
                  <Button
                    type="button" size="sm"
                    loading={noteBusyId === d.id}
                    disabled={!(noteBrouillon[d.id] || '').trim()}
                    onClick={() => publierNote(d.id)}
                  >
                    Ajouter la note
                  </Button>
                </div>
              </div>
            )}
          </div>
        </td>
      </tr>
    )}
    {/* ANALYT1 — Panneau « Lecture par le client » (visites par section de
        la proposition web + alerte de friction). */}
    {suiviOpenId === d.id && (
      <tr>
        <td colSpan={colonnes} className="bg-muted/30">
          <div className="px-3 py-2">
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              Lecture par le client — {d.reference}
            </p>
            <DevisSuiviPartagePanel
              lectureClient={canSeeLectureClient ? lectureClientCache[d.id] : undefined}
            />
          </div>
        </td>
      </tr>
    )}
    {/* QG11 — Panneau « Voir le design 3D » : rendu LECTURE
        SEULE du plan de toiture stocké (roof_layout). */}
    {roofOpenId === d.id && (
      <tr>
        <td colSpan={colonnes} className="bg-muted/30">
          <div className="px-3 py-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Design 3D de la toiture — {d.reference}
              </p>
              <div className="flex items-center gap-2">
                {/* PV23 — depuis l'aperçu, reprendre le calepinage (devis
                    encore ouvert seulement : au-delà, le document est figé). */}
                {(effStatut === 'brouillon' || effStatut === 'envoye') && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/ventes/devis/${d.id}/design`)}
                    title="Reprendre le calepinage de cette toiture"
                  >
                    Concevoir en 3D
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => window.open(`/ventes/devis/${d.id}/3d`, '_blank', 'noopener')}
                  title="Ouvrir dans une nouvelle fenêtre"
                >
                  <ExternalLink className="size-3.5 mr-1" aria-hidden="true" />
                  Ouvrir dans une fenêtre
                </Button>
              </div>
            </div>
            <div className="max-w-2xl">
              {attenteDetail ? (
                <p className="text-sm text-muted-foreground" role="status">Chargement du plan de toiture…</p>
              ) : (
                <RoofViewer
                  layout={d.roof_layout}
                  clientNom={d.client_nom}
                  leadNom={d.lead_nom}
                  lignes={d.lignes}
                />
              )}
            </div>
          </div>
        </td>
      </tr>
    )}
    {/* VNT80 — refus serveur nommant un autre devis : sous CETTE ligne. */}
    {conflitLigne?.devisId === d.id && (
      <tr>
        <td colSpan={colonnes}>
          <p className="px-3 py-2 text-sm text-destructive" role="alert">
            {conflitLigne.conflit}{' '}
            <Button size="sm" variant="link" onClick={() => ouvrirDevis(conflitLigne.successeur.id)}>
              Ouvrir {conflitLigne.successeur.reference}
            </Button>
          </p>
        </td>
      </tr>
    )}
    {/* VNT79 — sous-ligne « Vente » ouverte par la puce de résumé. */}
    {panneauVenteOpenId === d.id && d.vente && (
      <tr>
        <td colSpan={colonnes} className="bg-muted/30">
          <div className="px-3 py-3">
            <PanneauVente
              devis={d} avecFacturer={false}
              onRafraichir={() => dispatch(rafraichirDevis(d.id))}
            />
          </div>
        </td>
      </tr>
    )}
    {/* PV43 — Panneau « Conception électrique » : chaînes par MPPT,
        conformité, aperçu du schéma unifilaire, surcharges DC/AC/phases. */}
    {conceptionOpenId === d.id && (
      <tr>
        <td colSpan={colonnes} className="bg-muted/30">
          <div className="px-3 py-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Conception électrique — {d.reference}
            </p>
            <ConceptionElectrique devisId={d.id} />
          </div>
        </td>
      </tr>
    )}
    {/* PV76 — Carte « Étude bancable » : lecture de
        `etude_params.simulation`, recalcul asynchrone (PV74). */}
    {etudeOpenId === d.id && (
      <tr>
        <td colSpan={colonnes} className="bg-muted/30">
          <div className="px-3 py-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Étude bancable — {d.reference}
            </p>
            {attenteDetail ? (
              <p className="text-sm text-muted-foreground" role="status">Chargement de l’étude…</p>
            ) : (
              <EtudeBancable devis={d} onRefresh={() => dispatch(rafraichirDevis(d.id))} />
            )}
          </div>
        </td>
      </tr>
    )}
    </Fragment>
  )
}
