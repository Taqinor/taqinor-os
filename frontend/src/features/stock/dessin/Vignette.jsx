import { genreArticle } from './genreArticle'

/* Stock L5 — dessin d'un article (table VIG de la maquette) : une photo de la fiche quand elle existe,
   sinon le dessin de son genre, sinon une boîte. Décoratif : le nom de l'article est toujours écrit à côté. */
// Deux pôles côte à côte ; seule la manette dit le courant (orangé en DC, bleu en AC).
const disjoncteur = (manette) => [12, 24].map((x) => <g key={x}><rect x={x} y="8" width="11" height="32" rx="2" fill="rgb(247 248 251)" stroke="rgb(153 161 184)" strokeWidth="1.6"/><rect x={x + 2.5} y="18" width="6" height="11" rx="1.5" fill={manette}/><circle cx={x + 5.5} cy="12.5" r="1.5" fill="rgb(74 80 114)"/><circle cx={x + 5.5} cy="35.5" r="1.5" fill="rgb(74 80 114)"/></g>)
const compteur = (affichage) => <><rect x="9" y="6" width="30" height="36" rx="4" fill="rgb(247 248 251)" stroke="rgb(153 161 184)" strokeWidth="1.6"/><rect x="13" y="12" width="22" height="11" rx="1.5" fill="rgb(12 19 53)"/><path d="M17 17.500h3M23 17.500h3M29 17.500h3" stroke={affichage} strokeWidth="3"/><circle cx="17" cy="32" r="2.5" fill="rgb(141 149 173)"/><circle cx="24" cy="32" r="2.5" fill="rgb(141 149 173)"/><circle cx="31" cy="32" r="2.5" fill="rgb(141 149 173)"/></>

