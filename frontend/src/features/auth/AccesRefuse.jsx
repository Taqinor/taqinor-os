import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../../api/axios'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { nomDuDroit } from '../../pages/admin/droitsParDomaine'
import { Button, Card } from '../../ui'
import AppIcon from '../../ui/AppIcon'
import useInstalledApps from '../../lib/apps/useInstalledApps'
import { nomDeLApp } from '../../lib/apps/nomDeLApp'
import { nomDuRole } from '../../lib/nomDuRole'

const MONTREES = 8

/** Les applications que le rôle ouvre : un refus ne laisse pas la personne sans suite. */
function CeQuiSouvre() {
  const apps = useInstalledApps()
  if (apps.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-base font-semibold">Ce que vous pouvez ouvrir</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {apps.slice(0, MONTREES).map((app) => (
          <li key={app.key}>
            <Link to={app.to} className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card p-3 text-sm font-medium text-foreground focus-ring">
              <AppIcon icon={app.icon} accent={app.accent} appKey={app.key} size="sm" className="shrink-0" />
              {nomDeLApp(app)}
            </Link>
          </li>
        ))}
      </ul>
      {apps.length > MONTREES && <p className="text-sm text-muted-foreground">Le reste est à l&apos;accueil.</p>}
    </section>
  )
}

/** TR-60 — prévenir les administrateurs, en un appui. Aucun droit n'est donné ici. */
function DemanderAcces({ page, droit }) {
  const [etat, setEtat] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [envoyee, setEnvoyee] = useState(false)
  const demander = async () => {
    setOccupe(true)
    try {
      const { data } = await api.post('/auth/demander-acces/', { page, droit: droit || '' }, { suppressErrorToast: true })
      setEnvoyee(true)
      setEtat(data.detail)
    } catch (e) {
      setEtat(e?.response?.data?.detail || "La demande n'est pas partie. Réessayez.")
    } finally {
      setOccupe(false)
    }
  }
  return (
    <>
      {!envoyee && <Button type="button" className="min-h-11" onClick={demander} disabled={occupe}>Demander l&apos;accès</Button>}
      <p role="status" className={etat ? 'w-full text-sm font-medium text-foreground' : 'sr-only'}>{etat}</p>
    </>
  )
}

/** TR-59 — la page d'un refus : le droit qui manque, qui peut l'ouvrir, et un retour.
 *  `?droit=<code>` vient de la garde de la route ; sans lui, la page tient au niveau du
 *  compte, et `?niveau=admin` dit que les responsables n'y entrent pas non plus. */
export default function AccesRefuse() {
  useDocumentTitle('Page non ouverte')
  const [params] = useSearchParams()
  const role = useSelector((s) => s.auth?.role_nom)
  const [personnes, setPersonnes] = useState([])
  const droit = nomDuDroit(params.get('droit'))
  const page = params.get('page')
  const reserveeAdmin = params.get('niveau') === 'admin'

  useEffect(() => {
    let vivant = true
    api.get('/auth/qui-ouvre/', { suppressErrorToast: true })
      .then((r) => { if (vivant && Array.isArray(r.data)) setPersonnes(r.data) })
      .catch((e) => console.warn('Liste des administrateurs indisponible', e))
    return () => { vivant = false }
  }, [])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 sm:py-10">
      <Card className="grid gap-6 p-5 sm:p-8 md:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-4">
          <span className="flex size-12 items-center justify-center rounded-xl bg-muted">
            <Lock className="size-6 text-foreground" aria-hidden="true" />
          </span>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Cette page n&apos;est pas ouverte à votre rôle</h1>
          <div className="flex flex-col gap-2 text-sm text-foreground">
            {role && <p>Votre rôle est <strong>{nomDuRole(role)}</strong>.</p>}
            <p>
              {droit ? <>Il vous manque le droit <strong>{droit}</strong>.</> : (reserveeAdmin
                ? 'Cette page est réservée au Directeur et aux administrateurs.'
                : 'Cette page est réservée aux responsables et aux administrateurs.')}
            </p>
            <p className="text-muted-foreground">Rien n&apos;est cassé, et vous n&apos;avez pas fait d&apos;erreur.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {page && personnes.length > 0 && <DemanderAcces page={page} droit={params.get('droit')} />}
            <Button asChild variant={page && personnes.length > 0 ? 'outline' : undefined} className="min-h-11"><Link to="/">Retour à l&apos;accueil</Link></Button>
            <Button asChild variant="outline" className="min-h-11"><Link to="/mes-droits">Ce que je peux faire</Link></Button>
          </div>
        </div>
        {personnes.length > 0 && (
          <section className="self-start rounded-xl bg-muted/50 p-4">
            <h2 className="mb-3 text-sm font-semibold">Qui peut vous l&apos;ouvrir</h2>
            <ul className="flex flex-col gap-3 text-sm">
              {personnes.map((p) => (
                <li key={`${p.nom}-${p.role}`} className="flex items-center gap-3">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card font-semibold">
                    {p.nom.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">{p.nom}</span>
                    <span className="block text-muted-foreground">{nomDuRole(p.role)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Card>
      <CeQuiSouvre />
    </div>
  )
}
