/* DT-24 — adresse `/ged?document=<id>` : ouvre le dossier du document et son
   aperçu ; `/ged?dossier=<id>` ouvre le dossier seul. Le serveur décide ce que l'on voit ; un document invisible se dit. */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import gedApi from '../../api/gedApi'
import { toast } from '../../ui'

/** Identifiants des dossiers à déplier au-dessus du dossier (`/3/5/8/`). */
const parents = (dossier) => String(dossier.path ?? '').split('/').filter(Boolean).map(Number)
  .filter((id) => id !== dossier.id)

export default function useDocumentCible({ ouvrirDossier, ouvrirApercu }) {
  const adresse = useSearchParams()[0]
  const seul = !adresse.get('document')
  const id = adresse.get('document') || adresse.get('dossier')
  const cible = `${seul ? 'dossier' : 'document'} ${id}` // le dossier 8 n'est pas le document 8
  const [faite, setFaite] = useState(null)
  useEffect(() => {
    if (!/^\d+$/.test(id ?? '') || faite === cible) return undefined
    let alive = true
    const lu = seul
      ? gedApi.getDossier(id).then(({ data }) => ({ dossier: data }))
      : gedApi.getDocument(id)
        .then(async ({ data: doc }) => ({ doc, dossier: (await gedApi.getDossier(doc.folder)).data }))
    lu
      .then(({ doc, dossier }) => {
        if (!alive) return
        setFaite(cible)
        ouvrirDossier(dossier, parents(dossier))
        if (doc) ouvrirApercu(doc)
      })
      .catch((err) => {
        if (!alive) return
        setFaite(cible)
        // 404 = supprimé ou hors de ses droits ; le reste est déjà dit (axios).
        if (err?.response?.status === 404) {
          toast.error(`Ce ${seul ? 'dossier' : 'document'} n'existe plus, ou vous n'y avez pas accès.`)
        }
      })
    return () => { alive = false }
  }, [id, seul, cible, faite, ouvrirDossier, ouvrirApercu])
}
