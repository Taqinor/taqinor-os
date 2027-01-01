// L5S-171 — un compte fermé qui porte encore des fiches : le seul bouton doré de la page ouvre la boîte
// « Confier » avec cette personne déjà choisie. Compte fermé = une personne que le contrôle du suivi cite et qui
// n'est plus dans les comptes actifs de la société ; les nombres sont ceux de l'aperçu de la délégation.
import { useEffect, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { nombre, pl } from '../../../../pages/crm/controleSuiviTexte'
import { DelegationDialog } from '../DelegationDialog'

export default function CompteArrete({ personne, version, dore, onEcrit }) {
  const [apercu, setApercu] = useState(null)
  const [ouvert, setOuvert] = useState(false)
  const { id, nom } = personne
  useEffect(() => {
    let actif = true
    crmApi.apercuDelegation({ de: id })
      .then((r) => { if (actif) setApercu(r.data) })
      // Un refus de portée ou une panne : la carte se tait au lieu d'annoncer un nombre faux.
      .catch(() => {})
    return () => { actif = false }
  }, [id, version])
  if (!apercu?.dossiers) return null
  const { dossiers, etapes_en_retard: retard } = apercu
  return (
    <section className="crm-jetons cs-action" aria-label={`À confier : ${nom}`} data-testid={`equipe-compte-ferme-${id}`}>
      <p className="cs-action__surtitre">À confier</p>
      <h2 className="cs-action__titre">Le compte de <bdi>{nom}</bdi> est fermé</h2>
      <p className="cs-action__raison">
        {nombre(dossiers)} {pl(dossiers, 'fiche attend', 'fiches attendent')} une autre personne
        {retard > 0 ? `, avec ${nombre(retard)} ${pl(retard, 'étape', 'étapes')} en retard` : ''}.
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
