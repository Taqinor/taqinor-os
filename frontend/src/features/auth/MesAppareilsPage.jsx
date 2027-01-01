import { useCallback, useEffect, useState } from 'react'
import { LogOut, MonitorSmartphone } from 'lucide-react'
import { Badge, Button, Card, CardContent, EmptyState, toast } from '../../ui'
import { ChargementPage, ErreurChargementReessayer } from '../../ui/ChargementPage'
import { PageHeader } from '../../ui/PageHeader'
import { useConfirmDialog } from '../../ui/confirm'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../lib/format'
import api from '../../api/axios'

/* Une ligne par endroit : les connexions répétées du même appareil à la même
   adresse n'en font qu'une, datée de la dernière. L'appareil courant d'abord. */
function parEndroit(seances) {
  const endroits = new Map()
  const recentes = [...seances].sort((a, b) => (b.is_current - a.is_current)
    || b.created_at.localeCompare(a.created_at))
  for (const s of recentes) {
    const cle = s.is_current ? 'ici' : `${s.appareil}|${s.ip_address || ''}`
    if (endroits.has(cle)) endroits.get(cle).ids.push(s.id)
    else endroits.set(cle, { ...s, cle, ids: [s.id] })
  }
  return [...endroits.values()]
}

/* D-PP-18 — « Mes appareils » : où mon compte est encore ouvert, et le moyen
   de le fermer. Ouverte à tous les comptes ; l'alerte « nouvel appareil » y
   mène. */
export default function MesAppareilsPage() {
  useDocumentTitle('Mes appareils')
  const [appareils, setAppareils] = useState(null)
  const [erreur, setErreur] = useState(false)
  const [enCours, setEnCours] = useState(null)
  const { confirm } = useConfirmDialog()

  const charger = useCallback(() => api.get('/auth/mes-appareils/')
    .then((r) => { setAppareils(r.data); setErreur(false) })
    .catch(() => setErreur(true)), [])
  useEffect(() => { charger() }, [charger])

  const fermer = async (cle, requete, reussi) => {
    setEnCours(cle)
    try {
      await requete()
      await reussi()
    } catch (err) {
      console.warn('MesAppareils : déconnexion refusée', err)
      toast.error('La déconnexion n’a pas pu se faire. Réessayez.')
    } finally { setEnCours(null) }
  }

  const deconnecter = async (a) => {
    if (!a.is_current) {
      await fermer(a.cle, () => api.post('/auth/mes-appareils/deconnecter/', { ids: a.ids }),
        () => { toast.success(`${a.appareil} est déconnecté.`); return charger() })
      return
    }
    if (!await confirm({
      title: 'Vous déconnecter ici\u00a0?',
      description: 'C’est l’appareil que vous utilisez. Vous reviendrez à l’écran de connexion.',
      confirmLabel: 'Me déconnecter',
    })) return
    await fermer(a.cle, () => api.post(`/auth/sessions/${a.id}/revoke/`),
      () => window.location.assign('/login'))
  }

  const deconnecterLesAutres = async () => {
    if (!await confirm({
      title: 'Déconnecter les autres appareils\u00a0?',
      description: 'Il faudra s’y reconnecter avec votre mot de passe. Celui-ci reste connecté.',
      confirmLabel: 'Tout déconnecter',
    })) return
    await fermer('autres', () => api.post('/auth/mes-appareils/deconnecter/', {}),
      () => { toast.success('Seul cet appareil reste connecté.'); return charger() })
  }

  const endroits = appareils && parEndroit(appareils)
  const autres = endroits?.[0]?.is_current && endroits.length > 1

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <PageHeader title="Mes appareils"
        subtitle="Les endroits où votre compte est ouvert. Déconnectez celui que vous ne reconnaissez pas, puis prévenez votre Directeur." />
      {autres && !erreur && (
        <Button variant="outline" className="min-h-11 self-start" disabled={enCours !== null}
          loading={enCours === 'autres'} onClick={deconnecterLesAutres}>
          Tout déconnecter sauf cet appareil
        </Button>
      )}
      {erreur ? (
        <ErreurChargementReessayer error="La liste de vos appareils n’a pas pu être chargée." onRetry={charger} />
      ) : !endroits ? <ChargementPage /> : endroits.length === 0 ? (
        <EmptyState icon={MonitorSmartphone} title="Aucun appareil à montrer"
          description="Les prochaines connexions apparaîtront ici." />
      ) : (
        <ul className="flex flex-col gap-3">
          {endroits.map((a) => (
            <li key={a.cle}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {a.appareil}
                      {a.is_current && <Badge tone="success">Cet appareil</Badge>}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {a.ids.length > 1
                        ? `${a.ids.length} connexions, la dernière le ` : 'Connecté le '}
                      {formatDateTime(a.created_at)}
                      {a.ip_address ? ` · adresse ${a.ip_address}` : ''}
                    </p>
                  </div>
                  <Button variant="outline" className="min-h-11" loading={enCours === a.cle}
                    disabled={enCours !== null} onClick={() => deconnecter(a)}
                    aria-label={`Déconnecter ${a.appareil}`}>
                    <LogOut className="size-4" aria-hidden="true" /> Déconnecter
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
