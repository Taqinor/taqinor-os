// VT7 — Panneau client+devis de l'écran visite. Lecture seule, RIEN d'autre
// que les champs `client_panel`/`devis` de l'agrégat (contrat PACT10) :
// identité/téléphone/WhatsApp/adresse/GPS + devis (numéro/statut/total TTC/
// lignes) SANS `prix_achat` — le serveur ne l'expose déjà pas ici, ce panneau
// n'en ajoute jamais un.
import { MapPin } from 'lucide-react'
import { Card, Badge } from '../../ui'
import { formatMAD } from '../../lib/format'
import { mapsUrl } from './visiteHelpers'
import { STATUT_DEVIS_LABELS } from '../../features/ventes/devisStatuts'

// QJR654 — la table unique (devisStatuts.js).
const STATUT_DEVIS_LABEL = STATUT_DEVIS_LABELS

// AVIS56 — `onWhatsapp` ouvre les messages rédigés (dialogue) : plus de wa.me nu.
// AVIS57 — liens de contact ≥ 48 px de haut.
// AVIS324 — `sansContact` : l'en-tête de la visite porte déjà le nom et l'UNIQUE
// jeu Appeler / Itinéraire / WhatsApp ; le panneau n'en garde que l'adresse.
export default function VisiteClientDevisPanel({ clientPanel, devis, onWhatsapp, sansContact = false }) {
  if (!clientPanel) return null
  const joignable = !!(clientPanel.whatsapp || clientPanel.telephone)
  const lien = 'inline-flex min-h-12 items-center font-medium text-foreground underline'
  const maps = mapsUrl(clientPanel.gps_lat, clientPanel.gps_lng)

  return (
    <Card
      className={sansContact ? 'mb-3 border-0 bg-transparent p-0 text-sm shadow-none' : 'mb-3 p-3 text-sm'}
      data-testid="visite-client-devis-panel"
    >
      {!sansContact && <p className="font-medium">{clientPanel.lead_nom}</p>}
      <p className={sansContact ? 'flex items-center gap-2 text-foreground' : 'text-muted-foreground'}>
        {sansContact && <MapPin className="size-4 shrink-0" aria-hidden="true" />}
        {[clientPanel.adresse, clientPanel.ville].filter(Boolean).join(', ')}
      </p>
      {!sansContact && (
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {clientPanel.telephone && (
          <a href={`tel:${clientPanel.telephone}`} className={lien}>
            {clientPanel.telephone}
          </a>
        )}
        {joignable && onWhatsapp && (
          <button type="button" className={lien} onClick={onWhatsapp}>
            WhatsApp
          </button>
        )}
        {maps && (
          <a href={maps} target="_blank" rel="noreferrer" className={lien}>
            Itinéraire
          </a>
        )}
      </div>
      )}

      {Array.isArray(devis) && devis.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-border pt-2">
          {devis.map((d) => (
            <div key={d.id}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{d.numero}</span>
                <Badge tone="neutral">{STATUT_DEVIS_LABEL[d.statut] ?? d.statut}</Badge>
                <span className="ml-auto tabular-nums">{formatMAD(d.total_ttc)}</span>
              </div>
              {Array.isArray(d.lignes) && d.lignes.length > 0 && (
                <ul className="mt-1 space-y-0.5 pl-3 text-xs text-muted-foreground">
                  {d.lignes.map((l, i) => (
                    <li key={`${d.id}-${i}`}>
                      {l.quantite} × {l.designation} — {formatMAD(l.prix_unitaire_ttc)} ({formatMAD(l.total_ttc)})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
