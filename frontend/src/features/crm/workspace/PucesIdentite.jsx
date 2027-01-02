import { Badge, badgeVariants } from '../../../ui'
import { useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import { useConceptionEnRecalcul } from './useConceptionLead'

// L5F-202 — les puces de préparation du rail (toit, énergie, devis, conception,
// annonce d'origine). `lecture` vient de `lireConception`.
export default function PucesIdentite({
  server, pompage, lecture, devisReady, devisNotReadyMsg,
}) {
  const {
    conceptionImage, showConception, conceptionLibelle, besoinEstime, kwcTexte,
  } = lecture
  // L5F-229 — le chiffre de la fiche date d'avant le recalcul en cours : la pastille le dit (même lecture partagée).
  const enCalcul = useConceptionEnRecalcul(showConception ? server.id : null)

  // L-TRACE (fondateur 25/08 : « when client draws his roof i still only
  // receive position ») — la donnée arrivait depuis toujours (webhook →
  // Lead.roof_outline → hydratation 3D), mais le badge écrasait « contour
  // tracé » et « simple point » sous le même libellé : le commercial ne
  // savait jamais qu'un tracé complet l'attendait dans l'écran 3D.
  const roofOutlineReady = Array.isArray(server.roof_outline)
    && server.roof_outline.length >= 3
  const roofReady = roofOutlineReady || !!server.roof_point
  const factureReady = server.facture_hiver != null && server.facture_hiver !== ''
  // T4-U1-022 — une consommation déclarée en kWh (sans facture) est une donnée d'énergie saisie : la puce ne dit
  // plus « Facture manquante » à côté du « Prêt à deviser » servi. La préparation, elle, reste celle du serveur.
  const consoKwhSaisie = !factureReady && server.conso_mensuelle_kwh != null && server.conso_mensuelle_kwh !== ''

  // ── PUB53 — lien retour vers l'annonce Meta d'origine (pur frontend : le
  // serializer crm expose déjà `meta_ad_id` en '__all__', aucun sélecteur
  // adsengine n'est nécessaire côté lecture). Gaté aux rôles qui voient
  // /publicite (responsable/admin — même liste que module.config.jsx).
  const metaAdId = server.meta_ad_id || null
  const canSeePublicite = useIsAdminOrResponsable()
  const showAdBadge = !!metaAdId && canSeePublicite

  // Chips de préparation QX28 (ui/Badge — tokens uniquement, dark-safe).
  // LW45 — état « manquant » discret RÉTABLI : l'ancien en-tête (avant
  // le shell LW10) stylait aussi ces chips en négatif quand la donnée
  // manquait ; le refactor les avait réduits à une simple absence — plus
  // aucun signal hors-survol du CTA « Devis automatique ». Toujours
  // rendus désormais (tone="neutral", même famille discrète que les
  // Badge neutres ailleurs dans l'app), jamais un doublon visuel du
  // patron kanban `LeadCard.jsx` (QX28 y est volontairement l'INVERSE —
  // micro-icônes denses, jamais de chip « manquant » — un choix
  // délibéré pour cette carte-là, pas une régression à répliquer ici).
  return (
    <div className="lw-rail-chips">
      {!pompage && (<>
      <Badge
        tone={roofReady ? 'success' : 'neutral'}
        title={roofOutlineReady
          ? 'Le client a tracé le contour de son toit'
          : roofReady
            ? 'Un repère GPS de toiture a été capturé (site ou 3D)'
            : 'Aucun repère GPS de toiture pour le moment'}
      >
        {roofOutlineReady ? '⬠ Contour tracé' : `📍 ${roofReady ? 'Toit épinglé' : 'Toit non épinglé'}`}
      </Badge>
      <Badge
        tone={factureReady || consoKwhSaisie ? 'info' : 'neutral'}
        title={factureReady ? "Une facture d'électricité a été saisie"
          : consoKwhSaisie ? 'Une consommation mensuelle (kWh) a été déclarée' : "Aucune facture d'électricité saisie"}
      >
        🧾 {factureReady ? 'Facture saisie' : consoKwhSaisie ? 'Consommation saisie (kWh)' : 'Facture manquante'}
      </Badge>
      </>)}
      <Badge
        tone={devisReady ? 'success' : 'neutral'}
        title={devisReady ? 'Toutes les données nécessaires sont réunies pour générer un devis' : devisNotReadyMsg}
      >
        ⚡ {devisReady ? 'Prêt à deviser' : 'Devis non prêt'}
      </Badge>
      {/* PV22 — la toiture de ce lead a DÉJÀ été calepinée en 3D : puissance
          conçue + vignette du toit. Absent tant qu'aucune conception
          n'existe (jamais un chip « 0 kWc »). */}
      {showConception && (
        <Badge
          tone="success"
          title={besoinEstime
            ? 'Puissance estimée pour ce lead : aucun panneau n’est encore posé sur un toit'
            : (conceptionLibelle.startsWith('conçus')
              ? 'Puissance conçue sur le calepinage ouvert de ce lead'
              : (conceptionLibelle === 'vendus'
                ? 'Puissance vendue : celle des lignes du devis accepté'
                : 'Puissance devisée : celle des lignes du devis (pas encore accepté)'))}
          style={besoinEstime || enCalcul ? { whiteSpace: 'normal' } : undefined}
          data-testid="lw-chip-conception"
        >
          {conceptionImage && (
            <img
              src={conceptionImage}
              alt=""
              aria-hidden="true"
              style={{
                width: 16, height: 16, objectFit: 'cover',
                marginRight: 4, borderRadius: 2, display: 'inline-block',
                verticalAlign: 'middle',
              }}
            />
          )}
          🛰️ {besoinEstime
            ? `Besoin estimé${factureReady ? ' d’après la facture' : ''} : ${kwcTexte}${conceptionLibelle.slice('conçus'.length)}`
            : `${kwcTexte} ${conceptionLibelle}`}
          {enCalcul && ' · calcul en cours'}
        </Badge>
      )}
      {/* PUB53 — traçabilité retour : ce lead vient d'une ad Meta →
          lien direct vers sa fiche « histoire complète » (PUB44). */}
      {showAdBadge && (
        <a
          href={`/publicite/ad/${encodeURIComponent(metaAdId)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={badgeVariants({ tone: 'primary' })}
          title="Ouvrir la fiche de l'annonce Meta à l'origine de ce lead"
        >
          📣 Vient de la pub
        </a>
      )}
    </div>
  )
}
