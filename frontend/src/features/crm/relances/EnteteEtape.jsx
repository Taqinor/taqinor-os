// L'en-tête d'une ligne de relance (nom du lead, badges, infos de visite) :
// AFFICHAGE seul, sans état. La ligne elle-même est `RelanceEtapeRow.jsx`.
import { Badge } from '../../../ui'
import ScoreBadge from '../ScoreBadge'
import LienFiche from './LienFiche'
import { PRIORITE_LABELS } from '../stages'
import { formatDate } from '../../../lib/format'
import { CANAL_LABELS, mentionRetard } from './libellesSuivi'
import { heureDue, jourMoisCasablanca } from './brouillonTouche'
import { nomFamille } from './parcours'
import { StatutBadge } from './TexteDeTouche'

// CAD81 — libellés COURTS de la langue du client (valeurs de
// `Lead.langue_preferee`, servies en `lead_langue`).
const LANGUE_LABELS = {
  fr: 'FR',
  darija: 'Darija',
}

// COCKPIT-CONTRÔLE F3 — le badge de tête dit la FAMILLE du type d'étape lue
// dans la table du parcours (`typeEtape(etape).famille` : « Prise de contact »,
// « Visite technique »…), plus la cadence STOCKÉE (« Générique » pour une tâche
// devis posée par le filet). Seule la teinte reste celle de la cadence stockée.
const CADENCE_TONE = {
  contact: 'info',
  apres_devis: 'primary',
  reveil: 'neutral',
  generique: 'outline',
}

