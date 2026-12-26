import { useState } from 'react'
import usePhotosReservees, { PHOTOS_RESERVEES } from '../fiche/usePhotosReservees'
import { bilanConstats, constatNettoye, constatsClient } from './pointsRecette'
import { Coche } from './pictos'

const PUCE = { oui: '✓', non: '✕', vide: '…', info: 'i' }

/** Un constat ou un essai. Une photo que ce compte ne peut pas ouvrir se dit, elle ne vaut plus une preuve à l'écran. */
function Ligne({ p }) {
  const [illisible, setIllisible] = useState(null)
  const reservee = usePhotosReservees() && !!p.photo
  const fermee = reservee || (!!p.photo && illisible === p.photo)
  const etat = fermee ? 'info' : p.etat
  return (
    <li data-etat={etat}>
      <span className="ch-reception__puce" aria-hidden="true">{PUCE[etat]}</span>
      <span><strong>{p.titre}</strong>
        <small className="ch-reception__mesure">{[p.mesure, p.attendu].filter(Boolean).map((t) => `${t} · `).join('')}
          <span className="ch-reception__mot">{reservee ? PHOTOS_RESERVEES : fermee ? "La photo ne s'ouvre pas ici" : p.mot}</span></small></span>
      {p.photo && !fermee ? (
        <img className="ch-reception__preuve" src={p.photo} alt="Le chantier nettoyé" onError={() => setIllisible(p.photo)} />
      ) : null}
    </li>
  )
}

/* « Ce que nous avons vérifié ensemble » : les constats dits au client, chacun prouvé par une donnée du chantier, puis,
   derrière « Voir les essais », les essais de la fiche. Le compte est celui des lignes affichées ; la phrase des essais
   refusés reste toujours visible. Chantier de pompage : ses essais SONT les constats, suivis de la photo du chantier nettoyé. */
export default function Verifications({ id, courant, lecture, bilan, resultat, dateEssai, reception, agricole, materiel }) {
  const { fiche, points } = lecture
  const [essais, setEssais] = useState(false)
  const nettoye = constatNettoye(reception)
  const parConstats = !agricole && points.length > 0
  const lignes = parConstats
    ? (essais ? points : [...constatsClient(fiche, materiel), nettoye])
    : [...points, ...(nettoye.photo ? [nettoye] : [])]
  // Le jour des essais se lit avec les essais.
  const montre = parConstats && !essais ? bilanConstats(lignes, reception?.pv_signe) : bilan
  // Le compte nomme déjà les essais : la date ne le répète pas.
  const jour = dateEssai && !(parConstats && !essais) ? `${montre.compte ? 'le' : 'essais du'} ${dateEssai}` : null
  return (
    <section id="reception-verifier" className="ch-carte ch-reception__verifs" data-courant={courant}
      data-dense={lignes.length > 6 ? 'oui' : 'non'} aria-label="Ce que nous avons vérifié ensemble">
      <div className="ch-reception__tete">
        <h2 className="ch-reception__titre">Ce que nous avons vérifié ensemble</h2>
        {montre.compte || resultat || jour ? (
          <span className="ch-reception__bilan" data-fait={montre.complet ? 'oui' : 'non'}>
            {montre.complet ? <Coche /> : null}
            {[montre.compte ?? resultat, jour].filter(Boolean).join(' · ')}
          </span>
        ) : null}
        {parConstats ? (
          <button type="button" className="ch-reception__lien ch-reception__bascule" onClick={() => setEssais(!essais)}>
            {essais ? 'Revenir aux constats' : 'Voir les essais'}</button>
        ) : null}
      </div>
      {bilan.refuses ? <p className="ch-reception__note ch-reception__refuses">{bilan.refuses}</p> : null}
      {points.length ? null : (
        <div className="ch-reception__vide" role="status">
          <p className="ch-reception__note">{fiche
            ? "La fiche de recette est ouverte, mais aucun résultat d'essai n'y est encore saisi. Les essais se saisissent dans la fiche du chantier, onglet Jalons."
            : "Aucun essai n'est encore saisi pour ce chantier. Les essais se saisissent dans la fiche du chantier, onglet Jalons."}</p>
          <a className="ch-reception__bouton ch-reception__bouton--lien" href={`/chantiers?id=${id}&onglet=jalons`}>Ouvrir la fiche du chantier</a>
        </div>
      )}
      {lignes.length ? <ul className="ch-reception__grille">{lignes.map((p) => <Ligne key={p.cle} p={p} />)}</ul> : null}
    </section>
  )
}
