import { useEffect, useState } from 'react'
import { Checkbox, Label } from '../../../ui'
import notificationsApi from '../../../api/notificationsApi'

const LISTES = { role: 'roles', personnes: 'personnes' }

/* NT-53 — à qui va l'annonce : tout le monde, des rôles ou des personnes. Le
   serveur ne propose que des cibles qui ont des destinataires. */
export default function CiblesAnnonce({ valeur, onChange }) {
  const [choix, setChoix] = useState(null)
  const [echec, setEchec] = useState(false)
  useEffect(() => {
    notificationsApi.ciblesAnnonce()
      .then((r) => setChoix(r.data))
      .catch((err) => {
        console.warn('CiblesAnnonce : échec', err)
        setEchec(true)
      })
  }, [])

  const lignes = choix?.[LISTES[valeur.type]] ?? []
  const basculer = (id, coche) => onChange({
    ...valeur, ids: coche ? [...valeur.ids, id] : valeur.ids.filter((i) => i !== id),
  })
  return (
    <div className="w-full">
      <Label htmlFor="annonce-cible">Destinataires</Label>
      <select id="annonce-cible" value={valeur.type}
              onChange={(e) => onChange({ type: e.target.value, ids: [] })}
              className="focus-ring mt-1 block min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:w-72 sm:text-sm">
        <option value="tous">Toute la société</option>
        <option value="role" disabled={!choix?.roles?.length}>Un ou plusieurs rôles</option>
        <option value="personnes" disabled={!choix?.personnes?.length}>Une ou plusieurs personnes</option>
      </select>
      {echec && (
        <p role="alert" className="mt-1 text-sm text-muted-foreground">
          Les rôles et les personnes n’ont pas pu être chargés.
        </p>
      )}
      {valeur.type !== 'tous' && (
        <fieldset className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-border px-3">
          <legend className="sr-only">Choisir les destinataires</legend>
          {lignes.map((l) => (
            <label key={l.id} className="flex min-h-11 items-center gap-3 text-sm">
              <Checkbox checked={valeur.ids.includes(l.id)}
                        onCheckedChange={(v) => basculer(l.id, v === true)} />
              {l.nom}
              {l.nombre > 0 && (
                <span className="text-muted-foreground">
                  {l.nombre} {l.nombre > 1 ? 'personnes' : 'personne'}
                </span>
              )}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  )
}
