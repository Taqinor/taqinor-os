import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { UserPlus, Users, Pencil, Trash2, ShieldCheck, UserCheck, UserX, AlertTriangle, Link2, Send } from 'lucide-react'
import api from '../../api/axios'
import rolesApi from '../../api/rolesApi'
import fetchAllPages from '../../utils/fetchAllPages'
import adminopsApi from '../../features/adminops/adminopsApi'
import Avatar from '../../components/Avatar'
import {
  Button, Badge,
  Card,
  EmptyState,
  StatusPill,
  DataTable,
  TooltipProvider,
  Form, FormSection, FormField, FormActions,
  Label, Input, Switch,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  FileUpload,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { useConfirmDialog, toast } from '../../ui/confirm'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import { frenchError } from '../../lib/frenchError'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { useModuleActif } from '../../hooks/useModuleActif'
import { lireReferents, lireRegistre, poserAccord } from '../../features/onboarding/priseEnMain/directeurApi'
import { CARTE, OR, PAGE, de, erreursDe, useLecture } from '../../features/onboarding/priseEnMain/outils'
import { Cadre } from '../../features/onboarding/priseEnMain/directeur'
import { formatDate } from '../../lib/format'
import InviterPersonne, { FenetreLien } from './InviterPersonne'
import BlocAccordPriseEnMain, { CarteSansGeste } from './BlocAccordPriseEnMain'
import {
  motDePasseReserve, nomDe, raisonCompteGarde, RAISON_COURRIEL_RESERVE, RAISON_MOT_DE_PASSE_RESERVE, RAISON_PROPRE_COMPTE,
  RAISON_RETRAIT_RESERVE,
  raisonSelectionGardee, roleReserve, SUFFIXE_RESERVE, trierDesactivation,
} from './roleReserveDirecteur'
import { derniereConnexion, etatDuCompte } from './etatCompte'
import { isPortalUser } from '../../features/portail/portalScope'

// AERR54 — le toast global (api/axios) dit déjà le refus servi ; seul le 404,
// qu'il tait, est dit ici (jamais deux toasts pour une erreur).
const signaler404 = (e, message) => { if (e?.response?.status === 404) toast.error(message) }

// Teinte de pastille dérivée du nom de rôle (admin → ambre, responsable →
// violet, sinon vert) — purement visuel, ne change rien à la sémantique RBAC.
const roleTone = (nom) => {
  if (!nom) return 'neutral'
  const n = nom.toLowerCase()
  if (n.includes('admin')) return 'warning'
  if (n.includes('respon')) return 'primary'
  return 'success'
}

// Libellé d'un rôle dans un sélecteur : nom + étiquette Système / Personnalisé.
const roleOptionLabel = (r) =>
  `${r.nom} ${r.est_systeme ? '(Système)' : '(Personnalisé)'}`

// Un rôle « admin » est celui qui octroie roles_gerer (ou nommé Administrateur /
// Directeur). Sert à garder un rôle admin au propriétaire protégé.
const isAdminRole = (r) => {
  if (!r) return false
  if (Array.isArray(r.permissions) && r.permissions.includes('roles_gerer')) return true
  const n = (r.nom || '').toLowerCase()
  return n.includes('admin') || n.includes('directeur')
}

// TR-04 — dit après coup, quand le serveur a vraiment désactivé le compte.
const phraseDesactive = (u) => `Le compte ${de(nomDe(u))} est désactivé.`
// Un seul message sur l'état des comptes à la fois : réactiver remplace « … est désactivé ».
const direEtat = (phrase) => toast.success(phrase, { id: 'etat-compte' })
const direReactives = (faits) => {
  if (faits.length === 0) return
  direEtat(faits.length === 1 ? `Le compte ${de(nomDe(faits[0]))} est réactivé.` : `${faits.length} comptes sont réactivés.`)
}

// TR-24 — où en est une invitation, en une phrase.
const phraseInvitation = ({ envoyee_le: envoyee, expire_le: expire, expiree }) => (expiree
  ? `Invitation expirée le ${formatDate(expire, { long: true })}.`
  : `Invité le ${formatDate(envoyee, { long: true })}, pas encore venu. Le lien expire le ${formatDate(expire, { long: true })}.`)

// PEM44 — l'accord proposé à la création. `null` (rien à l'écran) quand la fonction est éteinte
// ou que le registre n'a aucun geste pour ce rôle, dans ses droits (même règle que le serveur).
const sansRegistre = () => Promise.resolve(null)
function useAccord(role, ouvert) {
  const actif = useModuleActif('prise_en_main') && ouvert
  const { donnees } = useLecture(actif ? lireRegistre : sansRegistre)
  const [choix, setChoix] = useState({})
  const gestes = (donnees?.gestes ?? []).filter((g) => g.en_service && !g.masque
    && `${role?.nom} `.startsWith(`${g.role} `) && role.permissions?.includes(g.droit))
  // Les référents permis pour ce rôle, servis par le serveur (la règle de son refus).
  const pour = actif && gestes.length > 0 ? role.id : null
  const lireListe = useCallback(
    () => (pour ? lireReferents({ role: pour }).then((r) => ({ ...r, pour })) : sansRegistre()), [pour])
  const { donnees: liste } = useLecture(lireListe)
  if (!pour) return { bloc: null, lecture: !!donnees, setChoix }
  const referents = liste?.pour === pour ? liste.referents : []
  // « A déjà du métier » : le serveur dit quels gestes restent (`essentiel`).
  const montres = choix.profil === 'metier' ? gestes.filter((g) => g.essentiel) : gestes
  const corps = {
    accorde: donnees.proposer_nouveaux_comptes, profil: 'debute', ...choix,
    // Un référent choisi pour l'ancien rôle et plus permis ne part pas.
    referent: referents.some((r) => r.id === choix.referent) ? choix.referent : null,
    sait_deja: montres.map((g) => g.cle).filter((cle) => choix.sait_deja?.includes(cle)),
  }
  return { bloc: { gestes: montres, referents, corps, changer: (champs) => setChoix((c) => ({ ...c, ...champs })) }, setChoix }
}

export default function UsersManagement() {
  const currentUsername = useSelector(s => s.auth.user?.username)
  const estDirecteur = useEstDirecteur()
  const navigate = useNavigate()
  const { confirm: askConfirm } = useConfirmDialog()
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  // Fonctions (postes) de la société : portent le département et le rôle par défaut.
  const [postes, setPostes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refusTraces, setRefusTraces] = useState(null) // ASUP6 — 409 « désactivez-le »
  // NTADM8 — statut des sièges (bannière NON bloquante, jamais d'empêchement
  // de création). null tant que non chargé / indisponible (silencieux).
  const [licenceStatut, setLicenceStatut] = useState(null)
  const [formOuvert, setShowForm] = useState(false)
  const [inviter, setInviter] = useState(false)
  const [lienDe, setLienDe] = useState(null) // TR-25 — compte dont on copie le lien
  // « Nouvel employé » (écrans « Prise en main ») : le formulaire seul, ouvert, rôle demandé d'abord.
  const [params] = useSearchParams()
  const priseActive = useModuleActif('prise_en_main')
  const pourEmploye = priseActive && params.get('nouveau') === 'employe'
  const showForm = formOuvert || pourEmploye
  // VX104 — `supervisor` réglable dès la création (auparavant seul
  // EquipeSection.jsx le permettait, après coup — hiérarchie oubliée en
  // silence). '' = aucun superviseur choisi.
  const [form, setForm] = useState({ first_name: '', last_name: '', username: '', email: '', phone_number: '', password: '', role: '', fonction: '', supervisor: '', must_change_password: false })
  const [saving, setSaving] = useState(false)
  const [createError, setCreateError] = useState(null)
  // PEM44 — compte déjà créé dont l'accord a échoué : on réessaie l'accord, jamais la création.
  const [compteCree, setCompteCree] = useState(null)
  // Rôle proposé par défaut à l'écran des comptes ; jamais à la place du Directeur.
  const role = form.role || (pourEmploye ? '' : roles.find(r => r.nom === 'Utilisateur')?.id || roles[0]?.id || '')
  const roleChoisi = roles.find(r => String(r.id) === String(role))
  const { bloc: accord, lecture, setChoix: setChoixAccord } = useAccord(roleChoisi, showForm)
  // AERR54 — refus serveur rattaché au champ (jamais « Request failed … »).
  const { errors: erreursChamps, setFromResponse, clearAll: effacerErreursChamps } = useServerFieldErrors()

  // ── Édition d'un employé (rôle, poste, mot de passe, photo, actif) ──
  const [editUser, setEditUser] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState(null)
  const [editPasswordError, setEditPasswordError] = useState(null)
  const [avatarBusy, setAvatarBusy] = useState(false)

  const openEdit = (u) => {
    setEditError(null)
    setEditUser(u)
    setEditForm({
      email: u.email || '',
      phone_number: u.phone_number || '',
      role: u.role || '',
      fonction: u.fonction ? String(u.fonction) : '',
      poste: u.poste || '',
      is_active: u.is_active,
      password: '',
      password2: '',
    })
  }
  const closeEdit = () => { setEditUser(null); setEditForm(null); setEditError(null); setEditPasswordError(null) }

  const saveEdit = async (e) => {
    e.preventDefault()
    if (editForm.password && editForm.password !== editForm.password2) {
      setEditError('Les deux mots de passe ne correspondent pas.')
      return
    }
    // Garde : le propriétaire protégé doit garder un rôle administrateur.
    if (editUser.is_protected) {
      const chosen = roles.find(r => String(r.id) === String(editForm.role))
      if (!isAdminRole(chosen)) {
        setEditError('Le propriétaire protégé doit conserver un rôle administrateur.')
        return
      }
    }
    // TR-04 — éteindre « Compte actif » coupe l'accès : demandé avant toute écriture, mot de passe compris.
    const coupe = editUser.is_active && !editForm.is_active
    if (coupe && !await confirmerDesactivation([editUser])) return
    setEditSaving(true)
    setEditError(null)
    setEditPasswordError(null)
    try {
      const payload = {
        email: editForm.email,
        phone_number: editForm.phone_number,
        role: editForm.role || null,
        fonction: editForm.fonction ? Number(editForm.fonction) : null,
        poste: editForm.poste,
        is_active: editForm.is_active,
      }
      // ASEC3 — le mot de passe passe par l'action dédiée (politique serveur,
      // sessions de l'employé révoquées) ; jamais dans le PATCH générique.
      if (editForm.password) {
        try {
          await api.post(`/users/${editUser.id}/reinitialiser-mot-de-passe/`, {
            password: editForm.password,
          })
        } catch (err) {
          const pw = err.response?.data?.password
          if (pw) {
            setEditPasswordError(Array.isArray(pw) ? pw.join(' ') : String(pw))
            return
          }
          throw err
        }
      }
      await api.patch(`/users/${editUser.id}/`, payload)
      closeEdit()
      if (coupe) direEtat(phraseDesactive(editUser))
      else if (!editUser.is_active && editForm.is_active) direReactives([editUser])
      else toast.success('Utilisateur enregistré.')
      await load()
    } catch (err) {
      setEditError(err.response?.data?.detail
        ?? err.response?.data?.fonction?.[0]
        ?? err.response?.data?.phone_number?.[0]
        ?? "Échec de l'enregistrement. Vérifiez les champs.")
    } finally {
      setEditSaving(false)
    }
  }

  const uploadAvatar = async (file) => {
    if (!file) return
    setAvatarBusy(true)
    setEditError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const r = await api.post(`/users/${editUser.id}/avatar/`, fd)
      // Met à jour l'aperçu immédiat + la ligne dans la liste.
      setEditUser(u => ({ ...u, avatar_url: r.data.avatar_url, avatar_key: r.data.avatar_key }))
      setUsers(list => list.map(u => (u.id === editUser.id ? { ...u, avatar_url: r.data.avatar_url } : u)))
    } catch (err) {
      setEditError(err.response?.data?.detail ?? "Échec de l'envoi de la photo.")
    } finally {
      setAvatarBusy(false)
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null) // AERR60 — une relecture réussie efface l'échec précédent
    try {
      // ADOC38 — toutes les pages (fetchAllPages), jamais la seule page 1.
      const [userList, roleListBrut, posteListBrut] = await Promise.all([
        fetchAllPages((page, { page_size: pageSize } = {}) => api.get('/users/', { params: { page, page_size: pageSize } }).then((r) => r.data), { concurrency: 3 }),
        fetchAllPages((page, { page_size: pageSize } = {}) => rolesApi.getRoles({ page, page_size: pageSize }).then((r) => r.data), { concurrency: 3 }),
        fetchAllPages((page, { page_size: pageSize } = {}) => rolesApi.getPostes({ page, page_size: pageSize }).then((r) => r.data), { concurrency: 3 }),
      ])
      setPostes((Array.isArray(posteListBrut) ? posteListBrut : (posteListBrut?.results ?? []))
        .filter((p) => p.actif !== false))
      setUsers(Array.isArray(userList) ? userList : (userList?.results ?? []))
      const roleList = Array.isArray(roleListBrut) ? roleListBrut : (roleListBrut?.results ?? [])
      setRoles(roleList)
    } catch {
      setError('Impossible de charger les données.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // NTADM8 — statut des sièges pour la bannière (best-effort, silencieux si
  // l'endpoint échoue — jamais bloquant pour l'écran Utilisateurs).
  useEffect(() => {
    adminopsApi.licenceStatut()
      .then((res) => setLicenceStatut(res.data))
      .catch(() => setLicenceStatut(null))
  }, [])

  const viderFormulaire = () => {
    setForm({
      first_name: '', last_name: '', username: '', email: '', phone_number: '', password: '',
      role: '', fonction: '', supervisor: '', must_change_password: false,
    })
    setCompteCree(null)
    setChoixAccord({})
    setShowForm(false)
  }
  const annulerCreation = () => {
    if (pourEmploye) return navigate('/prises-en-main')
    if (compteCree) viderFormulaire()
    setShowForm(false)
    setCreateError(null)
  }

  // PEM44 — vrai si rien n'était à accorder, ou si l'accord est posé.
  const accorder = async (compte) => {
    if (!accord?.corps.accorde) return true
    try {
      await poserAccord(compte.id, accord.corps)
      return true
    } catch (err) {
      setCompteCree(compte)
      setCreateError(`Le compte ${de(nomDe(compte))} est créé, mais sa prise en main n’est pas accordée. ${Object.values(erreursDe(err)).join(' ')}`)
      return false
    }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    setCreateError(null)
    effacerErreursChamps()
    if (compteCree) {
      setSaving(true)
      if (await accorder(compteCree)) {
        viderFormulaire()
        toast.success('Prise en main accordée.')
        if (pourEmploye) navigate(`/prises-en-main/${compteCree.id}`)
      }
      setSaving(false)
      return
    }
    if (!role) {
      setCreateError('Choisissez un rôle.')
      return
    }
    // La fonction est obligatoire dès que la société en a défini (le rôle en découle).
    if (postes.length > 0 && !form.fonction) {
      setCreateError('Choisissez une fonction.')
      return
    }
    setSaving(true)
    try {
      // VX104 — `supervisor` n'est envoyé QUE s'il est choisi (le champ FK
      // n'accepte pas une chaîne vide) ; sinon toast de rappel avec lien vers
      // Paramètres → Équipe, où la hiérarchie reste réglable après coup.
      const payload = {
        ...form,
        role,
        supervisor: form.supervisor ? Number(form.supervisor) : null,
        fonction: form.fonction ? Number(form.fonction) : undefined,
      }
      const { data: compte } = await api.post('/users/', payload)
      if (!(await accorder(compte))) {
        await load()
        return
      }
      const hadSupervisor = !!form.supervisor
      const accorde = !!accord?.corps.accorde
      viderFormulaire()
      if (pourEmploye) navigate(accorde ? `/prises-en-main/${compte.id}` : '/prises-en-main')
      if (hadSupervisor) {
        toast.success('Utilisateur créé.')
      } else {
        toast.message('Utilisateur créé.', {
          description: 'Pensez à définir son responsable direct.',
          action: {
            label: 'Paramètres → Équipe',
            onClick: () => navigate('/parametres'),
          },
        })
      }
      await load()
    } catch (err) {
      setFromResponse(err.response?.data, { fallback: frenchError(err, 'Création impossible.') })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    await api.delete(`/users/${id}/`)
    await load()
  }

  // Un utilisateur est "admin" si superuser, role_legacy admin, ou s'il dispose
  // de la permission roles_gerer (selon les champs déjà fournis par /users/).
  const isAdminUser = (u) => {
    if (u.is_superuser === true) return true
    if (u.role_legacy === 'admin') return true
    const perms = u.permissions || u.role?.permissions || []
    if (Array.isArray(perms) && perms.includes('roles_gerer')) return true
    return false
  }

  const adminCount = users.filter(isAdminUser).length

  // ── Suppression d'un utilisateur (confirmation maison, jamais window.confirm) ──
  const askDelete = async (u) => {
    const ok = await askConfirm({
      title: 'Supprimer cet utilisateur ?',
      // ASUP6 — un compte à traces n'est jamais supprimé (409) : il se désactive.
      description: `Le compte ${de(nomDe(u))} sera supprimé s'il n'a jamais servi ; sinon, il vous sera proposé de le désactiver.`,
      confirmLabel: 'Supprimer',
      cancelLabel: 'Annuler',
      destructive: true,
    })
    if (!ok) return
    try {
      await handleDelete(u.id)
      toast.success('Utilisateur supprimé.')
    } catch (err) {
      if (err?.response?.data?.code === 'compte_avec_traces') {
        setRefusTraces({ id: u.id, username: nomDe(u), detail: err.response.data?.detail || 'Cette personne a déjà utilisé le logiciel : désactivez son compte.' })
      } else signaler404(err, 'Suppression impossible.')
    }
  }

  const desactiverRefuse = async () => {
    if (await askDeactivate(refusTraces)) setRefusTraces(null)
  }

  // ── Activation / désactivation rapide (et en masse) ── rend `true` si le serveur l'a fait.
  const setActive = async (u, active) => {
    try {
      await api.patch(`/users/${u.id}/`, { is_active: active })
      setUsers(list => list.map(x => (x.id === u.id ? { ...x, is_active: active } : x)))
      return true
    } catch (err) {
      signaler404(err, 'Modification impossible.')
      return false
    }
  }

  // TR-04 — désactiver coupe l'accès tout de suite : jamais au premier clic.
  const confirmerDesactivation = (comptes, laisses = []) => {
    const seul = comptes.length === 1
    const suite = laisses.length > 0 ? ` Ne changent pas : ${laisses.join(', ')}.` : ''
    return askConfirm({
      title: seul ? `Désactiver le compte ${de(nomDe(comptes[0]))} ?` : `Désactiver ${comptes.length} comptes ?`,
      description: (seul
        ? 'Cette personne est déconnectée tout de suite de tous ses appareils et ne peut plus se connecter. Les clés d\'accès qu\'elle a créées (Paramètres, « API & Webhooks ») ne répondent plus. Ce qu\'elle a enregistré reste en place.'
        : `${comptes.map(nomDe).join(', ')} : ces personnes sont déconnectées tout de suite de tous leurs appareils et ne peuvent plus se connecter. Les clés d'accès qu'elles ont créées (Paramètres, « API & Webhooks ») ne répondent plus. Ce qu'elles ont enregistré reste en place.`) + suite,
      confirmLabel: 'Désactiver',
      cancelLabel: 'Annuler',
      destructive: true,
    })
  }

  const askDeactivate = async (u) => {
    // Le bandeau du refus de suppression ne garde que l'identifiant : le nom vient de la liste.
    const compte = users.find(x => x.id === u.id) ?? u
    if (!await confirmerDesactivation([compte]) || !await setActive(compte, false)) return false
    direEtat(phraseDesactive(compte))
    return true
  }

  const reactiver = async (comptes) => {
    const faits = []
    for (const u of comptes) if (await setActive(u, true)) faits.push(u)
    direReactives(faits)
  }

  // TR-24 — renvoyer remplace l'ancien lien ; annuler retire le compte jamais ouvert.
  const renvoyerInvitation = async (u) => {
    try {
      const { data } = await api.post(`/users/${u.id}/invitation/`)
      setUsers(list => list.map(x => (x.id === u.id ? { ...x, invitation: data.compte.invitation } : x)))
      if (data.courriel_parti) toast.success(`Invitation renvoyée à ${u.email}. L'ancien lien ne sert plus.`)
      else setLienDe(u)
    } catch (err) {
      signaler404(err, 'Cette invitation n\'existe plus.')
    }
  }
  const annulerInvitation = async (u) => {
    const ok = await askConfirm({
      title: `Annuler l'invitation ${de(u.email)} ?`,
      description: 'Son lien ne sert plus et son compte, jamais ouvert, est retiré.',
      confirmLabel: 'Annuler l\'invitation',
      cancelLabel: 'Garder l\'invitation',
      destructive: true,
    })
    if (!ok) return
    try {
      await api.delete(`/users/${u.id}/invitation/`)
      toast.success('Invitation annulée.')
      await load()
    } catch (err) {
      signaler404(err, 'Cette invitation n\'existe plus.')
    }
  }

  // ── Colonnes du DataTable (cellule avatar, pastilles de rôle/statut) ──
  const columns = useMemo(() => [
    {
      id: 'username',
      header: 'Utilisateur',
      width: 260,
      hideable: false,
      // Nom et identifiant : la recherche trouve l'un comme l'autre.
      accessor: (u) => (nomDe(u) === u.username ? u.username : `${nomDe(u)} (${u.username})`),
      cell: (_value, u) => (
        <span className="flex items-center gap-3">
          <Avatar name={nomDe(u)} src={u.avatar_url} size={32} />
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="flex flex-col">
              <span className="font-medium text-foreground">{nomDe(u)}</span>
              {nomDe(u) !== u.username && <span className="text-xs text-muted-foreground">{u.username}</span>}
              {u.invitation && <span className="whitespace-normal text-xs text-muted-foreground">{phraseInvitation(u.invitation)}</span>}
            </span>
            {u.is_protected && (
              <Badge tone="warning">Propriétaire protégé</Badge>
            )}
          </span>
        </span>
      ),
    },
    {
      id: 'role',
      header: 'Rôle',
      width: 170,
      accessor: (u) => u.role_nom || '',
      cell: (value) => (value
        ? <StatusPill label={value} tone={roleTone(value)} />
        : <span className="text-muted-foreground">—</span>),
    },
    {
      id: 'last_login',
      header: 'Dernière connexion',
      width: 190,
      searchable: false,
      accessor: (u) => u.last_login || '',
      cell: (_value, u) => {
        const { texte, alerte } = derniereConnexion(u)
        return <span className={alerte ? 'whitespace-normal font-medium text-warning' : 'text-muted-foreground'}>{texte}</span>
      },
    },
    {
      id: 'totp_enabled',
      header: 'Double vérification',
      width: 150,
      searchable: false,
      accessor: (u) => (u.totp_enabled ? 'Oui' : 'Non'),
    },
    {
      id: 'is_active',
      header: 'État',
      width: 170,
      accessor: (u) => etatDuCompte(u).label,
      cell: (_value, u) => <StatusPill {...etatDuCompte(u)} />,
    },
    {
      id: 'poste',
      header: 'Poste',
      width: 160,
      accessor: (u) => u.poste || '',
      cell: (value) => value || '—',
    },
    {
      id: 'email',
      header: 'Email',
      width: 220,
      accessor: (u) => u.email || '',
      cell: (value) => value || '—',
    },
  ], [])

  const soiMeme = editUser?.username === currentUsername
  const raisonActif = editUser?.is_active
    ? (soiMeme ? RAISON_PROPRE_COMPTE : raisonCompteGarde(editUser, estDirecteur, users)) : null // TR-05, D-CHL5-95
  const mdpReserve = editUser?.username !== currentUsername && motDePasseReserve(editUser, estDirecteur) // D-CHL5-73, 89 : mot de passe et rôle

  // Actions de ligne : Modifier (toujours) + activer/désactiver + Supprimer
  // (selon les gardes propriétaire / dernier admin / soi-même).
  const rowActions = (u) => {
    const soi = u.username === currentUsername // TR-05 : sa propre ligne n'offre ni l'un ni l'autre
    const isLastAdmin = isAdminUser(u) && adminCount <= 1
    const garde = raisonCompteGarde(u, estDirecteur, users) // D-CHL5-95 : la fiche dit la raison
    const deleteLocked = u.is_protected || isLastAdmin || !!garde
    const actions = [
      { id: 'edit', label: 'Modifier', icon: Pencil, onClick: () => openEdit(u) },
    ]
    if (u.invitation && u.is_active && !garde) return [
      { id: 'renvoyer', label: 'Renvoyer l\'invitation', icon: Send, onClick: () => renvoyerInvitation(u) },
      { id: 'lien', label: 'Copier le lien', icon: Link2, onClick: () => setLienDe(u) },
      ...actions,
      {
        id: 'annuler', label: 'Annuler l\'invitation', icon: Trash2, destructive: true, separatorBefore: true,
        onClick: () => annulerInvitation(u),
      },
    ]
    if (!u.is_active || (!soi && !garde)) actions.push(
      u.is_active
        ? { id: 'deactivate', label: 'Désactiver', icon: UserX, onClick: () => askDeactivate(u) }
        : { id: 'activate', label: 'Activer', icon: UserCheck, onClick: () => reactiver([u]) },
    )
    if (!soi && !deleteLocked) {
      actions.push({
        id: 'delete',
        label: 'Supprimer',
        icon: Trash2,
        destructive: true,
        separatorBefore: true,
        onClick: () => askDelete(u),
      })
    }
    return actions
  }

  // Actions groupées (admin) : activer / désactiver une sélection d'un coup.
  const bulkActions = (rows, _keys, clear) => [
    {
      id: 'bulk-activate',
      label: 'Activer',
      icon: UserCheck,
      onClick: async () => {
        await reactiver(rows.filter((u) => !u.is_active))
        clear?.()
      },
    },
    {
      id: 'bulk-deactivate',
      label: 'Désactiver',
      icon: UserX,
      disabledReason: raisonSelectionGardee(rows, estDirecteur), // D-CHL5-95 : éteint, jamais offert puis refusé
      onClick: async () => {
        // VX235(d), D-CHL5-95 — le tri est dans `roleReserveDirecteur.js`.
        const { aDesactiver, laisses } = trierDesactivation(
          rows, users, { soi: currentUsername, estDirecteur, estAdmin: isAdminUser })
        if (aDesactiver.length > 0) {
          if (!await confirmerDesactivation(aDesactiver, laisses)) return
          const faits = []
          for (const u of aDesactiver) if (await setActive(u, false)) faits.push(u)
          if (faits.length > 0) {
            direEtat(faits.length === 1 ? phraseDesactive(faits[0]) : `${faits.length} comptes sont désactivés.`)
          }
        } else toast.info(`Aucun compte à désactiver : ${laisses.join(', ')}.`)
        clear?.()
      },
    },
  ]

  const deuxColonnes = !!accord || pourEmploye
  const piedCreation = (
    <>
      {(createError || erreursChamps.submit) && (
        <p role="alert" className="text-sm text-destructive">{createError || erreursChamps.submit}</p>
      )}
      <FormActions sticky={deuxColonnes} className={deuxColonnes ? 'mt-auto border-0 bg-[var(--s)]' : undefined}>
        <Button type="button" variant={deuxColonnes ? 'secondary' : 'ghost'} onClick={annulerCreation}>
          {compteCree ? 'Fermer' : 'Annuler'}
        </Button>
        <Button type="submit" loading={saving} className={deuxColonnes ? OR : undefined}>
          {compteCree ? 'Réessayer' : accord && form.username ? `Créer le compte ${de(form.first_name.trim() || nomDe(form))}` : <><UserPlus /> Créer</>}
        </Button>
      </FormActions>
    </>
  )

  const champRole = (
    <FormField label="Rôle" htmlFor="new-role" error={erreursChamps.role}>
      <Select
        value={role ? String(role) : undefined}
        onValueChange={v => setForm(f => ({ ...f, role: Number(v) }))}
      >
        <SelectTrigger id="new-role">
          <SelectValue placeholder="Choisir un rôle…" />
        </SelectTrigger>
        <SelectContent>
          {roles.map(r => (
            <SelectItem key={r.id} value={String(r.id)} disabled={roleReserve(r, estDirecteur)}>
              {roleOptionLabel(r)}{roleReserve(r, estDirecteur) && SUFFIXE_RESERVE}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  )

  const contenu = (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-6">
        {/* ── Header ── */}
        {!pourEmploye && <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold tracking-tight">Gestion des utilisateurs</h2>
          {showForm ? (
            <Button variant="outline" onClick={annulerCreation}>
              Annuler
            </Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setShowForm(true)}>
                + Nouvel utilisateur
              </Button>
              <Button onClick={() => setInviter(true)}>
                <UserPlus /> Inviter une personne
              </Button>
            </div>
          )}
        </div>}

        {/* NTADM8 — bannière NON bloquante de quota de sièges : informe
            seulement, la création d'un compte reste toujours possible. */}
        {licenceStatut?.quota_atteint && (
          <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Vous avez atteint votre quota de {licenceStatut.sieges_max} sièges —
              contactez-nous pour l&apos;augmenter.
            </span>
          </p>
        )}

        {inviter && (
          <InviterPersonne roles={roles} postes={postes} estDirecteur={estDirecteur}
            onFermer={() => setInviter(false)} onInvitee={load} />
        )}
        {lienDe && <FenetreLien compte={lienDe} onFermer={() => setLienDe(null)} />}

        {/* ── Formulaire de création ── */}
        {showForm && (
          <Card className={deuxColonnes ? `${PAGE} mx-0 max-w-none border-0 bg-transparent shadow-none` : 'p-4 sm:p-5'}>
            <Form onSubmit={handleCreate} className={deuxColonnes ? 'gap-4 xl:flex-row' : 'gap-4'}>
              <FormSection title={pourEmploye ? 'Nouvel employé' : 'Nouvel utilisateur'} description={pourEmploye && (form.first_name || form.last_name) ? `Le compte ${de(nomDe(form))}` : undefined} className={deuxColonnes ? `${compteCree ? 'hidden' : ''} ${CARTE} px-6 py-5 xl:w-[420px] xl:flex-none [&>div:last-child]:sm:grid-cols-1 [&_h3]:text-[22px]` : undefined}>
                {pourEmploye && champRole}
                <div className="grid grid-cols-2 gap-3">
                  {[['first_name', 'Prénom'], ['last_name', 'Nom']].map(([champ, libelle]) => (
                    <FormField key={champ} label={libelle} htmlFor={`new-${champ}`} error={erreursChamps[champ]}>
                      <Input id={`new-${champ}`} autoFocus={champ === 'first_name'} value={form[champ]}
                        onChange={e => setForm(f => ({ ...f, [champ]: e.target.value }))} />
                    </FormField>
                  ))}
                </div>
                <FormField label="Nom d'utilisateur" required htmlFor="new-username" error={erreursChamps.username}>
                  {/* IMPORTANT : champ sans attribut `type` (sélecteur e2e
                      input:not([type]) = nom d'utilisateur). On ne passe pas par
                      le primitif Input qui force type="text". */}
                  <input
                    id="new-username"
                    required
                    value={form.username}
                    onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                    className="flex h-[var(--control-h)] w-full rounded-md border border-input bg-card px-[var(--control-px)] text-base text-foreground shadow-ui-xs transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  />
                </FormField>
                <FormField label="Email" htmlFor="new-email" error={erreursChamps.email}>
                  <Input
                    id="new-email"
                    type="email"
                    value={form.email}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  />
                </FormField>
                <FormField label="Téléphone" htmlFor="new-phone" error={erreursChamps.phone_number}>
                  <Input id="new-phone" type="tel" value={form.phone_number} onChange={e => setForm(f => ({ ...f, phone_number: e.target.value }))} />
                </FormField>
                <FormField label="Mot de passe" required htmlFor="new-password" error={erreursChamps.password}>
                  <Input
                    id="new-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  />
                </FormField>
                {postes.length > 0 && (
                  <FormField label="Fonction" htmlFor="new-fonction" required error={erreursChamps.fonction}
                    hint="Le rôle est proposé selon la fonction ; vous pouvez le changer ensuite.">
                    <Select
                      value={form.fonction ? String(form.fonction) : undefined}
                      onValueChange={v => setForm(f => {
                        const poste = postes.find(p => String(p.id) === v)
                        return { ...f, fonction: v, role: (pourEmploye && f.role) || (poste?.role ?? f.role) }
                      })}
                    >
                      <SelectTrigger id="new-fonction">
                        <SelectValue placeholder="Choisir une fonction…" />
                      </SelectTrigger>
                      <SelectContent>
                        {postes.map(p => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.intitule}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                )}
                {!pourEmploye && champRole}
                {/* VX104 — superviseur réglable dès la création (mêmes options
                    que EquipeSection.jsx) : sans lien, la hiérarchie est
                    oubliée en silence (visibilité des dossiers cassée sans
                    erreur). Optionnel — le toast post-création rappelle de le
                    définir si laissé vide. */}
                <FormField label="Superviseur direct (optionnel)" htmlFor="new-supervisor" error={erreursChamps.supervisor}>
                  <Select
                    value={form.supervisor ? String(form.supervisor) : '__none__'}
                    onValueChange={v => setForm(f => ({ ...f, supervisor: v === '__none__' ? '' : v }))}
                  >
                    <SelectTrigger id="new-supervisor">
                      <SelectValue placeholder="— Aucun —" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— Aucun —</SelectItem>
                      {users.filter(u => !isPortalUser(u)).map(u => (
                        <SelectItem key={u.id} value={String(u.id)}>{nomDe(u)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                {/* FG21 — onboarding : forcer le changement de mot de passe à
                    la première connexion (case décochée par défaut). */}
                <FormField label="Sécurité" htmlFor="new-must-change">
                  <div className="flex items-center gap-2.5">
                    <Switch
                      id="new-must-change"
                      checked={form.must_change_password}
                      onCheckedChange={v => setForm(f => ({ ...f, must_change_password: v }))}
                    />
                    <Label htmlFor="new-must-change" className="text-sm font-normal text-muted-foreground">
                      Demander un changement de mot de passe à la première connexion
                    </Label>
                  </div>
                </FormField>
              </FormSection>
              {accord ? (
                <BlocAccordPriseEnMain {...accord} role={roleChoisi} nom={nomDe(compteCree ?? form)}
                  compteCree={!!compteCree} sansNumero={!form.phone_number.trim()}>
                  {piedCreation}
                </BlocAccordPriseEnMain>
              ) : pourEmploye ? (
                <CarteSansGeste role={roleChoisi} lecture={lecture}>{piedCreation}</CarteSansGeste>
              ) : piedCreation}
            </Form>
          </Card>
        )}

        {/* ASUP6 — suppression refusée pour traces : motif serveur + désactivation. */}
        {refusTraces && (
          <div role="alert" className="flex flex-wrap items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">« {refusTraces.username} » : {refusTraces.detail}</span>
            <Button size="sm" variant="outline" onClick={desactiverRefuse}>Désactiver le compte</Button>
          </div>
        )}

        {/* ── Liste (DataTable unifié : recherche, tri, cellule avatar,
              pastilles de rôle/statut, actions de ligne + groupées) ── */}
        {pourEmploye ? null : error ? (
          <EmptyState
            icon={Users}
            title="Données indisponibles"
            description={error}
            action={<Button size="sm" variant="outline" onClick={load}>Réessayer</Button>}
          />
        ) : !loading && users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Aucun utilisateur"
            description="Créez votre premier utilisateur pour démarrer."
            action={<Button size="sm" onClick={() => setShowForm(true)}>+ Nouvel utilisateur</Button>}
          />
        ) : (
          <DataTable
            data={users}
            columns={columns}
            getRowId={(u) => u.id}
            loading={loading && users.length === 0}
            searchable
            searchPlaceholder="Rechercher un utilisateur, poste, email…"
            rowActions={rowActions}
            selectable
            bulkActions={bulkActions}
            exportName="utilisateurs"
            emptyTitle="Aucun utilisateur"
            emptyDescription="Aucun utilisateur ne correspond à cette recherche."
            aria-label="Liste des utilisateurs"
          />
        )}

        {/* ── Édition employé : ResponsiveDialog (modale bureau ↔ Sheet bas
              mobile). La classe `modal` est conservée pour les contrats e2e
              (recherche de la modale + tenue dans le viewport iPhone). ── */}
        <ResponsiveDialog
          open={!!editUser}
          onOpenChange={(o) => { if (!o) closeEdit() }}
          title={editUser ? `Employé — ${nomDe(editUser)}` : undefined}
          className="modal max-w-xl"
        >
          {editUser && editForm && (
            <Form onSubmit={saveEdit} className="gap-5">
              {/* Photo */}
              <div className="flex items-center gap-4">
                <Avatar name={nomDe(editUser)} src={editUser.avatar_url} size={64} />
                <div className="flex-1">
                  <FileUpload
                    accept="image/png,image/jpeg,image/webp"
                    maxSize={2 * 1024 * 1024}
                    busy={avatarBusy}
                    onFiles={(files) => uploadAvatar(files[0])}
                    hint="PNG, JPEG ou WebP"
                  >
                    <p className="text-sm font-medium text-foreground">
                      {avatarBusy
                        ? 'Envoi…'
                        : (editUser.avatar_url ? 'Remplacer la photo' : 'Ajouter une photo')}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">PNG, JPEG ou WebP — max 2 Mo</p>
                  </FileUpload>
                </div>
              </div>

              <FormSection>
                <FormField label="Nom d'utilisateur" htmlFor="edit-username">
                  <Input id="edit-username" value={editUser.username} disabled />
                </FormField>
                <FormField label="Email" htmlFor="edit-email">
                  <Input
                    id="edit-email"
                    type="email"
                    autoFocus
                    disabled={mdpReserve}
                    aria-describedby={mdpReserve ? 'edit-email-reserve' : undefined}
                    value={editForm.email}
                    onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))}
                  />
                  {mdpReserve && <p id="edit-email-reserve" className="text-sm text-foreground">{RAISON_COURRIEL_RESERVE}</p>}
                </FormField>
                <FormField label="Téléphone" htmlFor="edit-phone">
                  <Input id="edit-phone" type="tel" value={editForm.phone_number} onChange={e => setEditForm(f => ({ ...f, phone_number: e.target.value }))} />
                </FormField>
                <FormField label="Poste (intitulé du métier)" htmlFor="edit-poste">
                  <Input
                    id="edit-poste"
                    value={editForm.poste}
                    placeholder="ex: Commerciale, Technicien…"
                    onChange={e => setEditForm(f => ({ ...f, poste: e.target.value }))}
                  />
                </FormField>
                {postes.length > 0 && (
                  <FormField label="Fonction" htmlFor="edit-fonction">
                    <Select
                      value={editForm.fonction ? String(editForm.fonction) : '__none__'}
                      onValueChange={v => setEditForm(f => {
                        if (v === '__none__') return { ...f, fonction: '' }
                        const poste = postes.find(p => String(p.id) === v)
                        return { ...f, fonction: v, role: poste?.role ?? f.role }
                      })}
                    >
                      <SelectTrigger id="edit-fonction">
                        <SelectValue placeholder="—" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">—</SelectItem>
                        {postes.map(p => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.intitule}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                )}
                <FormField label="Rôle (permissions)" htmlFor="edit-role">
                  <Select
                    disabled={mdpReserve}
                    value={editForm.role ? String(editForm.role) : '__none__'}
                    onValueChange={v => setEditForm(f => ({ ...f, role: v === '__none__' ? '' : Number(v) }))}
                  >
                    <SelectTrigger id="edit-role" aria-describedby={mdpReserve ? 'edit-role-reserve' : undefined}>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {/* Propriétaire protégé : pas d'option « Aucun rôle » et
                          seuls les rôles admin sont proposés (il doit garder un
                          accès administrateur). */}
                      {!editUser.is_protected && <SelectItem value="__none__">—</SelectItem>}
                      {(editUser.is_protected ? roles.filter(isAdminRole) : roles).map(r => (
                        <SelectItem key={r.id} value={String(r.id)}
                                    disabled={roleReserve(r, estDirecteur, editUser.role)}>
                          {roleOptionLabel(r)}{roleReserve(r, estDirecteur, editUser.role) && SUFFIXE_RESERVE}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {mdpReserve && <p id="edit-role-reserve" className="mt-1 text-sm text-foreground">{RAISON_RETRAIT_RESERVE}</p>}
                </FormField>
              </FormSection>

              {editUser.is_protected && (
                <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Propriétaire protégé : ce compte doit toujours conserver un
                    rôle administrateur. Le rôle ne peut pas être retiré.
                  </span>
                </p>
              )}

              <label className="flex items-center gap-2.5 text-sm text-foreground">
                <Switch
                  checked={editForm.is_active}
                  disabled={!!raisonActif}
                  aria-describedby={raisonActif ? 'edit-actif-reserve' : undefined}
                  onCheckedChange={(v) => setEditForm(f => ({ ...f, is_active: v }))}
                />
                Compte actif
              </label>
              {raisonActif && <p id="edit-actif-reserve" className="text-sm text-foreground">{raisonActif}</p>}

              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="flex items-start gap-2 text-xs text-muted-foreground">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Mot de passe : on ne peut pas afficher l'ancien (il est chiffré).
                    Laissez vide pour ne pas le changer, sinon saisissez un nouveau mot de passe.
                  </span>
                </p>
                {mdpReserve && (
                  <p id="edit-password-reserve" className="mt-2 text-sm text-foreground">{RAISON_MOT_DE_PASSE_RESERVE}</p>
                )}
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="edit-password">Nouveau mot de passe</Label>
                    <Input
                      id="edit-password"
                      type="password"
                      autoComplete="new-password"
                      disabled={mdpReserve}
                      value={editForm.password}
                      aria-invalid={editPasswordError ? true : undefined}
                      aria-describedby={mdpReserve ? 'edit-password-reserve' : (editPasswordError ? 'edit-password-error' : undefined)}
                      onChange={e => setEditForm(f => ({ ...f, password: e.target.value }))}
                    />
                    {editPasswordError && (
                      <p id="edit-password-error" role="alert" className="text-sm text-destructive">
                        {editPasswordError}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="edit-password2">Confirmer</Label>
                    <Input
                      id="edit-password2"
                      type="password"
                      autoComplete="new-password"
                      disabled={mdpReserve}
                      value={editForm.password2}
                      onChange={e => setEditForm(f => ({ ...f, password2: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {editError && (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                  {editError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="ghost" onClick={closeEdit}>Annuler</Button>
                <Button type="submit" loading={editSaving}>Enregistrer</Button>
              </div>
            </Form>
          )}
        </ResponsiveDialog>
      </div>
    </TooltipProvider>
  )
  return pourEmploye ? <Cadre actif="nouveau">{contenu}</Cadre> : contenu
}
