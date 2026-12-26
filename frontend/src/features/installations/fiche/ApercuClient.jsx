import { useEffect, useRef, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../../../ui/Dialog'
import SuiviClient from '../client/SuiviClient'

/* « Ce que voit le client » — aperçu EN LECTURE SEULE de la page de suivi du
   client, lu sur GET chantiers/{id}/suivi-client/ (contrat
   chantier_suivi_client : liste blanche, jamais un prix). Les mots sont ceux
   servis (étapes dans les mots du client) ; rien n'est inventé : une donnée
   absente est dite absente. Aucun geste d'écriture.
   Rejeu P5 — la réponse est rendue par le MÊME composant que la page publique
   (`SuiviClient`) : l'aperçu ne peut plus dire autre chose que le client. Le prochain
   passage vient de la même réponse (`prochain_passage`). */

/* ACHT1963 — les photos relues, lues dès l'ouverture à leur adresse signée (dix minutes ; le client n'a
   peut-être pas encore son lien) : chacune devient une image locale, visible au-delà. Une photo illisible est comptée et dite en mots,
   jamais montrée cassée. `adresses` reçoit les images à libérer à la fermeture. */
async function avecPhotos(suivi, adresses) {
  if (!Array.isArray(suivi?.nouvelles)) return { suivi, manquantes: 0 }
  const lues = await Promise.allSettled(suivi.nouvelles.map(async (n) => {
    if (n?.type !== 'photo' || !n.photo_url) return n
    const { data } = await installationsApi.getPhotoApercuClient(n.photo_url)
    adresses.push(URL.createObjectURL(data))
    return { ...n, photo_url: adresses.at(-1) }
  }))
  return {
    suivi: { ...suivi, nouvelles: lues.filter((l) => l.status === 'fulfilled').map((l) => l.value) },
    manquantes: lues.filter((l) => l.status === 'rejected').length,
  }
}

// Monté à l'ouverture (la fiche le rend quand on le demande) : chaque ouverture relit.
export default function ApercuClient({ id, ouvert = true, onFermer }) {
  const [etat, setEtat] = useState({ statut: 'chargement', suivi: null })
  // Ouvert sans `DialogTrigger` : à la fermeture, le focus revient à ce qui l'avait à l'ouverture (le bouton de la fiche).
  const ouvreur = useRef(null)

  useEffect(() => {
    if (!ouvert) return undefined
    let vivant = true
    const adresses = []
    const liberer = () => adresses.splice(0).forEach((u) => URL.revokeObjectURL(u))
    Promise.resolve().then(() => installationsApi.getSuiviClient(id))
      .then((r) => (vivant ? avecPhotos(r?.data ?? null, adresses) : { suivi: null, manquantes: 0 }))
      .then((lu) => {
        if (!vivant) liberer() // fermé pendant la lecture
        else setEtat({ statut: lu.suivi ? 'pret' : 'vide', ...lu })
      })
      .catch((e) => { if (vivant) setEtat({ statut: e?.response?.status === 403 ? 'refus' : 'erreur', suivi: null }) })
    return () => { vivant = false; liberer() }
  }, [id, ouvert])

  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) onFermer?.() }}>
      <DialogContent showClose={false} className="chantiers-v2 ch-apercu"
        onOpenAutoFocus={() => { ouvreur.current = document.activeElement }}
        onCloseAutoFocus={(e) => { e.preventDefault(); ouvreur.current?.focus?.() }}>
        <DialogTitle className="ch-apercu__entete">Ce que voit le client</DialogTitle>
        <DialogDescription className="ch-apercu__aide">
          Lecture seule : la page de suivi telle que le client la lit. Aucun prix n&apos;y figure.
        </DialogDescription>
        {etat.statut === 'chargement' && <p className="ch-apercu__texte" role="status">Chargement de la page du client…</p>}
        {etat.statut === 'refus' && <p className="ch-apercu__texte" role="alert">Vous n&apos;avez pas accès à la page de suivi de ce chantier.</p>}
        {etat.statut === 'erreur' && <p className="ch-apercu__texte" role="alert">La page du client n&apos;a pas pu être chargée. Réessayez dans un instant.</p>}
        {etat.statut === 'vide' && <p className="ch-apercu__texte">Rien n&apos;est encore montré au client pour ce chantier.</p>}
        {etat.statut === 'pret' && <SuiviClient suivi={etat.suivi} niveauTitre={3} />}
        {etat.statut === 'pret' && etat.manquantes > 0 && <p className="ch-apercu__texte" role="status">
          {etat.manquantes > 1 ? `${etat.manquantes} photos n'ont pas pu être chargées ici.` : "Une photo n'a pas pu être chargée ici."}</p>}
        <div className="ch-apercu__pied">
          <button type="button" className="ch-apercu__fermer" onClick={() => onFermer?.()}>Fermer l&apos;aperçu</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
