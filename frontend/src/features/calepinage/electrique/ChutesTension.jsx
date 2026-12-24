import { lignesChute, saisiesNonComptees } from './resumeRaccordement'

/** P102-03 — la chute de tension avec la longueur qui l'a donnée, et la longueur saisie qui ne compte pas encore (phrase
    servie). Étapes Électrique et Résultats : une seule lecture (`GET resultat/`). Rien de servi : rien à l'écran. */
export default function ChutesTension({ resultat, className = '', classeTitre = '', classeLigne = '', ...reste }) {
  const lignes = lignesChute(resultat)
  const nonComptees = saisiesNonComptees(resultat)
  if (!lignes.length && !nonComptees.length) return null
  return (
    <section className={className} data-testid="p102-chutes-tension" {...reste}>
      <h3 className={`m-0 ${classeTitre}`.trim()}>Chutes de tension des câbles</h3>
      {lignes.map((l) => (
        <p key={l.cle} className={`m-0 ${classeLigne}`.trim()} data-testid="p102-chute-ligne">
          {l.texte}{l.ecart && <strong>{` — ${l.ecart}`}</strong>}
        </p>
      ))}
      {nonComptees.map((s) => (
        <p key={s.champ} className={`m-0 ${classeLigne}`.trim()} data-testid="p102-longueur-non-comptee">
          {`${s.phrase.charAt(0).toUpperCase()}${s.phrase.slice(1)}`}
        </p>
      ))}
    </section>
  )
}
