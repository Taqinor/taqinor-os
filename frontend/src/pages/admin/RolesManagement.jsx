import { useCallback, useEffect, useMemo, useState } from 'react'
import { ShieldCheck, ShieldPlus } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import rolesApi from '../../api/rolesApi'
import fetchAllPages from '../../utils/fetchAllPages'
import { Button, Card, EmptyState, Skeleton, Spinner } from '../../ui'
import { cn } from '../../lib/cn'
import { selectModulesDesactives } from '../../router/moduleGating'
import { filtrerCodesAffichables } from '../../features/admin/permissionModules'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import { PERMISSION_GROUPS } from './droitsParDomaine'
import ComparerRoles from './ComparerRoles'
import EditeurRole from './EditeurRole'
import ListeRoles from './ListeRoles'
import PorteursDuRole from './PorteursDuRole'
import RoleEnClair from './RoleEnClair'
import SupprimerRole from './SupprimerRole'

const AUCUN_MODULE = {}

/** Les rôles et, pour l'éditeur, les droits que sert le backend (source de vérité). */
function useRoles() {
  const [etat, setEtat] = useState({ roles: [], codes: [], modules: AUCUN_MODULE, demandes: AUCUN_MODULE, loading: true, error: null })
  const charger = useCallback(async () => {
    setEtat((e) => ({ ...e, error: null }))
    try {
      const [roles, droits] = await Promise.all([
        fetchAllPages((page) => rolesApi.getRoles({ page }).then((r) => r.data), { concurrency: 3 }),
        rolesApi.getPermissionsDisponibles(),
      ])
      setEtat({
        roles: Array.isArray(roles) ? roles : (roles?.results ?? []),
        codes: droits.data.permissions ?? [],
        modules: droits.data.modules ?? AUCUN_MODULE,
        demandes: droits.data.demandes ?? AUCUN_MODULE,
        loading: false,
        error: null,
      })
    } catch {
      setEtat((e) => ({ ...e, loading: false, error: 'Impossible de charger les rôles.' }))
    }
  }, [])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial : setState dans le callback async, jamais synchrone (D-ENF22)
  useEffect(() => { charger() }, [charger])
  return { ...etat, charger }
}

function Attente({ loading }) {
  // VX132 — rien sous 300 ms, puis un indicateur OU un squelette, jamais les deux.
  const { showSpinner, showSkeleton } = useDelayedLoading(loading)
  return (
    <Card className="p-5">
      {showSpinner && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Chargement…</p>}
      {showSkeleton && (
        <div className="space-y-3">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-9 w-full" />)}</div>
      )}
    </Card>
  )
}

export default function RolesManagement() {
  const { roles, codes, modules, demandes, loading, error, charger } = useRoles()
  const [params, setParams] = useSearchParams()
  const [editeur, setEditeur] = useState(null) // { role } | { modele } | {}
  const [porteurs, setPorteurs] = useState(null)
  const [aSupprimer, setASupprimer] = useState(null)
  const modulesDesactives = useSelector(selectModulesDesactives)

  // Le rôle lu est dans l'adresse ; sans choix, le bureau montre le premier, le téléphone la liste.
  const choisi = roles.find((r) => r.id === Number(params.get('role')))
  const montre = choisi ?? roles.find((r) => r.users_count > 0) ?? roles[0]
  const choisir = (id) => setParams(id ? { role: id } : {})
  const comparer = (role, avec = '') => setParams({ role, avec }) // TR-48 : l'adresse se partage

  // SOL12 — les domaines des applications que la société n'a pas ne se montrent que si le rôle les porte.
  const groupes = useMemo(() => {
    const permis = new Set(filtrerCodesAffichables(codes, modules, modulesDesactives, montre?.permissions))
    return PERMISSION_GROUPS.map((g) => ({ ...g, codes: g.codes.filter((c) => permis.has(c.code)) }))
      .filter((g) => g.codes.length > 0)
  }, [codes, modules, modulesDesactives, montre])

  const enregistre = async (id) => {
    await charger()
    setEditeur(null)
    choisir(id)
  }
  const supprime = async () => {
    setASupprimer(null)
    choisir(null)
    await charger()
  }

  if (loading) return <Attente loading={loading} />
  if (error) {
    return (
      <EmptyState icon={ShieldCheck} title="Rôles indisponibles" description={error}
        action={<Button size="sm" variant="outline" onClick={charger}>Réessayer</Button>} />
    )
  }
  if (editeur) {
    return (
      <EditeurRole {...editeur} roles={roles} codesServeur={codes} modulesParCode={modules} demandes={demandes}
        onFermer={() => setEditeur(null)} onEnregistre={enregistre} />
    )
  }
  if (choisi && params.has('avec')) {
    return (
      <ComparerRoles roles={roles} gauche={choisi} onChoisir={comparer} onRetour={() => choisir(choisi.id)}
        onDonne={() => enregistre(Number(params.get('avec')))}
        droite={roles.find((r) => r.id === Number(params.get('avec')) && r.id !== choisi.id)} />
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <div className={cn('flex flex-wrap items-center justify-between gap-3', choisi && 'hidden lg:flex')}>
        <h1 className="font-display text-xl font-semibold tracking-tight">Rôles</h1>
        <Button variant="outline" onClick={() => setEditeur({})}><ShieldPlus /> Nouveau rôle</Button>
      </div>
      {roles.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Aucun rôle défini"
          description="Créez un rôle pour dire ce qu'une personne voit et fait." />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
          <Card className={cn('p-2', choisi && 'hidden lg:block')}>
            <ListeRoles roles={roles} choisi={montre.id} onChoisir={(r) => choisir(r.id)} />
          </Card>
          <Card className={cn('p-4 sm:p-5', !choisi && 'hidden lg:block')}>
            <RoleEnClair role={montre} groupes={groupes} onRetour={() => choisir(null)}
              onPorteurs={() => setPorteurs(montre)} onComparer={() => comparer(montre.id)} onCopier={() => setEditeur({ modele: montre })}
              onModifier={() => setEditeur({ role: montre })} onSupprimer={() => setASupprimer(montre)} />
          </Card>
        </div>
      )}
      {porteurs && <PorteursDuRole role={porteurs} onFermer={() => setPorteurs(null)} />}
      {aSupprimer && (
        <SupprimerRole role={aSupprimer} roles={roles} onFermer={() => setASupprimer(null)} onSupprime={supprime} />
      )}
    </div>
  )
}
