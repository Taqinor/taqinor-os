import { useEffect, useState } from 'react'
import { Label } from '../../../ui'
import notificationsApi from '../../../api/notificationsApi'
import { NIVEAUX } from './cibles'

/* Les destinataires d'une règle : un niveau d'accès, un rôle de la société qui
   a des porteurs, ou une personne. */
export default function CibleRegle({ valeur, onChange }) {
  const [choix, setChoix] = useState(null)
  const [echec, setEchec] = useState(false)
  useEffect(() => {
    notificationsApi.ciblesAnnonce()
      .then((r) => setChoix(r.data))
      .catch((err) => {
        console.warn('CibleRegle : échec', err)
        setEchec(true)
      })
  }, [])

  return (
    <>
      <Label htmlFor="regle-cible">Destinataires</Label>
      <select id="regle-cible" aria-label="Destinataires de la règle" value={valeur}
              onChange={(e) => onChange(e.target.value)}
              className="focus-ring block min-h-11 w-64 rounded-lg border border-input bg-card px-3 text-base max-sm:w-full sm:text-sm">
        <optgroup label="Niveaux d’accès">
          {NIVEAUX.map((n) => <option key={n.value} value={`niveau:${n.value}`}>{n.label}</option>)}
        </optgroup>
        {choix?.roles?.length > 0 && (
          <optgroup label="Rôles">
            {choix.roles.map((r) => <option key={r.id} value={`role:${r.id}`}>{r.nom}</option>)}
          </optgroup>
        )}
        {choix?.personnes?.length > 0 && (
          <optgroup label="Personnes">
            {choix.personnes.map((p) => <option key={p.id} value={`personne:${p.id}`}>{p.nom}</option>)}
          </optgroup>
        )}
      </select>
      {echec && (
        <p role="alert" className="mt-1 text-sm text-muted-foreground">
          Les rôles et les personnes n’ont pas pu être chargés.
        </p>
      )}
    </>
  )
}
