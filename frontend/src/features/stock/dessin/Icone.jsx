/* Stock L5 — icônes de trait de la maquette approuvée (docs/audits/l5-stock/maquettes/construire.py, table ICO).
   Une icône accompagne toujours son mot : elle est décorative, jamais seule. */
const TRACES = {
  soleil: <><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/></>,
  boite: <><path d="M12 3l8.500 4.500v9L12 21l-8.500-4.500v-9z"/><path d="M3.500 7.500L12 12l8.500-4.500M12 12v9"/></>,
  panier: <><path d="M4 5h2.500l2 10.500h9.500L20 8H7.200"/><circle cx="10" cy="19.500" r="1.300"/><circle cx="17" cy="19.500" r="1.300"/></>,
  fleches: <><path d="M4 8.500h14M14 4.500l4 4-4 4M20 15.500H6M10 11.500l-4 4 4 4"/></>,
  liste: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3v2.500h6V3M8.500 11.500l1.500 1.500 3-3M8.500 17h7"/></>,
  loupe: <><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  moins: <><path d="M5 12h14"/></>,
  scan: <><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.500 9v6M16 9v6"/></>,
  coche: <><path d="M20 6L9 17l-5-5"/></>,
  camion: <><path d="M3 6h11v10H3zM14 9.500h4l3 3.500v3h-7z"/><circle cx="7.500" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/></>,
  depot: <><path d="M3 10l9-6 9 6v10H3z"/><path d="M7 20v-7h10v7M7 16.500h10"/></>,
  maison: <><path d="M3.500 11L12 4l8.500 7M6 9.500V20h12V9.500"/></>,
  haut: <><path d="M12 19V6M6.500 11.500L12 6l5.500 5.500M5 4h14"/></>,
  droite: <><path d="M9 6l6 6-6 6"/></>,
  gauche: <><path d="M15 6l-6 6 6 6"/></>,
  bas: <><path d="M6 9l6 6 6-6"/></>,
  croix: <><path d="M6 6l12 12M18 6L6 18"/></>,
  alerte: <><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.1"/></>,
  horloge: <><circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/></>,
  photo: <><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/></>,
  retour: <><path d="M9 7L4 12l5 5M4 12h10a5 5 0 015 5v1"/></>,
  nuage: <><path d="M7 18.500a4.500 4.500 0 01-.6-8.960A6 6 0 0118 9.500a4.500 4.500 0 01-.5 9z"/><path d="M9 14l2 2 4-4"/></>,
  imprimer: <><path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/></>,
  telecharger: <><path d="M12 4v11M7.500 11l4.500 4.500L16.500 11M5 20h14"/></>,
  message: <><path d="M4 5h16v11H10l-4 4v-4H4z"/></>,
  facture: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></>,
  etiquette: <><path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.500" cy="8.500" r="1.200"/></>,
  crayon: <><path d="M5 19l1-4L16 5l3 3L9 18z"/></>,
  filtre: <><path d="M4 6h16M7 12h10M10 18h4"/></>,
  reglages: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></>,
  bouclier: <><path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/></>,
  personnes: <><circle cx="9" cy="8.500" r="3.500"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5.500a3.500 3.500 0 010 6M17.500 14.500c2.500.6 3.500 2.500 3.500 5"/></>,
  points: <><g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.800"/><circle cx="12" cy="12" r="1.800"/><circle cx="19" cy="12" r="1.800"/></g></>,
}

export default function Icone({ nom, taille = 20, trait = 1.9, className }) {
  const trace = TRACES[nom]
  if (!trace) return null
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}
      style={{ flex: 'none' }}>{trace}</svg>
  )
}
