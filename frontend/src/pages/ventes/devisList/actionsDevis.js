// Lot 8 (V-E-10) — le menu « ••• » d'un devis, DÉCRIT une fois : la liste, la fiche, le panneau et la feuille du
// téléphone rendent la même description. Dix entrées au plus au premier niveau, le reste dans quatre groupes.
// Chaque entrée garde les conditions de statut et de droit du bouton ou de l'entrée qu'elle remplace.
import {
  ArrowRight, Ban, Bell, Box, Calculator, Check, Copy, ExternalLink, Eye, FileDown, FileText, GitBranch, HardHat,
  History, Link2, Link2Off, ListChecks, Mail, Pencil, Receipt, Send, Upload, ShieldCheck, Trash2, Truck, Wallet, Zap,
} from 'lucide-react'
import ventesApi from '../../../api/ventesApi.js'
import { toast } from '../../../ui/index.js'
import { rafraichirDevis } from '../../../features/ventes/store/ventesSlice.js'
import { peutEditerDevis, peutReviserDevis } from '../../../features/ventes/devisStatuts.js'
import { reviserEtOuvrir } from '../../../features/ventes/reviserDevis.js'
import { attendReponse, peutFacturerDevis } from './actionPrincipale.js'
import { frenchError } from './devisListHelpers.js'

export const INDICE_FACTURER = 'Passez le devis en « Accepté » pour générer les factures.'
export const aVersions = (d) => !!(d.version > 1 || d.superseded_by_ref || d.version_parent_ref || d.a_variantes)

// QJR533 — UN seul geste de révision : il avertit si un chantier est en cours, dit le résultat et ouvre la version 2.
// VNT80 — un refus qui nomme un autre devis s'affiche sous la ligne.
const reviser = (d, { navigate, dispatch, setConflitLigne }) => reviserEtOuvrir({
  devis: d, navigate, onApres: () => dispatch(rafraichirDevis(d.id)),
  onConflit: setConflitLigne && ((c) => setConflitLigne({ devisId: d.id, ...c })),
})

// AERR16 — geste d'argent : la confirmation nomme le devis et la remise.
async function approuverRemise(d, { confirm, dispatch }) {
  if (confirm && !(await confirm({
    title: `Approuver la remise de ${parseFloat(d.remise_globale)} % du devis ${d.reference} ?`,
    confirmLabel: 'Approuver la remise', destructive: false,
  }))) return
  try {
    await ventesApi.approuverRemise(d.id)
    toast.success('Remise approuvée.')
    dispatch(rafraichirDevis(d.id))
  } catch (err) {
    toast.error(frenchError(err, 'Approbation de la remise impossible.'))
  }
}

function groupeLiens(d, ctx, ouvert) {
  const { peutModifier, peutPdf } = ctx
  // ADRG127 / QJR531 — copier le lien CLIENT vaut envoi ; l'aperçu interne ne prévient personne et ne laisse pas de trace.
  const partageable = peutModifier && ouvert && d.is_active !== false
  const occupe = ctx.shareBusyId === d.id
  const telecharge = ctx.pdfDownloading?.[d.id]
  const apercu = ctx.previewingId === d.id
  return [
    partageable && { cle: 'lien-client', libelle: `Copier le lien du client${occupe ? '…' : ''}`, icone: Link2, desactive: occupe, faire: () => ctx.handleCopierLienProposition(d) },
    peutPdf && { cle: 'apercu', libelle: apercu ? 'Aperçu du PDF…' : 'Aperçu du PDF', icone: Eye, desactive: apercu, faire: () => ctx.handlePreview(d) },
    d.fichier_pdf && { cle: 'partager', libelle: 'Partager le PDF', icone: Upload, desactive: telecharge, faire: () => ctx.handlePartagerPdf(d) },
    d.fichier_pdf && { cle: 'telecharger', libelle: telecharge ? 'Téléchargement…' : 'Télécharger le PDF', icone: FileDown, desactive: telecharge, faire: () => ctx.handleTelechargerPdf(d) },
    peutPdf && { cle: 'proforma', libelle: 'Proforma', icone: FileText, faire: () => ctx.handleProformaPdf(d) },
    // ZSAL8 — le PDF du bon de commande lié : il ne touche pas au rendu /proposal du devis (règle 4).
    peutPdf && d.bon_commande_etat?.exists && { cle: 'bc-pdf', libelle: 'Bon de commande en PDF', icone: FileText, faire: () => ctx.handleBonCommandePdf(d) },
    { cle: 'lecture', libelle: ctx.suiviOpenId === d.id ? 'Masquer ce que le client a lu' : 'Ce que le client a lu', icone: Eye, faire: () => ctx.toggleSuiviPartage(d.id) },
    partageable && { cle: 'lien-apercu', libelle: `Lien interne, sans prévenir${occupe ? '…' : ''}`, icone: Link2, desactive: occupe, faire: () => ctx.handleCopierApercuInterne(d) },
    // VX79 — l'adresse du devis DANS l'application, à envoyer à un collègue : disponible à tout statut.
    { cle: 'lien-equipe', libelle: 'Lien pour un collègue', icone: Link2, faire: () => ctx.copierLienInterne(d) },
    // ADOC131 (D-ADOC-4) — couper le lien public d'un devis accepté : proposition ET suivi répondent 404.
    d.statut === 'accepte' && peutModifier && { cle: 'couper-lien', libelle: 'Couper le lien du client', icone: Link2Off, faire: () => ctx.handleRevoquerLienPublic(d) },
    // La carte du téléphone n'a pas de case : un devis rejoint ici le lot de PDF.
    ctx.selectionParMenu && {
      cle: 'selection', icone: ListChecks, faire: () => ctx.toggleSelected(d.id),
      libelle: ctx.selectedIds?.includes(d.id) ? 'Retirer de la sélection' : 'Ajouter à la sélection',
    },
  ]
}

