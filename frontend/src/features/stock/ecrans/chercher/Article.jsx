import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { EtatEnvoi, EtatLecture } from '../../commun/Pieces'
import { chiffresDe, jour, quantite } from '../../commun/mots'
import { lireNumeros, mesLignes, prochainArrivage, phrase } from './donnees'
import Promis from './Promis'
import Numeros from './Numeros'

/** Un article : disponible d'abord, puis où il est, à qui il est promis, ce qui arrive, et le geste. */
export default function Article({ id, onNom }) {
  const lireProduit = useCallback(() => lectures.produit(id), [id])
  const lirePromis = useCallback(() => lectures.promis(id), [id])
  const lireSeries = useCallback(() => lireNumeros(id), [id])
  const produit = useLecture(lireProduit)
  const promis = useLecture(lirePromis)
  const series = useLecture(lireSeries)
  const jourJ = useLecture(lectures.aujourdhui)
  const lieux = useLecture(lectures.lieux)
  const [numeros, setNumeros] = useState(false)
  const p = produit.donnees
  useEffect(() => { if (p?.nom) onNom(p.nom) }, [p?.nom, onNom])

  if (!p) return <EtatLecture chargement={produit.chargement} erreur={produit.erreur} relire={produit.relire} />

  const droits = jourJ.donnees?.droits
  const lignes = promis.donnees?.lignes ?? []
  const sien = lignes.find((l) => l.votre_chantier)
  const proche = sien ?? (droits?.gerer_le_magasin ? lignes[0] : null)
  const enRoute = p.quantite_en_route ?? p.quantite_en_commande
  const arrivage = prochainArrivage(p)
  const serie = series.donnees ?? []
  const q = (v) => quantite(v, p.unite) ?? 'à renseigner'
  const chantier = sien ? `?chantier=${sien.installation_id}` : ''

  return (
    <>
      <EtatEnvoi apres={chiffresDe(jourJ.donnees?.genere_le ?? produit.lueA)} />
      <section className="ch-nuit" aria-label="Combien">
        <div className="ch-nuit__haut">
          <Vignette produit={p} taille={108} />
          <div className="ch-nuit__textes">
            <h1>{p.nom}</h1>
            <span className="ch-ref">{p.sku}</span>
            <p><strong>{q(p.quantite_disponible)}</strong><span>disponible</span></p>
          </div>
        </div>
        <dl>
          <div><dt>En stock</dt><dd>{q(p.quantite_stock)}</dd></div>
          <div><dt>Promis</dt><dd>{q(p.quantite_reservee)}</dd></div>
          <div><dt>En route</dt><dd>{q(enRoute)}</dd></div>
        </dl>
        <p className="ch-phrase">{phrase(p)}</p>
      </section>

      <section className="ch-carte ch-ou">
        <h2>Où</h2>
        <ul>
          {mesLignes(p, lieux.donnees, jourJ.donnees).map((l) => (
            <li key={l.cle}>
              <Icone nom={l.depot ? 'depot' : 'camion'} taille={19} trait={2} />
              <span>{l.nom}</span>
              <strong>{q(l.quantite)}</strong>
            </li>
          ))}
        </ul>
      </section>

      {promis.erreur
        ? <EtatLecture erreur={promis.erreur} relire={promis.relire} />
        : <Promis lignes={lignes} />}

      <div className="ch-arrivage">
        <p><strong>Prochain arrivage</strong>{arrivage
          ? `${jour(arrivage.date, { relatif: false }) ?? 'date à confirmer'} : ${q(arrivage.quantite)}`
          : 'rien de prévu'}</p>
      </div>

      {jourJ.erreur ? <EtatLecture erreur={jourJ.erreur} relire={jourJ.relire} /> : null}
      {droits?.charger || serie.length ? (
        <div className="ch-duo">
          {droits?.charger ? <Link className="ch-second" to={`/stock/rendre${chantier}`}><Icone nom="depot" taille={19} trait={2} />Rendre</Link> : null}
          {serie.length ? (
            <button type="button" className="ch-second" aria-expanded={numeros} onClick={() => setNumeros((v) => !v)}>
              <Icone nom="scan" taille={19} trait={2} />{serie.length > 1 ? `Les ${serie.length} numéros` : 'Le numéro'}
            </button>
          ) : null}
        </div>
      ) : null}
      {numeros ? <Numeros series={serie} /> : null}
      {droits?.charger ? (
        <Link className="st-bouton st-bouton--or ch-or" to={proche ? `/stock/charger?chantier=${proche.installation_id}` : '/stock/charger'}>
          Charger pour {proche ? proche.nom : 'un chantier'}
        </Link>
      ) : null}
    </>
  )
}
