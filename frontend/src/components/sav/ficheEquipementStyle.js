// Fiche équipement : trois tailles de texte (titre, courant, détail) et, sur
// téléphone, des cibles d'au moins 44 px (croix de fermeture comprise).
export const STYLE_FICHE = [
  '[&_h3]:text-sm [&_summary]:text-sm',
  'max-sm:[&_button]:min-h-11 max-sm:[&_input]:min-h-11 max-sm:[&_summary]:min-h-11',
  'max-sm:[&>button]:flex max-sm:[&>button]:min-w-11 max-sm:[&>button]:items-center',
  'max-sm:[&>button]:justify-center max-sm:[&>div:first-of-type]:pr-10',
].join(' ')
