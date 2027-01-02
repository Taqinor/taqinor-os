// Lot 8 (V-B-03) — ce qui s'ouvre depuis un devis : versions, historique et notes, lecture du client, toiture 3D,
// refus qui nomme un autre devis, paiements, conception électrique, étude. Écrit UNE fois : le panneau latéral l'affiche
// en sections, la fiche d'un devis en lignes dépliées sous la sienne (`enveloppe`).
import { ExternalLink } from 'lucide-react'
import { rafraichirDevis } from '../../../features/ventes/store/ventesSlice.js'
import { Button, Textarea } from '../../../ui/index.js'
import { formatMAD } from '../../../lib/format.js'
import { TableauLignes } from '../../../ui/TableauDefilant'
import RoofViewer from '../RoofViewer'
// ANALYT1 — « Lecture par le client » (visites par section + friction).
import DevisSuiviPartagePanel from '../DevisSuiviPartagePanel'
// PV43 — chaînes, conformité, schéma, surcharges.
import ConceptionElectrique from '../../../features/ventes/ConceptionElectrique'
// PV76 — P50, P90, performance, cascade, retour, valeur, taux.
import EtudeBancable from '../../../features/ventes/EtudeBancable'
// VNT79 — la vente LUE de `d.vente` (VNT68).
import PanneauVente from '../../../features/ventes/vente/PanneauVente'
import HistoriqueActivitesListe from '../HistoriqueActivitesListe'

// WIR225 — la comparaison est servie par le SERVEUR (`getVariantes`) : une chaîne reconstruite ici ignorait les
// variantes absentes de la page.
function Versions({ d, ctx: { variantesEtat } }) {
  return (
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
  )
}

// VX97 — qui, quand, ancien → nouveau ; `prix_achat` n'est jamais rendu (le journal ne le porte pas).
function Historique({ d, ctx: { histoCache, histoLoadingId, peutNoter, noteBrouillon, ecrireNote, publierNote, noteBusyId } }) {
  return (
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
  )
}

function Lecture({ d, ctx: { canSeeLectureClient, lectureClientCache } }) {
  return (
    <div className="px-3 py-2">
      <p className="mb-1 text-xs font-medium text-muted-foreground">
        Lecture par le client — {d.reference}
      </p>
      <DevisSuiviPartagePanel
        lectureClient={canSeeLectureClient ? lectureClientCache[d.id] : undefined}
      />
    </div>
  )
}

// QG11 — rendu en LECTURE SEULE du plan de toiture stocké ; une ligne légère attend sa relecture.
function Toiture({ d, ctx: { navigate } }) {
  return (
    <div className="px-3 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Design 3D de la toiture — {d.reference}
        </p>
        <div className="flex items-center gap-2">
          {/* PV23 — depuis l'aperçu, reprendre le calepinage (devis
              encore ouvert seulement : au-delà, le document est figé). */}
          {!d.is_expired && (d.statut === 'brouillon' || d.statut === 'envoye') && (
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
        {d.detail_partiel === true ? (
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
  )
}

// VNT80 — un refus du serveur qui nomme un autre devis.
function Conflit({ ctx: { conflitLigne, ouvrirDevis } }) {
  return (
    <p className="px-3 py-2 text-sm text-destructive" role="alert">
      {conflitLigne.conflit}{' '}
      <Button size="sm" variant="link" onClick={() => ouvrirDevis(conflitLigne.successeur.id)}>
        Ouvrir {conflitLigne.successeur.reference}
      </Button>
    </p>
  )
}

function Vente({ d, ctx: { dispatch } }) {
  return (
    <div className="px-3 py-3">
      <PanneauVente
        devis={d} avecFacturer={false}
        onRafraichir={() => dispatch(rafraichirDevis(d.id))}
      />
    </div>
  )
}

function Conception({ d }) {
  return (
    <div className="px-3 py-3">
      <p className="mb-2 text-xs font-medium text-muted-foreground">
        Conception électrique — {d.reference}
      </p>
      <ConceptionElectrique devisId={d.id} />
    </div>
  )
}

function Etude({ d, ctx: { dispatch } }) {
  return (
    <div className="px-3 py-3">
      <p className="mb-2 text-xs font-medium text-muted-foreground">
        Étude bancable — {d.reference}
      </p>
      {d.detail_partiel === true ? (
        <p className="text-sm text-muted-foreground" role="status">Chargement de l’étude…</p>
      ) : (
        <EtudeBancable devis={d} onRefresh={() => dispatch(rafraichirDevis(d.id))} />
      )}
    </div>
  )
}

// [composant, est-il ouvert pour ce devis ?, le fermer (sans objet pour un refus)]
const PANNEAUX = [
  ['conflit', Conflit, (d, c) => c.conflitLigne?.devisId === d.id, null],
  ['versions', Versions, (d, c) => c.versionsOpenId === d.id, (d, c) => c.basculerVersions(d.id)],
  ['historique', Historique, (d, c) => c.histoOpenId === d.id, (d, c) => c.toggleHistorique(d.id)],
  ['lecture', Lecture, (d, c) => c.suiviOpenId === d.id, (d, c) => c.toggleSuiviPartage(d.id)],
  ['toiture', Toiture, (d, c) => c.roofOpenId === d.id, (d, c) => c.setRoofOpenId(null)],
  ['vente', Vente, (d, c) => c.panneauVenteOpenId === d.id && !!d.vente, (d, c) => c.setPanneauVenteOpenId(null)],
  ['conception', Conception, (d, c) => c.conceptionOpenId === d.id, (d, c) => c.setConceptionOpenId(null)],
  ['etude', Etude, (d, c) => c.etudeOpenId === d.id, (d, c) => c.setEtudeOpenId(null)],
]

// `refus` : 'seul' (sous la rangée de la liste, en tête du panneau latéral) ou 'sans' (le reste du panneau).
export default function PanneauxDevis({ d, ctx, enveloppe, refus }) {
  const Enveloppe = enveloppe
  const garde = (cle) => !refus || (cle === 'conflit') === (refus === 'seul')
  return PANNEAUX.filter(([cle, , ouvert]) => ouvert(d, ctx) && garde(cle)).map((ligne) => {
    const [cle, , , fermer] = ligne
    const Panneau = ligne[1]
    return (
      <Enveloppe key={cle} cle={cle} fermer={fermer && (() => fermer(d, ctx))}>
        <Panneau d={d} ctx={ctx} />
      </Enveloppe>
    )
  })
}
