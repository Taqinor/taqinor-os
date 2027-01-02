import { useCallback, useEffect, useState } from 'react'
import { LogOut, MonitorSmartphone } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, CardContent, EmptyState, toast } from '../../ui'
import { ChargementPage, ErreurChargementReessayer } from '../../ui/ChargementPage'
import { PageHeader } from '../../ui/PageHeader'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../lib/format'
import { frenchError } from '../../lib/frenchError'
import { useConfirmDialog } from '../../ui/confirm'
import api from '../../api/axios'
import AlerteAppareil from './AlerteAppareil'
import AppareilsRetenus from './AppareilsRetenus'

/* D-PP-18 — « Mes appareils » : où mon compte est encore ouvert, et le moyen
   de le fermer. Ouverte à tous les comptes ; l'alerte « nouvel appareil » y
   mène. */
export default function MesAppareilsPage() {
  useDocumentTitle('Mes appareils')
  const [appareils, setAppareils] = useState(null)
  const [erreur, setErreur] = useState(false)
  const [enCours, setEnCours] = useState(null)
  const [relu, setRelu] = useState(0)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { confirm } = useConfirmDialog()
  const alerte = params.get('alerte')
  const autres = (appareils ?? []).filter((a) => !a.is_current)

  const charger = useCallback(() => api.get('/auth/mes-appareils/')
    .then((r) => { setAppareils(r.data); setErreur(false) })
    .catch(() => setErreur(true)), [])
  useEffect(() => { charger() }, [charger])

  const deconnecter = async (a) => {
    setEnCours(a.id)
    try {
      await api.post(`/auth/sessions/${a.id}/revoke/`)
      if (a.is_current) { window.location.assign('/login'); return }
      toast.success(`${a.appareil} est déconnecté.`)
      await charger()
    } catch {
      toast.error('Cet appareil n’a pas pu être déconnecté. Réessayez.')
    } finally { setEnCours(null) }
  }

  // TR-65 — rend vrai si c'est fait.
  const fermerLesAutres = async () => {
    setEnCours('autres')
    try {
      const { data } = await api.post('/auth/mes-appareils/fermer-les-autres/', {}, { suppressErrorToast: true })
      toast.success(data.fermes > 1 ? `${data.fermes} appareils sont déconnectés. Celui-ci reste ouvert.`
        : 'L\'autre appareil est déconnecté. Celui-ci reste ouvert.')
      await charger()
      setRelu((n) => n + 1)
      return true
    } catch (err) {
      toast.error(frenchError(err, 'Vos autres appareils n\'ont pas été déconnectés. Réessayez.'))
      return false
    } finally { setEnCours(null) }
  }
  const demanderPuisFermer = async () => {
    const ok = await confirm({
      title: 'Déconnecter tous vos autres appareils ?',
      description: 'Vous y retaperez votre mot de passe. Un travail non enregistré y est perdu. Cet appareil-ci reste ouvert.',
      confirmLabel: 'Déconnecter les autres', cancelLabel: 'Annuler', destructive: true,
    })
    if (ok) await fermerLesAutres()
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <PageHeader title="Mes appareils"
        subtitle="Les endroits où votre compte est ouvert. Déconnectez celui que vous ne reconnaissez pas, puis prévenez votre Directeur." />
      {alerte && appareils && (
        <AlerteAppareil appareil={appareils.find((a) => String(a.id) === alerte)} occupe={enCours !== null}
          onMoi={() => setParams({}, { replace: true })}
          onPasMoi={async () => { if (await fermerLesAutres()) navigate('/mon-compte') }} />
      )}
      {erreur ? (
        <ErreurChargementReessayer error="La liste de vos appareils n’a pas pu être chargée." onRetry={charger} />
      ) : !appareils ? <ChargementPage /> : appareils.length === 0 ? (
        <EmptyState icon={MonitorSmartphone} title="Aucun appareil à montrer"
          description="Les prochaines connexions apparaîtront ici." />
      ) : (
        <ul className="flex flex-col gap-3">
          {appareils.map((a) => (
            <li key={a.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {a.appareil}
                      {a.is_current && <Badge tone="success">Cet appareil</Badge>}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Connecté le {formatDateTime(a.created_at)}
                      {a.ip_address ? ` · adresse ${a.ip_address}` : ''}
                    </p>
                  </div>
                  <Button variant="outline" className="min-h-11" loading={enCours === a.id}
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
      {!erreur && autres.length > 0 && (
        <Button variant="outline" className="min-h-11 self-start" loading={enCours === 'autres'} disabled={enCours !== null}
          onClick={demanderPuisFermer}>Déconnecter tous les autres appareils</Button>
      )}
      <AppareilsRetenus relu={relu} />
    </div>
  )
}