export default function EnteteEtape({ etape, type, estTacheLibre, compact, dansLigne, showStatut, navigate }) {
  const estToucheVisite = type.famille === 'Visite technique'
  const whatsappSeulement = etape.lead_contact_preference === 'whatsapp_only'
  const heure = heureDue(etape)

  return (
    <>
      {/* Sous une ligne de la file : ni nom, ni phrase, ni score une seconde fois ; la fiche reste
          ouvrable, le responsable et le canal adapté restent dits. */}
      {dansLigne && (
        <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
          <LienFiche etape={etape} className="text-sm font-medium text-foreground hover:underline">
            Ouvrir la fiche
          </LienFiche>
          {etape.lead_owner_nom && <span>{etape.lead_owner_nom}</span>}
          {etape.canal_adapte && <span data-testid="canal-adapte">{etape.canal_adapte}</span>}
        </div>
      )}
      {!compact && !dansLigne && (
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            className="flex-1 truncate text-left text-sm font-medium hover:underline"
            onClick={() => navigate(`/crm/leads?lead=${etape.lead}`)}
          >
            {etape.lead_nom || 'Lead'}
            <span className="block text-xs font-normal text-muted-foreground">
              {etape.libelle}
              {etape.lead_owner_nom ? ` · ${etape.lead_owner_nom}` : ''}
            </span>
            {/* CIQ507 — pourquoi le canal n'est pas celui du libellé (« numéro
                fixe : touche envoyée par e-mail… »), servi par le serveur
                (`canal_adapte`, CIQ505) — jamais un comportement caché. */}
            {etape.canal_adapte && (
              <span className="block text-xs font-normal text-muted-foreground" data-testid="canal-adapte">
                {etape.canal_adapte}
              </span>
            )}
          </button>
          <ScoreBadge lead={{ score: etape.lead_score }} />
        </div>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <Badge tone={CADENCE_TONE[etape.cadence] ?? 'neutral'} data-testid="badge-famille">
          {nomFamille(type)}
        </Badge>
        {etape.exemple && <Badge tone="outline" className="border-dashed">Exemple</Badge>}
        {/* COCKPIT-CONTRÔLE F3 — une TÂCHE (préparer le devis, décider la suite,
            planifier la visite…) se dit : elle se traite dès maintenant, quelle
            que soit sa date, et ne se saute jamais. `estTache(type)` lit la table. */}
        {estTacheLibre && (
          <Badge
            tone="primary" data-testid="badge-tache"
            title="Tâche : à traiter dès maintenant, jamais sautée"
          >
            Tâche
          </Badge>
        )}
        {/* COCKPIT-CONTRÔLE F3 — un report ne fait plus disparaître un retard en
            silence : `nb_reports` et l'échéance d'ORIGINE viennent du serveur. */}
        {etape.nb_reports >= 1 && (
          <Badge
            tone="warning" data-testid="badge-reportee"
            title={jourMoisCasablanca(etape.due_initial_at)
              ? `Prévue à l'origine le ${jourMoisCasablanca(etape.due_initial_at)}` : undefined}
          >
            {`Reportée ${etape.nb_reports}×`}
          </Badge>
        )}
        {/* L5S-228 — UNE seule mention du retard : avec `showStatut`, c'est le
            badge de statut (plus bas) qui la porte. Elle dit depuis combien de
            jours ouvrés quand le serveur le sert (`jours_ouvres_retard`). */}
        {etape.overdue ? (
          !showStatut && <Badge tone="danger">{mentionRetard(etape)}</Badge>
        ) : (
          <Badge tone="neutral">{heure ?? '—'}</Badge>
        )}
        <Badge tone="outline">{CANAL_LABELS[etape.canal] ?? etape.canal}</Badge>
        {!compact && etape.lead_priorite && etape.lead_priorite !== 'normale' && (
          <Badge tone={etape.lead_priorite === 'haute' ? 'warning' : 'neutral'}>
            {PRIORITE_LABELS[etape.lead_priorite] ?? etape.lead_priorite}
          </Badge>
        )}
        {/* CAD81 — la langue du client AVANT de décrocher : sur une touche
            d'appel aucune modale ne s'ouvre, et le script affiché (CAD78) ne
            dit pas dans quelle langue attaquer. `lead_langue` vient du
            serveur (contrat `relance_etape_v2`), rendu sur toutes les lignes
            (cockpit comme frise). */}
        {etape.lead_langue && (
          <Badge
            tone={etape.lead_langue === 'fr' ? 'outline' : 'info'}
            title={`Langue du client : ${LANGUE_LABELS[etape.lead_langue] ?? etape.lead_langue}`}
            data-testid="badge-langue"
          >
            {LANGUE_LABELS[etape.lead_langue] ?? etape.lead_langue}
          </Badge>
        )}
        {showStatut && <StatutBadge etape={etape} />}
        {/* CAD11 — `lead_est_junk` (contrat `relance_etape_v2`) : le lead
            est perdu avec un motif junk — visible SUR la touche, pour que la
            qualité des numéros venus des publicités se lise dans la file. */}
        {etape.lead_est_junk && (
          <Badge tone="danger" title="Lead perdu — motif junk (pas un vrai prospect)">
            Junk
          </Badge>
        )}
      </div>
      {/* PARAM-CADENCE (E7, décision fondateur 25/09/2026) — sous le
          libellé, la date de la visite technique du lead (`visite_prevue_le`,
          contrat `relance_etape_v2`, servie sur TOUTE touche du lead — pas
          seulement les quatre gestes de visite) et, quand le retour terrain
          est saisi, un lien direct dessus (`visite_id`). Même chemin que
          `CadenceFrise.jsx` (ancre + `navigate`, jamais `<Link>` : plusieurs
          tests existants de cette ligne la rendent SANS Router — même repli
          que le bouton « Créer le devis » ci-dessus). */}
      {estToucheVisite && (etape.visite_prevue_le || (etape.visite_retour_disponible && etape.visite_id)) && (
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
           data-testid="visite-infos">
          {etape.visite_prevue_le && (
            <span>Visite prévue le {formatDate(etape.visite_prevue_le)}</span>
          )}
          {etape.visite_retour_disponible && etape.visite_id && (
            <a
              href={`/visites/${etape.visite_id}`}
              className="font-medium text-primary-text underline"
              onClick={(e) => {
                if (!navigate) return
                e.preventDefault()
                navigate(`/visites/${etape.visite_id}`)
              }}
            >
              Ouvrir le retour
            </a>
          )}
        </p>
      )}
      {/* R2 — sous une ligne de la file, la note est déjà dite par son détail (`LigneDepliee`). */}
      {showStatut && !dansLigne && etape.note && (
        <p className="mt-1 text-xs text-muted-foreground">{etape.note}</p>
      )}
      {/* CAD82 — la PRÉFÉRENCE du client atteint la ligne : Appeler et
          WhatsApp ne sont plus proposés à égalité sans dire qu'il a demandé
          à n'être joint que par écrit (`lead_contact_preference`). */}
      {whatsappSeulement && (
        <p className="mt-1 text-xs font-medium text-warning-text" data-testid="preference-contact">
          Le client a demandé à être joint par écrit uniquement (WhatsApp) — évitez d’appeler.
        </p>
      )}
    </>
  )
}
