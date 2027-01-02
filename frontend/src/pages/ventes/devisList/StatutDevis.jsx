// Lot 8 — la piste du document et les signaux secondaires d'un devis, lus par la fiche et par le panneau latéral.
import { AlertTriangle, Check } from 'lucide-react'
import { formatDateTime } from '../../../lib/format.js'
import { chantierEnCours } from '../../../features/ventes/devisStatuts.js'

export function pisteDocument(d) {
  // VX141 — parcours DOCUMENT (règle #4) affiché par <DocumentStageTrack> à
  // côté du StatusPill : brouillon/envoyé sont pilotés par `d.statut` ; passé
  // l'acceptation, `d.statut` reste figé à 'accepte' (règle #4 — les statuts
  // Devis/BC/Facture sont préservés 1:1) donc la piste avance via la présence
  // du BC / d'une facture liée / d'un chantier, jamais via `d.statut` lui-même.
  // refuse/expire = statuts terminaux NÉGATIFS : la piste s'arrête au dernier
  // jalon positif (envoyé) sans jamais franchir « Accepté ».
  // Un brouillon, même expiré, n'a jamais été envoyé.
  const courante = d.statut === 'brouillon' ? 'brouillon'
    : (d.statut === 'refuse' || d.statut === 'expire' || d.is_expired) ? 'envoye'
      : d.statut === 'envoye' ? 'envoye'
        : chantierEnCours(d.chantier) ? 'chantier'
          : (d.factures_liees?.length > 0) ? 'facture'
            : d.bon_commande_etat?.exists ? 'bc'
              : 'accepte'
  return { courante, bloquees: d.bon_commande_etat?.mismatch ? ['bc'] : [] }
}

export function detailsStatut(d, superieurStatus = {}) {
  // APX17 — les signaux SECONDAIRES du statut, rassemblés au lieu d'être
  // empilés dans la cellule (hauteur de ligne stable + scroll juste au-delà
  // de ~100 devis). Aucun signal n'est perdu : ils sont tous dans le Popover
  // « Détails », et l'anomalie de BC reste visible sur la ligne elle-même.
  return [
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
}
