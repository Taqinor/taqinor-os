// Envoi de l'écran de clôture : ce qui est parti, ce qui ne l'est pas, le refus
// « non facturé » (ACSV60/105) et le nouvel essai.
import { useRef, useState } from 'react'
import { construireEnvois, lancerEnvois } from './envois'
import { messageErreur } from './saisie'

// Ce qui part encore après un refus de clôture.
const horsCloture = (envoi) => envoi.cle !== 'statut' && envoi.cle !== 'lien'
  && !envoi.cle.startsWith('alarme-') // pas d'alarme résolue sans clôture

// ACSV105 — refus « non facturé » : la fiche propose le forçage motivé.
const refusFacture = (echec) => echec?.cle === 'statut'
  && echec.erreur?.response?.status === 409
  && echec.erreur.response.data?.code === 'ticket_non_facture'

export default function useEnvoiCloture(options) {
  const [etat, setEtat] = useState({ partis: {}, echecs: [], refus: null, termine: false, enCours: false })
  const partis = useRef({})
  const enVol = useRef(false)

  const resultat = () => ({ lienEnquete: partis.current.lien?.reponse?.data?.url || '' })

  const conclure = (echecs) => {
    const { onTermine, onRefusNonFacture, onEnvoiPartiel } = options
    let refus = etat.refus
    // Fermer maintenant ferait relire le ticket : quelque chose est déjà écrit.
    if ((echecs.length || refus) && Object.keys(partis.current).length) onEnvoiPartiel?.()
    if (!refus && onRefusNonFacture && refusFacture(echecs[0])) {
      return { refus: messageErreur(echecs[0].erreur, 'La clôture est refusée.'), echecs: [] }
    }
    if (echecs.length) return { echecs, refus }
    options.onToutParti?.() // D11 — le brouillon du téléphone n'a plus d'objet.
    if (refus) { onRefusNonFacture(refus); return { echecs, termine: true } }
    onTermine?.(resultat())
    return { echecs, termine: true }
  }

  const envoyer = async () => {
    if (enVol.current) return
    enVol.current = true
    options.onEnvoiEnCours?.(true)
    const tous = construireEnvois({ ...options, refus: etat.refus, partis: partis.current })
    const envois = etat.refus ? tous.filter(horsCloture) : tous
    setEtat((e) => ({ ...e, enCours: true, echecs: [] }))
    const echecs = await lancerEnvois(envois, partis.current)
    enVol.current = false
    options.onEnvoiEnCours?.(false)
    const suite = conclure(echecs)
    setEtat((e) => ({ ...e, ...suite, partis: { ...partis.current }, enCours: false }))
  }

  // La clôture est passée : fermer en abandonnant ce qui n'est pas parti.
  const fermer = () => options.onTermine?.(resultat())

  return { ...etat, envoyer, fermer }
}
