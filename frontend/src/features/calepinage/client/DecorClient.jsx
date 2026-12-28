/* ============================================================================
   « MONTRER AU CLIENT » — LE DÉCOR DERRIÈRE LA MAISON (maquette TelephoneClient / Presentation) :
   le ciel en dégradé, le soleil et son halo, deux collines, un arbre au téléphone et deux au bureau.
   Pur décor : du SVG en ligne et du CSS, aux jetons `--cal-ciel-*`, `--cal-soleil-*`, `--cal-sol-*`, `--cal-arbre-*`
   (thème sombre compris) ; aucune image, aucun chiffre, aucune animation. Une seule donnée : la place du soleil (`soleil`,
   L92L-1), calculée par l'hôte pour l'heure et la saison montrées ; sans elle, il reste où la maquette le dessine. Il se pose DERRIÈRE la carte
   3D (transparente en présentation) et derrière le toit de repli (écran sans WebGL) : la géométrie du toit et des panneaux
   reste celle du calepinage, jamais une maison dessinée ici.
   ========================================================================== */

/** Un arbre de la maquette : ombre au sol, tronc, couronne dégradée. */
function Arbre({ classe, testid }) {
  return (
    <svg className={`cal-client-decor-arbre ${classe}`} viewBox="0 0 80 120" focusable="false" data-testid={testid}>
      <defs>
        <radialGradient id={`cal-decor-${testid}`} cx="38%" cy="30%" r="72%">
          <stop offset="0" className="cal-client-decor-arbre-clair" />
          <stop offset="0.6" className="cal-client-decor-arbre-moyen" />
          <stop offset="1" className="cal-client-decor-arbre-sombre" />
        </radialGradient>
        <filter id={`cal-decor-flou-${testid}`} x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="2" /></filter>
      </defs>
      <ellipse className="cal-client-decor-ombre" cx="40" cy="112" rx="34" ry="7" filter={`url(#cal-decor-flou-${testid})`} />
      <rect className="cal-client-decor-tronc" x="36" y="64" width="8" height="48" rx="3" />
      <circle cx="40" cy="36" r="30" fill={`url(#cal-decor-${testid})`} />
    </svg>
  )
}

/** Les deux collines, d'un bord à l'autre de la scène ; l'attente de la 3D pose les mêmes (L92M, M4). */
export function SolDecor({ testid }) {
  return (
    <svg className="cal-client-decor-sol" viewBox="0 0 390 160" preserveAspectRatio="none" focusable="false" data-testid={testid}>
      <defs>
        <linearGradient id={`cal-decor-${testid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="cal-client-decor-sol-haut" />
          <stop offset="1" className="cal-client-decor-sol-bas" />
        </linearGradient>
      </defs>
      <path className="cal-client-decor-colline cal-client-decor-tel" d="M0 20c60-18 130-22 200-12s120 10 190-4V160H0z" />
      <path className="cal-client-decor-tel" d="M0 48c80-14 170-12 250-2s100 8 140-6V160H0z" fill={`url(#cal-decor-${testid})`} />
      {/* L93 — les crêtes de la maquette Presentation (1440 × 900), ramenées à ce cadre : le bureau n'étire pas celles du téléphone. */}
      <path className="cal-client-decor-colline cal-client-decor-bureau" d="M0 11.85c43.33 -24.69 89.38 -31.60 140.83 -19.75c51.46 11.85 89.38 14.81 140.83 0.00c51.46 -14.81 75.83 -14.81 108.33 -4.94V160H0z" />
      <path className="cal-client-decor-bureau" d="M0 36.54c54.17 -17.78 113.75 -14.81 173.33 -3.95c59.58 10.86 113.75 11.85 216.67 -7.90V160H0z" fill={`url(#cal-decor-${testid})`} />
    </svg>
  )
}

/** Le décor entier : à poser en PREMIER dans une scène isolée (`isolation: isolate`), il se peint derrière tout le reste. */
export default function DecorClient({ soleil = null }) {
  return (
    <div className="cal-client-decor" data-testid="client-ciel" aria-hidden="true">
      <span className="cal-client-decor-soleil" data-testid="client-decor-soleil"
        style={soleil ? { '--cal-soleil-x': `${(soleil.x * 100).toFixed(1)}%`, '--cal-soleil-bas': soleil.bas.toFixed(3) } : undefined}><i /></span>
      <SolDecor testid="client-decor-sol" />
      <Arbre classe="cal-client-decor-arbre-gauche" testid="client-decor-arbre-gauche" />
      <Arbre classe="cal-client-decor-arbre-droit" testid="client-decor-arbre-droit" />
    </div>
  )
}
