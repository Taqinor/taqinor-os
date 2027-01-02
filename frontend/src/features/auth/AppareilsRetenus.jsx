import { useCallback, useEffect, useState } from 'react'
import identityApi from '../../api/identityApi'
import { frenchError } from '../../lib/frenchError'
import { formatDate } from '../../lib/format'
import { Button, Card, toast } from '../../ui'
import { fetchAllPages } from '../../utils/fetchAllPages'

/** TR-67 — mes appareils qui ne demandent plus le code à 6 chiffres. Rien à l'écran s'il n'y en a pas. */
export default function AppareilsRetenus({ relu }) {
  const [retenus, setRetenus] = useState([])
  const [enCours, setEnCours] = useState(null)
  const [echec, setEchec] = useState(false)
  const charger = useCallback(() => fetchAllPages((page, o) => identityApi.trustedDevices.list({ page, ...o }).then((r) => r.data))
    .then((liste) => { setRetenus(liste.filter((a) => a.is_active)); setEchec(false) })
    .catch(() => setEchec(true)), [])
  useEffect(() => { charger() }, [charger, relu])

  const oublier = async (a) => {
    setEnCours(a.id)
    try {
      await identityApi.trustedDevices.forget(a.id)
      toast.success('Le code sera redemandé sur cet appareil.')
      await charger()
    } catch (err) {
      toast.error(frenchError(err, 'Cet appareil n\'a pas pu être retiré. Réessayez.'))
    } finally { setEnCours(null) }
  }

  if (echec) return <p className="text-sm text-muted-foreground">La liste des appareils sans code n&apos;a pas pu être lue.</p>
  if (retenus.length === 0) return null
  return (
    <section aria-labelledby="sans-code" className="flex flex-col gap-3">
      <div>
        <h2 id="sans-code" className="text-base font-semibold">Ne demandent plus de code</h2>
        <p className="text-sm text-muted-foreground">Votre mot de passe y suffit. Retirez un appareil perdu ou prêté.</p>
      </div>
      {retenus.map((a) => (
        <Card key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold">{a.appareil}</p>
            <p className="text-sm text-muted-foreground">Jusqu&apos;au {formatDate(a.expire_le, { long: true })}</p>
          </div>
          <Button variant="outline" className="min-h-11" loading={enCours === a.id} disabled={enCours !== null}
            onClick={() => oublier(a)} aria-label={`Redemander le code sur ${a.appareil}`}>Redemander le code</Button>
        </Card>
      ))}
    </section>
  )
}
