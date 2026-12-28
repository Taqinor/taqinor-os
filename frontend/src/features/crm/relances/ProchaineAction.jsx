import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import useEstTelephone from '../../../hooks/useEstTelephone'
import PastilleRetard from '../signes/PastilleRetard'
import SigneEtat from '../signes/SigneEtat'

/* L5S-208 — bloc « Prochaine action » (maquette du suivi), partagé avec la fiche
   du lead. Il n'appelle aucune API et ne calcule rien : tout vient de l'appelant,
   et ce qui manque n'est pas écrit (aucun faux bouton, patron des Chantiers).
   Il porte la classe des jetons du CRM : il se pose dans n'importe quel écran.
   Le nom du client est écrit par l'appelant, dans un `bdi`, à l'intérieur de `titre`.

   numero { affiche, tel, aCorriger } · retard { jours, texte, signe }
   gestePrincipal { code, libelle, icone (élément), onClick, href, occupe, dore }
   gestesSecondaires [{ code, libelle, onClick, href, inactif }], six au plus
   `children` remplace les gestes (l'issue d'un appel). */
const MAX_SECONDAIRES = 6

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

function Numero({ numero }) {
  const telephone = useEstTelephone()
  const [copie, setCopie] = useState(null)
  const { affiche, tel } = numero
  const lien = telephone && tel ? `tel:${String(tel).replace(/\s+/g, '')}` : null
  // Pas de bouton « Copier » sans presse-papiers : il ne ferait rien.
  const copiable = !telephone && typeof navigator.clipboard?.writeText === 'function'
  const copier = () => navigator.clipboard.writeText(affiche).then(() => setCopie(affiche), () => setCopie(null))
  const fait = copie === affiche
  const Picto = fait ? Check : Copy
  return (
    <div className="cs-action__numero">
      {lien
        ? <a className="cs-action__chiffres" href={lien} dir="ltr">{affiche}</a>
        : <span className="cs-action__chiffres" dir="ltr">{affiche}</span>}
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

export default function ProchaineAction({
  titre, raison = null, numero = null, retard = null, gestePrincipal = null, gestesSecondaires = [],
  surtitre = 'Prochaine action', niveauTitre = 2, refus = null, children = null,
}) {
  const Titre = `h${niveauTitre}`
  const principal = aUneSuite(gestePrincipal) ? gestePrincipal : null
  const secondaires = (gestesSecondaires ?? [])
    .filter((g) => aUneSuite(g) || (g?.inactif && g.libelle))
    .slice(0, MAX_SECONDAIRES)
  // Une rangée jusqu'à trois gestes, deux au-delà.
  const colonnes = secondaires.length > 3 ? Math.ceil(secondaires.length / 2) : secondaires.length
  return (
    <section className="crm-jetons cs-action" aria-label={surtitre}>
      <p className="cs-action__surtitre">{surtitre}</p>
      <Titre className="cs-action__titre">{titre}</Titre>
      {raison && <p className="cs-action__raison">{raison}</p>}
      {retard && <Retard retard={retard} />}
      {numero?.affiche && <Numero numero={numero} />}
      <div className="cs-action__bas">
        {refus && <p className="cs-action__refus" role="alert">{refus}</p>}
        {children ?? (
          <>
            {principal && (
              <Geste
                geste={principal}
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
          </>
        )}
      </div>
    </section>
  )
}
