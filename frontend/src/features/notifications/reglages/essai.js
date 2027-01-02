import notificationsApi from '../../../api/notificationsApi'

const ATTENTE_MS = 20_000

/* Vrai si le service worker dit « affiché ici » avant la fin de l'attente. */
function arrivee(envoi) {
  const sw = navigator.serviceWorker
  let ecoute
  let minuterie
  const recu = new Promise((resolve) => {
    ecoute = (e) => { if (e.data?.type === 'ESSAI_ARRIVE') resolve(true) }
    sw.addEventListener('message', ecoute)
  })
  const trop = () => new Promise((resolve) => {
    minuterie = setTimeout(() => resolve(false), ATTENTE_MS)
  })
  return envoi()
    .then(({ data }) => (data.etat === 'parti'
      ? Promise.race([recu, trop()]).then((ici) => ({ ...data, ici })) : data))
    .finally(() => { clearTimeout(minuterie); sw.removeEventListener('message', ecoute) })
}

/* NT-43 — « M'envoyer un essai » : une phrase qui dit ce qui s'est vraiment passé. */
export async function essayer(canal, adresse) {
  if (canal === 'email') {
    const { data } = await notificationsApi.essai('email')
    return data.etat === 'parti'
      ? `Essai envoyé à ${adresse}. S’il n’arrive pas, regardez dans les indésirables.`
      : `L’essai n’est pas parti : ${data.motif}.`
  }
  const reg = await navigator.serviceWorker.getRegistration()
  const abonnement = await reg?.pushManager.getSubscription()
  const res = await arrivee(() => notificationsApi.essai('push', abonnement?.endpoint || ''))
  if (res.etat !== 'parti') return `L’essai n’est pas parti : ${res.motif}.`
  return res.ici
    ? 'Essai arrivé sur cet appareil. Si vous ne l’avez pas vu, vérifiez le mode « Ne pas déranger ».'
    : 'L’essai est parti, mais cet appareil ne l’a pas reçu. Coupez puis réactivez, et recommencez.'
}
