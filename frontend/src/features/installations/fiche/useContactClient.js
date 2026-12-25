import { telHref, waHref } from '../../../lib/contactLinks'

/* Peut-on contacter ce client depuis la fiche ? UNE réponse pour toute la fiche (carte
   du client, Aperçu, prochaine action, photos), lue dans le chantier lui-même :
   `client_site.peut_appeler` et `client_site.motif`, servis à TOUS les profils (P46-01).
   Le numéro peut rester servi au bureau pour une personne opposée : il n'autorise rien,
   seul `peut_appeler: true` ouvre un geste. Refus : motif dit tel quel, Directeur compris
   (pas de passe-outre), sans renvoi vers un autre écran (T8-1). Clé absente : tout est fermé. */
export const PANNE_CONTACT = 'Vérification du contact impossible : rouvrez la fiche pour réessayer.'
export const PAS_WHATSAPP = 'Ce numéro n’est pas un numéro WhatsApp valide.'

const texte = (v) => (typeof v === 'string' ? v.trim() : '') || null

export default function useContactClient(installation, actif = true) {
  const site = installation?.client_site
  const tel = texte(site?.telephone)
  const ferme = { present: Boolean(tel), appeler: null, whatsapp: null, motif: null, refus: null }
  if (!actif) return ferme
  const motif = texte(site?.motif)
  if (motif) return { ...ferme, motif, refus: motif }
  if (!tel) return ferme
  if (site.peut_appeler !== true) return { ...ferme, motif: PANNE_CONTACT }
  const whatsapp = waHref(tel)
  return { ...ferme, appeler: telHref(tel), whatsapp, motif: whatsapp ? null : PAS_WHATSAPP }
}