const DESSINS = {
  panneau: <><path d="M12 7h27l-4 32H6z" fill="rgb(22 37 94)"/><path d="M12 7h27l-4 32H6z" fill="none" stroke="rgb(201 207 223)" strokeWidth="1.6"/><path d="M21 7l-5 32M30 7l-4 32M10.800 15h27M9.300 23h27M7.700 31h27" stroke="rgb(111 131 201)" strokeWidth=".9"/><path d="M13 8l14 0-8 14-8 0z" fill="rgb(255 255 255)" opacity=".13"/></>,
  onduleur: <><rect x="11" y="6" width="26" height="33" rx="4" fill="rgb(247 248 251)" stroke="rgb(185 191 210)" strokeWidth="1.400"/><rect x="16" y="12" width="16" height="8" rx="1.500" fill="rgb(12 19 53)"/><path d="M18 17l3-3 3 2 5-3" stroke="rgb(61 190 139)" strokeWidth="1.300" fill="none"/><circle cx="24" cy="27" r="1.600" fill="rgb(30 122 87)"/><path d="M17 39v4M24 39v4M31 39v4" stroke="rgb(74 80 114)" strokeWidth="2"/></>,
  batterie: <><rect x="12" y="5" width="24" height="12" rx="2.500" fill="rgb(233 236 244)" stroke="rgb(170 177 200)" strokeWidth="1.200"/><rect x="12" y="18" width="24" height="12" rx="2.500" fill="rgb(233 236 244)" stroke="rgb(170 177 200)" strokeWidth="1.200"/><rect x="12" y="31" width="24" height="12" rx="2.500" fill="rgb(233 236 244)" stroke="rgb(170 177 200)" strokeWidth="1.200"/><path d="M16 11h9M16 24h9M16 37h9" stroke="rgb(30 122 87)" strokeWidth="2.400" strokeLinecap="round"/><circle cx="32" cy="11" r="1.300" fill="rgb(12 19 53)"/><circle cx="32" cy="24" r="1.300" fill="rgb(12 19 53)"/><circle cx="32" cy="37" r="1.300" fill="rgb(12 19 53)"/></>,
  cable: <><circle cx="24" cy="24" r="17" fill="rgb(42 47 69)"/><circle cx="24" cy="24" r="13.500" fill="none" stroke="rgb(89 96 128)" strokeWidth="1.600"/><circle cx="24" cy="24" r="10" fill="none" stroke="rgb(89 96 128)" strokeWidth="1.600"/><circle cx="24" cy="24" r="6.500" fill="rgb(245 244 240)"/><path d="M39 31c4 3 4 8 1 12" stroke="rgb(42 47 69)" strokeWidth="3" fill="none" strokeLinecap="round"/></>,
  coffret: <><rect x="8" y="9" width="32" height="30" rx="4" fill="rgb(238 240 245)" stroke="rgb(174 181 202)" strokeWidth="1.400"/><rect x="12" y="16" width="24" height="13" rx="2" fill="rgb(207 213 228)"/><path d="M15 17.500v10M20 17.500v10M25 17.500v10M30 17.500v10" stroke="rgb(255 255 255)" strokeWidth="3.600"/><path d="M15 20v3M20 20v3M25 20v3M30 20v3" stroke="rgb(194 65 12)" strokeWidth="2"/><path d="M13 34h9" stroke="rgb(128 135 169)" strokeWidth="1.600" strokeLinecap="round"/></>,
  disjoncteurDc: disjoncteur('rgb(194 65 12)'),
  disjoncteurAc: disjoncteur('rgb(31 79 216)'),
  parafoudre: <><rect x="11" y="8" width="26" height="32" rx="3" fill="rgb(247 248 251)" stroke="rgb(153 161 184)" strokeWidth="1.6"/><path d="M26 13l-8 13h6l-2 10 9-14h-6z" fill="rgb(226 181 74)" stroke="rgb(138 106 18)" strokeWidth="1"/></>,
  sectionneur: <><rect x="8" y="8" width="32" height="32" rx="5" fill="rgb(226 181 74)"/><circle cx="24" cy="24" r="11" fill="rgb(194 65 12)"/><rect x="21" y="10" width="6" height="25" rx="3" fill="rgb(143 47 8)"/></>,
  compteur: compteur('rgb(61 190 139)'),
  compteurMono: compteur('rgb(226 181 74)'),
  rail: <><path d="M6 34L36 10l6 4-30 24z" fill="rgb(196 202 217)"/><path d="M6 34l6 4v4l-6-4z" fill="rgb(143 151 176)"/><path d="M12 38l30-24v4L12 42z" fill="rgb(164 172 194)"/><path d="M12 32L38 11.500" stroke="rgb(238 240 246)" strokeWidth="1.500"/></>,
  connecteur: <><rect x="4" y="20" width="12" height="8" rx="3" fill="rgb(42 47 69)"/><rect x="15" y="17" width="9" height="14" rx="2" fill="rgb(67 74 104)"/><rect x="27" y="17" width="9" height="14" rx="2" fill="rgb(67 74 104)"/><rect x="35" y="20" width="10" height="8" rx="3" fill="rgb(42 47 69)"/><path d="M24 24h3" stroke="rgb(226 181 74)" strokeWidth="3"/></>,
  pompe: <><rect x="18" y="4" width="12" height="17" rx="3" fill="rgb(201 207 221)" stroke="rgb(153 161 184)" strokeWidth="1.200"/><rect x="19" y="21" width="10" height="5" fill="rgb(12 19 53)"/><rect x="17" y="26" width="14" height="18" rx="3" fill="rgb(223 227 237)" stroke="rgb(153 161 184)" strokeWidth="1.200"/><path d="M21 8v9M24 8v9M27 8v9" stroke="rgb(141 149 173)" strokeWidth="1.200"/><path d="M33 12c5 2 5 8 8 9" stroke="rgb(31 79 216)" strokeWidth="2.200" fill="none" strokeLinecap="round"/></>,
  variateur: <><rect x="13" y="5" width="22" height="37" rx="3" fill="rgb(57 65 95)"/><rect x="17" y="10" width="14" height="8" rx="1.500" fill="rgb(185 228 207)"/><circle cx="24" cy="25" r="3.500" fill="rgb(226 181 74)"/><path d="M18 33h12M18 36.500h12" stroke="rgb(122 131 166)" strokeWidth="1.400"/></>,
  crochet: <><path d="M9 39V29h9V17c0-5 4-8 8-8h13v5H27c-2 0-4 1.500-4 4v16H14v5z" fill="rgb(184 191 209)" stroke="rgb(141 149 173)" strokeWidth="1.200"/><circle cx="12" cy="34" r="1.500" fill="rgb(74 80 114)"/><circle cx="35" cy="11.500" r="1.300" fill="rgb(74 80 114)"/></>,
  // Genre inconnu : une boîte, jamais le dessin d'un autre matériel.
  boite: <><path d="M24 7l16 8v18l-16 8-16-8V15z" fill="rgb(223 227 237)" stroke="rgb(153 161 184)" strokeWidth="1.4" strokeLinejoin="round" /><path d="M8 15l16 8 16-8M24 23v18" stroke="rgb(153 161 184)" strokeWidth="1.4" fill="none" strokeLinejoin="round" /></>,
}

/** `produit` (nom, categorie…) ou `genre` explicite ; `taille` en px, comme `[[v:genre:taille]]`. */
export default function Vignette({ produit = null, genre = null, taille = 44, attenue = false }) {
  const photo = produit?.image_url || null
  const cote = Math.round(taille * 0.82)
  return (
    <span className="st-vignette" aria-hidden="true"
      style={{ width: taille, height: taille, borderRadius: Math.max(8, Math.round(taille * 0.24)), opacity: attenue ? 0.55 : undefined }}>
      {photo
        ? <img src={photo} alt="" loading="lazy" />
        : <svg width={cote} height={cote} viewBox="0 0 48 48" focusable="false">{DESSINS[genre ?? genreArticle(produit)] ?? DESSINS.boite}</svg>}
    </span>
  )
}
