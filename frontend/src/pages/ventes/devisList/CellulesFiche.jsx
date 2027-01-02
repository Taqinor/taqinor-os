// Les cellules d'un devis dans sa FICHE (`/ventes/devis/:id`) : référence, client, dates, total, statut. Sorties de
// DevisRow.jsx sans changement. Les morceaux exportés servent aussi la liste (`CellulesListe.jsx`), qui les range
// dans « Détails » pour garder toutes ses lignes à la même hauteur.
import { AlertTriangle, Eye, FileStack } from 'lucide-react'
import { Badge, Popover, PopoverTrigger, PopoverContent, StatusPill } from '../../../ui/index.js'
import DocumentStageTrack from '../../../ui/DocumentStageTrack'
import { DOC_STATUT_TRACK } from '../../../features/ventes/documentChain.js'
import { chantierEnCours } from '../../../features/ventes/devisStatuts.js'
import { VisiteDevisLien } from '../../../features/visites/VisitesResumeBloc'
import { formatMAD, formatDateTime } from '../../../lib/format.js'
import { formatWithHijri } from '../../../lib/hijriDate.js'
import { engagementSummary, estDevisExemple, optionChoisie } from './devisListHelpers.js'
import { STATUT_DISPLAY } from './devisListConstants.js'

export function BadgesVersion({ d }) {
  return (
    <>
      {estDevisExemple(d) && <Badge tone="info" className="ml-1.5">Exemple</Badge>}
      {d.version > 1 && (
        <Badge tone="primary" className="ml-1.5">v{d.version}</Badge>
      )}
      {/* U7 — une révision remplacée (is_active=False) porte un
          badge « Remplacé » explicite ; le lien ouvre l'historique
          des versions (qui pointe vers la version courante). */}
      {d.is_active === false && (
        <Badge tone="neutral" className="ml-1.5">Remplacé</Badge>
      )}
    </>
  )
}

