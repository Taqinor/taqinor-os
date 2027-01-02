import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { telHref } from '../../../lib/contactLinks'
import { formatMAD } from '../../../lib/format'
import { jourMoisCasablanca } from './brouillonTouche'
import { numeroLisible } from './marqueSuivi'
import { typeEtape } from './parcours'
import { STAGE_LABELS } from '../stages'
import SignauxFiche from './SignauxFiche'
import { compteOuverts, phraseOuverts, useSignauxCrees } from './signauxLigne'

/* L5S-140 — ce que la ligne ouverte dit avant les gestes : le numéro et pourquoi elle est là. Seuls les
   champs servis sont écrits. L5S-293 — l'étape de la fiche se lit dès que la file la sert (`lead_stage`,
   une clé de `STAGES.py`) ; une clé inconnue ne s'écrit pas. Le montant du devis se lit
   dès que la file le sert (`devis_montant.ttc`, L5S-072) ; absent (droit ou serveur), rien n'est écrit. */
function Numero({ numero, sansContact }) {
  const [copie, setCopie] = useState(null)
  const affiche = numeroLisible(numero)
  const lien = sansContact ? null : telHref(numero)
  const copiable = !sansContact && typeof navigator.clipboard?.writeText === 'function'
  const copier = () => navigator.clipboard.writeText(affiche).then(() => setCopie(affiche), () => setCopie(null))
  const fait = copie === affiche
  const Picto = fait ? Check : Copy
  return (
    <p className="cs-depliee__numero">
      {lien
        ? <a className="cs-depliee__chiffres" href={lien} dir="ltr">{affiche}</a>
        : <span className="cs-depliee__chiffres" dir="ltr">{affiche}</span>}
      {copiable && (
        <button type="button" className="cs-geste cs-depliee__copier" onClick={copier} aria-label={fait ? 'Numéro copié' : 'Copier le numéro'}>
          <Picto className="size-4" aria-hidden="true" />
          {fait ? 'Copié' : 'Copier'}
        </button>
      )}
    </p>
  )
}

/* R2 / N-1 — la note de la personne, une seule fois et EN ENTIER (jusqu'à 500 signes), quoi que cite la phrase
   servie (réponse, remarque, devis). C'est le serveur qui tranche : `note_personne` vaut `null` (pas de note, ou
   note du moteur) ou `{texte, report}` ; l'écran ne devine rien sur le texte. Clé absente (ancienne réponse) : rien. */
const noteDeLaPersonne = ({ note_personne: note }) => note?.texte && (
  <span dir="auto" className="cs-depliee__note">{note.report ? 'Note du report' : 'Note'} : « {note.texte} »</span>
)

/* L5S-188 — la ligne dit ce qui vient d'être signalé ici, fermée ou non ; ouverte, elle dit le reste et lit les signaux. */
export default function LigneDepliee({ etape, ouvert = true, sansAppel = false }) {
  const neufs = useSignauxCrees(etape)
  const annonce = phraseOuverts(compteOuverts(neufs))
  return (
    <>
      {annonce && <p className="cs-ligne__motif" data-testid="signaux-ouverts">{annonce}</p>}
      {ouvert && <Detail etape={etape} sansAppel={sansAppel} />}
      {ouvert && etape.lead && !etape.exemple && <SignauxFiche lead={etape.lead} crees={neufs} />}
    </>
  )
}

function Detail({ etape, sansAppel }) {
  const origine = jourMoisCasablanca(etape.due_initial_at)
  const visite = typeEtape(etape).famille === 'Visite technique' ? null : jourMoisCasablanca(etape.visite_prevue_le)
  const servi = etape.devis_montant?.ttc
  const montant = servi == null || servi === '' ? NaN : Number(servi)
  const raisons = [
    etape.lead_ne_plus_contacter && 'Ne plus contacter',
    STAGE_LABELS[etape.lead_stage] && `Étape de la fiche : ${STAGE_LABELS[etape.lead_stage]}`,
    Number.isFinite(etape.lead_score) && `Score de qualité ${etape.lead_score}/100`,
    etape.nb_reports >= 1 && `Reporté ${etape.nb_reports} fois${origine ? `, prévu au départ le ${origine}` : ''}`,
    etape.devis_reference && <>Devis <bdi dir="ltr">{etape.devis_reference}</bdi></>,
    Number.isFinite(montant) && <>Montant du devis : <bdi dir="ltr">{formatMAD(montant)}</bdi> TTC</>,
    visite && <>Visite prévue le <bdi dir="ltr">{visite}</bdi></>,
    noteDeLaPersonne(etape),
  ].filter(Boolean)
  const numero = !etape.lead_pii_masquee && etape.lead_telephone
  if (!numero && !raisons.length) return null
  return (
    <div className="cs-depliee" data-testid="ligne-depliee">
      {numero && <Numero numero={numero} sansContact={Boolean(etape.lead_ne_plus_contacter) || sansAppel} />}
      {raisons.length > 0 && (
        <ul className="cs-depliee__raisons">{raisons.map((r, i) => <li key={i}>{r}</li>)}</ul>
      )}
    </div>
  )
}
