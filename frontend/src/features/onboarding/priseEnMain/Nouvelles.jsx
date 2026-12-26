/* Ce que le référent ou le Directeur a dit à l'employé : le mot, « pas encore », la validation.
   Le plus récent en tête, toujours signé et daté (C-10, D-11, C-18). Rien sans nouvelle. */
import { Link } from 'react-router-dom'
import { aFaire, heure, jour } from './commun'

const quand = (iso) => `le ${jour(iso)} à ${heure(iso)}`

export default function Nouvelles({ donnees, lien = false, className = '' }) {
  const { pret, mots = [], relances = [], paliers = [], reponse_referent: reponse, referent } = donnees
  // Z10 N-14 — qui relance, et ce qui reste de sa relance (rien une fois le geste fait).
  const titres = new Map(paliers.flatMap((p) => p.gestes).filter((g) => aFaire(g) && !g.attente).map((g) => [g.cle, g.titre]))
  const parAuteur = new Map()
  for (const r of relances.filter((x) => titres.has(x.geste))) {
    const auteur = r.auteur ?? 'Votre référent'
    parAuteur.set(auteur, [...(parAuteur.get(auteur) ?? []), r])
  }
  const nouvelles = [
    ...[...parAuteur].map(([auteur, siennes]) => {
      const le = siennes.map((r) => r.le).sort().at(-1)
      return {
        cle: `relance-${auteur}`,
        le,
        texte: (
          <p className="m-0 font-semibold">
            {auteur} vous relance : il vous reste {siennes.map((r) => `« ${titres.get(r.geste)} »`).join(', ')}, {quand(le)}.
          </p>
        ),
      }
    }),
    pret && {
      cle: 'pret',
      le: pret.le,
      texte: (
        <p className="m-0 font-bold text-[color:var(--v)]">
          {pret.par ?? 'Votre référent'} a validé votre prise en main, {quand(pret.le)}.
          {lien && <>{' '}<Link to="/prise-en-main" className="inline-flex min-h-11 items-center font-semibold text-[color:var(--info)]">Voir le détail</Link></>}
        </p>
      ),
    },
    !pret && reponse?.reponse === 'pas_encore' && {
      cle: 'pas_encore',
      le: reponse.le,
      texte: <p className="m-0 font-semibold">{referent?.nom ?? 'Votre référent'} a répondu « pas encore », {quand(reponse.le)}.</p>,
    },
    // Z10 N-07 — chaque mot, pas seulement le dernier.
    ...mots.map((mot, i) => ({
      cle: `mot-${i}`,
      le: mot.le,
      texte: (
        <p className="m-0">
          <span className="block">« {mot.texte} »</span>
          <span className="block text-xs text-[color:var(--d)]">{[mot.auteur, quand(mot.le)].filter(Boolean).join(', ')}</span>
        </p>
      ),
    })),
  ].filter(Boolean)
    // À la minute près : « pas encore » et sa raison partent ensemble et restent dans cet ordre.
    .sort((a, b) => b.le.slice(0, 16).localeCompare(a.le.slice(0, 16)))
  if (!nouvelles.length) return null
  return (
    <section aria-label="Nouvelles" className={`flex flex-col gap-1.5 rounded-[14px] bg-[var(--f)] px-3 py-2.5 text-sm ${className}`}>
      {nouvelles.map((n) => <div key={n.cle}>{n.texte}</div>)}
    </section>
  )
}
