import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import {
  Badge, Button, Card, EmptyState, Input, Spinner,
} from '../../../ui'
import EchecChargement from './EchecChargement'
import { RetourGeste } from './SuiteDuGeste'
import { useConfirmDialog } from '../../../ui/confirm'
import { formatDate } from '../../../lib/format'

/* ============================================================================
   ADOC138 (D-ADOC-1) — « Mon équipe » du portail client.
   ----------------------------------------------------------------------------
   Contrat `mon_equipe.json` : `{results, peut_gerer}`. Les boutons « Inviter »
   et « Révoquer » n'apparaissent que si `peut_gerer` est vrai (le serveur reste
   l'autorité : 403 sinon, message affiché tel quel). Le jeton d'invitation
   n'est jamais servi.
   ========================================================================== */

const TON_STATUT = {
  en_attente: 'neutral',
  acceptee: 'success',
  revoquee: 'neutral',
}

const NON_PARTI = "Invitation enregistrée, mais l'e-mail n'est pas parti : votre collègue ne l'a pas reçue."
// Une phrase par choix : ce que le serveur permet réellement à ce rôle.
const DROITS = {
  lecture: 'Votre collègue pourra tout consulter, montants compris, sans rien accepter, payer, demander ni envoyer.',
  ecriture: 'Votre collègue pourra aussi accepter un devis, annoncer un paiement, demander un dépannage '
    + 'et envoyer des documents. Il ne pourra pas inviter d’autres personnes.',
}

function messageErreur(err) {
  const d = err?.response?.data
  return d?.detail
    || (d && typeof d === 'object' && Object.values(d).flat().join(' '))
    || "L'opération n'a pas abouti."
}

export default function PortailClientEquipe() {
  const { confirm } = useConfirmDialog()
  const [rows, setRows] = useState([])
  const [peutGerer, setPeutGerer] = useState(false)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('lecture')
  const [envoi, setEnvoi] = useState(false)
  const [messageErr, setMessageErr] = useState(null)
  const [messageOk, setMessageOk] = useState(null)

  const charger = () => {
    portailApi.equipe.liste()
      .then((r) => {
        setRows(r.data?.results ?? [])
        setPeutGerer(r.data?.peut_gerer === true)
        setErreur(false)
      })
      .catch(() => setErreur(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    Promise.resolve().then(charger)
  }, [])

  const inviter = async (e) => {
    e.preventDefault()
    if (!email.trim()) return
    setMessageErr(null)
    setMessageOk(null)
    setEnvoi(true)
    try {
      const r = await portailApi.equipe.inviter({ email: email.trim(), role })
      if (r?.data?.email_envoye === false) setMessageErr(NON_PARTI)
      else setMessageOk('Invitation envoyée.')
      setEmail('')
      charger()
    } catch (err) {
      setMessageErr(messageErreur(err))
    } finally {
      setEnvoi(false)
    }
  }

  const renvoyer = async (membre) => {
    setMessageErr(null)
    setMessageOk(null)
    try {
      const r = await portailApi.equipe.renvoyer(membre.id)
      if (r?.data?.email_envoye === false) setMessageErr(NON_PARTI)
      else setMessageOk(`Invitation renvoyée à ${membre.email}.`)
      charger()
    } catch (err) {
      setMessageErr(messageErreur(err))
    }
  }

  // PT-20 — un premier appui ne change rien : la question nomme la personne.
  const revoquer = async (membre) => {
    const ok = await confirm({
      title: `Révoquer l’accès de ${membre.email} ?`,
      description: 'Cette personne ne pourra plus ouvrir votre espace. Si elle est '
        + 'connectée, sa session se ferme.',
      confirmLabel: 'Révoquer l’accès',
      cancelLabel: 'Annuler',
      destructive: true,
    })
    if (!ok) return
    setMessageErr(null)
    setMessageOk(null)
    try {
      await portailApi.equipe.revoquer(membre.id)
      setMessageOk('Accès révoqué.')
      charger()
    } catch (err) {
      setMessageErr(messageErreur(err))
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Chargement de votre équipe…
      </div>
    )
  }

  if (erreur) {
    return (
      <EchecChargement title="Équipe indisponible" quoi="Votre équipe n’a pas pu être chargée." />
    )
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <Users className="size-5 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-display text-xl font-semibold tracking-tight">
          Mon équipe
        </h1>
      </div>

      {peutGerer && (
        <Card className="p-4">
          <form noValidate onSubmit={inviter} className="flex flex-col gap-3">
            <h2 className="font-medium">Inviter un collègue</h2>
            <p className="text-xs text-muted-foreground"><span aria-hidden="true" className="text-destructive">*</span> obligatoire : l’invitation part à cette adresse.</p>
            <label className="flex flex-col gap-1.5 text-sm">
              <span>E-mail <span aria-hidden="true" className="text-destructive">*</span></span>
              <Input type="email" value={email} required autoComplete="off"
                     onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              Rôle
              <select value={role} onChange={(e) => setRole(e.target.value)} aria-describedby="droits-du-role"
                      className="h-9 rounded-md border border-border bg-background px-2">
                <option value="lecture">Lecture seule</option>
                <option value="ecriture">Lecture et écriture</option>
              </select>
            </label>
            <p id="droits-du-role" className="text-xs text-muted-foreground">{DROITS[role]}</p>
            <Button type="submit" disabled={envoi || !email.trim()}>
              {envoi ? 'Envoi…' : 'Inviter'}
            </Button>
          </form>
        </Card>
      )}

      <RetourGeste ok={messageOk} erreur={messageErr} />

      {rows.length === 0 ? (
        <EmptyState
          title="Aucun membre"
          description="Aucun collègue n’a encore été invité."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((m) => (
            <Card as="li" key={m.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p id={`membre-${m.id}`} className="break-words font-medium">{m.email}</p>
                <p className="text-xs text-muted-foreground">
                  {m.role_display} — invité le {formatDate(m.date_creation)}
                  {m.date_acceptation
                    ? ` — accepté le ${formatDate(m.date_acceptation)}`
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={TON_STATUT[m.statut] || 'neutral'}>
                  {m.statut_display}
                </Badge>
                {peutGerer && m.statut === 'en_attente' && (
                  <Button variant="outline" size="sm" className="min-h-11 sm:min-h-0"
                          aria-describedby={`membre-${m.id}`} onClick={() => renvoyer(m)}>
                    Renvoyer l’invitation
                  </Button>
                )}
                {peutGerer && m.statut !== 'revoquee' && (
                  <Button variant="outline" size="sm" aria-describedby={`membre-${m.id}`}
                          onClick={() => revoquer(m)}>
                    Révoquer
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </ul>
      )}
    </>
  )
}
