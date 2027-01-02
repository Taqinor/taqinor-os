// Les versions d'une règle : chacune est la règle juste avant une modification.
import { useCallback, useEffect, useState } from 'react'
import automationApi from '../../api/automationApi'
import crmApi from '../../api/crmApi'
import toutesLesPages from './toutesLesPages'
import EchecLecture from './EchecLecture'
import { conditionEnMots, detailAction, libelleAction, libelleDeclencheur, versionsUtiles } from './reglesAutomatisation'
import { Button, Spinner } from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import { formatDateTime } from '../../lib/format'
import { toastErreurNonAffichee } from '../../lib/toast'

export default function HistoriqueRegle({ regle, onRestaure }) {
  const { confirm } = useConfirmDialog()
  const [versions, setVersions] = useState(null)
  const [echec, setEchec] = useState(null)
  const [noms, setNoms] = useState(() => new Map())
  const [personnes, setPersonnes] = useState(() => new Map())

  const charger = useCallback(() => {
    return toutesLesPages((params) => automationApi.getVersions(params), { rule: regle.id })
      .then((rows) => {
        setEchec(null)
        setVersions([...rows].sort((a, b) => b.version - a.version))
      })
      .catch((e) => setEchec(e))
  }, [regle.id])

  useEffect(() => {
    charger()
    // Le nom complet de l'auteur, à défaut son identifiant.
    crmApi.getAssignableUsers()
      .then((r) => {
        const nomme = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username
        setNoms(new Map((r.data ?? []).map((u) => [u.username, nomme(u)])))
        setPersonnes(new Map((r.data ?? []).map((u) => [String(u.id), nomme(u)])))
      })
      .catch(() => {})
  }, [charger])

  const restaurer = async (v) => {
    const ok = await confirm({
      title: `Revenir à la version ${v.version} ?`,
      description: 'La règle reprend le nom, les réglages et l’état (activée ou désactivée) de cette version. La version actuelle reste dans l’historique.',
      confirmLabel: 'Revenir à cette version',
    })
    if (!ok) return
    try {
      await automationApi.restaurerVersion(v.id)
      toast.success('Version rétablie.')
      onRestaure?.()
      charger()
    } catch (e) { toastErreurNonAffichee(e, 'Retour impossible.') }
  }

  const utiles = versions && versionsUtiles(versions, regle)
  return (
    <div className="mt-2 rounded-lg border border-border bg-muted/30 p-3" data-testid="historique-regle">
      <EchecLecture erreur={echec} onRetry={charger} />
      {!echec && versions === null && <Spinner className="size-4 text-primary" />}
      {!echec && utiles?.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Aucune version précédente : cette règle n’a pas encore été modifiée.
        </p>
      )}
      {!echec && utiles?.length > 0 && (
        <ul className="flex flex-col gap-2">
          {utiles.map((v) => {
            const avant = v.snapshot ?? {}
            const condition = conditionEnMots(avant)
            return (
              <li key={v.id} className="flex flex-col gap-1 rounded-md border border-border bg-background p-2.5 text-xs">
                <span className="font-medium">
                  Version {v.version} · remplacée le {formatDateTime(v.date_creation)}
                  {v.auteur_username && ` par ${noms.get(v.auteur_username) ?? v.auteur_username}`}
                </span>
                <span>{avant.nom} ({avant.enabled ? 'activée' : 'désactivée'})</span>
                <span className="text-muted-foreground">
                  {libelleDeclencheur(avant)}{condition && ` : ${condition}`} → {libelleAction(avant)}
                </span>
                {detailAction(avant, personnes) && <span>{detailAction(avant, personnes)}</span>}
                <Button type="button" size="sm" variant="outline" className="min-h-11 self-start"
                  onClick={() => restaurer(v)}>
                  Revenir à cette version
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
