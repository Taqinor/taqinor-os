import { useEffect, useState } from 'react'
import { Phone } from 'lucide-react'
import crmApi from '../../../api/crmApi'
import ProchaineAction from '../relances/ProchaineAction'
import { etapePrincipale, retardAction } from './prochaineActionFiche'

// L5F-258 — le panneau « Prochaine action » de la fiche. Il pose le composant du
// suivi (`relances/ProchaineAction`) et lui passe les gestes de la fiche. La mise
// en page propre à la fiche est dans `styles/lead/94-fiche-action.css`.

/* Les étapes du lead, relues quand `jeton` change. Une relecture garde ce qui est
   affiché ; un autre lead repart de zéro. */
function useEtapes(leadId, jeton) {
  const [lu, setLu] = useState({ leadId: null, etapes: [], erreur: false })
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    if (!leadId) return undefined
    let actif = true
    Promise.resolve()
      .then(() => crmApi.getRelanceEtapesLead(leadId))
      .then((r) => { if (actif) setLu({ leadId, etapes: r.data?.results ?? [], erreur: false }) })
      .catch(() => {
        if (actif) setLu((p) => ({ leadId, etapes: p.leadId === leadId ? p.etapes : [], erreur: true }))
      })
    return () => { actif = false }
  }, [leadId, jeton, essai])
  const courant = lu.leadId === leadId
  return {
    chargement: !courant,
    etapes: courant ? lu.etapes : [],
    erreur: courant && lu.erreur,
    reessayer: () => setEssai((n) => n + 1),
  }
}

// Le dessin des anneaux de lumière de la maquette : décoration seule.
function Anneaux() {
  return (
    <svg className="lw-action__anneaux" viewBox="0 0 160 160" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
      <circle cx="80" cy="80" r="34" strokeOpacity=".34" />
      <circle cx="80" cy="80" r="54" strokeOpacity=".2" />
      <circle cx="80" cy="80" r="74" strokeOpacity=".11" />
    </svg>
  )
}

/**
 * @param {number|string|null} leadId  sans lead enregistré, rien n'est rendu.
 * @param {string} [prenom] @param {string} [nom]  le titre nomme le prénom, à défaut le nom.
 * @param {string} [telephone] @param {string} [whatsapp]
 * @param {boolean} [nePlusContacter]
 * @param {number|string} [reloadToken]  changé par le parent après tout geste de suivi.
 * @param {boolean} [compact]  téléphone : « Appeler » et « WhatsApp » sont dans la barre du pouce.
 */
export default function PanneauAction({
  leadId, prenom = '', nom = '', telephone = '', whatsapp = '', nePlusContacter = false,
  reloadToken = 0, compact = false,
}) {
  const { chargement, etapes, erreur, reessayer } = useEtapes(leadId, reloadToken)
  if (!leadId) return null

  const etape = etapePrincipale(etapes)
  const interdit = nePlusContacter || Boolean(etape?.lead_ne_plus_contacter)
  const appelable = Boolean(telephone || whatsapp)
  const appelDeVoix = etape?.canal === 'appel'

  let titre = null
  if (appelDeVoix) titre = <>Rappeler <bdi>{prenom || nom}</bdi></>
  else if (etape) titre = etape.libelle

  const quand = retardAction(etape)
  const retard = quand && {
    texte: (
      <>
        {quand.tard && <b className="lw-action__tard">{quand.tard}</b>}
        {quand.tard && quand.prevu && ' · '}
        {quand.prevu}
      </>
    ),
  }

  let raison = null
  if (etape?.rappel_convenu_le) raison = 'Promis au client'
  if (!appelable && !interdit) raison = 'Aucun numéro sur cette fiche'

  const appeler = !compact && appelable && {
    code: 'appeler',
    libelle: 'Appeler',
    icone: <Phone size={18} strokeWidth={1.8} aria-hidden="true" focusable="false" />,
    onClick: () => window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } })),
  }

  return (
    <div className={`lw-action${compact ? ' lw-action--compact' : ''}`}>
      <ProchaineAction
        titre={titre}
        raison={raison}
        retard={retard}
        gestePrincipal={appeler || null}
        nePlusContacter={interdit}
        chargement={chargement}
        refus={erreur ? (
          <>
            Étapes de suivi illisibles.{' '}
            <button type="button" className="lw-action__reessayer" onClick={reessayer}>Réessayer</button>
          </>
        ) : null}
      />
      <Anneaux />
    </div>
  )
}
