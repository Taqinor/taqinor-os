import { useRef, useState } from 'react'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { ChoixReferentiel, SectionAlarmes, SectionEnquete, SectionLieu } from './cloture/Champs'
import { SectionCompteRendu, SectionPhotos, SectionPieces } from './cloture/Terrain'
import Pied from './cloture/Pied'
import { manques, saisieInitiale } from './cloture/saisie'
import useEnvoiCloture from './cloture/useEnvoiCloture'
import useBrouillonCloture from './cloture/brouillon'
import BrouillonRetrouve from './cloture/BrouillonRetrouve'
import useAttenteReseau from './cloture/useAttenteReseau'
import { useAlarmesOuvertes, useInterventions, useProduits, useReferentiels } from './cloture/useDonneesCloture'

/* NTSRV30 / XS-S5 — clôture d'un ticket sur UN écran à défiler : photo, pièce
   posée, cause, remède, compte rendu, à distance ou sur site, lien d'enquête,
   puis un bouton principal toujours visible. Cause et remède sont exigés, avec
   une sortie honnête (XS-S12) ; aucun raccourci ne les contourne.

   La transition de statut part D'ABORD (ASAV42/54 : un refus serveur n'écrit
   rien), le reste ensuite. Seule exception : les pièces d'une CLÔTURE partent
   avant, pour que le serveur juge la facturation ; voir `cloture/envois.js`.

   Composant en éléments natifs : il se monte n'importe où (fiche ticket via
   `ClotureTicket`, boîte de réception NTSRV4, vue détail). */

const DIAGNOSTIC = [
  { champ: 'cause', titre: 'Cause de la panne', sortie: 'Cause non trouvée',
    question: 'Pourquoi la cause n\'est pas trouvée', manque: 'Choisissez la cause de la panne.' },
  { champ: 'remede', titre: 'Remède appliqué', sortie: 'Sans remède',
    question: 'Pourquoi il n\'y a pas de remède', manque: 'Choisissez le remède appliqué.' },
]

export default function TicketClotureWizard(props) {
  const { ticket, onAnnuler, statutCible = 'cloture', canalPropose } = props
  // XS-F24 — `canalPropose` ne change que le point de départ : la comparaison
  // au ticket reste la vraie.
  const [saisie, setSaisie] = useState(() => ({
    ...saisieInitiale(ticket), ...(canalPropose && { canal: canalPropose }),
  }))
  const [tente, setTente] = useState(false)
  const maj = (patch) => setSaisie((s) => ({ ...s, ...patch }))
  const racine = useRef(null)
  const peutGerer = useDroitMetier('sav_gerer')
  const peutStock = useDroitMetier('stock_mouvement')
  const referentiels = useReferentiels()
  const alarmes = useAlarmesOuvertes(ticket.id, peutGerer)
  const produits = useProduits(ticket.id, peutGerer)
  const interventions = useInterventions(ticket.id, useDroitMetier('installation_voir'))
  const intervention = interventions.liste.find((i) => String(i.id) === saisie.intervention)
    ?? interventions.liste[0]
  const envoi = useEnvoiCloture({
    ...props, cible: statutCible, saisie, produits, intervention, onToutParti: () => brouillon.oublier(),
  })
  // À la résolution, cause, remède et motifs partent AVEC le statut.
  const ecrits = statutCible === 'resolu' && envoi.partis.statut
    ? { ...envoi.partis, champs: true, motifs: true } : envoi.partis
  const brouillon = useBrouillonCloture(ticket.id, saisie,
    envoi.termine ? { termine: true } : ecrits)
  const reseau = useAttenteReseau(envoi.envoyer)
  const manquants = manques(saisie)
  const verrou = !!ecrits.champs
  const terrain = { saisie, maj, partis: envoi.partis, echecs: envoi.echecs,
    attente: reseau.attente || envoi.enCours }

  const valider = () => {
    // Sur un refus « non facturé » : rien d'exigé, la fiche prend la main.
    const exige = !envoi.refus && !verrou
    if (exige && manquants.length) {
      setTente(true)
      racine.current?.querySelector(`[data-champ="${manquants[0].champ}"]`)?.focus()
      return
    }
    reseau.lancer()
  }

  if (brouillon.retrouve) {
    return <BrouillonRetrouve savedAt={brouillon.retrouve.savedAt}
      onReprendre={() => maj(brouillon.reprendre())} onEffacer={brouillon.effacer} />
  }

  return (
    <section ref={racine} aria-label="Assistant de clôture" className="flex min-w-0 flex-col gap-5">
      {referentiels.erreur && <p role="alert" className="text-sm text-destructive">{referentiels.erreur}</p>}
      <SectionPhotos {...terrain} />
      {peutGerer && !(statutCible === 'cloture' && envoi.partis.statut) && <SectionPieces {...terrain} produits={produits} peutStock={peutStock} />}
      {DIAGNOSTIC.map((d) => (
        <ChoixReferentiel key={d.champ} {...d} saisie={saisie} maj={maj} verrou={verrou} erreur={tente}
          options={d.champ === 'cause' ? referentiels.causes : referentiels.remedes} />
      ))}
      <SectionCompteRendu saisie={saisie} maj={maj} interventions={interventions} intervention={intervention}
        verrou={!!envoi.partis['compte-rendu']} />
      <SectionLieu saisie={saisie} maj={maj} verrou={verrou} />
      <SectionAlarmes alarmes={alarmes} saisie={saisie} maj={maj} partis={envoi.partis} />
      <SectionEnquete saisie={saisie} maj={maj} verrou={!!envoi.partis.lien}
        lien={envoi.partis.lien?.reponse?.data?.url} />
      <Pied envoi={envoi} enRevision={statutCible === 'resolu'} manquants={manquants} tente={tente}
        onValider={valider} onAnnuler={onAnnuler} reseau={reseau} />
    </section>
  )
}
