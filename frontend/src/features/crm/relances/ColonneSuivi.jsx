import { lignesDuCadre } from './marqueSuivi'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { formatPhoneMA } from '../../../lib/format'
import RondPersonne from '../signes/RondPersonne'
import Piece from './coque/Piece'
import FileSuivi from './FileSuivi'
import ProchaineAction from './ProchaineAction'
import { familleCanal } from './parcours'

/* L5S-134 — la disposition du suivi (maquette). Large, dès 1280 px : la file à gauche ; à droite
   « Prochaine action » (elle suit la ligne marquée), puis les pièces Contrôle et Équipe. Étroite : le
   contrôle reste au-dessus de la file, l'équipe passe dessous, tous deux à découvert. La file garde sa clé
   d'une disposition à l'autre : la ligne marquée et la saisie en cours restent. */
const LARGE = '(min-width: 1280px)'

function abonner(rappel) {
  const requete = window.matchMedia?.(LARGE)
  requete?.addEventListener?.('change', rappel)
  return () => requete?.removeEventListener?.('change', rappel)
}
const estLarge = () => Boolean(window.matchMedia?.(LARGE).matches)

const VERBES = { tache: 'À faire pour', email: 'Envoyer un e-mail à', message: 'Écrire à', appel: 'Rappeler' }

// Un numéro marocain à indicatif se lit comme on le compose (« 06 … ») ; `tel:` garde le numéro servi.
const numeroLisible = (numero) => formatPhoneMA(String(numero).replace(/^\s*(\+|00)?212[\s-]*0?/, '0'))

/* Ce que « Prochaine action » dit d'une ligne : ses seuls champs servis. Le seul geste réemployable sans
   nouvel appel est l'ouverture du message (`onOuvrirMessage`, le même que le bouton de la ligne) :
   « Appeler » ouvre un panneau interne à la ligne, il reste donc sur elle. */
function actionDeLigne(etape, onOuvrirMessage) {
  if (!etape) return { titre: null }
  const genre = (etape.est_tache && 'tache') || (etape.canal === 'email' && 'email')
    || familleCanal(etape.canal)
  const numero = (genre === 'message' && etape.lead_whatsapp) || etape.lead_telephone
  const whatsapp = genre !== 'tache' && genre !== 'email' && (etape.lead_whatsapp || etape.lead_telephone)
    ? {
      code: 'whatsapp', libelle: 'WhatsApp', onClick: () => onOuvrirMessage(etape),
      icone: <MessageCircle size={18} strokeWidth={2} aria-hidden="true" focusable="false" />,
    }
    : null
  return {
    titre: <>{VERBES[genre]} <bdi>{etape.lead_nom}</bdi></>,
    raison: etape.libelle || null,
    numero: numero && !etape.lead_pii_masquee ? { affiche: numeroLisible(numero), tel: numero } : null,
    retard: etape.overdue ? { signe: 'regler', texte: 'En retard' } : null,
    nePlusContacter: Boolean(etape.lead_ne_plus_contacter),
    gestePrincipal: genre === 'message' ? whatsapp : null,
    gestesSecondaires: genre === 'appel' && whatsapp ? [whatsapp] : [],
  }
}

/** La pièce Équipe : les commerciaux que le contrôle du suivi sert déjà. */
export function EquipeSuivi({ commerciaux }) {
  return (
    <div className="cs-equipe">
      <h2 className="cs-equipe__titre">Équipe</h2>
      <ul>
        {commerciaux.map((c) => (
          <li key={c.id}>
            <RondPersonne nom={c.nom} taille={28} decoratif />
            <bdi>{c.nom}</bdi>
          </li>
        ))}
      </ul>
      <Link to="/crm/cockpit-equipe">Cockpit d’équipe</Link>
    </div>
  )
}

const aFaire = (liste) => liste.filter((e) => !e.statut || e.statut === 'a_faire')

export default function DispositionSuivi({
  file, lignes = [], entiere = lignes, illisible = false, chargement = false, onOuvrirMessage,
  avant = null, controle = null, equipe = null,
}) {
  const large = useSyncExternalStore(abonner, estLarge, () => false)
  const [marque, setMarque] = useState(null)
  const cadre = useRef(null)
  // La ligne marquée est une ligne dessinée ; sinon la première à faire de la file ENTIÈRE : un filtre
  // vide ne dit pas « Rien de prévu » quand d'autres relances restent.
  const suivie = aFaire(lignes).find((e) => e.id === marque) ?? aFaire(entiere)[0] ?? null
  const rang = large && suivie ? lignes.indexOf(suivie) : -1
  const poserCadre = useCallback((noeud) => { cadre.current = noeud }, [])

  // La ligne suivie est signalée à l'écran (la ligne elle-même ne change pas, SE13 la refera).
  useEffect(() => {
    if (cadre.current) lignesDuCadre(cadre.current).forEach((ligne, i) => {
      if (i === rang) ligne.setAttribute('data-marquee', 'oui')
      else ligne.removeAttribute('data-marquee')
    })
  })

  const piece = (
    <FileSuivi key="file" lignes={lignes} onMarquer={setMarque} cadre={poserCadre}>{file}</FileSuivi>
  )
  const bloc = (contenu) => contenu && <Piece as="div" className="cs-bloc">{contenu}</Piece>
  return (
    <div className="cs-suivi" data-disposition={large ? 'large' : 'etroite'}>
      {large ? [
        piece,
        <div key="colonne" className="cs-colonne">
          {avant}
          {/* File jamais lue : on ne sait pas s'il reste à faire, on ne l'affirme pas. */}
          {!illisible && <ProchaineAction {...actionDeLigne(suivie, onOuvrirMessage)} chargement={chargement} />}
          {bloc(controle)}
          {bloc(equipe)}
        </div>,
      ] : [
        <div key="avant" className="cs-autour">
          {avant}
          {bloc(controle)}
        </div>,
        piece,
        equipe && <div key="apres" className="cs-autour">{bloc(equipe)}</div>,
      ]}
    </div>
  )
}
