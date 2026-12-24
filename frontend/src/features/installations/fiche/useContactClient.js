import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { useEstTechnicien, useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import { telHref, waHref } from '../../../lib/contactLinks'
import { errorMessageFrom } from '../../../lib/toast'
import useDroitMetier from '../../sav/useDroitMetier'

/* Peut-on contacter ce client depuis la fiche ? UNE réponse pour toute la fiche (carte
   du client, Aperçu, prochaine action, photos), et c'est celle du SERVEUR. Le bureau
   reçoit le numéro même quand la personne a demandé à ne plus être contactée : le
   numéro seul n'autorise donc rien, on attend le lien gardé (`lien-whatsapp`) ou son
   refus (409, motif dit tel quel, Directeur compris : pas de passe-outre). Seul le
   Technicien ne reçoit le numéro que si la personne est joignable (serveur :
   `telephone_servi_au_terrain`, au NOM du rôle). `peut_modifier: false` ne le dit pas :
   l'Admin Ventes l'a aussi, avec le numéro d'un client opposé.
   Garde inconnue ou illisible : aucun geste n'est offert. */
export const SANS_VERIFICATION = 'Vérification du contact impossible avec votre profil : passez par la fiche commerciale du client, elle dit s’il accepte d’être contacté.'
export const PANNE_CONTACT = 'Vérification du contact impossible : rouvrez la fiche pour réessayer.'

const texte = (v) => (typeof v === 'string' ? v.trim() : '') || null
// Un fixe n'a pas WhatsApp mais se laisse appeler ; tout autre refus ferme les deux gestes.
const seulWhatsApp = (motif) => /pas un numéro WhatsApp/.test(motif)

export default function useContactClient(installation, actif = true) {
  const responsable = useIsAdminOrResponsable()
  const gerer = useDroitMetier('installation_gerer')
  const [reponse, setReponse] = useState(null)
  const id = installation?.id ?? null
  const tel = texte(installation?.client_site?.telephone) || texte(installation?.contact_site_telephone)
  const terrain = useEstTechnicien()
  const demander = Boolean(actif && id && tel && !terrain && responsable && gerer)
  const cle = `${id}|${tel}`

  useEffect(() => {
    if (!demander) return undefined
    let vivant = true
    const dire = (r) => { if (vivant) setReponse({ cle, ...r }) }
    Promise.resolve()
      .then(() => installationsApi.getLienWhatsappChantier(id, ''))
      .then((r) => {
        if (/wa\.me\/\d/.test(r?.data?.wa_url ?? '')) dire({ wa: r.data.wa_url })
        else dire({ motif: PANNE_CONTACT })
      })
      .catch((e) => {
        if (e?.response?.status !== 409) { dire({ motif: PANNE_CONTACT }); return }
        const motif = errorMessageFrom(e, 'Ce client ne peut pas être contacté.')
        dire({ motif, refus: !seulWhatsApp(motif) })
      })
    return () => { vivant = false }
  }, [demander, id, cle])

  const ferme = { present: Boolean(tel), appeler: null, whatsapp: null, motif: null, refus: null }
  if (!actif || !tel) return ferme
  if (terrain) return { ...ferme, appeler: telHref(tel), whatsapp: waHref(tel) }
  if (!demander) return { ...ferme, motif: SANS_VERIFICATION }
  const r = reponse?.cle === cle ? reponse : null
  if (!r) return ferme // en cours de vérification : gestes visibles, fermés
  if (r.wa) return { ...ferme, appeler: telHref(tel), whatsapp: r.wa }
  return { ...ferme, motif: r.motif, refus: r.refus ? r.motif : null, appeler: r.refus === false ? telHref(tel) : null }
}
