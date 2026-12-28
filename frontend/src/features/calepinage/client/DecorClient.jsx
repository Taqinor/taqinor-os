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
      <path className="cal-client-decor-colline" d="M0 20c60-18 130-22 200-12s120 10 190-4V160H0z" />
      <path d="M0 48c80-14 170-12 250-2s100 8 140-6V160H0z" fill={`url(#cal-decor-${testid})`} />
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
