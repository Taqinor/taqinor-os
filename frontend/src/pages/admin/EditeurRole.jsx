import { useMemo, useState } from 'react'
import { Eye } from 'lucide-react'
import { useSelector } from 'react-redux'
import rolesApi from '../../api/rolesApi'
import { Badge, Button, Card, CardTitle, Form, FormActions, Input, Label } from '../../ui'
import { isAppVisibilityPermission } from '../../lib/apps/useInstalledApps'
import { selectModulesDesactives } from '../../router/moduleGating'
// SOL12 — ne proposer que les permissions des modules que la société a réellement.
import { filtrerCodesAffichables } from '../../features/admin/permissionModules'
import ApplicationsDuRole from './ApplicationsDuRole'
import DroitsDuRole from './DroitsDuRole'
import { PERMISSION_GROUPS, nomDuDroit } from './droitsParDomaine'
import { rolePresqueIdentique } from './lectureRole'

const memes = (a, b) => a.length === b.length && a.every((c) => b.includes(c))

/* Ce qui suit un rôle copié : sa limite d'entités et son périmètre, sinon la copie verrait plus large. */
const limites = (modele) => ({
  ...(modele?.entites_visibles?.length ? { entites_visibles: modele.entites_visibles } : {}),
  ...(modele?.perimetre ? { perimetre: modele.perimetre } : {}),
})

const messageDe = (err) => err.response?.data?.nom?.[0]
  || err.response?.data?.permissions?.[0]
  || err.response?.data?.detail
  || err.message

/** TR-46 — le rôle voisin est nommé avant d'en créer un de plus. */
function RoleVoisin({ voisin }) {
  if (!voisin) return null
  const nom = nomDuDroit(voisin.code)
  return (
    <p role="status" className="rounded-lg border border-border bg-muted/50 p-3 text-sm text-foreground">
      {voisin.code === null
        ? <>Le rôle « {voisin.role.nom} » donne exactement les mêmes droits.</>
        : <>Presque le même que « {voisin.role.nom} » : un seul droit de {voisin.ajoute ? 'plus' : 'moins'}{nom ? ` (${nom})` : ''}.</>}
      {' '}Vous pouvez donner ce rôle au lieu d&apos;en créer un autre.
    </p>
  )
}

/** Créer un rôle (vide, ou à partir de `modele`), ou modifier `role`. */
export default function EditeurRole({ role, modele, roles, codesServeur, modulesParCode, onFermer, onEnregistre }) {
  const depart = useMemo(() => role?.permissions ?? (modele?.permissions ?? []).filter(
    // Un droit que le serveur refuse à l'écriture (portail) ne se copie pas.
    (c) => nomDuDroit(c) || isAppVisibilityPermission(c) || c.startsWith('custom_object.')), [role, modele])
  const [nom, setNom] = useState(role?.nom ?? '')
  const [permissions, setPermissions] = useState(depart)
  const [erreur, setErreur] = useState(null)
  const [saving, setSaving] = useState(false)
  const modulesDesactives = useSelector(selectModulesDesactives)

  // SOL12 — un droit déjà porté reste affiché, sinon l'enregistrer le supprimerait en silence.
  const affichables = useMemo(
    () => filtrerCodesAffichables(codesServeur, modulesParCode, modulesDesactives, permissions),
    [codesServeur, modulesParCode, modulesDesactives, permissions])
  const groupes = useMemo(() => {
    const permis = new Set(affichables)
    return PERMISSION_GROUPS.map((g) => ({ ...g, codes: g.codes.filter((c) => permis.has(c.code)) }))
      .filter((g) => g.codes.length > 0)
  }, [affichables])

  // ODY26 — « Lecture seule » ne coche que des droits d'action : un `app_<clé>_voir` restreint.
  const lectureSeule = () => setPermissions(
    affichables.filter((c) => c.endsWith('_voir') && !isAppVisibilityPermission(c)))
  const basculer = (code) => setPermissions((avant) => (
    avant.includes(code) ? avant.filter((c) => c !== code) : [...avant, code]))
  const toutDuDomaine = (codes, prendre) => setPermissions((avant) => (
    prendre ? [...new Set([...avant, ...codes])] : avant.filter((c) => !codes.includes(c))))

  const voisin = useMemo(() => (role && memes(depart, permissions)
    ? null : rolePresqueIdentique(roles, permissions, role?.id)), [roles, permissions, role, depart])
  const modifie = nom.trim() !== (role?.nom ?? '') || !memes(depart, permissions)

  const refus = () => {
    if (!nom.trim()) return 'Le nom du rôle est obligatoire.'
    if (permissions.length === 0) return 'Cochez au moins un droit.'
    const pris = roles.some((r) => r.id !== role?.id && r.nom.trim().toLowerCase() === nom.trim().toLowerCase())
    return pris ? 'Un rôle portant ce nom existe déjà.' : null
  }

  const enregistrer = async (e) => {
    e.preventDefault()
    const raison = refus()
    setErreur(raison)
    if (raison) return
    setSaving(true)
    try {
      const corps = { nom: nom.trim(), permissions }
      const res = role
        ? await rolesApi.patchRole(role.id, corps)
        : await rolesApi.createRole({ ...corps, ...limites(modele) })
      await onEnregistre(res?.data?.id ?? role?.id)
    } catch (err) {
      setErreur(`Erreur : ${messageDe(err)}`)
      setSaving(false)
    }
  }

  const titre = role ? `Modifier : ${role.nom}` : 'Nouveau rôle'
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{modele ? `${titre}, à partir de « ${modele.nom} »` : titre}</CardTitle>
        {modifie && <Badge tone="warning">Modifié</Badge>}
      </div>
      <Form onSubmit={enregistrer} className="gap-5">
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <Label htmlFor="role-nom" required>Nom du rôle</Label>
          <Input id="role-nom" autoFocus value={nom} placeholder="ex: Comptable, Magasinier…"
            onChange={(e) => setNom(e.target.value)} />
        </div>
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={lectureSeule}>
          <Eye /> Lecture seule
        </Button>
        <DroitsDuRole groupes={groupes} permissions={permissions} onChange={basculer} onTout={toutDuDomaine} />
        <ApplicationsDuRole permissions={permissions} setPermissions={setPermissions} />
        <RoleVoisin voisin={voisin} />
        {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
        <FormActions>
          <Button type="button" variant="ghost" onClick={onFermer}>Annuler</Button>
          <Button type="submit" loading={saving}>{role ? 'Mettre à jour' : 'Créer le rôle'}</Button>
        </FormActions>
      </Form>
    </Card>
  )
}