export function DocumentsLies({ d, navigate }) {
  return (
    <>
      {/* U5 — Documents générés depuis ce devis : factures (chips
          cliquables → liste Factures) + bon de commande (→ BC).
          Lecture seule, données du serializer. */}
      {(d.factures_liees?.length > 0 || d.bon_commande_etat?.exists) && (
        <div
          className="mt-1 flex flex-wrap gap-1"
          title="Documents liés à ce devis"
        >
          {d.bon_commande_etat?.exists && (
            <button
              type="button"
              onClick={() => navigate(`/ventes/bons-commande?q=${encodeURIComponent(d.bon_commande_etat.reference)}`)}
              title={`Bon de commande ${d.bon_commande_etat.reference} — ${d.bon_commande_etat.statut_display}`}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium hover:bg-muted"
            >
              <FileStack className="size-3" aria-hidden="true" />
              {d.bon_commande_etat.reference}
            </button>
          )}
          {(d.factures_liees ?? []).map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => navigate(`/ventes/factures?q=${encodeURIComponent(f.reference)}`)}
              title={`Facture ${f.reference} — ${f.statut_affiche_display ?? f.statut_display}`}
              className="rounded-full"
            >
              {/* Même couleur et même statut que la liste des factures (« En retard » compris). */}
              <StatusPill
                status={f.statut_affiche ?? f.statut}
                label={`${f.reference} · ${f.statut_affiche_display ?? f.statut_display}`}
              />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

export function ChantierGele({ d }) {
  return (
    <>
      {/* VX216(a) — rend le seam devis↔chantier VISIBLE côté vendeur (avant,
          seul InstallationDetail.jsx le détectait). Un chantier en cours a
          sa nomenclature (bom) GELÉE : éditer ce devis maintenant crée un
          écart que l'installateur découvrira seul sur le terrain. */}
      {chantierEnCours(d.chantier) && (
        <div
          className="mt-1 inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning"
          title="La nomenclature de ce chantier est gelée — éditer ce devis peut créer un écart devis↔chantier"
        >
          <AlertTriangle className="size-3" aria-hidden="true" />
          Chantier en cours (compo gelée)
        </div>
      )}
    </>
  )
}

export function OrigineLead({ d, navigate, canSeePublicite }) {
  return (
    <>
      {d.lead && (
        <div className="mt-1">
          <button
            type="button"
            title={[
              'Ouvrir le lead lié',
              d.lead_type_installation
                ? `Type : ${d.lead_type_installation}` : null,
              d.lead_facture_hiver != null
                ? `Facture hiver : ${formatMAD(d.lead_facture_hiver)}` : null,
            ].filter(Boolean).join('\n')}
            onClick={() => navigate(`/crm/leads?lead=${d.lead}`)}
            className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning hover:bg-warning/20"
          >
            ↗ {d.lead_nom ?? 'Lead'}
          </button>
          {/* AVIS15 — lien « Visite technique » (statut + date) du lead ; rien dans le PDF. */}
          <div className="mt-1"><VisiteDevisLien leadId={d.lead} /></div>
          {/* PUB53 — traçabilité retour : ce devis vient (via son lead) d'une
              ad Meta → lien direct vers sa fiche « histoire complète »
              (PUB44). Gaté aux rôles qui voient /publicite. */}
          {d.lead_meta_ad_id && canSeePublicite && (
            <a
              href={`/publicite/ad/${encodeURIComponent(d.lead_meta_ad_id)}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Ouvrir la fiche de l'annonce Meta à l'origine de ce lead"
              className="ml-1 inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/20"
            >
              📣 Vient de la pub
            </a>
          )}
        </div>
      )}
    </>
  )
}

export default function CellulesFiche({
  d, statut, afficherHegirien,
  ctx: { navigate, canSeePublicite, basculerVersions, versionsOpenId, panneauVenteOpenId, setPanneauVenteOpenId },
}) {
  const { effStatut, docTrackCurrent, docTrackBlocked, statutDetails } = statut
  return (
    <>
      <td data-testid={`ref-cell-${d.id}`}>
        {/* VX140 — cellule Référence à 2 niveaux : ligne 1 = référence + badges
            de version en gras ; ligne 2 = métadonnées compactes (versions,
            consultation, engagement) séparées par « · », muted, text-xs ;
            chips de documents liés en dessous (rendues, pas title-only, pour
            ne pas casser les tests U5 qui vérifient leur texte visible). */}
        <div className="text-sm font-semibold">
          {d.reference}
          <BadgesVersion d={d} />
        </div>
        {/* WIR225 — `a_variantes` entre AUSSI dans la garde de la zone de
            métadonnées : sans lui, la racine d'un groupe de variantes n'avait
            même pas de 2e ligne, donc pas d'entrée « Voir les versions ». */}
        {(d.superseded_by_ref
          || d.version > 1 || d.version_parent_ref || d.a_variantes
          || d.deja_consulte || engagementSummary(d.engagement)) && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            {d.superseded_by_ref && (
              <span className="text-warning">
                remplacé par{' '}
                <button
                  type="button"
                  className="font-medium underline hover:no-underline"
                  onClick={() => basculerVersions(d.id)}
                  title="Voir la version qui remplace ce devis"
                >
                  {d.superseded_by_ref}
                </button>
              </span>
            )}
            {d.superseded_by_ref
              && (d.version > 1 || d.version_parent_ref || d.deja_consulte
                || engagementSummary(d.engagement)) && <span aria-hidden="true">·</span>}
            {/* WIR225 — `a_variantes` (serveur) décrit le côté RACINE : les
                trois autres champs ne parlent que du côté ENFANT, si bien que
                la racine d'un groupe perdait son entrée « Voir les versions »
                au premier rechargement — la comparaison n'était atteignable
                que juste après la création. */}
            {(d.version > 1 || d.superseded_by_ref || d.version_parent_ref
              || d.a_variantes) && (
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => basculerVersions(d.id)}
              >
                {versionsOpenId === d.id ? 'Masquer les versions' : 'Voir les versions'}
              </button>
            )}
            {(d.version > 1 || d.version_parent_ref)
              && (d.deja_consulte || engagementSummary(d.engagement)) && <span aria-hidden="true">·</span>}
            {/* QJ1 — Badge de consultation : affiché quand le lien public
                a été ouvert au moins une fois. Nombre de vues + date. */}
            {d.deja_consulte && (
              <span
                className="inline-flex items-center gap-1 font-medium text-primary"
                title={d.derniere_consultation
                  ? `Dernière ouverture : ${formatDateTime(d.derniere_consultation)}`
                  : 'Document consulté'}
              >
                <Eye className="size-3" aria-hidden="true" />
                Consulté ×{d.nombre_vues ?? 1}
              </span>
            )}
            {d.deja_consulte && engagementSummary(d.engagement) && <span aria-hidden="true">·</span>}
            {/* XSAL16 — résumé d'engagement par section de la proposition
                web (« a passé 2 min sur le prix, n'a pas ouvert l'étude »).
                Vide sans beacon (déjà serialisé, comportement QJ1 inchangé). */}
            {engagementSummary(d.engagement) && (
              <span title="Temps passé par section sur la proposition en ligne">
                {engagementSummary(d.engagement)}
              </span>
            )}
          </div>
        )}
        <DocumentsLies d={d} navigate={navigate} />
        <ChantierGele d={d} />
      </td>
      <td data-label="Client">
        {/* VX7 — calm color : le nom client est une donnée PRIMAIRE (contraste
            plein + poids medium), il ressort du chrome désaturé environnant. */}
        <span className="inline-flex items-center gap-1.5">
          <span className="font-medium text-foreground">{d.client_nom ?? '—'}</span>
        </span>
        <OrigineLead d={d} navigate={navigate} canSeePublicite={canSeePublicite} />
      </td>
      {/* VX7 — calm color : les dates sont des métadonnées secondaires → mutées
          (le contraste plein est réservé au client, au total TTC et au statut). */}
      <td data-label="Créé le" className="text-muted-foreground">
        {afficherHegirien
          ? (formatWithHijri(d.date_creation) || new Date(d.date_creation).toLocaleDateString('fr-FR'))
          : new Date(d.date_creation).toLocaleDateString('fr-FR')}
      </td>
      <td className="m-hide text-muted-foreground">
        {/* T4-X1-012 — la date que le PDF imprime : `date_expiration` est
            calculée par le serveur avec la fonction du PDF (date saisie, sinon
            création + réglage société) ; jamais recalculée ici. */}
        {d.date_expiration
          ? new Date(d.date_expiration).toLocaleDateString('fr-FR')
          : '—'}
      </td>
      <td className="ta-right tabular-nums" data-label="Total TTC">
        {/* PVAB (fondateur 20/08) — devis à deux options : les DEUX totaux,
            « sans / avec » batterie, jamais un montant qui n'existe dans aucun
            document. Signé : l'option signée seule. Repli : total_affiche, puis total stocké. */}
        {!optionChoisie(d) && d.nb_options === 2
         && d.comparaison_options?.sans?.ttc != null
         && d.comparaison_options?.avec?.ttc != null
          ? (
            // QA-FIGURES — `data-figure` (clés : apps/ventes/quote_engine/
            // figures.py) : parité liste / PDF / page publique / API.
            <>
              <span data-figure="total_ttc" data-figure-option="sans">{formatMAD(d.comparaison_options.sans.ttc)}</span>
              {' / '}
              <span data-figure="total_ttc" data-figure-option="avec">{formatMAD(d.comparaison_options.avec.ttc)}</span>
            </>
          )
          : ((d.total_affiche ?? d.total_ttc) != null
              ? <span data-figure="total_affiche">{formatMAD(d.total_affiche ?? d.total_ttc)}</span>
              : '—')}
        {!optionChoisie(d) && d.nb_options === 2 && (
          <Badge tone="warning" className="ml-1.5"
                 title="Devis à deux options — sans batterie / avec batterie, remise incluse">
            2 options
          </Badge>
        )}
        {d.vente && (
          <button
            type="button"
            className="mt-1 block text-left text-xs text-muted-foreground underline-offset-2 hover:underline"
            aria-expanded={panneauVenteOpenId === d.id}
            aria-label={`Vente de ${d.reference} : reste à payer ${formatMAD(d.vente.reste_a_payer_ttc)}, payé ${formatMAD(d.vente.paye_ttc)}, facturé ${formatMAD(d.vente.emis_ttc)}${Number(d.vente.brouillons_ttc) > 0 ? `, prévu (brouillon) ${formatMAD(d.vente.brouillons_ttc)}` : ''}`}
            onClick={() => setPanneauVenteOpenId?.(panneauVenteOpenId === d.id ? null : d.id)}
          >
            {/* ACAL1241 (D-ADEV-7) — en principal le RESTE À PAYER servi (prix − payé, `reste_a_payer_ttc`, le même que la fiche) ;
                T4-V1-007 — la facture en BROUILLON (non émise) n'est ni « facturée » ni payée : « prévu » à part. */}
            <span className="font-medium text-foreground">Reste à payer {formatMAD(d.vente.reste_a_payer_ttc)}</span> · Payé {formatMAD(d.vente.paye_ttc)} · Facturé {formatMAD(d.vente.emis_ttc)}{Number(d.vente.brouillons_ttc) > 0 && <> · Prévu (brouillon) {formatMAD(d.vente.brouillons_ttc)}</>}
          </button>
        )}
      </td>
      {/* APX17 — la cellule Statut empilait jusqu'à SIX blocs (pastille,
          piste, option acceptée, proposition signée, état du BC, incohérence
          BC, boucle « pris en charge ») : la hauteur de ligne variait du
          simple au triple. Comme la liste tourne sur le moteur `ui/datatable`,
          qui ESTIME une hauteur constante au-delà de ~100 lignes, cette
          variabilité décalait aussi le scroll. La cellule est désormais
          PLAFONNÉE à StatusPill + piste documentaire ; tout le reste vit dans
          un Popover « Détails » — aucun CSS `<td>` artisanal, le contenu est
          simplement borné. */}
      <td data-label="Statut">
        <StatusPill status={effStatut} label={STATUT_DISPLAY[effStatut] ?? STATUT_DISPLAY.brouillon} />
        {/* VX141 — le StatusPill est un fait isolé ; la piste ci-dessous
            visualise la CHAÎNE complète (un devis accepté sans BC actif est
            maintenant signalé visuellement, pas seulement en texte L563+). */}
        <DocumentStageTrack
          className="mt-1"
          stages={DOC_STATUT_TRACK}
          current={docTrackCurrent}
          blocked={docTrackBlocked}
        />
        {statutDetails.length > 0 && (
          <Popover>
            <PopoverTrigger
              className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
              aria-label={`Détails du statut — ${statutDetails.length} information(s)`}
            >
              Détails ({statutDetails.length})
              {/* L'anomalie ne se cache JAMAIS : elle reste signalée sur la
                  ligne, même repliée. */}
              {d.bon_commande_etat?.mismatch && (
                <AlertTriangle className="size-3 text-warning" aria-hidden="true" />
              )}
            </PopoverTrigger>
            <PopoverContent className="max-w-xs space-y-1.5 text-xs">
              {statutDetails.map((node, i) => <div key={i}>{node}</div>)}
            </PopoverContent>
          </Popover>
        )}
      </td>
    </>
  )
}
