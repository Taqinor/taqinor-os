import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import useEstTelephone from '../../../hooks/useEstTelephone'
import PastilleRetard from '../signes/PastilleRetard'
import SigneEtat from './SigneEtat'

/* L5S-208 — bloc « Prochaine action » (maquette du suivi), partagé avec la fiche
   du lead. Il n'appelle aucune API et ne calcule rien : tout vient de l'appelant,
   et ce qui manque n'est pas écrit (aucun faux bouton, patron des Chantiers).
   Il porte ses deux classes, `crm-jetons cs-action` : il se pose dans n'importe quel écran.

   PROPRIÉTÉS (toutes facultatives)
   titre             nœud ; absent : « Rien de prévu ». Le nom du client y est écrit par l'appelant, dans un `bdi`.
   surtitre          texte, « Prochaine action » par défaut ; c'est aussi le nom de la région.
   niveauTitre       2 par défaut : le niveau du titre (`h2`, `h3`…).
   raison            texte, écrit tel quel.
   retard            { jours, texte, signe } ; signe : 'regler' ou 'surveiller'.
   numero            { affiche, tel, aCorriger } ; lien d'appel au téléphone, « Copier » à l'ordinateur.
   gestePrincipal    { code, libelle, icone (élément), onClick, href, occupe, dore } ; doré sauf `dore: false`.
   gestesSecondaires [{ code, libelle, suite, onClick, href, inactif }], six au plus ; `suite` se lit sous les gestes.
   refus             texte, écrit AVANT les gestes et annoncé.
   children          remplace les gestes (l'issue d'un appel).
   nePlusContacter   voir les états.
   chargement        voir les états.

   ÉTATS (L5S-209)
   rien de prévu        sans `titre` : il le dit, sans bouton inventé.
   ne plus contacter    `nePlusContacter` retire tout geste d'appel ou de message (reconnu à son `code` ou à son
                        `href`), même envoyé par l'appelant, et le lien du numéro.
   enregistrement       `gestePrincipal.occupe` : bouton grisé, annoncé occupé.
   refus                `refus`.
   numéro à corriger    `numero.aCorriger` barre le numéro et retire les gestes d'APPEL ; les messages restent, aucun
                        autre geste n'est promu.
   chargement           `chargement` garde la hauteur du bloc plein (trois gestes, et la place de deux lignes pour la phrase de suite). */
const MAX_SECONDAIRES = 6
const CODES_CONTACT = new Set(['appeler', 'rappeler', 'whatsapp', 'sms', 'email', 'message', 'ecrire'])
const CODES_APPEL = new Set(['appeler', 'rappeler'])
const ADRESSE_CONTACT = /^\s*(?:(?:tel|sms|mailto|whatsapp):|(?:https?:)?(?:\/\/)?(?:wa\.me|(?:api|web|chat)\.whatsapp\.com)(?:[/?]|$))/i

const estContact = (g) => CODES_CONTACT.has(g?.code) || ADRESSE_CONTACT.test(g?.href ?? '')
const estAppel = (g) => CODES_APPEL.has(g?.code) || /^\s*tel:/i.test(g?.href ?? '')

const aUneSuite = (g) => Boolean(g?.libelle) && Boolean(typeof g.onClick === 'function' || g.href)

