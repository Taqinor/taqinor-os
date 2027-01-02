import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import api from '../../api/axios'
import Avatar from '../../components/Avatar'
import {
  Button, FileUpload, Form, FormField, FormSection, Input,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { frenchError } from '../../lib/frenchError'
import { useHasPermission } from '../../hooks/useHasPermission'
import CeQuePeutFaire from './CeQuePeutFaire'
import EcartDeDroits from './EcartDeDroits'
import HistoriqueCompte from './HistoriqueCompte'
import { derniereConnexion, heureDuBlocage, peutSeConnecter, sorteExterne } from './etatCompte'
import { de } from '../../features/onboarding/priseEnMain/outils'
import { isPortalUser } from '../../features/portail/portalScope'
import {
  isAdminRole, motDePasseReserve, nomDe, raisonCompteGarde, RAISON_COURRIEL_RESERVE, RAISON_MOT_DE_PASSE_RESERVE,
  RAISON_PROPRE_COMPTE, RAISON_RETRAIT_RESERVE, roleOptionLabel, roleReserve, SUFFIXE_RESERVE,
} from './roleReserveDirecteur'
import { nomDuRole } from '../../lib/nomDuRole'

const AUCUN = '__none__'

/** TR-39 — nom ET adresse changés sur un compte qui a déjà servi : sans doute quelqu'un d'autre. */
const autrePersonne = (compte, form) => !!compte.last_login
  && (form.first_name.trim() !== (compte.first_name || '') || form.last_name.trim() !== (compte.last_name || ''))
  && form.email.trim().toLowerCase() !== (compte.email || '').toLowerCase()

function ChampChoix({ id, label, valeur, choix, onChange, hint, children }) {
  return (
    <FormField label={label} htmlFor={id} hint={hint}>
      <Select value={valeur ? String(valeur) : AUCUN} onValueChange={(v) => onChange(v === AUCUN ? '' : v)}>
        <SelectTrigger id={id}><SelectValue placeholder="—" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={AUCUN}>—</SelectItem>
          {choix.map(([cle, nom]) => <SelectItem key={cle} value={String(cle)}>{nom}</SelectItem>)}
        </SelectContent>
      </Select>
      {children}
    </FormField>
  )
}

/** La fiche d'une personne : le seul endroit où son compte se modifie (TR-29, TR-30, TR-32). */
export default function FichePersonne({
  compte, comptes, roles, postes, soi, estDirecteur, confirmerDesactivation, onEnregistre, gestes, onAvatar, onInviter, onFermer,
}) {
  const [form, setForm] = useState({
    first_name: compte.first_name || '',
    last_name: compte.last_name || '',
    email: compte.email || '',
    phone_number: compte.phone_number || '',
    role: compte.role || '',
    fonction: compte.fonction ? String(compte.fonction) : '',
    poste: compte.poste || '',
    supervisor: compte.supervisor ? String(compte.supervisor) : '',
    is_active: compte.is_active,
    acces_jusquau: compte.acces_jusquau || '',
    motif_role: '',
  })
  const externe = sorteExterne(compte) // client, fournisseur ou partenaire : ni rôle de l'équipe, ni fonction, ni responsable
  const [voirDroits, setVoirDroits] = useState(false)
  const [voirHistorique, setVoirHistorique] = useState(false)
  const litLeJournal = useHasPermission('journal_activite_voir')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [photo, setPhoto] = useState(false)
  const poser = (champs) => setForm((f) => ({ ...f, ...champs }))

  const raisonActif = compte.is_active
    ? (compte.username === soi ? RAISON_PROPRE_COMPTE : raisonCompteGarde(compte, estDirecteur, comptes)) : null // TR-05, D-CHL5-95
  const reserve = compte.username !== soi && motDePasseReserve(compte, estDirecteur) // D-CHL5-73, 89 : lien, adresse et rôle
  // REP-4 — la règle du serveur (`adresse_courriel.py`) dite avant d'enregistrer ; une invitation jamais ouverte n'attend pas.
  const adresseAttendra = !estDirecteur && !compte.invitation && form.email.trim() !== (compte.email || '')

  // TR-49 — un rôle qui change dit ce que la personne gagne et perd, avant d'écrire.
  const roleAvant = roles.find((r) => String(r.id) === String(compte.role || ''))
  const roleApres = roles.find((r) => String(r.id) === String(form.role || ''))
  const roleChange = roleAvant?.id !== roleApres?.id

  const enregistrer = async (e) => {
    e.preventDefault()
    // Garde : le propriétaire protégé doit garder un rôle administrateur.
    if (compte.is_protected && !isAdminRole(roles.find((r) => String(r.id) === String(form.role)))) {
      setErreur('Le propriétaire protégé doit conserver un rôle administrateur.')
      return
    }
    // TR-04 — éteindre « Compte actif », ou passer le dernier jour d'accès à une date passée, coupe l'accès : demandé avant toute écriture.
    const coupe = compte.is_active && !form.is_active
    const finPassee = !coupe && peutSeConnecter(compte) && !peutSeConnecter(form)
    if ((coupe || finPassee) && !await confirmerDesactivation([compte], [], { finPassee })) return
    setEnvoi(true)
    setErreur(null)
    try {
      const champs = { ...form }
      if (postes.length > 0) delete champs.poste // le serveur recopie l'intitulé de la fonction
      const corps = {
        ...champs,
        first_name: champs.first_name.trim(),
        last_name: champs.last_name.trim(),
        role: champs.role || null,
        acces_jusquau: champs.acces_jusquau || null,
        fonction: champs.fonction ? Number(champs.fonction) : null,
        supervisor: champs.supervisor ? Number(champs.supervisor) : null,
      }
      if (externe) for (const champ of ['role', 'motif_role', 'fonction', 'poste', 'supervisor']) delete corps[champ]
      await api.patch(`/users/${compte.id}/`, corps)
      await onEnregistre({ coupe, rouvert: !compte.is_active && form.is_active })
    } catch (err) {
      setErreur(frenchError(err, "Échec de l'enregistrement. Vérifiez les champs."))
    } finally {
      setEnvoi(false)
    }
  }

  const envoyerPhoto = async (file) => {
    if (!file) return
    setPhoto(true)
    setErreur(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const { data } = await api.post(`/users/${compte.id}/avatar/`, fd)
      onAvatar(data)
    } catch (err) {
      setErreur(err.response?.data?.detail ?? "Échec de l'envoi de la photo.")
    } finally {
      setPhoto(false)
    }
  }

  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFermer() }}
      title={`${externe ? `Accès ${externe.toLowerCase()}` : 'Employé'} — ${nomDe(compte)}`} className="max-w-xl">
      <Form onSubmit={enregistrer} className="gap-5">
        <div className="flex items-center gap-4">
          <Avatar name={nomDe(compte)} src={compte.avatar_url} size={64} />
          <div className="flex-1">
            <FileUpload accept="image/png,image/jpeg,image/webp" maxSize={2 * 1024 * 1024} busy={photo}
              aria-label={`Photo ${de(nomDe(compte))}`}
              onFiles={(files) => envoyerPhoto(files[0])} hint="PNG, JPEG ou WebP">
              <p className="text-sm font-medium text-foreground">
                {photo ? 'Envoi…' : (compte.avatar_url ? 'Remplacer la photo' : 'Ajouter une photo')}
              </p>
              <p className="mt-1 text-[13px] text-muted-foreground">PNG, JPEG ou WebP — max 2 Mo</p>
            </FileUpload>
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-border p-3 text-sm">
          {compte.bloque_jusqua && compte.is_active && (
            <p className="font-medium text-destructive">
              Bloqué jusqu&apos;à {heureDuBlocage(compte.bloque_jusqua)} après trop de mots de passe faux.
            </p>
          )}
          <p className="text-muted-foreground">
            Dernière connexion : {derniereConnexion(compte).texte}.
            {compte.totp_enabled != null && ` Double vérification : ${compte.totp_enabled ? 'active' : 'absente'}.`}
          </p>
          {reserve && <p className="text-muted-foreground">{RAISON_MOT_DE_PASSE_RESERVE}</p>}
          <div className="flex flex-wrap gap-2">
            {gestes.map((g) => (
              <Button key={g.id} type="button" size="sm" variant="outline" onClick={g.onClick}><g.icon /> {g.label}</Button>
            ))}
            {!externe && <Button type="button" size="sm" variant="outline" onClick={() => setVoirDroits(true)}>Ce que cette personne peut faire</Button>}
            {litLeJournal && <Button type="button" size="sm" variant="outline" onClick={() => setVoirHistorique(true)}>Historique du compte</Button>}
          </div>
        </div>

        <FormSection>
          {[['first_name', 'Prénom'], ['last_name', 'Nom']].map(([champ, libelle]) => (
            <FormField key={champ} label={libelle} htmlFor={`edit-${champ}`}>
              <Input id={`edit-${champ}`} autoComplete="off" maxLength={150} value={form[champ]}
                onChange={(e) => poser({ [champ]: e.target.value })} />
            </FormField>
          ))}
          <FormField label="Nom d'utilisateur" htmlFor="edit-username">
            <Input id="edit-username" value={compte.username} disabled />
          </FormField>
          <FormField label="Email" htmlFor="edit-email">
            <Input id="edit-email" type="email" disabled={reserve}
              aria-describedby={reserve || adresseAttendra ? 'edit-email-reserve' : undefined}
              value={form.email} onChange={(e) => poser({ email: e.target.value })} />
            {reserve && <p id="edit-email-reserve" className="text-sm text-foreground">{RAISON_COURRIEL_RESERVE}</p>}
            {adresseAttendra && <p id="edit-email-reserve" className="text-sm text-foreground">
              L&apos;ancienne adresse sera prévenue. Aucun lien de mot de passe ne partira vers la nouvelle avant 24 heures, sauf envoyé par un Directeur.
            </p>}
          </FormField>
          <FormField label="Téléphone" htmlFor="edit-phone">
            <Input id="edit-phone" type="tel" value={form.phone_number} onChange={(e) => poser({ phone_number: e.target.value })} />
          </FormField>
          {externe && (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              Cette personne n&apos;est pas de l&apos;équipe : elle ouvre seulement son espace {externe.toLowerCase()}.
              Aucun rôle de l&apos;équipe ne se donne ici ; pour un collègue, créez un autre compte.
            </p>
          )}
          {!externe && <>
          {/* TR-32 — un seul champ : le texte libre ne sert que si la société n'a défini aucune fonction. */}
          {postes.length === 0 ? (
            <FormField label="Fonction" htmlFor="edit-poste">
              <Input id="edit-poste" value={form.poste} placeholder="ex: Commerciale, Technicien…"
                onChange={(e) => poser({ poste: e.target.value })} />
            </FormField>
          ) : (
            <ChampChoix id="edit-fonction" label="Fonction" valeur={form.fonction}
              hint={!form.fonction && compte.poste ? `Notée à la main : ${compte.poste}. Choisissez-la dans la liste.` : undefined}
              choix={postes.map((p) => [p.id, p.intitule])}
              onChange={(v) => poser({ fonction: v, role: postes.find((p) => String(p.id) === v)?.role ?? form.role })} />
          )}
          <FormField label="Rôle" htmlFor="edit-role">
            <Select disabled={reserve} value={form.role ? String(form.role) : AUCUN}
              onValueChange={(v) => poser({ role: v === AUCUN ? '' : Number(v) })}>
              <SelectTrigger id="edit-role" aria-describedby={reserve ? 'edit-role-reserve' : undefined}>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {/* Un rôle se remplace, il ne se vide pas : le moins large est « Utilisateur ».
                    Propriétaire protégé : il garde un rôle administrateur. */}
                {!compte.role && <SelectItem value={AUCUN}>—</SelectItem>}
                {(compte.is_protected ? roles.filter(isAdminRole) : roles).map((r) => (
                  <SelectItem key={r.id} value={String(r.id)} disabled={roleReserve(r, estDirecteur, compte.role)}>
                    {roleOptionLabel(r)}{roleReserve(r, estDirecteur, compte.role) && SUFFIXE_RESERVE}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {reserve && <p id="edit-role-reserve" className="mt-1 text-sm text-foreground">{RAISON_RETRAIT_RESERVE}</p>}
          </FormField>
          <ChampChoix id="edit-supervisor" label="Responsable direct" valeur={form.supervisor}
            hint="Recalculé quand la personne entre dans une équipe ou change de fonction."
            choix={comptes.filter((u) => u.id !== compte.id && !isPortalUser(u)
              && (peutSeConnecter(u) || u.id === compte.supervisor)).map((u) => [u.id, nomDe(u)])}
            onChange={(v) => poser({ supervisor: v })} />
          </>}
        </FormSection>

        {roleChange && (
          <div role="status" className="flex flex-col gap-2 rounded-lg border border-border bg-muted/50 p-3">
            <p className="text-sm font-semibold text-foreground">
              {nomDe(compte)} devient {nomDuRole(roleApres?.nom)}
            </p>
            {roleAvant && roleApres && <EcartDeDroits avant={roleAvant.permissions} apres={roleApres.permissions} />}
            <FormField label="Pourquoi (facultatif, gardé au journal)" htmlFor="edit-motif">
              <Input id="edit-motif" value={form.motif_role} maxLength={200} placeholder="ex : remplace une collègue en congé"
                onChange={(e) => poser({ motif_role: e.target.value })} />
            </FormField>
            <p className="text-sm text-muted-foreground">Un message prévient {nomDe(compte)}.</p>
          </div>
        )}

        {!externe && autrePersonne(compte, form) && (
          <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">
            <span className="min-w-[14rem] flex-1">
              Une autre personne ? Ce compte garde tout ce que {nomDe(compte)} a fait. Invitez plutôt la nouvelle
              personne : elle aura son propre compte.
            </span>
            <Button type="button" size="sm" variant="outline" onClick={onInviter}>Inviter une personne</Button>
          </div>
        )}

        {compte.is_protected && (
          <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-[13px] text-warning">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Propriétaire protégé : ce compte doit toujours conserver un rôle administrateur. Le rôle ne peut pas être
              retiré.
            </span>
          </p>
        )}

        <label className="flex items-center gap-2.5 text-sm text-foreground">
          <Switch checked={form.is_active} disabled={!!raisonActif}
            aria-describedby={raisonActif ? 'edit-actif-reserve' : undefined}
            onCheckedChange={(v) => poser({ is_active: v })} />
          Compte actif
        </label>
        {raisonActif && <p id="edit-actif-reserve" className="text-sm text-foreground">{raisonActif}</p>}

        {/* TR-76 — stagiaire, prestataire : l'accès s'arrête tout seul. */}
        <FormField label="Dernier jour d'accès (facultatif)" htmlFor="edit-fin"
          hint={raisonActif ? undefined : 'Après ce jour, la connexion est refusée. Vide : aucune fin.'}>
          <Input id="edit-fin" type="date" value={form.acces_jusquau} disabled={!!raisonActif && !form.acces_jusquau}
            onChange={(e) => poser({ acces_jusquau: e.target.value })} />
        </FormField>

        {erreur && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {erreur}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onFermer}>Annuler</Button>
          <Button type="submit" loading={envoi}>{roleChange && roleApres ? 'Enregistrer et donner ce rôle' : 'Enregistrer'}</Button>
        </div>
      </Form>
      {voirDroits && (
        <ResponsiveDialog open onOpenChange={setVoirDroits} className="max-w-3xl" title={`Ce que ${nomDe(compte)} peut faire`}>
          <div className="max-h-[70vh] overflow-y-auto">
            <CeQuePeutFaire permissions={compte.permissions ?? []} roleNom={compte.role_nom ?? roleAvant?.nom} />
          </div>
        </ResponsiveDialog>
      )}
      {voirHistorique && (
        <ResponsiveDialog open onOpenChange={setVoirHistorique} className="max-w-xl" title={`Historique du compte ${de(nomDe(compte))}`}>
          <div className="max-h-[70vh] overflow-y-auto"><HistoriqueCompte compte={compte} /></div>
        </ResponsiveDialog>
      )}
    </ResponsiveDialog>
  )
}
