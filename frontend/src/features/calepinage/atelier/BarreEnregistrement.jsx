import { formaterHeureBrouillon } from './contexteAtelier'
import { fuseauMaroc, todayLocalIso } from '../../../lib/dateLocale'
import { Icone } from './coque/primitives'
import { LIBELLE_ENREGISTREMENT_EN_COURS } from '../BoutonDevis'

/* ACAL399 — l'enregistrement du calepinage et l'état de la scène (« Modifications non
   enregistrées » / « Enregistré à HH:MM »). État d'écran seulement : l'heure vient de la réponse
   2xx, rien n'est stocké, aucun enregistrement automatique n'est inventé.
   Coque (maquettes 22/11) — FORME BARRE DU HAUT : à droite du bandeau du projet.
   - Scène PROPRE et état connu (« Enregistré à HH:MM », ou « Simulation à jour · HH:MM » que la
     coque lit sur le serveur) : l'état se lit seul, « ✓ Enregistré à 14:32 » en vert, SANS aucun
     bouton (décision du fondateur 05/12/2026 : « masque le bouton Enregistrer tant que rien n'a
     changé »). Il revient au premier vrai changement, et disparaît après un enregistrement réussi.
   - Scène MODIFIÉE, jamais enregistrée (état inconnu), enregistrement en cours, refusé ou en échec :
     le bouton « Enregistrer le calepinage » plein, avec « Modifications non enregistrées » s'il y a lieu.
   Les messages (statut, erreur) s'affichent sous la barre. Le bouton de l'étape suivante n'est
   PLUS ici : il est au pied du panneau d'étape (un seul bouton « suivant » par étape). */
/** « Enregistré à HH:MM » (aujourd'hui) ou « Enregistré le JJ/MM à HH:MM » ; rien si l'horodatage est illisible. */
function texteEnregistre(iso) {
  const heure = iso ? formaterHeureBrouillon(iso) : ''
  if (!heure) return null
  const jourMaroc = (instant) => todayLocalIso(instant, fuseauMaroc(instant)) // P94-08
  const jour = jourMaroc(new Date(Date.parse(iso)))
  if (jour === jourMaroc(new Date())) return `Enregistré à ${heure}`
  return `Enregistré le ${jour.slice(8)}/${jour.slice(5, 7)} à ${heure}`
}

export default function BarreEnregistrement({
  libelle, enCours, desactive, onEnregistrer, modifiee, enregistreLe, statut, erreur,
  actionErreur = null, // T4-B4-002 — `{libelle, onClick}` : le geste qui lève l'erreur (jamais un message mort)
  etatPropre = null,
  derniereVersionLe = null, // l'heure de la DERNIÈRE VERSION servie (`versions.derniere_le`), tant que la session n'a rien écrit
  hydratee = true, // faux tant que la scène n'est pas lue ou quand le chargement a raté : le bouton (désactivé) reste, jamais « ✓ Enregistré »
  refus = null, // T4-U4-027 — l'enregistrement REFUSÉ (409 modifié ailleurs) : la barre le dit, jamais « ✓ Enregistré »
}) {
  // T4-U4-015 — UNE source : l'heure SERVEUR de la dernière version enregistrée (relue après chaque enregistrement) ;
  // l'heure de la réponse ne sert que le temps de cette relecture. Un renvoi à l'identique (« Aucun changement »)
  // n'enregistre rien : l'heure reste celle de la version — la même qu'à la réouverture.
  const heure = derniereVersionLe || enregistreLe
  const propre = !modifiee && !enCours && !refus
  const textePropre = etatPropre || texteEnregistre(heure)
  // Scène propre, état connu et aucune erreur : l'état seul, sans bouton (rien à enregistrer).
  const etatSeul = propre && hydratee && !!textePropre && !erreur
  return (
    <div className="cal-barre-enregistrement" data-testid="cal-enregistrer-calepinage">
      {/* Lot 56 — pendant l'enregistrement (et son rejeu), l'en-tête le dit jusqu'à la fin RÉELLE de la dernière écriture. */}
      {(enCours || modifiee || refus) && (
        <p className="cal-etat-modifie" role="status" data-testid="cal-etat-enregistrement">
          {enCours ? LIBELLE_ENREGISTREMENT_EN_COURS : (refus || 'Modifications non enregistrées')}
        </p>
      )}
      {etatSeul ? (
        <div className="cal-bouton-enregistrer cal-bouton-enregistrer-etat">
          <span className="cal-etat-ok" role="status" data-testid="cal-etat-enregistrement">
            <Icone nom="coche" taille={16} epaisseur={2.2} />
            {textePropre}
          </span>
        </div>
      ) : (
        <button type="button" onClick={onEnregistrer} disabled={desactive} className="cal-bouton-enregistrer">
          {enCours && (
            <span aria-hidden="true"
              className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
          )}
          <span>{enCours ? 'Enregistrement en cours…' : libelle}</span>
        </button>
      )}
      {(statut || erreur) && (
        <div className="cal-barre-messages">
          {statut && <p className="text-sm text-muted-foreground" aria-live="polite">{statut}</p>}
          {erreur && (
            <p className="text-sm text-destructive" role="alert" data-testid="cal-erreur-enregistrement">
              {erreur}
              {actionErreur && (
                <button type="button" className="ml-2 inline-flex min-h-11 items-center font-semibold underline" onClick={actionErreur.onClick}>
                  {actionErreur.libelle}
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