function Geste({ geste, className, occupe = false, inactif = false, children }) {
  const { href, onClick } = geste
  if (href && !occupe && !inactif) {
    const externe = /^https?:/i.test(href)
    return (
      <a className={className} href={href} onClick={onClick} {...(externe ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    )
  }
  return (
    <button type="button" className={className} onClick={onClick} disabled={occupe || inactif} aria-busy={occupe || undefined}>
      {children}
    </button>
  )
}

function Numero({ numero, sansContact }) {
  const telephone = useEstTelephone()
  const [copie, setCopie] = useState(null)
  const { affiche, tel, aCorriger } = numero
  const muet = aCorriger || sansContact
  const lien = !muet && telephone && tel ? `tel:${String(tel).replace(/\s+/g, '')}` : null
  // Pas de bouton « Copier » sans presse-papiers : il ne ferait rien.
  const copiable = !muet && !telephone && typeof navigator.clipboard?.writeText === 'function'
  const copier = () => navigator.clipboard.writeText(affiche).then(() => setCopie(affiche), () => setCopie(null))
  const fait = copie === affiche
  const Picto = fait ? Check : Copy
  return (
    <div className="cs-action__numero">
      {lien
        ? <a className="cs-action__chiffres" href={lien} dir="ltr">{affiche}</a>
        : <span className={`cs-action__chiffres${aCorriger ? ' cs-action__chiffres--barre' : ''}`} dir="ltr">{affiche}</span>}
      {aCorriger && <b className="cs-action__a-corriger">numéro à corriger</b>}
      {copiable && (
        <button type="button" className="cs-action__geste cs-action__copier" onClick={copier} aria-label={fait ? 'Numéro copié' : 'Copier le numéro'}>
          <Picto size={16} strokeWidth={1.8} aria-hidden="true" focusable="false" />
          {fait ? 'Copié' : 'Copier'}
        </button>
      )}
    </div>
  )
}

function Retard({ retard }) {
  const { jours, texte, signe } = retard
  const connu = signe === 'regler' || signe === 'surveiller'
  if (!(jours > 0) && !texte && !connu) return null
  return (
    <p className="cs-action__retard">
      <PastilleRetard jours={jours} />
      {connu && (texte || !(jours > 0))
        ? <SigneEtat etat={signe}>{texte || undefined}</SigneEtat>
        : texte && <span>{texte}</span>}
    </p>
  )
}

/* Les mêmes rangées que le bloc plein (titre, raison, numéro, bouton, gestes). */
function Attente({ surtitre }) {
  return (
    <section className="crm-jetons cs-action" aria-label={surtitre} aria-busy="true">
      <p className="cs-action__surtitre">{surtitre}</p>
      <p className="sr-only" role="status">Chargement…</p>
      <div aria-hidden="true">
        <div className="cs-action__titre"><span className="cs-action__forme" /></div>
        <div className="cs-action__raison"><span className="cs-action__forme" /></div>
        <div className="cs-action__numero"><span className="cs-action__forme" /></div>
        <div className="cs-action__bas">
          <div className="cs-action__principal cs-action__forme" />
          <div className="cs-action__suite" style={{ '--cs-colonnes': 1 }}>
            <span className="cs-action__geste cs-action__forme" />
          </div>
          <div className="cs-action__effets" />
        </div>
      </div>
    </section>
  )
}

export default function ProchaineAction({
  titre, raison = null, numero = null, retard = null, gestePrincipal = null, gestesSecondaires = [],
  nePlusContacter = false, surtitre = 'Prochaine action', niveauTitre = 2, refus = null, children = null,
  chargement = false,
}) {
  if (chargement) return <Attente surtitre={surtitre} />
  const Titre = `h${niveauTitre}`
  const permis = (g) => !(nePlusContacter && estContact(g)) && !(numero?.aCorriger && estAppel(g))
  const principal = aUneSuite(gestePrincipal) && permis(gestePrincipal) ? gestePrincipal : null
  const secondaires = (gestesSecondaires ?? [])
    .filter((g) => (aUneSuite(g) || (g?.inactif && g.libelle)) && permis(g))
    .slice(0, MAX_SECONDAIRES)
  // Une rangée jusqu'à trois gestes, deux au-delà.
  const colonnes = secondaires.length > 3 ? Math.ceil(secondaires.length / 2) : secondaires.length
  return (
    <section className="crm-jetons cs-action" aria-label={surtitre}>
      <p className="cs-action__surtitre">{surtitre}</p>
      <Titre className="cs-action__titre">{titre || 'Rien de prévu'}</Titre>
      {nePlusContacter && <p className="cs-action__interdit">Ne plus contacter</p>}
      {raison && <p className="cs-action__raison">{raison}</p>}
      {retard && <Retard retard={retard} />}
      {numero?.affiche && <Numero numero={numero} sansContact={nePlusContacter} />}
      <div className="cs-action__bas">
        {refus && <p className="cs-action__refus" role="alert">{refus}</p>}
        {children ?? (
          <>
            {principal && (
              <Geste
                geste={principal}
                occupe={principal.occupe}
                className={`cs-action__geste cs-action__principal${principal.dore === false ? '' : ' cs-action__principal--dore'}`}
              >
                {principal.icone}
                {principal.libelle}
              </Geste>
            )}
            {secondaires.length > 0 && (
              <div className="cs-action__suite" style={{ '--cs-colonnes': colonnes }}>
                {secondaires.map((g) => (
                  <Geste key={g.code ?? g.libelle} geste={g} inactif={g.inactif} className="cs-action__geste">{g.libelle}</Geste>
                ))}
              </div>
            )}
            {/* L5S-142 — ce qu'un geste en un clic entraîne, lu AVANT le clic. */}
            {secondaires.filter((g) => g.suite).map((g) => (
              <p key={g.code} className="cs-action__effets">{g.libelle} : {g.suite}</p>
            ))}
          </>
        )}
      </div>
    </section>
  )
}
