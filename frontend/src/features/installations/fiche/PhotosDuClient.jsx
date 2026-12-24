import { useCallback, useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import { errorMessageFrom } from '../../../lib/toast'
import PhotoServie from './PhotoServie'
import { dateCourte } from './dates'

/* ACHT1903 (D-CHL5-4) — les photos que le technicien a choisies pour le client,
   relues par le bureau (contrat intervention_photos_client.json, routes
   chantiers/{id}/photos-client/). Seule une photo ACCEPTÉE paraît sur la page
   du client. Rien ne part tout seul : « Prévenir le client » montre le message,
   puis ouvre WhatsApp par le lien que le serveur bâtit derrière la règle de
   contact (409 dit en clair). Aucune photo proposée, ou lecture refusée : rien.
   `actif` faux (compte sans ce droit de lecture) : aucune lecture, rien. */

const ETATS = { choisie: 'à relire', acceptee: 'visible par le client', retiree: 'retirée' }
const LIEN_EXPIRE = 'Le lien de suivi envoyé au client a expiré : il ne pourrait pas voir ces photos. '
  + 'Il reste ouvert jusqu’au lendemain de l’intervention.'
const PANNE = 'Le message n’a pas pu être préparé. Vérifiez la connexion puis réessayez.'

// L'intervention la plus récente qui porte une photo acceptée : c'est son lien
// de suivi qui est encore ouvert, s'il en reste un.
const derniereIntervention = (photos) => [...photos]
  .sort((a, b) => String(b.jour || '').localeCompare(String(a.jour || '')))[0]?.intervention ?? null

export default function PhotosDuClient({ id, client = null, actif = true, refusContact = null }) {
  const [donnees, setDonnees] = useState(null)
  const [occupe, setOccupe] = useState(null)
  const [refus, setRefus] = useState(null)
  const [apercu, setApercu] = useState(null)

  // Désactivé : l'état affiché est effacé pendant le rendu.
  if (!actif && (donnees !== null || refus !== null || apercu !== null)) {
    setDonnees(null)
    setRefus(null)
    setApercu(null)
  }

  const lire = useCallback(() => Promise.resolve()
    .then(() => installationsApi.getPhotosClientChantier(id))
    .then((r) => r?.data ?? null)
    .catch(() => null), [id])
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    lire().then((d) => { if (vivant) setDonnees(d) })
    return () => { vivant = false }
  }, [lire, actif])

  const photos = Array.isArray(donnees?.photos) ? donnees.photos : []
  if (!actif || photos.length === 0) return null
  const peutRelire = donnees.peut_relire === true
  const acceptees = photos.filter((p) => p.etat === 'acceptee')
  const aRelire = photos.filter((p) => p.etat === 'choisie').length

  const relire = async (photo, decision) => {
    setOccupe(photo.id)
    setRefus(null)
    try {
      const r = await installationsApi.relirePhotoClient(id, photo.id, decision)
      if (r?.data) setDonnees((d) => ({ ...d, photos: d.photos.map((p) => (p.id === photo.id ? { ...p, ...r.data } : p)) }))
    } catch (err) {
      setRefus(errorMessageFrom(err, 'La décision n’a pas pu être enregistrée. Réessayez.'))
    } finally {
      setOccupe(null)
    }
  }

  const prevenir = async () => {
    setOccupe('message')
    setRefus(null)
    try {
      const { data: lien } = await installationsApi.getLienClientIntervention(derniereIntervention(acceptees))
      // Un lien expiré ne montrerait rien au client : on le demande au serveur, on ne le devine pas.
      const ouvert = await installationsApi.getInterventionPubliqueSilencieuse(lien.token)
        .then(() => true).catch((e) => { if (e?.response?.status === 404) return false; throw e })
      if (!ouvert) { setRefus(LIEN_EXPIRE); return }
      const message = `Bonjour, de nouvelles photos de votre chantier sont sur votre page de suivi : ${lien.url}`
      const { data } = await installationsApi.getLienWhatsappChantier(id, message)
      setApercu({ message, url: null, wa_url: data?.wa_url ?? '' })
    } catch (err) {
      setRefus(errorMessageFrom(err, PANNE))
    } finally {
      setOccupe(null)
    }
  }

  return (
    <section className="ch-photos-client" aria-label="Photos pour le client">
      <div className="ch-photos-client__tete">
        <h3 className="ch-photos-client__titre">Photos pour le client</h3>
        <span className="ch-photos-client__compte">
          {aRelire ? `${aRelire} à relire` : `${acceptees.length} visible${acceptees.length > 1 ? 's' : ''} par le client`}
        </span>
        {peutRelire && acceptees.length > 0 ? (
          <button type="button" className="ch-photos-client__prevenir" disabled={occupe !== null || Boolean(refusContact)} onClick={prevenir}>
            {occupe === 'message' ? 'Préparation du message…' : 'Prévenir le client'}
          </button>
        ) : null}
      </div>
      <ul className="ch-photos-client__liste">
        {photos.map((p) => {
          const jour = dateCourte(p.jour)
          const nom = ['Photo', jour ? `du ${jour}` : null, p.choisie_par ? `choisie par ${p.choisie_par}` : null].filter(Boolean).join(' ')
          return (
            <li key={p.id} data-etat={p.etat}>
              <PhotoServie src={p.url} alt={nom} lien={`Voir en grand : ${nom}`} />
              <span className="ch-photos-client__etat" title={p.relue_par ? `Relue par ${p.relue_par}` : undefined}>
                {ETATS[p.etat] ?? 'état à renseigner'}
              </span>
              {peutRelire ? (
                <span className="ch-photos-client__gestes">
                  {p.etat !== 'acceptee' ? (
                    <button type="button" disabled={occupe !== null} aria-label={`Accepter : ${nom}`}
                      onClick={() => relire(p, 'accepter')}>Accepter</button>
                  ) : null}
                  {p.etat !== 'retiree' ? (
                    <button type="button" disabled={occupe !== null} aria-label={`Retirer : ${nom}`}
                      onClick={() => relire(p, 'retirer')}>Retirer</button>
                  ) : null}
                </span>
              ) : null}
            </li>
          )
        })}
      </ul>
      {peutRelire && acceptees.length > 0 && refusContact ? <p role="status" className="ch-client__motif">{refusContact}</p> : null}
      {refus ? <p role="alert" className="ch-fiche__refus">{refus}</p> : null}
      {apercu ? (
        <ApercuWhatsAppDialog apercu={apercu} titre={client ? `Prévenir ${client}` : 'Prévenir le client'}
          description="Rien n’est encore envoyé : relisez le message, puis envoyez-le vous-même dans WhatsApp."
          libelleAnnuler="Ne pas prévenir" onFermer={() => setApercu(null)}
          onOuvrir={() => { window.open(apercu.wa_url, '_blank', 'noopener'); setApercu(null) }} />
      ) : null}
    </section>
  )
}
