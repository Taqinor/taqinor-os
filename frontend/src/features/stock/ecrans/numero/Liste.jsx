import { useState } from 'react'
import Icone from '../../dessin/Icone'
import { jour } from '../../commun/mots'
import { cleDe, etatDe, nomChantier, place } from './donnees'

const FILTRES = [['tous', 'Tous', () => true], ['stock', 'En stock', (e) => e === 'libre' || e === 'promis'], ['poses', 'Posés', (e) => e === 'pose']]

function ligne(fiche, u) {
  const etat = etatDe(u)
  const chantier = nomChantier(fiche, u)
  if (etat === 'pose') return [<Icone key="i" nom="maison" taille={15} />, chantier ? `posé · ${chantier}` : 'posé']
  if (etat === 'promis') {
    const date = fiche.chantiers[u.registre.installation]?.date_pose
    return [<Icone key="i" nom="etiquette" taille={15} className="st-num__promis" />, [chantier ? `promis à ${chantier}` : 'promis', date && jour(date, { relatif: false })].filter(Boolean).join(' · ')]
  }
  if (etat === 'libre') return [<span key="i" className="st-num__point" />, ['libre', place(fiche, u).split(', ')[1]].filter(Boolean).join(' · ')]
  return [<span key="i" className="st-num__point" data-ton="gris" />, etat === 'retourne' ? 'retourné au fournisseur' : etat === 'sorti' ? 'sorti' : 'à renseigner']
}

/* « Les numéros de cet article » : la liste, ses trois filtres et le compte contre le stock. */
export default function Liste({ fiche, chercher }) {
  const [filtre, setFiltre] = useState('tous')
  const { unites, produit, complet } = fiche
  const nombre = (garde) => unites.filter((u) => garde(etatDe(u))).length
  const enStock = nombre(FILTRES[1][2])
  const stock = produit?.quantite_stock == null ? null : Number(produit.quantite_stock)
  const recus = unites.every((u) => !u.registre || u.registre.reference_reception)
  const garde = FILTRES.find(([c]) => c === filtre)[2]
  return (
    <section className="st-num__liste st-num__carte">
      <h2>Les numéros de cet article</h2>
      <p>{produit ? <>{produit.nom} :<br /></> : null}
        {complet ? `${unites.length} ${recus ? 'reçus' : 'numéros connus'}, ${enStock} en stock, ${nombre(FILTRES[2][2])} posés` : 'Liste partielle'}</p>
      <div className="st-num__filtres" role="group" aria-label="Filtrer les numéros">
        {FILTRES.map(([code, mot, g]) => (
          <button key={code} type="button" aria-pressed={filtre === code} onClick={() => setFiltre(code)}>{mot}{complet ? ` ${nombre(g)}` : ''}</button>
        ))}
      </div>
      <ul>
        {unites.filter((u) => garde(etatDe(u))).map((u) => {
          const [dessin, texte] = ligne(fiche, u)
          return (
            <li key={cleDe(u)} data-choisi={cleDe(u) === cleDe(fiche.unite) || undefined}>
              <button type="button" aria-current={cleDe(u) === cleDe(fiche.unite) ? 'true' : undefined} onClick={() => chercher(u.serie, u.produit)}>
                <span><strong>{u.serie}</strong><span><i>{dessin}</i>{texte}</span></span>
                <Icone nom="droite" taille={16} />
              </button>
            </li>
          )
        })}
      </ul>
      {complet && stock !== null ? (
        <p className="st-num__compte" data-ton={stock === enStock ? 'ok' : 'manque'}>
          <Icone nom={stock === enStock ? 'coche' : 'alerte'} taille={16} trait={2.2} />
          {stock} en stock, {enStock} {enStock > 1 ? 'numéros' : 'numéro'} : {stock === enStock ? 'le compte est juste.' : 'le compte ne tombe pas juste.'}
        </p>
      ) : null}
    </section>
  )
}
