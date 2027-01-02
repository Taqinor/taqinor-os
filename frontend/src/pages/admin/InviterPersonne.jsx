import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import api from '../../api/axios'
import {
  Button, Form, FormActions, FormField, Input,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { toast } from '../../ui/confirm'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import { frenchError } from '../../lib/frenchError'
import { formatDate } from '../../lib/format'
import { phraseDuRole, rolePlusLimite } from './droitsParDomaine'
import { nomDe, roleReserve, SUFFIXE_RESERVE } from './roleReserveDirecteur'
import { nomDuRole } from '../../lib/nomDuRole'

/* TR-26 — boîtes lues à plusieurs : chacun pourrait y prendre le lien. */
const COMMUNES = new Set([
  'accueil', 'admin', 'administration', 'bureau', 'commercial', 'compta', 'comptabilite',
  'contact', 'devis', 'direction', 'facturation', 'hello', 'info', 'infos', 'office', 'rh',
  'sales', 'sav', 'secretariat', 'service', 'support', 'team', 'technique', 'vente', 'ventes',
])
const estAdresseCommune = (adresse) => {
  const [debut, domaine] = adresse.trim().toLowerCase().split('@')
  return !!domaine && COMMUNES.has(debut)
}

/* Le refus se lit dans la fenêtre : pas de second message par-dessus. */
const LOCAL = { suppressErrorToast: true }

/** TR-25 — le lien d'une personne invitée, à envoyer soi-même. */
function LienACopier({ compte }) {
  const [lien, setLien] = useState(null)
  const [refus, setRefus] = useState(null)
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let annule = false
    api.post(`/users/${compte.id}/invitation/lien/`, {}, LOCAL)
      .then(({ data }) => {
        if (annule) return
        setRefus(null)
        // Adresse publique non réglée (poste de travail) : celle de cette page.
        setLien({ ...data, lien: data.lien.startsWith('/') ? window.location.origin + data.lien : data.lien })
      })
      .catch((err) => { if (!annule) setRefus(frenchError(err, 'Le lien ne se lit pas.')) })
    return () => { annule = true }
  }, [compte.id, essai])

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien.lien)
      toast.success('Lien copié.')
    } catch {
      toast.error('La copie est refusée par ce navigateur : sélectionnez le lien et copiez-le.')
    }
  }

  if (refus) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="text-sm text-destructive">{refus}</p>
        <Button size="sm" variant="outline" onClick={() => setEssai((n) => n + 1)}>Réessayer</Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <FormField label="Lien d'invitation" htmlFor="lien-invitation"
        hint={lien ? `Il sert une seule fois, jusqu'au ${formatDate(lien.expire_le, { long: true })}. Envoyez-le à cette personne seulement : il ouvre son compte.` : undefined}>
        <Input id="lien-invitation" readOnly value={lien?.lien ?? ''} placeholder="Lecture du lien…"
          onFocus={(e) => e.target.select()} />
      </FormField>
      <Button type="button" disabled={!lien} onClick={copier}><Copy /> Copier le lien</Button>
    </div>
  )
}

export function FenetreLien({ compte, onFermer }) {
  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFermer() }}
      title={`Inviter ${compte.email || nomDe(compte)}`} className="max-w-lg">
      <LienACopier compte={compte} />
    </ResponsiveDialog>
  )
}

