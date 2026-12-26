import { useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { telHref } from '../../../lib/contactLinks'
import { errorMessageFrom } from '../../../lib/toast'
import { normalizePhoneE164 } from '../../../lib/format'
import { ecritureOuverte } from '../ecritures'

/* Peut-on contacter ce client depuis la fiche ? UNE réponse pour toute la fiche (carte
   du client, Aperçu, prochaine action, photos), lue dans le chantier lui-même :
   `client_site.peut_appeler` et `client_site.motif`, servis à TOUS les profils (P46-01).
   Aucun numéro n'est servi pour une personne opposée, bureau compris (ACHT1923) : c'est le
   motif, pas le numéro, qui garde alors les boutons à l'écran, éteints (`present`).
   Seul `peut_appeler: true` ouvre un geste. Refus : motif dit tel quel, Directeur compris
   (pas de passe-outre), sans renvoi vers un autre écran (T8-1). Clé absente : tout est fermé.
   `whatsapp` est un GESTE : le lien est demandé au serveur à l'appui (`lien-whatsapp`), qui le
   refuse si le client s'est opposé depuis l'ouverture de la fiche ; tout se ferme alors. */
export const PANNE_CONTACT = 'Vérification du contact impossible : rouvrez la fiche pour réessayer.'
export const PAS_WHATSAPP = 'Ce numéro n’est pas un numéro WhatsApp valide.'
const PANNE_LIEN = 'WhatsApp n’a pas pu s’ouvrir. Réessayez.'

const texte = (v) => (typeof v === 'string' ? v.trim() : '') || null

// L'onglet s'ouvre dans l'appui même (Safari bloque une ouverture posée après une attente).
async function ouvrirWhatsapp(id) {
  const onglet = window.open('', '_blank')
  if (onglet) onglet.opener = null
  try {
    const { data } = await installationsApi.getLienWhatsappChantier(id, '')
    if (!data?.wa_url) throw new Error('lien vide')
    if (onglet) onglet.location.href = data.wa_url
    else window.open(data.wa_url, '_blank', 'noopener')
  } catch (err) {
    onglet?.close()
    throw err
  }
}

export default function useContactClient(installation, actif = true) {
  const site = installation?.client_site
  const tel = texte(site?.telephone)
  // Réponse au dernier appui ; une fiche relue repart de ce qu'elle sert.
  const [echec, setEchec] = useState(null)
  const dernier = echec?.site === site ? echec : null
  // Droit servi (`ecritures.lien_whatsapp`) : fermé, « WhatsApp » n'est pas proposé.
  const ecrire = ecritureOuverte(installation, 'lien_whatsapp')
  const ferme = { present: Boolean(tel), ecrire, appeler: null, whatsapp: null, motif: null, refus: null }
  if (!actif) return ferme
  const motif = texte(site?.motif) ?? (dernier?.refuse ? dernier.phrase : null)
  if (motif) return { ...ferme, present: true, motif, refus: motif }
  if (!tel) return ferme
  if (site.peut_appeler !== true) return { ...ferme, motif: PANNE_CONTACT }
  const appeler = telHref(tel)
  if (!ecrire) return { ...ferme, appeler }
  if (!normalizePhoneE164(tel)) return { ...ferme, appeler, motif: PAS_WHATSAPP }
  const whatsapp = () => {
    setEchec(null)
    return ouvrirWhatsapp(installation.id).catch((err) => setEchec({
      site, refuse: err?.response?.status === 409, phrase: errorMessageFrom(err, PANNE_LIEN) }))
  }
  return { ...ferme, appeler, whatsapp, motif: dernier?.phrase ?? null }
}
