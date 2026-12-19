/* ACHT1104 — carte du module Chantiers (maquette Fiche : « Prêt à poser · 4 sur 5 »).
   Titre, compteur optionnel et corps. Le compteur n'est rendu que si les deux
   nombres sont servis (entiers) : jamais de total supposé ni de nombre inventé. */

const estEntier = (n) => Number.isInteger(n) && n >= 0

export default function Carte({ titre, compteur = null, niveauTitre = 2, className = '', children }) {
  const Titre = `h${niveauTitre}`
  const avecCompteur = compteur && estEntier(compteur.fait) && estEntier(compteur.total)
  return (
    <section className={['ch-carte', className].filter(Boolean).join(' ')} aria-label={titre || undefined}>
      <div className="ch-carte__tete">
        <Titre className="ch-carte__titre">{titre || 'À renseigner'}</Titre>
        {avecCompteur ? (
          <span className="ch-carte__compteur">{`${compteur.fait} sur ${compteur.total}`}</span>
        ) : null}
      </div>
      <div className="ch-carte__corps">{children}</div>
    </section>
  )
}
