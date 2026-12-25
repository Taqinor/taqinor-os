import { useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import { errorMessageFrom } from '../../../lib/toast'
import { dateLongue } from './dates'

/* Prochaine action « Confirmer la pose avec … » : le bouton « Envoyer le rappel
   par WhatsApp » prépare le message, le montre, puis ouvre WhatsApp. Rien ne
   part tout seul. Le lien WhatsApp est bâti par le serveur derrière la règle de
   contact (un client opposé est refusé en clair, 409). La page de suivi du
   client (là où il confirme la date, ACHT1902) est jointe quand la pose
   planifiée en a une ; sinon le client répond simplement au message. */

const poseDuJour = (interventions, jour) => (interventions ?? []).find((i) => i
  && i.type_intervention === 'pose' && !i.annulee && String(i.date_prevue ?? '').slice(0, 10) === jour)

export default function useRappelPose({ installation, date }) {
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState(null)
  const [apercu, setApercu] = useState(null)
  const jour = String(date ?? '').slice(0, 10)

  const rappeler = async () => {
    if (occupe) return
    if (!dateLongue(jour)) { setRefus('Aucune date de pose à rappeler : fixez-la d’abord dans le planning.'); return }
    setOccupe(true)
    setRefus(null)
    try {
      const pose = poseDuJour(installation.interventions, jour)
      const url = pose ? await installationsApi.getLienClientIntervention(pose.id)
        .then((r) => r?.data?.url || null).catch(() => null) : null
      const message = `Bonjour, la pose de votre installation solaire est prévue le ${dateLongue(jour)}. `
        + (url ? `Merci de confirmer cette date sur votre page de suivi : ${url}`
          : 'Merci de nous répondre ici pour confirmer cette date.')
      const { data } = await installationsApi.getLienWhatsappChantier(installation.id, message)
      setApercu({ message, url: null, wa_url: data?.wa_url ?? '' })
    } catch (err) {
      setRefus(errorMessageFrom(err, 'Le message n’a pas pu être préparé. Vérifiez la connexion puis réessayez.'))
    } finally {
      setOccupe(false)
    }
  }

  const client = installation.client_site?.nom || installation.client_nom || null
  const dialogue = apercu ? (
    <ApercuWhatsAppDialog apercu={apercu} titre={client ? `Rappeler la pose à ${client}` : 'Rappeler la pose au client'}
      description="Rien n’est encore envoyé : relisez le message, puis envoyez-le vous-même dans WhatsApp."
      libelleAnnuler="Ne pas envoyer" onFermer={() => setApercu(null)}
      onOuvrir={() => { window.open(apercu.wa_url, '_blank', 'noopener'); setApercu(null) }} />
  ) : null
  return { rappeler, occupe, refus, dialogue }
}
