import { useEffect, useRef } from 'react'
import { Button } from '../../../ui'
import { amenerDansLaVue } from '../atelier/ouvrirChamp'
import { SORTIES_FERMETURE, fermetureAtelier } from '../conflitEcriture'

/* R105-7 — ce que l'écran des saisies électriques dit d'une écriture : faite, sans objet, ou en attente d'un choix parce
   que les mêmes réglages ont changé ailleurs. */

const lisible = (valeur) => (String(valeur ?? '').trim() === '' ? 'vide' : String(valeur).replace(/^(-?\d+)\.(\d+)$/, '$1,$2'))

/* Pourquoi les réglages ne se modifient pas, et le geste qui rouvre l'écriture. La raison est celle du serveur ; un compte
   sans droit n'a pas « Réviser », il ne lui est donc pas proposé. */
function raisonEtGeste(contexte) {
  const { etat, raison } = fermetureAtelier(contexte)
  if (etat === 'sans_droit') return [raison, 'Demandez la modification à un compte commercial ou direction.']
  if (etat === 'variante') return [raison, 'Ses réglages électriques se modifient depuis le calepinage principal.']
  if (etat === 'revisable') return [raison, 'Pour changer ces réglages, utilisez « Réviser (nouvelle version) » : une nouvelle version du devis rouvre l’écriture.']
  return [raison, SORTIES_FERMETURE[etat] ?? ''] // archivé : « Restaurer le dossier » ; gel sans révision : la raison seule
}

/** Lot 69 — l'étape Électrique en lecture seule : dit une fois, en haut, pourquoi ses champs sont fermés et quoi faire. */
export function AvisLectureSeule({ contexte = null }) {
  const [raison, geste] = raisonEtGeste(contexte)
  return (
    <div role="status" className="flex flex-col gap-1 rounded border border-border p-3 text-sm" data-testid="elec-lecture-seule">
      <p className="font-medium">Réglages électriques en lecture seule</p>
      <p>{raison}</p>
      {/* L'espace garde deux phrases distinctes dans le texte lu et copié (invisible : conteneur flex). */}
      {geste ? ' ' : null}
      {geste ? <p className="text-muted-foreground">{geste}</p> : null}
    </div>
  )
}

/** Les réglages changés des deux côtés, avec les deux gestes ; `conflits` nul : rien à trancher. */
export function AvisConflit({ conflits, onGarder, onRecharger, lectureSeule }) {
  if (!conflits) return null
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded border border-destructive/40 p-3 text-sm"
      data-testid="acal153-conflit"
    >
      <p className="font-medium">
        Ces réglages ont été modifiés ailleurs (autre onglet ou autre personne). Votre saisie n’est pas enregistrée.
      </p>
      {conflits.length
        ? (
          <ul className="list-disc pl-5">
            {conflits.map((c) => (
              <li key={c.chemin}>{`${c.libelle} : ${lisible(c.enregistre)} enregistré, ${lisible(c.saisi)} saisi ici`}</li>
            ))}
          </ul>
        ) : null}
      <p className="text-muted-foreground">
        « Garder ma saisie » remplace la valeur enregistrée. « Recharger » affiche les valeurs enregistrées et abandonne ce
        que vous avez saisi ici sans l’enregistrer.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onRecharger} data-testid="acal153-recharger">
          Recharger
        </Button>
        <Button type="button" size="sm" disabled={lectureSeule} onClick={onGarder} data-testid="acal153-garder">
          Garder ma saisie
        </Button>
      </div>
    </div>
  )
}

/** R105-1 — une saisie faite avant de quitter l'étape, jamais enregistrée, rendue au retour. */
export function AvisRetrouvees({ visibles, onAbandonner }) {
  if (!visibles) return null
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 rounded border border-border p-3 text-sm"
      data-testid="acal153-retrouvees"
    >
      <p>Ce que vous aviez saisi ici n’est pas enregistré. Vérifiez, puis enregistrez.</p>
      {/* Le champ en cours ne perd pas le curseur au clic (Safari ne nomme pas le bouton visé) : sa sortie
          enverrait la saisie qu'on abandonne. */}
      <Button
        type="button" size="sm" variant="outline" data-sans-envoi data-testid="acal153-abandonner"
        onMouseDown={(evenement) => evenement.preventDefault()} onClick={onAbandonner}
      >
        Abandonner ma saisie
      </Button>
    </div>
  )
}

/** R105-8 — l'écriture n'a pas atteint le serveur (ou n'a pas été confirmée) : la saisie est là, un geste la renvoie. */
export function AvisReseau({ texte, enCours, onReessayer }) {
  if (!texte) return null
  return (
    <div
      role="alert"
      className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded border border-destructive/40 bg-background p-3 text-sm"
      data-testid="acal153-reseau"
    >
      <p>{`${texte} Votre saisie reste à l’écran.`}</p>
      <Button type="button" size="sm" disabled={enCours} onClick={onReessayer} data-testid="acal153-reessayer">
        Réessayer
      </Button>
    </div>
  )
}

export const PAS_A_JOUR = 'Pas à jour : la dernière lecture a échoué. Ce qui est affiché date de la lecture précédente.'

/** Une lecture en échec, avec le geste qui la relance : `texte` dit l'échec, ou que le contenu gardé n'est pas à jour. */
export function AvisRelecture({ texte = PAS_A_JOUR, testid, onReessayer }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded border border-destructive/40 p-3 text-sm">
      <p data-testid={testid}>{texte}</p>
      <Button type="button" size="sm" variant="outline" onClick={onReessayer}>Réessayer</Button>
    </div>
  )
}

/** P06-1 — le refus ou la non-confirmation d'une écriture : le bouton cliqué peut être des centaines de pixels plus bas, le
    message est donc amené dans la vue et reçoit le focus. `signal` : ce qui change à chaque nouveau message (`null` : rien). */
export function AlerteEcriture({ as = 'p', signal, children, ...reste }) {
  const boite = useRef(null)
  const cle = signal === undefined ? children : signal
  useEffect(() => {
    if (!cle) return
    amenerDansLaVue(boite.current)
    boite.current?.focus?.({ preventScroll: true })
  }, [cle])
  const Balise = as
  return <Balise ref={boite} tabIndex={-1} role="alert" {...reste}>{children}</Balise>
}
