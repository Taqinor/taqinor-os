import { useEffect, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../../api/axios'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { nomDuDroit } from '../../pages/admin/droitsParDomaine'
import { Button, Card } from '../../ui'
import { nomDuRole } from '../../lib/nomDuRole'

/** TR-59 — la page d'un refus : le droit qui manque, qui peut l'ouvrir, et un retour.
 *  `?droit=<code>` vient de la garde de la route ; sans lui, la page tient au niveau du compte. */
export default function AccesRefuse() {
  useDocumentTitle('Page non ouverte')
  const [params] = useSearchParams()
  const role = useSelector((s) => s.auth?.role_nom)
  const [personnes, setPersonnes] = useState([])
  const droit = nomDuDroit(params.get('droit'))

  useEffect(() => {
    let vivant = true
    api.get('/auth/qui-ouvre/', { suppressErrorToast: true })
      .then((r) => { if (vivant && Array.isArray(r.data)) setPersonnes(r.data) })
      .catch((e) => console.warn('Liste des administrateurs indisponible', e))
    return () => { vivant = false }
  }, [])

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-5 p-4 sm:py-10">
      <ShieldAlert className="size-8 text-muted-foreground" aria-hidden="true" />
      <h1 className="font-display text-xl font-semibold tracking-tight">Cette page n&apos;est pas ouverte à votre rôle</h1>
      <div className="flex flex-col gap-2 text-sm text-foreground">
        {role && <p>Votre rôle est <strong>{nomDuRole(role)}</strong>.</p>}
        <p>
          {droit ? <>Il vous manque le droit <strong>{droit}</strong>.</> : 'Cette page est réservée aux responsables et aux administrateurs.'}
        </p>
        <p className="text-muted-foreground">Rien n&apos;est cassé, et vous n&apos;avez pas fait d&apos;erreur.</p>
      </div>
      {personnes.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-semibold">Qui peut vous l&apos;ouvrir</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {personnes.map((p) => (
              <li key={`${p.nom}-${p.role}`}>
                <span className="font-medium">{p.nom}</span> <span className="text-muted-foreground">{p.role}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link to="/">Retour à l&apos;accueil</Link></Button>
        <Button asChild variant="outline"><Link to="/mes-droits">Ce que je peux faire</Link></Button>
      </div>
    </div>
  )
}
