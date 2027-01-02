import { useMemo, useRef, useState } from 'react'
import { Eye } from 'lucide-react'
import { useSelector } from 'react-redux'
import rolesApi from '../../api/rolesApi'
import { Badge, Button, Card, CardTitle, Form, FormActions, Input, Label } from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { isAppVisibilityPermission } from '../../lib/apps/useInstalledApps'
import { selectModulesDesactives } from '../../router/moduleGating'
// SOL12 — ne proposer que les permissions des modules que la société a réellement.
import { filtrerCodesAffichables } from '../../features/admin/permissionModules'
import ApplicationsDuRole from './ApplicationsDuRole'
import { droitsManquants } from './comparerDroits'
import DroitsDuRole from './DroitsDuRole'
import EcartDeDroits from './EcartDeDroits'
import { LECTURE, PERMISSION_GROUPS, enListe, nomDuDroit } from './droitsParDomaine'
import { compteDesPorteurs } from './etatCompte'
import { estSensible, rolePresqueIdentique } from './lectureRole'
import { Resume } from './RoleEnClair'
import { nomDuRole } from '../../lib/nomDuRole'

const memes = (a, b) => a.length === b.length && a.every((c) => b.includes(c))

/* Ce qui suit un rôle copié : sa limite d'entités et son périmètre, sinon la copie verrait plus large. */
const limites = (modele) => ({
  ...(modele?.entites_visibles?.length ? { entites_visibles: modele.entites_visibles } : {}),
  ...(modele?.perimetre ? { perimetre: modele.perimetre } : {}),
})

const messageDe = (err) => err.response?.data?.permissions?.[0]
  || err.response?.data?.detail
  || err.message

/** TR-46 — le rôle voisin est nommé avant d'en créer un de plus. */
function RoleVoisin({ voisin }) {
  if (!voisin) return null
  const nom = nomDuDroit(voisin.code)
  return (
    <p role="status" className="rounded-lg border border-border bg-muted/50 p-3 text-sm text-foreground">
      {voisin.code === null
        ? <>Le rôle « {nomDuRole(voisin.role.nom)} » donne exactement les mêmes droits.</>
        : <>Presque le même que « {nomDuRole(voisin.role.nom)} » : un seul droit de {voisin.ajoute ? 'plus' : 'moins'}{nom ? ` (${nom})` : ''}.</>}
      {' '}Vous pouvez donner ce rôle au lieu d&apos;en créer un autre.
    </p>
  )
}

/** TR-52 — un droit coché qui ne sert à rien sans un autre : dit, jamais refusé. */
function DroitsQuiManquent({ manques, onAjouter }) {
  if (manques.size === 0) return null
  const codes = [...new Set([...manques.values()].flat())]
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">
      <span className="min-w-[14rem] flex-1">
        {[...manques].map(([code, absents]) => (
          <span key={code} className="block">« {nomDuDroit(code)} » demande aussi : {enListe(absents.map(nomDuDroit))}.</span>
        ))}
      </span>
      <Button type="button" size="sm" variant="outline" onClick={() => onAjouter(codes)}>
        {codes.length > 1 ? 'Ajouter ces droits' : 'Ajouter ce droit'}
      </Button>
    </div>
  )
}

/** TR-50 — qui est touché, et ce qui change pour eux, avant d'écrire. */
function PersonnesTouchees({ personnes, avant, apres, onConfirmer, onFermer }) {
  const n = personnes.length
  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFermer() }} className="max-w-lg"
      title={n > 1 ? `Ce changement touche ${n} personnes` : 'Ce changement touche 1 personne'}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-foreground">{enListe(personnes.map((u) => u.nom ?? u.username))}</p>
        <EcartDeDroits avant={avant} apres={apres} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onFermer}>Annuler</Button>
          <Button type="button" onClick={onConfirmer}>{n > 1 ? `Enregistrer pour ${n} personnes` : 'Enregistrer pour 1 personne'}</Button>
        </div>
      </div>
    </ResponsiveDialog>
  )
}

