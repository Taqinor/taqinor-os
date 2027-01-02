import { useEffect, useState } from 'react'
import { MapPin, MessageCircle, Phone } from 'lucide-react'

import { lireFicheLiee } from '../../../api/tachesApi'
import { telHref, waHref } from '../../../lib/contactLinks'
import CallLogPopover, { useCallEndedNudge } from '../../crm/CallLogPopover'

/* TT-76 — Appeler · WhatsApp · Itinéraire depuis la tâche, selon la fiche liée et les droits du compte : les
   coordonnées se lisent par les routes du CRM, des ventes et des chantiers (ce que le compte n'a pas le droit de
   voir, il ne l'a pas ici non plus). Une lecture en échec ou refusée : aucun bouton, la tâche reste entière.
   Après un appel, la note part dans l'historique du lead par le journal d'appel du CRM. */

/** Lead (sinon client) derrière l'objet lié, et le lieu propre du chantier. */
async function lireContact({ cible, id }) {
  const { data: fiche } = await lireFicheLiee(cible, id)
  if (cible === 'crm.lead') return { personne: fiche, lead: fiche, lieu: null }
  if (cible === 'crm.client') return { personne: fiche, lead: null, lieu: null }
  if (fiche.lead) {
    const { data: lead } = await lireFicheLiee('crm.lead', fiche.lead)
    return { personne: lead, lead, lieu: fiche }
  }
  const { data: client } = fiche.client ? await lireFicheLiee('crm.client', fiche.client) : { data: null }
  return { personne: client, lead: null, lieu: fiche }
}

const itineraire = (...lieux) => {
  const lieu = lieux.find((l) => l?.gps_lat && l?.gps_lng && !Number.isNaN(Number(l.gps_lat)))
  return lieu ? `https://www.google.com/maps/dir/?api=1&destination=${Number(lieu.gps_lat)},${Number(lieu.gps_lng)}` : null
}

export default function Joindre({ lien }) {
  const { cible, id, etat } = lien
  const [lu, setLu] = useState(null)
  const { nudgeVisible, armCallNudge, dismissNudge } = useCallEndedNudge()
  useEffect(() => {
    let actif = true
    if (etat !== 'ok') return undefined
    lireContact({ cible, id })
      .then((contact) => { if (actif) setLu({ cle: `${cible}:${id}`, ...contact }) })
      .catch(() => { if (actif) setLu(null) })
    return () => { actif = false }
  }, [cible, id, etat])

  if (!lu || lu.cle !== `${cible}:${id}`) return null
  const { personne, lead, lieu } = lu
  const oppose = Boolean(personne?.ne_plus_contacter)
  const tel = oppose ? null : telHref(personne?.telephone)
  const wa = oppose ? null : waHref(personne?.whatsapp || personne?.telephone)
  const route = itineraire(lieu, personne)
  if (!tel && !wa && !route && !oppose) return null
  return (
    <div className="fiche-rappel" role="group" aria-label="Joindre">
      {oppose && <span>Ne plus contacter : cette personne l&apos;a demandé.</span>}
      {tel && <a className="bouton second" href={tel} onClick={lead ? armCallNudge : undefined}><Phone className="i i-16" aria-hidden="true" />Appeler</a>}
      {wa && <a className="bouton second" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle className="i i-16" aria-hidden="true" />WhatsApp</a>}
      {route && <a className="bouton second" href={route} target="_blank" rel="noopener noreferrer"><MapPin className="i i-16" aria-hidden="true" />Itinéraire</a>}
      {nudgeVisible && lead && (
        <CallLogPopover
          leadId={lead.id}
          relanceActuelle={lead.relance_date ?? null}
          trigger={<button type="button" className="bouton plein">Noter l&apos;appel</button>}
          onLogged={dismissNudge}
        />
      )}
    </div>
  )
}
