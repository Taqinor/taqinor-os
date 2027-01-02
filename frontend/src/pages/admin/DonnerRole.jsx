import { useState } from 'react'
import { useSelector } from 'react-redux'
import api from '../../api/axios'
import { useCanGererComptes, useEstDirecteur } from '../../hooks/useHasPermission'
import { frenchError } from '../../lib/frenchError'
import { nomDuRole } from '../../lib/nomDuRole'
import { Button, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, toast } from '../../ui'
import EcartDeDroits from './EcartDeDroits'
import { roleReserve, SUFFIXE_RESERVE } from './roleReserveDirecteur'

const nomDe = (u) => u.nom ?? u.username

/** TR-48, TR-49 (maquette Roles-Comparer) — depuis la comparaison, donner le second rôle à une personne qui
 *  porte le premier : ce qu'elle gagne et perd se lit avant, le bouton la nomme. Le serveur garde ses refus. */
export default function DonnerRole({ de, vers, onDonne }) {
  const monId = useSelector((s) => s.auth?.user?.id)
  const estDirecteur = useEstDirecteur()
  const gereLesComptes = useCanGererComptes()
  const [choisie, setChoisie] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  // Son propre rôle se change dans sa fiche, jamais d'un clic ici ; un rôle de portail ne va pas à l'équipe, ni l'inverse.
  const personnes = (de.users ?? []).filter((u) => u.actif !== false && String(u.id) !== String(monId))
  if (!gereLesComptes || personnes.length === 0 || [de, vers].some((r) => r.nom.startsWith('Portail'))) return null
  const personne = personnes.find((u) => u.id === choisie) ?? (personnes.length === 1 ? personnes[0] : null)
  const reserve = roleReserve(vers, estDirecteur)

  const donner = async () => {
    setEnvoi(true)
    setErreur(null)
    try {
      await api.patch(`/users/${personne.id}/`, { role: vers.id }, { suppressErrorToast: true })
      toast.success(`${nomDe(personne)} porte maintenant le rôle « ${nomDuRole(vers.nom)} ».`)
      await onDonne()
    } catch (err) {
      setErreur(frenchError(err, "Le rôle n'a pas changé. Recommencez dans une minute."))
      setEnvoi(false)
    }
  }

  return (
    <section aria-label="Donner ce rôle" className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <h2 className="font-display text-base font-semibold">Donner le rôle « {nomDuRole(vers.nom)} »</h2>
      {personnes.length > 1 && (
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <Label htmlFor="donner-personne">Personne</Label>
          <Select value={personne ? String(personne.id) : undefined} onValueChange={(v) => setChoisie(Number(v))}>
            <SelectTrigger id="donner-personne"><SelectValue placeholder="Choisir une personne" /></SelectTrigger>
            <SelectContent>
              {personnes.map((u) => <SelectItem key={u.id} value={String(u.id)}>{nomDe(u)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      {personne && (
        <>
          <p className="text-sm text-foreground">{nomDe(personne)} : {nomDuRole(de.nom)} aujourd&apos;hui.</p>
          <EcartDeDroits avant={de.permissions} apres={vers.permissions} />
          <p className="text-[13px] text-muted-foreground">
            {nomDe(personne)} reçoit une notification, et le changement est écrit au journal.
          </p>
        </>
      )}
      {reserve && <p className="text-sm text-muted-foreground">Ce rôle est{SUFFIXE_RESERVE.replace(' — ', ' ')}.</p>}
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      {personne && !reserve && (
        <Button type="button" className="min-h-11 self-start" loading={envoi} onClick={donner}>
          Donner ce rôle à {nomDe(personne)}
        </Button>
      )}
    </section>
  )
}