function groupeVersions(d, ctx, ouvert) {
  const { peutModifier, peutCreer } = ctx
  const brouillon = d.statut === 'brouillon'
  return [
    peutReviserDevis(d) && peutCreer && { cle: 'reviser', libelle: 'Réviser (nouvelle version)', icone: GitBranch, faire: () => reviser(d, ctx) },
    brouillon && peutModifier && { cle: 'variante', libelle: 'Variante', icone: Copy, faire: () => ctx.openVarianteModal(d) },
    brouillon && peutModifier && { cle: 'gamme', libelle: 'Créer une variante de gamme', icone: Copy, faire: () => ctx.openGammeModal(d) },
    aVersions(d) && { cle: 'versions', libelle: ctx.versionsOpenId === d.id ? 'Masquer les versions' : 'Voir les versions', icone: GitBranch, faire: () => ctx.basculerVersions(d.id) },
    { cle: 'historique', libelle: ctx.histoOpenId === d.id ? "Masquer l'historique" : 'Historique et notes', icone: History, faire: () => ctx.toggleHistorique(d.id) },
    ouvert && peutModifier && { cle: 'superieur', libelle: 'Contacter mon supérieur', icone: Bell, desactive: ctx.superieurBusyId === d.id, faire: () => ctx.handleContacterSuperieur(d) },
    ctx.role === 'admin' && brouillon && parseFloat(d.remise_globale) > 0 && !d.remise_approuvee
      && { cle: 'remise', libelle: 'Approuver la remise', icone: ShieldCheck, faire: () => approuverRemise(d, ctx) },
  ]
}

function groupeEtude(d, ctx) {
  // PV23 — un devis encore ouvert se CONÇOIT ; un devis figé se CONSULTE, et seulement s'il porte un plan.
  const concevable = !d.is_expired && (d.statut === 'brouillon' || d.statut === 'envoye')
  const aPlan = d.a_plan_toiture ?? !!d.roof_layout
  const bascule = (ouvert, poser) => () => poser(ouvert === d.id ? null : d.id)
  return [
    concevable && { cle: 'concevoir', libelle: 'Concevoir en 3D', icone: Box, aria: `Concevoir la toiture 3D de ${d.reference}`, faire: () => ctx.navigate(`/ventes/devis/${d.id}/design`) },
    !concevable && aPlan && { cle: 'voir-3d', libelle: 'Voir le design 3D', icone: Box, aria: `Voir le design 3D de ${d.reference}`, faire: () => ctx.navigate(`/ventes/devis/${d.id}/3d`) },
    aPlan && { cle: 'design-3d', libelle: 'Design 3D', icone: Box, faire: bascule(ctx.roofOpenId, ctx.setRoofOpenId) },
    aPlan && {
      cle: '3d-fenetre', libelle: 'Design 3D — nouvelle fenêtre', icone: ExternalLink,
      aria: `Ouvrir le design 3D de ${d.reference} dans une fenêtre`,
      faire: () => window.open(`/ventes/devis/${d.id}/3d`, '_blank', 'noopener'),
    },
    { cle: 'conception', libelle: ctx.conceptionOpenId === d.id ? 'Masquer la conception électrique' : 'Conception électrique', icone: Zap, faire: bascule(ctx.conceptionOpenId, ctx.setConceptionOpenId) },
    { cle: 'etude', libelle: ctx.etudeOpenId === d.id ? "Masquer l'étude bancable" : 'Étude bancable', icone: Calculator, faire: bascule(ctx.etudeOpenId, ctx.setEtudeOpenId) },
  ]
}

