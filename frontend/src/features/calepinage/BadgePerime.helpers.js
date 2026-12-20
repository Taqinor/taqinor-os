// ENF22 — helpers extraits de BadgePerime.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.

/**
 * `true` UNIQUEMENT si le serveur a AFFIRMÉ la péremption — jamais sur
 * `null`/`undefined`/toute autre valeur que le booléen `true` strict.
 */
export function estPerime(layoutStale) {
  return layoutStale === true
}

/**
 * LOT52-B1 — classes de la pastille « périmé » (ici et « devis périmé » de l'en-tête de l'atelier) : les jetons
 * `--cal-surveiller-*` de la charte du calepinage (49-jetons-v2.css), ≥ 4,5:1 clair ET sombre. L'ancien
 * `text-amber-300` sur `bg-amber-500/10`, pensé pour un fond sombre, tombait à 1,33:1 sur la carte claire.
 */
export const CLASSES_PASTILLE_PERIMEE = 'inline-flex items-center gap-1 rounded-full border '
  + 'border-[color:var(--cal-surveiller-filet)] bg-[var(--cal-surveiller-fond)] px-2 py-0.5 text-xs font-semibold '
  + 'text-[color:var(--cal-surveiller-texte)]'