/** TR-23 — une adresse et un rôle ; la personne choisit son mot de passe. */
export default function InviterPersonne({ roles, postes, estDirecteur, onFermer, onInvitee }) {
  const [form, setForm] = useState({ email: '', role: '', fonction: '' })
  const [occupe, setOccupe] = useState(false)
  const [invitee, setInvitee] = useState(null)
  const [montrerLien, setMontrerLien] = useState(false)
  const { errors, setErrors, setFromResponse, clearAll } = useServerFieldErrors()

  const offerts = roles.filter((r) => !roleReserve(r, estDirecteur))
  const role = roles.find((r) => String(r.id) === String(form.role)) ?? rolePlusLimite(offerts)

  const envoyer = async (e) => {
    e.preventDefault()
    clearAll()
    if (!form.email.trim()) {
      setErrors({ email: 'Donnez une adresse e-mail.' })
      return
    }
    setOccupe(true)
    try {
      const { data } = await api.post('/users/inviter/', {
        email: form.email.trim(),
        role: role?.id ?? null,
        ...(form.fonction ? { fonction: Number(form.fonction) } : {}),
      }, LOCAL)
      setInvitee(data)
      onInvitee()
    } catch (err) {
      setFromResponse(err?.response?.data, { fallback: frenchError(err, "L'invitation n'est pas partie.") })
    } finally {
      setOccupe(false)
    }
  }

  if (invitee) {
    const { compte, courriel_parti: parti } = invitee
    return (
      <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFermer() }}
        title={parti ? 'Invitation envoyée' : "Le courriel n'est pas parti"} className="max-w-lg">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-foreground">
            {parti
              ? <>Un lien est parti à <strong>{compte.email}</strong>. Il sert pendant 7 jours.</>
              : <>Le compte de <strong>{compte.email}</strong> est prêt. Envoyez-lui ce lien vous-même, par exemple par WhatsApp.</>}
            {' '}Son identifiant sera <strong>{compte.username}</strong>.
          </p>
          {!parti || montrerLien ? <LienACopier compte={compte} /> : (
            <Button type="button" variant="outline" onClick={() => setMontrerLien(true)}>
              Copier aussi un lien
            </Button>
          )}
          <Button type="button" variant={parti && !montrerLien ? undefined : 'ghost'} onClick={onFermer}>Fermer</Button>
        </div>
      </ResponsiveDialog>
    )
  }

  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFermer() }}
      title="Inviter une personne"
      description="Elle reçoit un lien et choisit elle-même son mot de passe."
      className="max-w-lg">
      <Form onSubmit={envoyer} className="gap-4">
        <FormField label="Adresse e-mail" required htmlFor="inviter-email" error={errors.email}>
          <Input id="inviter-email" type="email" required autoFocus autoComplete="off" value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
        </FormField>
        {estAdresseCommune(form.email) && (
          <p role="status" className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">
            Cette adresse semble lue par plusieurs personnes : chacune pourrait ouvrir ce compte.
            Une adresse personnelle est plus sûre.
          </p>
        )}
        {postes.length > 0 && (
          <FormField label="Fonction" required htmlFor="inviter-fonction" error={errors.fonction}>
            <Select value={form.fonction || undefined}
              onValueChange={(v) => setForm((f) => {
                const propose = postes.find((p) => String(p.id) === v)?.role
                const permis = offerts.some((r) => r.id === propose)
                return { ...f, fonction: v, role: permis ? propose : f.role }
              })}>
              <SelectTrigger id="inviter-fonction"><SelectValue placeholder="Choisir une fonction…" /></SelectTrigger>
              <SelectContent>
                {postes.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.intitule}</SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
        )}
        <FormField label="Rôle" required htmlFor="inviter-role" error={errors.role}
          hint={role ? phraseDuRole(role) : undefined}>
          <Select value={role ? String(role.id) : undefined}
            onValueChange={(v) => setForm((f) => ({ ...f, role: v }))}>
            <SelectTrigger id="inviter-role"><SelectValue placeholder="Choisir un rôle…" /></SelectTrigger>
            <SelectContent>
              {roles.map((r) => (
                <SelectItem key={r.id} value={String(r.id)} disabled={roleReserve(r, estDirecteur)}>
                  {nomDuRole(r.nom)}{roleReserve(r, estDirecteur) && SUFFIXE_RESERVE}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        {errors.submit && <p role="alert" className="text-sm text-destructive">{errors.submit}</p>}
        <FormActions sticky={false}>
          <Button type="button" variant="ghost" onClick={onFermer}>Annuler</Button>
          <Button type="submit" loading={occupe}>Envoyer l'invitation</Button>
        </FormActions>
      </Form>
    </ResponsiveDialog>
  )
}