function groupeCommande(d, ctx) {
  const accepte = d.statut === 'accepte'
  return [
    // C'est ICI qu'un devis devient des factures : éteinte tant que le devis n'est pas accepté, l'entrée dit pourquoi.
    !accepte && { cle: 'facturer', libelle: 'Générer facture', icone: Receipt, desactive: true, raison: INDICE_FACTURER },
    accepte && peutFacturerDevis(d) && { cle: 'facturer', libelle: 'Facturer…', icone: Receipt, faire: () => ctx.setFacturerTarget(d) },
    accepte && ctx.peutCreer && { cle: 'convertir', libelle: 'Convertir en bon de commande', icone: ArrowRight, desactive: ctx.convertingId === d.id, faire: () => ctx.handleConvertBC(d) },
    accepte && {
      cle: 'chantier', icone: HardHat, desactive: ctx.chantierBusy === d.id, faire: () => ctx.handleChantier(d),
      libelle: d.chantier ? `Voir le chantier ${d.chantier.reference}` : 'Créer le chantier',
    },
    d.vente && {
      cle: 'vente', libelle: 'Paiements et reste à payer', icone: Wallet,
      faire: () => ctx.setPanneauVenteOpenId(ctx.panneauVenteOpenId === d.id ? null : d.id),
    },
  ]
}

// → { tete: [entrée], groupes: [{ cle, libelle, icone, entrees }], fin: [entrée] }, sans entrée vide.
// Une entrée : { cle, libelle, icone, faire, desactive?, raison?, aria?, destructif? }.
export function menuDevis(d, ctx) {
  const { peutModifier = true, peutPdf = true, canValiderVente, estDirecteur = false, disposition } = ctx
  const c = { ...ctx, peutModifier, peutPdf, peutCreer: ctx.peutCreer ?? true }
  const ouvert = d.statut === 'brouillon' || d.statut === 'envoye'
  const editable = peutEditerDevis(d, { estDirecteur })
  const reponse = attendReponse(d) && canValiderVente
  const genere = ctx.pdfGenerating?.[d.id]
  // « Vieux brouillons » : le bouton de la rangée est « Reprendre », l'envoi passe donc ici.
  const envoiIci = disposition === 'brouillons' && d.statut === 'brouillon' && peutModifier
  // QJR639/QJR661 — seul un brouillon se supprime, tout autre statut s'archive ; le directeur passe outre.
  const supprimable = (ctx.canDelete && d.statut === 'brouillon') || (estDirecteur && d.is_active !== false)
  const garder = (entrees) => entrees.filter(Boolean)
  return {
    tete: garder([
      envoiIci && { cle: 'envoyer', libelle: 'Envoyer', icone: Send, desactive: ctx.statutActionId === d.id, faire: () => ctx.handleEnvoyer(d) },
      // D3 — un devis fermé dit pourquoi ICI, avant l'éditeur (raison servie par le serveur).
      peutModifier && { cle: 'modifier', libelle: 'Modifier', icone: Pencil, desactive: !editable, raison: editable ? null : d.raison_non_modifiable, faire: () => ctx.openEdit(d) },
      peutPdf && { cle: 'pdf', libelle: genere ? 'Génération du PDF…' : 'Voir le PDF', icone: Eye, desactive: genere, faire: () => ctx.openPdfModal(d) },
      ouvert && peutModifier && { cle: 'email', libelle: 'Envoyer par email', icone: Mail, faire: () => ctx.openEmailModal(d) },
      reponse && { cle: 'oui', libelle: 'Le client a dit oui', icone: Check, faire: () => ctx.openAcceptModal(d) },
      reponse && { cle: 'non', libelle: 'Le client a dit non', icone: Ban, faire: () => ctx.openRefusModal(d) },
    ]),
    groupes: [
      { cle: 'liens', libelle: 'Liens et PDF', icone: Link2, entrees: garder(groupeLiens(d, c, ouvert)) },
      { cle: 'versions', libelle: 'Versions et variantes', icone: GitBranch, entrees: garder(groupeVersions(d, c, ouvert)) },
      { cle: 'etude', libelle: 'Étude et 3D', icone: Box, entrees: garder(groupeEtude(d, c)) },
      { cle: 'commande', libelle: 'Commande et chantier', icone: Truck, entrees: garder(groupeCommande(d, c)) },
    ].filter((g) => g.entrees.length > 0),
    fin: garder([
      supprimable && { cle: 'supprimer', libelle: 'Supprimer', icone: Trash2, destructif: true, desactive: ctx.deletingId === d.id, faire: () => ctx.handleDelete(d) },
    ]),
  }
}
