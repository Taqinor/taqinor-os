import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../../../ui/Dialog'
import SuiviClient from '../client/SuiviClient'
import { todayLocalIso } from '../../../lib/dateLocale'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'

/* « Ce que voit le client » — aperçu EN LECTURE SEULE de la page de suivi du
   client, lu sur GET chantiers/{id}/suivi-client/ (contrat
   chantier_suivi_client : liste blanche, jamais un prix). Les mots sont ceux
   servis (étapes dans les mots du client) ; rien n'est inventé : une donnée
   absente est dite absente. Aucun geste d'écriture.
   Rejeu P5 — la réponse est rendue par le MÊME composant que la page publique
   (`SuiviClient`) : l'aperçu ne peut plus dire autre chose que le client. */

/* PC5-04 — sur la page publique, le jour du passage vient de l'intervention du lien ; l'aperçu n'a
   pas de lien : il montre la page du lien de la PROCHAINE visite du chantier (ni faite, ni annulée,
   ni commencée). Une visite illisible n'empêche jamais l'aperçu. */
const A_VENIR = new Set(['a_preparer', 'prete', 'en_route'])
const prochaineVisite = (id) => Promise.resolve()
  .then(() => lireToutesLesPages((p) => installationsApi.getInterventions({ installation: id, date_from: todayLocalIso(), ...p })))
  .then((visites) => visites
    .filter((i) => i?.date_prevue >= todayLocalIso() && !i.annulee && !i.date_realisee && A_VENIR.has(i.statut))
    .sort((a, b) => a.date_prevue.localeCompare(b.date_prevue))[0] ?? null)
  .catch(() => null)

/* Les photos relues, lues par la SESSION de l'employé (le client n'a peut-être pas encore son lien) :
   chaque adresse servie devient une image locale. Une photo illisible est comptée et dite en mots,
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

/* Les pièces que la page du client montre et que l'aperçu ne peut pas ouvrir (`documents_sans_lien`,
   servi au bureau seul) : nommées sans lien, ou dites en une phrase quand le compte ne voit pas les prix. */
function avecPieces(suivi) {
  const { documents_sans_lien: tues, ...page } = suivi
  if (!tues) return { page, note: null }
  const pieces = (tues.documents ?? []).map((d) => ({ ...d, url: null }))
  return {
    page: { ...page, documents: [...pieces, ...(page.documents ?? [])] },
    note: tues.motif === 'montants_reserves'
      ? 'Le client trouve ici des documents qui portent des prix : ils ne s\'affichent pas avec votre profil.'
      : `Le client ${pieces.length > 1 ? 'les' : 'le'} télécharge dès qu'il a son lien de suivi.`,
  }
}

// Monté à l'ouverture (la fiche le rend quand on le demande) : chaque ouverture relit.
export default function ApercuClient({ id, ouvert = true, onFermer }) {
  const [etat, setEtat] = useState({ statut: 'chargement', suivi: null, visite: null })

  useEffect(() => {
    if (!ouvert) return undefined
    let vivant = true
    const adresses = []
    const liberer = () => adresses.splice(0).forEach((u) => URL.revokeObjectURL(u))
    const lecture = Promise.resolve().then(() => installationsApi.getSuiviClient(id))
      .then((r) => (vivant ? avecPhotos(r?.data ?? null, adresses) : { suivi: null, manquantes: 0 }))
    Promise.all([lecture, prochaineVisite(id)])
      .then(([lu, visite]) => {
        if (!vivant) liberer() // fermé pendant la lecture
        else setEtat({ statut: lu.suivi ? 'pret' : 'vide', visite, ...lu })
      })
      .catch((e) => { if (vivant) setEtat({ statut: e?.response?.status === 403 ? 'refus' : 'erreur', suivi: null }) })
    return () => { vivant = false; liberer() }
  }, [id, ouvert])

  const { page, note } = etat.statut === 'pret' ? avecPieces(etat.suivi) : {}
  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) onFermer?.() }}>
      <DialogContent showClose={false} className="chantiers-v2 ch-apercu">
        <DialogTitle className="ch-apercu__entete">Ce que voit le client</DialogTitle>
        <DialogDescription className="ch-apercu__aide">
          Lecture seule : la page de suivi telle que le client la lit. Aucun prix n&apos;y figure.
        </DialogDescription>
        {etat.statut === 'chargement' && <p className="ch-apercu__texte" role="status">Chargement de la page du client…</p>}
        {etat.statut === 'refus' && <p className="ch-apercu__texte" role="alert">Vous n&apos;avez pas accès à la page de suivi de ce chantier.</p>}
        {etat.statut === 'erreur' && <p className="ch-apercu__texte" role="alert">La page du client n&apos;a pas pu être chargée. Réessayez dans un instant.</p>}
        {etat.statut === 'vide' && <p className="ch-apercu__texte">Rien n&apos;est encore montré au client pour ce chantier.</p>}
        {etat.statut === 'pret' && <SuiviClient suivi={page} niveauTitre={3} noteDocuments={note}
          intervention={etat.visite} arrivee={etat.visite?.statut === 'en_route' ? { en_route: true } : null} />}
        {etat.statut === 'pret' && etat.manquantes > 0 && <p className="ch-apercu__texte" role="status">
          {etat.manquantes > 1 ? `${etat.manquantes} photos n'ont pas pu être chargées ici.` : "Une photo n'a pas pu être chargée ici."}</p>}
        <div className="ch-apercu__pied">
          <button type="button" className="ch-apercu__fermer" onClick={() => onFermer?.()}>Fermer l&apos;aperçu</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
