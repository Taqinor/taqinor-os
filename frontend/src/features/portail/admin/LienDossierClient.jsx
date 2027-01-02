import { useEffect, useState } from 'react'
import portailApi from '../../../api/portailApi'
import { useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import { formatDate } from '../../../lib/format'
import { Button, Input, toast } from '../../../ui'

/* PT-24 (D-PP-24) — au bureau, sur la fiche du client : le lien « Votre dossier ». La
   page montre des montants : réservée aux responsables et au Directeur, comme au serveur. */
export default function LienDossierClient({ clientId }) {
  const permis = useIsAdminOrResponsable()
  const [lien, setLien] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    if (!permis) return undefined
    let vivant = true
    portailApi.dossier.lien(clientId)
      .then((r) => { if (vivant) setLien(r.data) })
      .catch(() => { if (vivant) setLien(null) })
    return () => { vivant = false }
  }, [clientId, permis])

  if (!permis || !lien) return null

  const faire = async (geste, echec) => {
    setEnvoi(true)
    try { await geste() } catch (err) { toast.error(err?.response?.data?.detail ?? echec) } finally { setEnvoi(false) }
  }
  const copier = (texte, dit) => navigator.clipboard.writeText(texte)
    .then(() => toast.success(dit), () => toast.error('Copie impossible : sélectionnez le lien.'))
  const ouvrir = () => faire(async () => {
    setLien((await portailApi.dossier.ouvrirLien(clientId)).data)
  }, "Le lien n'a pas pu être créé.")
  const fermer = () => faire(async () => {
    await portailApi.dossier.fermerLien(clientId)
    setLien({ url: null, message: null, expire_le: null })
  }, "Le lien n'a pas pu être fermé.")

  return (
    <section className="mb-4 flex flex-col gap-2 rounded-lg border border-border p-3 text-sm" aria-label="Lien Votre dossier">
      <h4 className="font-medium">Lien « Votre dossier »</h4>
      <p className="text-muted-foreground">
        {lien.url
          ? `Ouvert jusqu'au ${formatDate(lien.expire_le)}. Toute personne qui a ce lien voit les factures et les documents du client.`
          : "Une page sans mot de passe où le client lit ses factures et ses documents, et annonce son virement. Aucun lien n'est ouvert."}
      </p>
      {lien.url && <Input readOnly aria-label="Lien à envoyer au client" value={lien.url} onFocus={(e) => e.target.select()} />}
      <div className="flex flex-wrap gap-2">
        {lien.url && <Button size="sm" onClick={() => copier(lien.message, 'Message copié, avec le lien')}>Copier le message</Button>}
        {lien.url && <Button size="sm" variant="outline" onClick={() => copier(lien.url, 'Lien copié')}>Copier le lien seul</Button>}
        <Button size="sm" variant="outline" disabled={envoi} onClick={ouvrir}>
          {lien.url ? 'Prolonger de 30 jours' : 'Créer le lien'}
        </Button>
        {lien.url && <Button size="sm" variant="ghost" disabled={envoi} onClick={fermer}>Fermer le lien</Button>}
      </div>
    </section>
  )
}
