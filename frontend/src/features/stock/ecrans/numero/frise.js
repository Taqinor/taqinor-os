import { compte, majuscule } from '../../commun/mots'
import { dateComplete, dateDite } from './dates'

/* La vie d'un numéro telle que le serveur la sert (`series/frise/`) : chaque étape dit ce qui est connu, rien de plus.
   Un nom masqué (fournisseur sans droit d'achat, chantier d'un autre) laisse sa place vide. */
const nomChantierServi = (c) => [c?.nom, c?.ville].filter(Boolean).join(', ')
const de = (nom) => (/^[aeiouéè]/i.test(nom) ? `d'${nom}` : `de ${nom}`)
/* « Camionnette Karim » se dit « dans la camionnette Karim » ; tout autre lieu garde son nom. */
const dans = (nom) => (/^camionnette\b/i.test(nom) ? `dans la ${nom.charAt(0).toLowerCase()}${nom.slice(1)}` : `· ${nom}`)

const ETAPES = {
  recu: ['telecharger', (e) => (e.reception?.fournisseur_nom ? `Reçu ${de(e.reception.fournisseur_nom)}` : 'Reçu')],
  enregistre: ['liste', () => 'Entré au registre'],
  promis: ['etiquette', (e) => (e.chantier?.nom ? `Promis à ${e.chantier.nom}` : 'Promis')],
  charge: ['camion', (e) => (e.lieu?.nom ? `Chargé ${dans(e.lieu.nom)}` : 'Chargé')],
  rendu: ['retour', (e) => (e.lieu?.nom ? `Rendu · ${e.lieu.nom}` : 'Rendu')],
  pose: ['maison', (e) => (e.chantier ? `Posé à ${nomChantierServi(e.chantier)}` : 'Posé')],
  sorti: ['camion', (e) => (e.chantier?.nom ? `Sorti pour ${e.chantier.nom}` : 'Sorti')],
  // Le même échange se dit des deux côtés : le numéro pris, et celui qui est rendu libre.
  echange: ['etiquette', (e) => `${e.echange.pris ? 'Échangé contre' : 'Remplacé par'} ${e.echange.numero}`],
  annule: ['croix', () => 'Geste annulé'],
  retourne: ['retour', () => 'Retourné au fournisseur'],
}

/* Au téléphone, l'étape tient sur une ligne : ni l'année en cours, ni les autres numéros de la réception. */
function detail(e, telephone) {
  const autres = telephone ? 0 : Number(e.reception?.autres)
  return [
    e.etape === 'recu' && !telephone ? dateComplete(e.date) : dateDite(e.date),
    autres > 0 ? `avec ${compte(autres, 'autre')}` : null,
    ['charge', 'echange'].includes(e.etape) && e.chantier?.nom ? `pour ${e.chantier.nom}` : null,
    e.par ? `par ${majuscule(e.par)}` : null,
  ].filter(Boolean).join(' · ')
}

export function etapesFrise(frise, { commande, telephone } = {}) {
  return frise.frise.filter((e) => ETAPES[e.etape]).map((e, i) => {
    const [icone, titre] = ETAPES[e.etape]
    let lien = null
    if (e.etape === 'recu' && commande) lien = [`/stock/achats?commande=${commande}`, 'Voir la réception']
    if (e.etape === 'pose' && e.chantier?.id) lien = [`/chantiers?id=${e.chantier.id}`, 'Ouvrir le chantier']
    return { cle: `${e.etape}-${i}`, etape: e.etape, icone, titre: titre(e), detail: detail(e, telephone), lien }
  })
}

/* L'état servi, pour les numéros que le parc installé ne montre pas. */
export function phraseFrise(frise) {
  const chantier = frise.chantier?.nom ?? null
  const lieu = frise.lieu?.nom ?? null
  const mots = {
    libre: ['En stock, libre', lieu, 'en stock, libre'],
    promis: ['Promis', chantier && `à ${chantier}`, chantier ? `promis à ${chantier}` : 'promis'],
    charge: ['Chargé', [lieu, chantier && `pour ${chantier}`].filter(Boolean).join(' · '), chantier ? `chargé pour ${chantier}` : 'chargé'],
    pose: ['Posé', [nomChantierServi(frise.chantier), frise.depuis && `depuis le ${dateDite(frise.depuis)}`].filter(Boolean).join(' · '), chantier ? `posé à ${nomChantierServi(frise.chantier)}` : 'posé'],
    sorti: ['Sorti', chantier, 'sorti'],
    retourne: ['Retourné au fournisseur', lieu, 'retourné au fournisseur'],
  }[frise.etat]
  return mots ? { etat: frise.etat, mot: mots[0], detail: mots[1] || '', court: mots[2] } : null
}
