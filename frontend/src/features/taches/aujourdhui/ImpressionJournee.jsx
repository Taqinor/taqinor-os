import { lignesDeTitre, longue, MM, pageJournee } from './pageJournee'

/* TT-77 — la feuille de papier de « Ma journée » ; ce qu'elle porte : `pageJournee.js`. */

function LignePapier({ ligne }) {
  const n = lignesDeTitre(ligne)
  return (
    <li>
      <span className="tch-impr-case" aria-hidden="true" />
      <div className="tch-impr-corps">
        <div className="tch-impr-titre" style={{ WebkitLineClamp: n, maxHeight: `${n * MM.texte}mm` }}>
          {ligne.heure ? <b>{`${ligne.heure} `}</b> : null}{ligne.titre}
        </div>
        {ligne.meta ? <div className="tch-impr-meta">{ligne.meta}</div> : null}
      </div>
    </li>
  )
}

/** La feuille de papier (rien à toucher, rien à l'écran). */
export default function FeuilleJournee({ donnees, contexte }) {
  const { groupes, autres } = pageJournee(donnees, contexte)
  return (
    <div className="tch-impr" aria-hidden="true">
      <h1>{`Ma journée · ${longue(donnees.jour)} ${donnees.jour.slice(0, 4)}`}</h1>
      {groupes.map((g) => (
        <section key={g.titre}>
          <h2>{g.titre}</h2>
          <ul>{g.lignes.map((l) => <LignePapier key={l.cle} ligne={l} />)}</ul>
        </section>
      ))}
      {groupes.length === 0 ? <p>Rien de prévu aujourd&apos;hui.</p> : null}
      {autres > 0 ? <p>{`et ${autres} ${autres > 1 ? 'autres' : 'autre'}`}</p> : null}
    </div>
  )
}
