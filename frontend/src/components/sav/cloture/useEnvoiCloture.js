// Envoi de l'écran de clôture : ce qui est parti, ce qui ne l'est pas, le refus
// « non facturé » (ACSV60/105) et le nouvel essai.
import { useRef, useState } from 'react'
import { construireEnvois, lancerEnvois } from './envois'
import { messageErreur } from './saisie'

const horsCloture = (envoi) => envoi.cle !== 'statut' && envoi.cle !== 'lien'
  && !envoi.cle.startsWith('alarme-') // pas d'alarme résolue sans clôture

// ACSV105 — refus « non facturé » : la fiche propose le forçage motivé.
const refusFacture = (echec) => echec?.cle === 'statut'
  && echec.erreur?.response?.status === 409
  && echec.erreur.response.data?.code === 'ticket_non_facture'

export default function useEnvoiCloture(options) {
  const [etat, setEtat] = useState({ partis: {}, echecs: [], refus: null, rapide: false, termine: false, enCours: false })
  const partis = useRef({})
  const rapideRef = useRef(false)
  const enVol = useRef(false)

  const resultat = () => (rapideRef.current
    ? { rapide: true }
    : { rapide: false, lienEnquete: partis.current.lien?.reponse?.data?.url || '' })

  const conclure = (envois, echecs) => {
    const { onTermine, onRefusNonFacture, onEnvoiPartiel } = options
    let refus = etat.refus
    // Fermer maintenant ferait relire le ticket : quelque chose est déjà écrit.
    if ((echecs.length || refus) && Object.keys(partis.current).length) onEnvoiPartiel?.()
    if (!refus && onRefusNonFacture && refusFacture(echecs[0])) {
      const message = messageErreur(echecs[0].erreur, 'La clôture est refusée.')
      // Rien à garder : la fiche prend la main tout de suite.
      if (!envois.some(horsCloture)) { onRefusNonFacture(message); return { refus: null } }
      return { refus: message, echecs: [] }
    }
    if (echecs.length) return { echecs, refus }
    options.onToutParti?.() // D11 — le brouillon du téléphone n'a plus d'objet.
    if (refus) { onRefusNonFacture(refus); return { echecs, termine: true } }
    onTermine?.(resultat())
    return { echecs, termine: true }
  }

  // `rapide` : raccourci sans cause ni remède exigés ; ce qui est saisi part.
  const envoyer = async (rapide) => {
    if (enVol.current) return
    enVol.current = true
    options.onEnvoiEnCours?.(true)
    if (!partis.current.statut) rapideRef.current = rapide
    const tous = construireEnvois({ ...options, rapide: rapideRef.current, partis: partis.current })
    const envois = etat.refus ? tous.filter(horsCloture) : tous
    setEtat((e) => ({ ...e, enCours: true, echecs: [] }))
    const echecs = await lancerEnvois(envois, partis.current)
    enVol.current = false
    options.onEnvoiEnCours?.(false)
    const suite = conclure(envois, echecs)
    setEtat((e) => ({ ...e, ...suite, partis: { ...partis.current }, rapide: rapideRef.current, enCours: false }))
  }

  // La clôture est passée : fermer en abandonnant ce qui n'est pas parti.
  const fermer = () => options.onTermine?.(resultat())

  return { ...etat, envoyer, fermer }
}
