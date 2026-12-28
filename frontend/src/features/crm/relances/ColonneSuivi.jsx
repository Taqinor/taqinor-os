import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import RondPersonne from '../signes/RondPersonne'
import Piece from './coque/Piece'
import FileSuivi from './FileSuivi'
import ProchaineAction from './ProchaineAction'
import { familleCanal } from './parcours'

/* L5S-134 — la disposition du suivi (maquette). Large, dès 1280 px : la file à gauche ; à droite
   « Prochaine action » (elle suit la ligne marquée), puis les pièces Contrôle et Équipe. Étroite : le
   contrôle et l'équipe tiennent en une ligne chacun au-dessus de la file. La file garde sa clé d'une
   disposition à l'autre : la ligne marquée et la saisie en cours restent. */
const LARGE = '(min-width: 1280px)'

function abonner(rappel) {
  const requete = window.matchMedia?.(LARGE)
  requete?.addEventListener?.('change', rappel)
  return () => requete?.removeEventListener?.('change', rappel)
}
const estLarge = () => Boolean(window.matchMedia?.(LARGE).matches)

const VERBES = { tache: 'À faire pour', email: 'Envoyer un e-mail à', message: 'Écrire à', appel: 'Rappeler' }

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
    numero: numero && !etape.lead_pii_masquee ? { affiche: numero, tel: numero } : null,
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

function Repli({ titre, children }) {
  if (!children) return null
  return (
    <Piece as="details" className="cs-repli">
      <summary>{titre}</summary>
      {children}
    </Piece>
  )
}

export default function DispositionSuivi({
  file, lignes = [], chargement = false, onOuvrirMessage, avant = null, controle = null, equipe = null,
}) {
  const large = useSyncExternalStore(abonner, estLarge, () => false)
  const [marque, setMarque] = useState(null)
  const cadre = useRef(null)
  const ouvertes = lignes.filter((e) => !e.statut || e.statut === 'a_faire')
  const suivie = ouvertes.find((e) => e.id === marque) ?? ouvertes[0] ?? null
  const rang = large && suivie ? lignes.indexOf(suivie) : -1
  const poserCadre = useCallback((noeud) => { cadre.current = noeud }, [])

  // La ligne suivie est signalée à l'écran (la ligne elle-même ne change pas, SE13 la refera).
  useEffect(() => {
    cadre.current?.querySelectorAll('[data-testid="relance-etape-row"]').forEach((ligne, i) => {
      if (i === rang) ligne.setAttribute('data-marquee', 'oui')
      else ligne.removeAttribute('data-marquee')
    })
  })

  const piece = (
    <FileSuivi key="file" lignes={lignes} onMarquer={setMarque} cadre={poserCadre}>{file}</FileSuivi>
  )
  return (
    <div className="cs-suivi" data-disposition={large ? 'large' : 'etroite'}>
      {large ? [
        piece,
        <div key="colonne" className="cs-colonne">
          {avant}
          <ProchaineAction {...actionDeLigne(suivie, onOuvrirMessage)} chargement={chargement} />
          {controle && <Piece as="div" className="cs-bloc">{controle}</Piece>}
          {equipe && <Piece as="div" className="cs-bloc">{equipe}</Piece>}
        </div>,
      ] : [
        <div key="replis" className="cs-replis">
          {avant}
          <Repli titre="Contrôle">{controle}</Repli>
          <Repli titre="Équipe">{equipe}</Repli>
        </div>,
        piece,
      ]}
    </div>
  )
}
