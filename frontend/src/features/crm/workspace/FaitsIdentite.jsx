import { useMemo } from 'react'
import { StatusPill } from '../../../ui'
import { formatDate } from '../../../lib/format'
// QJR654 — libellés de statut devis : la table unique de devisStatuts.js.
import { STATUT_DEVIS_LABELS as STATUT_DEVIS } from '../../ventes/devisStatuts'
import { CANAL_LABELS, latestDevisTotal, montantsDevis, devisRetenu, formatMAD } from '../stages'
import { plusRecentContact } from '../contactReel'
import { getField } from './draftCore'

// LWC2 — « Dernier échange » : les seules touches HUMAINES du chatter (une
// modification de champ ou une création automatique n'est pas un échange).
// Vocabulaire de `kind` identique à `TimelineTab.matchesTimelineFilter`.
const ECHANGE_KINDS = new Set(['note', 'appel', 'whatsapp', 'email'])

// L5F-202 — les faits clés du rail : montant du devis, calepinage, canal,
// dernier échange. Tout vient du lead déjà chargé.
export default function FaitsIdentite({ state, conceptionCalepinage }) {
  const server = state.server || {}

  // ── Faits clés (LWC2) — bande d'INFO qui remplace 4 des 6 boutons ──────────
  // ZÉRO nouvel appel réseau : tout sort du payload lead DÉJÀ chargé
  // (`devis[]` et `chatter_recent` sont embarqués par le GET détail, LW30).
  // Jamais `prix_achat` ni marge : le total TTC client, rien d'autre (règle #4).
  // Statut et référence viennent du MÊME devis que le montant.
  const dernierDevis = devisRetenu(server)
  const montantEstime = latestDevisTotal(server)
  const montants = montantsDevis(server)
  const canal = getField(state, 'canal')
  const canalLabel = canal ? (CANAL_LABELS[canal] ?? canal) : null
  // `chatter_recent` est trié ÉPINGLÉS D'ABORD (backend LW28) : `[0]` n'est donc
  // pas la plus récente — on prend le max de `created_at`. Aucun fetch : si le
  // payload ne porte pas le chatter, la ligne disparaît, point (les points de
  // contact de l'onglet Historique, eux, coûtent une requête — hors sujet ici).
  const dernierEchange = useMemo(() => {
    const rows = Array.isArray(server.chatter_recent) ? server.chatter_recent : []
    let best = null
    for (const a of rows) {
      if (!a || !ECHANGE_KINDS.has(a.kind)) continue
      const t = Date.parse(a.created_at)
      if (Number.isNaN(t)) continue
      if (best == null || t > best) best = t
    }
    return best
  }, [server.chatter_recent])
  // Le mot « échange » exige un contact réel ce jour-là (règle du score, L5F-300).
  const contactLe = plusRecentContact(server.chatter_recent)
  const motEchange = contactLe && formatDate(contactLe) === formatDate(dernierEchange) ? 'Dernier échange' : 'Dernière activité'
  const hasFacts = !!(dernierDevis || conceptionCalepinage || canalLabel || dernierEchange != null)

  // LWC2 — Faits clés : la pile de 6 boutons (260-300 px) rendait de la
  // PLACE sans information ; ces 2-3 lignes rendent l'information qu'on
  // cherchait en ouvrant la fiche. Aucune donnée nouvelle n'est chargée.
  if (!hasFacts) return null
  return (
    <dl className="lw-facts">
      {dernierDevis && (
        <div className="lw-facts-line">
          {/* L5F-229 — « Montant estimé (MAD) » est le champ saisi du pipeline ; ici, le devis. */}
          <dt className="lw-facts-label">Montant du devis</dt>
          <dd className="lw-facts-value">
            {/* L5F-115 — deux options : les deux totaux, jamais un seul des deux. */}
            <span className="lw-facts-amount num" title={montants.length === 2 ? 'Sans batterie / avec batterie' : undefined}>
              {montants.length === 2
                ? `${formatMAD(montants[0])} / ${formatMAD(montants[1])}`
                : formatMAD(montantEstime)}
            </span>
            <StatusPill
              status={dernierDevis.statut}
              label={STATUT_DEVIS[dernierDevis.statut] ?? dernierDevis.statut}
              dot={false}
            />
            {dernierDevis.reference && (
              <a
                className="lw-facts-ref"
                href={`/ventes/devis?devis=${dernierDevis.id}`}
                title={`Ouvrir le devis ${dernierDevis.reference}`}
                data-testid="lw-lien-devis"
              >
                {dernierDevis.reference}
              </a>
            )}
          </dd>
        </div>
      )}
      {/* R2-10 — le calepinage du lead, avec ou sans devis : référence
          + un clic pour l'ouvrir (le statut est celui du calepinage). */}
      {conceptionCalepinage && (
        <div className="lw-facts-line">
          <dt className="lw-facts-label">Calepinage</dt>
          <dd className="lw-facts-value">
            <a
              className="lw-facts-ref"
              href={`/calepinage/${conceptionCalepinage.id}`}
              title="Ouvrir le calepinage de ce lead"
              data-testid="lw-lien-calepinage"
            >
              {conceptionCalepinage.reference || `CAL-${conceptionCalepinage.id}`}
            </a>
            {conceptionCalepinage.statut && (
              <span className="lw-facts-ref">{conceptionCalepinage.statut}</span>
            )}
          </dd>
        </div>
      )}
      {canalLabel && (
        <div className="lw-facts-line">
          <dt className="lw-facts-label">Canal</dt>
          <dd className="lw-facts-value">{canalLabel}</dd>
        </div>
      )}
      {dernierEchange != null && (
        <div className="lw-facts-line">
          <dt className="lw-facts-label">{motEchange}</dt>
          <dd className="lw-facts-value num">{formatDate(dernierEchange)}</dd>
        </div>
      )}
    </dl>
  )
}
