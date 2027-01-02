/* DT-24 — adresse `/ged?document=<id>` : ouvre le dossier du document et son
   aperçu. Le serveur décide ce que l'on voit ; un document invisible se dit. */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import gedApi from '../../api/gedApi'
import { toast } from '../../ui'

/** Identifiants des dossiers à déplier au-dessus du dossier (`/3/5/8/`). */
const parents = (dossier) => String(dossier.path ?? '').split('/').filter(Boolean).map(Number)
  .filter((id) => id !== dossier.id)

export default function useDocumentCible({ ouvrirDossier, ouvrirApercu }) {
  const id = useSearchParams()[0].get('document')
  const [faite, setFaite] = useState(null)
  useEffect(() => {
    if (!/^\d+$/.test(id ?? '') || faite === id) return undefined
    let alive = true
    gedApi.getDocument(id)
      .then(async ({ data: doc }) => ({ doc, dossier: (await gedApi.getDossier(doc.folder)).data }))
      .then(({ doc, dossier }) => {
        if (!alive) return
        setFaite(id)
        ouvrirDossier(dossier, parents(dossier))
        ouvrirApercu(doc)
      })
      .catch((err) => {
        if (!alive) return
        setFaite(id)
        // 404 = supprimé ou hors de ses droits ; le reste est déjà dit (axios).
        if (err?.response?.status === 404) toast.error("Ce document n'existe plus, ou vous n'y avez pas accès.")
      })
    return () => { alive = false }
  }, [id, faite, ouvrirDossier, ouvrirApercu])
}
