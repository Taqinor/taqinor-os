import { Button } from '../../../ui'

/* R105-7 — ce que l'écran des saisies électriques dit d'une écriture : faite, sans objet, ou en attente d'un choix parce
   que les mêmes réglages ont changé ailleurs. */

const lisible = (valeur) => (String(valeur ?? '').trim() === '' ? 'vide' : String(valeur).replace('.', ','))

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
