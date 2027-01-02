import { useState } from 'react'
import { Button, Input } from '../../../ui'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui/confirm'
import { getApiError } from '../../../lib/apiError'
import useDroitMetier from '../../sav/useDroitMetier'

/* Le CIN du client, saisi depuis la fiche du lead. Il vit sur la SEULE fiche
   Client liée (`Client.cin`, celle que le contrat imprime) : ce composant la
   lit à l'ouverture (jamais au montage du rail : une requête et une donnée
   personnelle de moins par fiche ouverte) et l'écrit par PATCH. Aucun champ
   CIN sur le lead. Sans `client_pii_voir` le serveur masque ET verrouille le
   CIN : le geste n'est pas proposé. */
const FORMAT_CIN = /^[A-Za-z]{1,2}\d{4,8}$/

export default function CinClientLie({ clientId, peutModifier = true }) {
  const voitPii = useDroitMetier('client_pii_voir')
  const [ouvert, setOuvert] = useState(false)
  const [entreprise, setEntreprise] = useState(false)
  const [cin, setCin] = useState('')
  const [busy, setBusy] = useState(false)
  const [erreur, setErreur] = useState('')

  if (!clientId || !voitPii) return null

  const ouvrir = async () => {
    setBusy(true); setErreur('')
    try {
      const { data } = await crmApi.getClient(clientId)
      setEntreprise(data?.type_client === 'entreprise')
      setCin(data?.cin || '')
      setOuvert(true)
    } catch (err) {
      toast.error(getApiError(err, 'Lecture de la fiche client impossible.').message)
    } finally {
      setBusy(false)
    }
  }

  const enregistrer = async () => {
    setBusy(true); setErreur('')
    try {
      await crmApi.patchClient(clientId, { cin: cin.trim() || null }, { suppressErrorToast: true })
      toast.success('CIN enregistré sur la fiche client.')
      setOuvert(false)
    } catch (err) {
      const { message, fieldErrors } = getApiError(err, 'Enregistrement du CIN impossible.')
      setErreur(fieldErrors?.cin || message)
    } finally {
      setBusy(false)
    }
  }

  if (!ouvert) {
    return (
      <Button type="button" size="sm" variant="outline" data-testid="lw-cin-ouvrir"
        disabled={busy || !peutModifier} onClick={ouvrir}>
        CIN du client
      </Button>
    )
  }
  if (entreprise) {
    return (
      <p className="w-full text-xs text-muted-foreground" role="status" data-testid="lw-cin-entreprise">
        Ce client est une société : pas de CIN, son ICE se saisit dans la fiche du lead.
      </p>
    )
  }
  const inhabituel = cin.trim() && !FORMAT_CIN.test(cin.trim())
  return (
    <div className="w-full space-y-1" data-testid="lw-cin-panneau">
      <label htmlFor="lw-cin" className="text-xs font-semibold">CIN du client</label>
      <div className="flex flex-wrap items-center gap-2">
        <Input id="lw-cin" className="max-w-[12rem]" value={cin} placeholder="ex : BK123456"
          aria-invalid={erreur ? 'true' : undefined} aria-describedby={erreur ? 'lw-cin-erreur' : undefined}
          onChange={(e) => setCin(e.target.value)} />
        <Button type="button" size="sm" disabled={busy} onClick={enregistrer} data-testid="lw-cin-enregistrer">
          Enregistrer
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setOuvert(false)}>
          Annuler
        </Button>
      </div>
      {inhabituel && !erreur && (
        <p className="text-xs text-warning" data-testid="lw-cin-avertissement">
          Le format CIN paraît inhabituel — vérifiez la saisie.
        </p>
      )}
      {erreur && (
        <p id="lw-cin-erreur" role="alert" className="text-xs text-danger" data-testid="lw-cin-erreur">{erreur}</p>
      )}
    </div>
  )
}
