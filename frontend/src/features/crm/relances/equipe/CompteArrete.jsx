// L5S-171 — un compte fermé qui porte encore des fiches : le seul bouton doré de la page ouvre la boîte
// « Confier » avec cette personne déjà choisie. Le serveur sert ces comptes et leurs nombres (`comptes_a_vider` :
// fermé, ou sans connexion depuis 30 jours) ; à défaut, une personne que le contrôle du suivi cite et qui n'est
// plus dans les comptes actifs, avec les nombres de l'aperçu de la délégation.
import { useEffect, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { nombre, pl } from '../../../../pages/crm/controleSuiviTexte'
import { DelegationDialog } from '../DelegationDialog'

export default function CompteArrete({ personne, version, dore, onEcrit }) {
  const [apercu, setApercu] = useState(null)
  const [ouvert, setOuvert] = useState(false)
  const { id, nom, fiches, actif: encoreActif = false } = personne
  const servi = fiches !== undefined
  useEffect(() => {
    if (servi) return undefined
    let actif = true
    crmApi.apercuDelegation({ de: id })
      .then((r) => { if (actif) setApercu(r.data) })
      // Un refus de portée ou une panne : la carte se tait au lieu d'annoncer un nombre faux.
      .catch(() => {})
    return () => { actif = false }
  }, [id, version, servi])
  const dossiers = servi ? fiches : apercu?.dossiers
  if (!dossiers) return null
  const etapes = servi ? personne.etapes_dues : apercu.etapes_en_retard
  const quoi = servi ? 'à faire' : 'en retard'
  return (
    <section className="crm-jetons cs-action" aria-label={`À confier : ${nom}`} data-testid={`equipe-compte-ferme-${id}`}>
      <p className="cs-action__surtitre">À confier</p>
      <h2 className="cs-action__titre">
        {encoreActif ? <>Le compte de <bdi>{nom}</bdi> n’a pas servi depuis 30 jours</> : <>Le compte de <bdi>{nom}</bdi> est fermé</>}
      </h2>
      <p className="cs-action__raison">
        {nombre(dossiers)} {pl(dossiers, 'fiche attend', 'fiches attendent')} une autre personne
        {etapes > 0 ? `, avec ${nombre(etapes)} ${pl(etapes, 'étape', 'étapes')} ${quoi}` : ''}.
      </p>
      <div className="cs-action__bas">
        <button
          type="button" className={`cs-action__geste cs-action__principal${dore ? ' cs-action__principal--dore' : ''}`}
          onClick={() => setOuvert(true)}
        >Confier ses fiches</button>
      </div>
      {ouvert && <DelegationDialog open onOpenChange={setOuvert} de={id} deNom={nom} onDone={onEcrit} />}
    </section>
  )
}
