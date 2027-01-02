import { useCallback, useEffect, useState } from 'react'
import { Check, ChevronRight, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import accessReviewApi from '../../api/accessReviewApi'
import { formatDate, formatDateTime } from '../../lib/format'
import { frenchError } from '../../lib/frenchError'
import { nomDuRole } from '../../lib/nomDuRole'
import { Button, Card, Spinner, toast } from '../../ui'
import { ErreurChargementReessayer } from '../../ui/ChargementPage'

/** TR-74 — ce qui mérite un regard. Un compte désactivé ne présente plus de risque : il n'y figure pas. */
const CONSTATS = [
  ['Jamais venus', 'Le compte est ouvert et personne ne s\'en sert.', (c) => !c.last_login],
  ['Absents depuis longtemps', 'Partis, peut-être : leur compte reste ouvert.', (c) => c.dormant && c.last_login],
  ['Administrateurs', 'Ils peuvent tout changer. Moins ils sont, mieux c\'est.', (c) => c.permissions.includes('roles_gerer')],
  ['Sans double vérification', 'Un mot de passe volé suffit pour entrer. Chacun l\'active dans « Mon compte », s\'il le veut.', (c) => !c.deux_fa],
]

const venue = (c) => (c.last_login ? `vu le ${formatDate(c.last_login)}` : 'jamais venu')

function Groupe({ titre, aide, comptes }) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-base font-semibold">{titre} : {comptes.length}</h3>
        <p className="text-sm text-muted-foreground">{aide}</p>
      </div>
      {comptes.length === 0 ? (
        <p className="flex items-center gap-2 text-sm"><Check className="size-4 text-success" aria-hidden="true" /> Rien à signaler.</p>
      ) : (
        <ul className="divide-y divide-border">
          {comptes.map((c) => (
            <li key={c.id}>
              <Link to={`/admin/users?compte=${c.id}`} className="focus-ring flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="block font-medium">{c.nom_complet || c.username}</span>
                  <span className="block text-muted-foreground">{nomDuRole(c.role) ?? 'Sans rôle'}, {venue(c)}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

async function telecharger() {
  try {
    const res = await accessReviewApi.revueAccesCsv()
    const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }))
    const lien = document.createElement('a')
    lien.href = url; lien.download = 'revue-acces.csv'; lien.click()
    URL.revokeObjectURL(url)
  } catch (err) { toast.error(frenchError(err, 'Le fichier n\'a pas pu être téléchargé.')) }
}

export default function Constats() {
  const [lecture, setLecture] = useState({ etat: 'lecture' })
  const [envoi, setEnvoi] = useState(false)
  const lire = useCallback(() => Promise.all([accessReviewApi.revueAcces(), accessReviewApi.constats.lire()])
    .then(([comptes, revue]) => setLecture({
      etat: 'lu', comptes: comptes.data.utilisateurs.filter((c) => c.is_active), revue: revue.data,
    }))
    .catch(() => setLecture({ etat: 'echec' })), [])
  useEffect(() => { lire() }, [lire])

  const marquer = async () => {
    setEnvoi(true)
    try {
      const { data } = await accessReviewApi.constats.marquerRevus()
      setLecture((l) => ({ ...l, revue: data }))
      toast.success('C\'est noté.')
    } catch (err) {
      toast.error(frenchError(err, 'La revue n\'a pas été notée. Réessayez.'))
    } finally { setEnvoi(false) }
  }

  if (lecture.etat === 'lecture') return <Spinner />
  if (lecture.etat === 'echec') {
    return <ErreurChargementReessayer error="Les constats n'ont pas pu être lus." onRetry={() => { setLecture({ etat: 'lecture' }); lire() }} />
  }
  const { comptes, revue } = lecture
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {revue.revu_le ? `Revu le ${formatDateTime(revue.revu_le)}${revue.revu_par ? `, par ${revue.revu_par}` : ''}.` : 'Jamais revu.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={telecharger}><Download className="size-4" aria-hidden="true" /> Télécharger la liste</Button>
          <Button loading={envoi} disabled={envoi} onClick={marquer}>J&apos;ai tout revu</Button>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {CONSTATS.map(([titre, aide, retenir]) => (
          <Groupe key={titre} titre={titre} aide={aide} comptes={comptes.filter(retenir)} />
        ))}
      </div>
    </div>
  )
}
