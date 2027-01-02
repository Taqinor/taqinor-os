import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import api from '../../api/axios'
import identityApi from '../../api/identityApi'
import { jourEtHeure } from '../../features/auth/quandEnMots'
import { de } from '../../features/onboarding/priseEnMain/outils'
import { useConfirmDialog } from '../../ui/confirm'
import { frenchError } from '../../lib/frenchError'
import { nomDuRole } from '../../lib/nomDuRole'
import {
  Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, FormField, Input,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Spinner, toast,
} from '../../ui'
import { ErreurChargementReessayer } from '../../ui/ChargementPage'
import { fetchAllPages } from '../../utils/fetchAllPages'
import { isPortalUser } from '../../features/portail/portalScope'
import { peutSeConnecter } from './etatCompte'
import { nomDe } from './roleReserveDirecteur'

const DUREES = [['30', '30 minutes'], ['60', '1 heure'], ['240', '4 heures'], ['1440', '24 heures']]

function Octrois({ octrois, nom, onArreter }) {
  if (octrois.length === 0) return <EmptyState title="Aucun accès d'urgence donné" className="py-4" />
  return (
    <ul className="flex flex-col gap-2">
      {octrois.map((o) => (
        <li key={o.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
          <span className="font-medium">{nom(o.user)}</span>
          <span className="text-muted-foreground">{o.motif}</span>
          <span className="basis-full text-[13px] text-muted-foreground sm:order-last">
            {o.actif ? "Jusqu'au" : 'Terminé le'} {jourEtHeure(o.revoque_le ?? o.active_jusqu_a)}
            {o.accorde_par ? `, donné par ${nom(o.accorde_par)}` : ''}
          </span>
          <Badge tone={o.actif ? 'warning' : 'neutral'} className="ml-auto">{o.actif ? 'En cours' : 'Terminé'}</Badge>
          {o.actif && (
            <Button size="sm" variant="outline" aria-label={`Mettre fin maintenant à l'accès ${de(nom(o.user))}`} onClick={() => onArreter(o)}>
              Mettre fin maintenant
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

/** TR-75 — l'accès d'urgence se donne à une personne choisie par son nom. */
export default function AccesUrgence() {
  const monId = useSelector((s) => s.auth?.user?.id)
  const [lecture, setLecture] = useState({ etat: 'lecture' })
  const [cible, setCible] = useState('')
  const [motif, setMotif] = useState('')
  const [duree, setDuree] = useState('60')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const { confirm } = useConfirmDialog()

  const lire = useCallback(() => Promise.all([
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      identityApi.breakGlass.list({ page, page_size: pageSize }).then((r) => r.data)),
    fetchAllPages((page, o) => api.get('/users/', { params: { page, ...o } }).then((r) => r.data)),
  ]).then(([octrois, comptes]) => setLecture({ etat: 'lu', octrois, comptes }))
    .catch(() => setLecture({ etat: 'echec' })), [])
  useEffect(() => { lire() }, [lire])

  if (lecture.etat === 'lecture') return <Spinner />
  if (lecture.etat === 'echec') {
    return <ErreurChargementReessayer error="Les accès d'urgence n'ont pas pu être lus." onRetry={() => { setLecture({ etat: 'lecture' }); lire() }} />
  }
  const { octrois, comptes } = lecture
  const nom = (id) => { const c = comptes.find((x) => x.id === id); return c ? nomDe(c) : 'Compte supprimé' }
  // D-CHL5-73 — jamais à soi-même. Règle serveur : `apps/identity/breakglass.py` (403 `acces_urgence_soi_meme`).
  const choix = comptes.filter((c) => peutSeConnecter(c) && !isPortalUser(c) && String(c.id) !== String(monId))

  const donner = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur(null)
    try {
      await identityApi.breakGlass.grant({ user_id: Number(cible), motif: motif.trim(), duree_minutes: Number(duree) })
      toast.success(`Accès d'urgence donné à ${nom(Number(cible))}.`)
      setCible(''); setMotif('')
      await lire()
    } catch (err) {
      setErreur(frenchError(err, 'L\'accès n\'a pas été donné.'))
    } finally { setEnvoi(false) }
  }

  const arreter = async (octroi) => {
    const qui = nom(octroi.user)
    const ok = await confirm({
      title: `Mettre fin à l'accès d'urgence ${de(qui)} ?`,
      description: 'La personne retrouve tout de suite son rôle d\'avant. Votre nom est noté dans l\'historique.',
      confirmLabel: 'Mettre fin maintenant',
      cancelLabel: 'Laisser l\'accès',
      destructive: true,
    })
    if (!ok) return
    setErreur(null)
    try {
      await identityApi.breakGlass.arreter(octroi.id)
      toast.success(`L'accès d'urgence ${de(qui)} est terminé.`)
    } catch (err) {
      setErreur(frenchError(err, 'L\'accès n\'a pas été arrêté.'))
    }
    await lire()
  }

  return (
    <Card>
      <CardHeader><CardTitle>Accès d&apos;urgence</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Tous les droits, pour un moment : quand la personne qui peut agir est injoignable. Votre double vérification
          doit être activée, et chaque accès est noté. Personne ne se le donne à soi-même.
        </p>
        <form onSubmit={donner} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_10rem_auto]">
          <FormField label="Personne" htmlFor="urgence-personne">
            <Select value={cible} onValueChange={setCible}>
              <SelectTrigger id="urgence-personne"><SelectValue placeholder="Choisir un nom" /></SelectTrigger>
              <SelectContent>
                {choix.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{nomDe(c)}{c.role_nom && ` (${nomDuRole(c.role_nom)})`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Motif" htmlFor="urgence-motif">
            <Input id="urgence-motif" value={motif} onChange={(e) => setMotif(e.target.value)} />
          </FormField>
          <FormField label="Durée" htmlFor="urgence-duree">
            <Select value={duree} onValueChange={setDuree}>
              <SelectTrigger id="urgence-duree"><SelectValue /></SelectTrigger>
              <SelectContent>{DUREES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <Button type="submit" loading={envoi} disabled={envoi || !cible || !motif.trim()}>Donner l&apos;accès</Button>
        </form>
        {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
        <Octrois octrois={octrois} nom={nom} onArreter={arreter} />
      </CardContent>
    </Card>
  )
}
