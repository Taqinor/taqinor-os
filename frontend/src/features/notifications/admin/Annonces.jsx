import { useEffect, useState } from 'react'
import notificationsApi from '../../../api/notificationsApi'
import { useIsAdmin } from '../../../hooks/useHasPermission'
import { Button, Card, CardContent, Spinner, toast } from '../../../ui'
import useConfirmationPosee from '../useConfirmationPosee'
import PasCharge from './PasCharge'
import { toastErreurNonAffichee } from '../../../lib/toast'
import toutesLesPages from '../../../pages/parametres/toutesLesPages'
import FormulaireAnnonce from './FormulaireAnnonce'
import LigneAnnonce from './LigneAnnonce'

// Au téléphone, vingt annonces repoussaient les réglages cinq écrans plus bas.
const D_ABORD = 5

/* XKB5 — annonces internes (Paramètres › Notifications). */
export default function AnnoncesPanel({ idTitre }) {
  const estAdmin = useIsAdmin()
  const { confirm, confirmDelete } = useConfirmationPosee()
  const [annonces, setAnnonces] = useState([])
  const [loading, setLoading] = useState(true)
  const [panne, setPanne] = useState(false)
  const [toutes, setToutes] = useState(false)

  const lire = () => toutesLesPages((params) => notificationsApi.getAnnonces(params))
    .then((rows) => { setAnnonces(rows); setPanne(false) })
    .catch((err) => {
      console.warn('AnnoncesPanel.lire : échec', err)
      setPanne(true)
      toastErreurNonAffichee(err, 'Chargement des annonces impossible.')
    })
    .finally(() => setLoading(false))
  // Lecture au montage.
  useEffect(() => { lire() }, [])

  const publier = async (a, dire) => {
    dire('Un instant…')
    try {
      const { nombre } = (await notificationsApi.nombreDestinatairesAnnonce(a.id)).data
      if (!nombre) { toast.error('Personne ne correspond à cette cible : rien à publier.'); return }
      const oui = await confirm({
        title: `Publier à ${nombre} ${nombre > 1 ? 'personnes' : 'personne'} ?`,
        confirmLabel: 'Publier', cancelLabel: 'Annuler', destructive: false,
      })
      if (!oui) return
    } catch (e) { toastErreurNonAffichee(e, 'Publication impossible.'); return }
    dire('Publication en cours…')
    try { await notificationsApi.publierAnnonce(a.id); toast.success('Annonce publiée.'); await lire() }
    catch (e) { toastErreurNonAffichee(e, 'Publication impossible.') }
  }
  const supprimer = async (a) => {
    if (!await confirmDelete({ title: `Supprimer l'annonce « ${a.titre} » ?` })) return
    try { await notificationsApi.deleteAnnonce(a.id); lire() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  return (
    <Card role="group" aria-label="Annonces internes" className="mb-4"><CardContent className="pt-4 sm:pt-5">
      <h3 className="mb-3 text-lg font-semibold">Annonces internes</h3>
      <div className="mb-4">
        <FormulaireAnnonce idTitre={idTitre} estAdmin={estAdmin} onEnregistree={lire} />
      </div>
      {loading ? <Spinner /> : panne ? (
        <PasCharge texte="Les annonces n’ont pas pu être chargées."
                   reessayer={() => { setLoading(true); lire() }} />
      ) : annonces.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune annonce.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {(toutes ? annonces : annonces.slice(0, D_ABORD)).map((a) => (
            <LigneAnnonce key={a.id} annonce={a} estAdmin={estAdmin}
                          onPublier={publier} onSupprimer={supprimer} onChangee={lire} />
          ))}
        </ul>
      )}
      {!toutes && annonces.length > D_ABORD && (
        <Button variant="ghost" className="mt-2 min-h-11 px-0 text-info" onClick={() => setToutes(true)}>
          Voir les autres annonces
        </Button>
      )}
    </CardContent></Card>
  )
}
