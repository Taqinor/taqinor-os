import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { compte, heure, pluriel } from '../../commun/mots'
import { CHAMPS } from './fichier'

/* « Le fichier » : ce qui a été lu, combien est prêt, quelles colonnes sont reprises. */
const MODELE = `data:text/csv;charset=utf-8,${encodeURIComponent('\ufeffnom;référence;marque;quantité\r\n')}`

export default function CarteFichier({ brouillon, lues, pretes, aCorriger, existants, aZero, occupe, choisir }) {
  const champ = useRef(null)
  const [detail, setDetail] = useState(false)
  const reconnues = brouillon ? Object.keys(brouillon.colonnes).sort((a, b) => brouillon.colonnes[a] - brouillon.colonnes[b]) : []
  const laissees = brouillon?.laissees || []
  return (
    <section className={`st-carte dm-fichier${brouillon ? (existants || aZero ? ' dm-fichier--avis' : '') : ' dm-fichier--vide'}`} aria-label="Le fichier" onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (!occupe) choisir(e.dataTransfer.files[0]) }}>
      <div className="dm-fichier__nom">
        <span className="dm-rangee">
          <Icone nom="liste" taille={20} />
          <strong>{brouillon ? `${brouillon.nom}, tableur` : 'Aucun fichier choisi'}</strong>
          <span>{brouillon ? `lu à ${heure(brouillon.lu)}` : ''}</span>
        </span>
        <button type="button" className="st-bouton dm-doux" disabled={occupe} onClick={() => champ.current.click()}>
          {occupe ? 'Un instant…' : brouillon ? 'Choisir un autre fichier' : 'Choisir un fichier'}
        </button>
        <input ref={champ} type="file" accept=".csv,.xlsx" hidden data-testid="dm-fichier"
          onChange={(e) => { choisir(e.target.files[0]); e.target.value = '' }} />
      </div>
      {brouillon ? (
        <>
          <div className="dm-chiffres">
            <p><b>{lues}</b><span>{pluriel(lues, 'article lu', 'articles lus')}</span></p>
            <p className="dm-ok"><b>{pretes}</b><span><Icone nom="coche" taille={14} />{pluriel(pretes, 'prêt')}</span></p>
            <p className={aCorriger ? 'dm-manque' : undefined}><b>{aCorriger}</b><span>{aCorriger > 0 && <Icone nom="alerte" taille={14} />}à corriger</span></p>
          </div>
          <div className="dm-colonnes">
            <span>{compte(reconnues.length, 'colonne reconnue', 'colonnes reconnues')} : {reconnues.map((c) => CHAMPS[c] || c).join(', ')}.
              {laissees.length > 0 && ` ${compte(laissees.length, 'colonne laissée', 'colonnes laissées')} : ${laissees.join(', ')}.`}</span>
            <button type="button" aria-expanded={detail} onClick={() => setDetail(!detail)}>{detail ? 'Fermer' : 'Voir'}</button>
            {detail && (
              <ul>
                {brouillon.entetes.map((e, i) => {
                  const c = reconnues.find((r) => brouillon.colonnes[r] === i)
                  return <li key={e}>{e} : {c ? CHAMPS[c] || c : 'laissée'}</li>
                })}
              </ul>
            )}
          </div>
          {existants > 0 && <p className="dm-fichier__avis">{compte(existants, 'article existe déjà : il ne sera pas touché', 'articles existent déjà : ils ne seront pas touchés')}.</p>}
          {aZero > 0 && <p className="dm-fichier__avis">{aZero} {pluriel(aZero, 'article')} sur {lues} {aZero > 1 ? 'ont' : 'a'} une quantité de 0. Est-ce voulu ?</p>}
        </>
      ) : (
        <>
          <p className="dm-fichier__aide"><strong>Déposez votre tableur ici</strong></p>
          <p className="dm-fichier__aide">Un tableur CSV ou XLSX, une ligne par article : nom, référence, marque, quantité. Rien n&apos;est écrit sans votre accord.</p>
          <a className="st-bouton dm-doux" href={MODELE} download="modele-stock.csv">Télécharger un modèle</a>
          <p className="dm-fichier__aide">Je n&apos;ai pas de tableur : <Link to="/stock/produits">ajouter à la main</Link></p>
        </>
      )}
    </section>
  )
}
