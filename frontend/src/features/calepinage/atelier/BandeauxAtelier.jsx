// Extrait de `pages/ventes/ToitureDesign.jsx` — les bandeaux d'état de l'atelier.
// Rendu seul : aucun état, aucun hook ; l'écran décide et passe les valeurs.
import { Link } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import { RAISON_SANS_DROIT_MODIFIER, SORTIES_FERMETURE, fermetureAtelier } from '../conflitEcriture'
import BandeauBrouillon from './BandeauBrouillon.jsx'
import {
  avertissementsDuContexte, libelleEcartRepere, phraseSiteNonLocalise, phraseToitureLead, repereDuLead,
} from './contexteAtelier.js'

export default function BandeauxAtelier({
  estCalepinage, estLead, status, apercuMessage, brouillonPropose, nomUtilisateurCourant, reprendreBrouillon, ignorerBrouillon,
  lead, contexte, siteLocalise, contourMessage, loadError, toitDansOutil, cibleEstimee, repereErreur, repereEnCours, gesteRepere,
  lectureSeule, lectureSeuleImposee, sansDroitModifier, devisSynchronise, devisId, devisARevise, reviser, sending,
}) {
  // FERMETURE — les mots de l'atelier ; la porte de lecture (`lectureSeuleImposee`) est un compte sans droit.
  const fermeture = fermetureAtelier(lectureSeuleImposee || sansDroitModifier
    ? { ...contexte, permissions: { ...contexte?.permissions, peut_modifier: false } } : contexte)
  const avertissements = avertissementsDuContexte(contexte, { toitDansOutil }) // lot 64 — sans la phrase « aucune géométrie » dès qu'un toit existe
  const toitureLead = estCalepinage ? phraseToitureLead(contexte?.toiture_lead) : null // R2-15 — lecture seule
  const deriveRepere = estCalepinage ? contexte?.geometrie?.derive?.etat ?? null : null
  const ecartRepere = libelleEcartRepere(contexte?.geometrie?.ecart_m)
  // Correction fondateur 24/08 — sans AUCUNE position (ni pin posé, ni GPS de
  // fiche), la carte reste au niveau Maroc : comportement inchangé, mais on le
  // DIT discrètement plutôt que de laisser deviner pourquoi la carte est loin
  // de chez le client. Mode AO non concerné (affaire, pas de repli GPS ici).
  const sansPositionGps = !loadError && (
    (estLead && !!lead && !repereDuLead(lead))
    || (estCalepinage && !!contexte && !contexte?.geometrie?.pin && siteLocalise === undefined)
  )
  // T4-U4-013 — calepinage : l'atelier SAIT que personne n'a localisé le site (tracé à l'échelle
  // du pays, aucune adresse retenue) ; le bandeau le dit avec le geste, et s'efface dès qu'il est fait. Atelier
  // fermé, le geste est impossible : la fermeture a la priorité, la phrase ne sort pas.
  const siteNonLocalise = !loadError && estCalepinage && siteLocalise === null && !lectureSeule

  return (
    <>
    <p className={estCalepinage ? 'sr-only' : 'mt-2 text-sm text-muted-foreground'} aria-live="polite">{status}</p>
    {/* PV20 — LECTURE SEULE : le motif vient du serveur, jamais rédigé ici. */}
    {/* FERMETURE — EN TÊTE de la bande et jamais replié (`cal-alerte-entiere`) : motif et « Réviser » se voient à l'arrivée. */}
    {/* FERMETURE — dossier archivé : `BandeauArchive` (en tête de la coque) le dit et porte « Restaurer » ; ici, les seuls gestes. */}
    {lectureSeule && (contexte?.archive !== true || devisSynchronise) && (
      <div className="cal-alerte-entiere cal-bandeau-fermeture rounded-xl border border-border bg-card mt-6 border-brass-400/40 p-5" data-testid="pv20-lecture-seule" data-alerte-nom="lecture seule">
        {contexte?.archive !== true && (<>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Lecture seule</p>
          <p className="mt-3 text-sm text-foreground" role="status">
            {fermeture.raison}
          </p>
          {/* FERMETURE — sans droit avec un motif servi : ce bandeau, seul à parler, dit qui peut modifier. */}
          {fermeture.etat === 'sans_droit' && fermeture.raison !== RAISON_SANS_DROIT_MODIFIER && (
            <p className="mt-1 text-sm text-muted-foreground">{SORTIES_FERMETURE.sans_droit}</p>
          )}
        </>)}
        {/* La visionneuse 3D plein écran est une route DEVIS
            (`/ventes/devis/:id/3d`) : hors mode devis elle n'existe pas,
            et un lien mort serait pire que pas de lien. */}
        {devisSynchronise && (
          <Link
            to={`/ventes/devis/${devisId}/3d`}
            className="mt-4 inline-flex items-center gap-2 border border-brass-400 px-5 py-3 text-base font-bold text-primary-text"
          >
            Voir en 3D
          </Link>
        )}
        {/* ACAL93 — le serveur dit que la révision est possible : le
            bandeau l'OFFRE (jamais masquée par rôle, jamais refusée). */}
        {contexte?.revision_possible && devisARevise && !sansDroitModifier && (
          <button
            type="button"
            onClick={() => reviser(devisARevise.id, devisARevise.reference)}
            disabled={sending}
            data-testid="acal-reviser-lecture-seule"
            className="mt-4 ml-3 inline-flex items-center gap-2 border border-brass-400 px-5 py-3 text-base font-bold text-primary-text disabled:cursor-not-allowed disabled:opacity-60"
          >
            Réviser (nouvelle version)
          </button>
        )}
      </div>
    )}

    {apercuMessage && (
      <p className="mt-1 text-sm text-primary-text" role="status" data-testid="apercu-3d-avertissement" data-alerte-nom="aperçu 3D">
        {apercuMessage}
      </p>
    )}

    {estCalepinage && <BandeauBrouillon brouillon={brouillonPropose} nom={nomUtilisateurCourant} onReprendre={reprendreBrouillon} onEffacer={ignorerBrouillon} />}

    {/* Correction fondateur 24/08 — discret, jamais bloquant : dit
        pourquoi la carte reste au niveau Maroc quand ni épingle ni GPS
        de fiche n'existent, plutôt que de laisser deviner. */}
    {sansPositionGps && (
      <p className="mt-1 text-xs text-muted-foreground/70" data-testid="pv-sans-gps" data-alerte-nom="pas de position GPS">
        Pas de position GPS sur la fiche — carte au niveau Maroc.
      </p>
    )}
    {siteNonLocalise && (
      <p className="mt-1 text-sm text-foreground" role="status" data-testid="pv-sans-gps"
        data-alerte-nom={contexte?.calepinage?.site_de_repli ? 'position approximative' : 'site non localisé'}>
        {phraseSiteNonLocalise(contexte?.calepinage?.site_de_repli, { avecLead: !!contexte?.calepinage?.lead })}
        {!contexte?.calepinage?.site_de_repli && contexte?.calepinage?.lead && (
          <> <Link className="inline-flex min-h-11 items-center underline" to={`/crm/leads/${contexte.calepinage.lead}`}>Ouvrir la fiche du lead</Link></>
        )}
      </p>
    )}

    {/* WIR227/QJ25 — le contour OSM n'a rien renvoyé pour cette épingle
        (message SERVEUR, jamais rédigé ici) : le tracé manuel reste
        disponible, un bouton relance simplement une nouvelle tentative
        (l'atelier n'a pas d'API pour injecter un contour a posteriori —
        même patron de rechargement que `window.__taqinorRoofBooted`). */}
    {estLead && contourMessage && (
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground/70" data-testid="pv-contour-osm-absent" data-alerte-nom="contour du toit introuvable">
        <p>{contourMessage}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="underline"
        >
          Relancer la détection du contour
        </button>
      </div>
    )}

    {loadError && (
      <p className="mt-3 text-sm text-destructive" role="alert" data-testid="cal-erreur-chargement">{loadError}{estCalepinage && <> Rien n’a été modifié. <button type="button" className="ml-2 font-semibold underline" data-testid="cal-reessayer-chargement" onClick={() => window.location.reload()}>Réessayer</button></>}</p>
    )}

    {/* ACAL192 (D-ACAL-13) — GPS du lead corrigé après le tracé : décider. */}
    {deriveRepere === 'a_decider' && (
      <div className="rounded-xl border border-border bg-card mt-6 border-brass-400/40 p-5" data-testid="acal-derive-repere">
        <p className="text-sm text-primary-text" role="status">
          {`Le GPS du lead a été corrigé${ecartRepere ? ` (${ecartRepere})` : ''}.`}
        </p>
        <p className="mt-1 text-xs text-foreground">
          Recentrer déplace toute la conception sur le nouveau repère (une version est créée) ;
          garder conserve l’emplacement dessiné.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => gesteRepere(calepinageApi.calepinages.recentrerSurLead)}
            disabled={repereEnCours || lectureSeule}
            data-testid="acal-derive-recentrer"
            className="inline-flex items-center border border-brass-400 px-4 py-2 text-sm font-semibold text-primary-text disabled:cursor-not-allowed disabled:opacity-60"
          >
            Recentrer sur le GPS du lead
          </button>
          <button
            type="button"
            onClick={() => gesteRepere(calepinageApi.calepinages.garderRepere)}
            disabled={repereEnCours || lectureSeule}
            data-testid="acal-derive-garder"
            className="inline-flex items-center border border-brass-400/60 px-4 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            Garder ce repère
          </button>
        </div>
      </div>
    )}
    {estCalepinage && repereErreur && (
      <p className="mt-3 text-sm text-destructive" role="alert" data-testid="acal-derive-erreur">
        {repereErreur}
      </p>
    )}

    {cibleEstimee && (
      <p className="mt-3 text-xs text-foreground" role="status" data-testid="acal-cible-estimee" data-alerte-nom="cible estimée">
        {cibleEstimee}
        {/* ACAL965 — le refus n'est dit qu'une fois ; le lien mène à la fiche pour le corriger. */}
        {contexte?.cible?.refus && contexte?.calepinage?.lead != null && (
          <> <Link className="inline-flex min-h-11 items-center underline" to={`/crm/leads/${contexte.calepinage.lead}`}>Ouvrir la fiche du lead</Link></>
        )}
      </p>
    )}

    {/* R2-15 / R2-01 (Q1) — ce que le lead déclare de sa toiture, en lecture : rien n'en est prérempli. */}
    {toitureLead && (
      <p className="mt-3 text-xs text-muted-foreground" data-testid="acal-toiture-lead" data-alerte-nom="toiture déclarée">
        {toitureLead}
        {contexte?.calepinage?.lead != null && (
          <> <Link className="inline-flex min-h-11 items-center underline" to={`/crm/leads/${contexte.calepinage.lead}`}>Voir la fiche du lead</Link></>
        )}
      </p>
    )}

    {/* PV20 — avertissements serveur (multi-villa, aucune ligne panneau…). */}
    {estCalepinage && avertissements.length > 0 && (
      <ul className="mt-4 space-y-1 text-xs text-muted-foreground" data-testid="pv20-avertissements" data-alerte-nom={avertissements.length > 1 ? 'avertissements du dossier' : 'avertissement du dossier'}>
        {avertissements.map((a) => <li key={a}>{a}</li>)}
      </ul>
    )}
    </>
  )
}
