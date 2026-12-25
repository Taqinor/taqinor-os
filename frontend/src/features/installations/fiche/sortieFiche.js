/* Où revenir en fermant la fiche : l'écran qui l'a ouverte par un lien le dit
   dans l'état de navigation (`{ retour: '/chantiers/aujourdhui' }`). Lu pour
   CETTE fiche seulement (`/chantiers?id=<pk>`), et pour un chemin interne. */
export function retourDeLaFiche({ pathname, search, state } = {}, id) {
  const retour = state?.retour
  if (pathname !== '/chantiers' || new URLSearchParams(search).get('id') !== String(id)) return null
  return typeof retour === 'string' && /^\/(?![/\\])/.test(retour) ? retour : null
}

/* Un n° de série tapé dans la checklist ne part qu'avec la coche de son étape :
   lu dans la page au moment de quitter (l'onglet démonté l'emporterait). */
export const SERIE_NON_ENREGISTREE = 'Le numéro de série tapé n’est pas enregistré : cochez son étape pour l’enregistrer.'
export const serieTapee = () => [...document.querySelectorAll('#ch-checklist input[placeholder^="N° de série"]')]
  .some((champ) => champ.value.trim() !== '')