/** Créer un rôle (vide, ou à partir de `modele`), ou modifier `role`. */
export default function EditeurRole({ role, modele, roles, codesServeur, modulesParCode, demandes, onFermer, onEnregistre }) {
  const depart = useMemo(() => role?.permissions ?? (modele?.permissions ?? []).filter(
    // Un droit que le serveur refuse à l'écriture (portail) ne se copie pas.
    (c) => nomDuDroit(c) || isAppVisibilityPermission(c) || c.startsWith('custom_object.')), [role, modele])
  const [nom, setNom] = useState(role?.nom ?? '')
  const [permissions, setPermissions] = useState(depart)
  const [erreur, setErreur] = useState(null)
  const [erreurNom, setErreurNom] = useState(null)
  const champNom = useRef(null)
  const [saving, setSaving] = useState(false)
  const [aConfirmer, setAConfirmer] = useState(false)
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
  // Une donnée sensible se coche une par une, jamais par ce bouton (`estSensible`).
  const lectureSeule = () => setPermissions(
    affichables.filter((c) => c.endsWith('_voir') && LECTURE.test(c) && !estSensible(c) && !isAppVisibilityPermission(c)))
  const basculer = (code) => setPermissions((avant) => (
    avant.includes(code) ? avant.filter((c) => c !== code) : [...avant, code]))
  const toutDuDomaine = (codes, prendre) => setPermissions((avant) => (
    prendre ? [...new Set([...avant, ...codes])] : avant.filter((c) => !codes.includes(c))))

  const voisin = useMemo(() => (role && memes(depart, permissions)
    ? null : rolePresqueIdentique(roles, permissions, role?.id)), [roles, permissions, role, depart])
  const manques = useMemo(() => droitsManquants(permissions, demandes), [permissions, demandes])
  const touchees = memes(depart, permissions) ? [] : (role?.users ?? [])
  const modifie = nom.trim() !== (role?.nom ?? '') || !memes(depart, permissions)

  const refusDuNom = () => {
    if (!nom.trim()) return 'Le nom du rôle est obligatoire.'
    const pris = roles.some((r) => r.id !== role?.id && r.nom.trim().toLowerCase() === nom.trim().toLowerCase())
    return pris ? 'Un rôle portant ce nom existe déjà.' : null
  }
  /** Un nom refusé se lit sous son champ, où le curseur revient. */
  const direLeNom = (raison) => {
    setErreurNom(raison)
    if (raison) champNom.current?.focus()
  }

  const soumettre = (e) => {
    e.preventDefault()
    const raisonNom = refusDuNom()
    const raison = permissions.length === 0 ? 'Cochez au moins un droit.' : null
    direLeNom(raisonNom)
    setErreur(raison)
    if (raisonNom || raison) return
    if (touchees.length > 0) setAConfirmer(true)
    else enregistrer()
  }

  const enregistrer = async () => {
    setAConfirmer(false)
    setSaving(true)
    try {
      const corps = { nom: nom.trim(), permissions }
      const res = role
        ? await rolesApi.patchRole(role.id, corps)
        : await rolesApi.createRole({ ...corps, ...limites(modele) })
      await onEnregistre(res?.data?.id ?? role?.id)
    } catch (err) {
      const nomRefuse = err.response?.data?.nom?.[0]
      direLeNom(nomRefuse ?? null)
      setErreur(nomRefuse ? null : `Erreur : ${messageDe(err)}`)
      setSaving(false)
    }
  }

  const titre = role ? `Modifier : ${nomDuRole(role.nom)}` : 'Nouveau rôle'
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{modele ? `${titre}, à partir de « ${nomDuRole(modele.nom)} »` : titre}</CardTitle>
        {modifie && <Badge tone="warning">Modifié</Badge>}
        {role && (
          <p className="basis-full text-sm text-muted-foreground">
            {role.users_count > 0 ? compteDesPorteurs(role) : 'Aucune personne ne porte ce rôle.'}
          </p>
        )}
      </div>
      <Form onSubmit={soumettre} className="gap-5">
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <Label htmlFor="role-nom" required>Nom du rôle</Label>
          <Input id="role-nom" ref={champNom} autoFocus value={nom} placeholder="ex: Comptable, Magasinier…"
            aria-invalid={erreurNom ? true : undefined} aria-describedby={erreurNom ? 'role-nom-erreur' : undefined}
            onChange={(e) => { setNom(e.target.value); setErreurNom(null) }} />
          {erreurNom && <p id="role-nom-erreur" role="alert" className="text-sm text-destructive">{erreurNom}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button type="button" variant="outline" className="min-h-11" onClick={lectureSeule}><Eye /> Lecture seule</Button>
          <p className="text-[13px] text-muted-foreground">Remplace les cases cochées : tout se lit, rien ne se modifie. Les prix d&apos;achat, les marges, les salaires, la paie, le journal et les exports restent à cocher un par un.</p>
        </div>
        <DroitsDuRole groupes={groupes} permissions={permissions} onChange={basculer} onTout={toutDuDomaine} manques={manques} />
        <DroitsQuiManquent manques={manques} onAjouter={(codes) => toutDuDomaine(codes, true)} />
        <ApplicationsDuRole permissions={permissions} setPermissions={setPermissions} />
        <section aria-label="Ce que ce rôle permet" className="flex flex-col gap-3">
          <h3 className="font-display text-base font-semibold">Ce que ce rôle permet</h3>
          <Resume permissions={permissions} />
        </section>
        <RoleVoisin voisin={voisin} />
        {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
        {/* Collée au vrai bas de la zone qui défile : sans cela, la liste passait aussi dessous. */}
        <FormActions className="-bottom-8 max-sm:flex-row-reverse max-sm:[&>[type=submit]]:flex-1 max-md:bottom-[calc(-64px-max(0.9rem,env(safe-area-inset-bottom)))]">
          <Button type="button" variant="ghost" onClick={onFermer}>Annuler</Button>
          <Button type="submit" loading={saving}>{role ? 'Enregistrer' : 'Créer le rôle'}</Button>
        </FormActions>
      </Form>
      {aConfirmer && (
        <PersonnesTouchees personnes={touchees} avant={depart} apres={permissions}
          onConfirmer={enregistrer} onFermer={() => setAConfirmer(false)} />
      )}
    </Card>
  )
}
