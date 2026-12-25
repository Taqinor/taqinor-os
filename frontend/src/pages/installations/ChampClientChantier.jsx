import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Button, FormField, Input } from '../../ui'
import crmApi from '../../api/crmApi'
import { updateInstallation } from '../../features/installations/store/installationsSlice'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { frenchError } from '../../lib/frenchError'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { SelectClient } from '../ventes/ElementsListeVentes'

/* APOD11 — le client d'un chantier CLÔTURÉ, changeable par le seul Directeur. Le PATCH
   ne porte que `client` : le serveur répond par le refus marqué, le dialogue commun
   (intercepteur de `api/axios.js`) demande « Passer outre », puis la fiche est relue.
   L'équipe, et tout chantier non clôturé, gardent le champ en lecture. */
export default function ChampClientChantier({ installation, onSaved }) {
  const dispatch = useDispatch()
  const offert = useEstDirecteur() && !!installation.cloture_verrouillee
  const [clients, setClients] = useState([])
  const [choix, setChoix] = useState(null)
  const [busy, setBusy] = useState(false)
  const [refus, setRefus] = useState(null)
  useEffect(() => {
    if (offert) lireToutesLesPages((p) => crmApi.getClients(p)).then(setClients).catch(() => {})
  }, [offert])
  if (!offert) {
    return (
      <FormField label="Client" htmlFor="ch-cli">
        <Input id="ch-cli" value={installation.client_nom ?? '—'} readOnly />
      </FormField>
    )
  }
  const actuel = installation.client == null ? '' : String(installation.client)
  const valeur = choix ?? actuel
  // Le client en place reste lisible tant que la liste n'est pas arrivée.
  const liste = !actuel || clients.some((c) => String(c.id) === actuel)
    ? clients : [{ id: installation.client, nom: installation.client_nom ?? '—' }, ...clients]
  const enregistrer = async () => {
    setBusy(true)
    setRefus(null)
    try {
      await dispatch(updateInstallation({ id: installation.id, data: { client: Number(valeur) } })).unwrap()
      setChoix(null)
      await onSaved?.()
    } catch (err) {
      // Refus du serveur dit ici, en français ; le choix saisi est gardé. Un 409 marqué
      // n'arrive ici qu'après « Annuler » du dialogue commun : rien à dire (APOD12).
      if (err?.passe_outre !== 'directeur') setRefus(frenchError(err, 'Changement de client impossible.'))
    } finally { setBusy(false) }
  }
  return (
    <FormField label="Client" htmlFor="ch-cli" hint="Client modifiable par vous seul, en passe-outre inscrit au journal.">
      <SelectClient id="ch-cli" clients={liste} value={valeur} onValueChange={setChoix} disabled={busy} />
      {refus && <p role="alert" className="mt-1 text-xs text-destructive">{refus}</p>}
      {valeur !== actuel && <Button size="sm" className="mt-2" loading={busy} onClick={enregistrer}>Enregistrer le client</Button>}
    </FormField>
  )
}
