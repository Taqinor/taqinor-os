import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { EtatEnvoi, EtatLecture } from '../../commun/Pieces'
import { chiffresDe, jour, nomCourt, quantite, uniteDe } from '../../commun/mots'
import { lireNumeros, mesLignes, prochainArrivage } from './donnees'
import Combien from './Combien'
import Demander from './Demander'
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
  const nom = nomCourt(p)
  useEffect(() => { if (nom) onNom(nom) }, [nom, onNom])

  const droits = jourJ.donnees?.droits
  const lignes = promis.donnees?.lignes ?? []
  const sien = lignes.find((l) => l.votre_chantier)
  const proche = sien ?? (droits?.gerer_le_magasin ? lignes[0] : null)
  // Ce chantier a-t-il encore quelque chose à charger ? Sans réponse, le bouton reste.
  const vise = droits?.charger ? proche?.installation_id : null
  const lireListe = useCallback(() => lectures.aCharger(vise), [vise])
  const aCharger = useLecture(vise ? lireListe : null).donnees
  const toutCharge = aCharger?.charge === true
    || Boolean(aCharger?.lignes?.length && aCharger.lignes.every((l) => !(Number(l.quantite) > 0)))

  if (!p) return <EtatLecture chargement={produit.chargement} erreur={produit.erreur} relire={produit.relire} />

  const arrivage = prochainArrivage(p)
  const serie = series.donnees
  const serieRefusee = series.erreur?.response?.status === 403
  const lignesOu = mesLignes(p, lieux.donnees, jourJ.donnees)
  const q = (v) => quantite(v, uniteDe(p)) ?? 'à renseigner'
  const prochain = (
    <p><strong>Prochain arrivage</strong>{arrivage
      ? `${jour(arrivage.date, { relatif: false }) ?? 'date à confirmer'} : ${q(arrivage.quantite)}`
      : 'rien de prévu'}</p>
  )
  // Les chantiers d'une demande : ceux à qui l'article est promis (les miens sans le magasin), puis ceux à charger.
  const chantiers = [...new Map([
    ...lignes.filter((l) => droits?.gerer_le_magasin || l.votre_chantier).map((l) => [l.installation_id, l.nom]),
    ...(jourJ.donnees?.a_charger ?? []).map((c) => [c.installation?.id, c.installation?.nom]),
  ].filter(([cle]) => cle))].map(([cle, nom]) => ({ id: cle, nom }))
  const chantier = sien ? `?chantier=${sien.installation_id}` : ''

  return (
    <>
      <EtatEnvoi apres={chiffresDe(jourJ.donnees?.genere_le ?? produit.lueA)} />
      <Combien p={p} />

      {lignesOu?.length || lieux.erreur ? (
        <section className="ch-carte ch-ou">
          <h2>Où</h2>
          <ul>
            {lignesOu?.map((l) => (
              <li key={l.cle}>
                <Icone nom={l.depot ? 'depot' : 'camion'} taille={19} trait={2} />
                <span>{l.nom}</span>
                <strong>{q(l.quantite)}</strong>
              </li>
            ))}
          </ul>
          {lieux.erreur ? <EtatLecture erreur={lieux.erreur} relire={lieux.relire} /> : null}
        </section>
      ) : null}

      {promis.erreur
        ? <EtatLecture erreur={promis.erreur} relire={promis.relire} />
        : <Promis lignes={lignes} />}

      {droits?.demander_au_bureau === true && (droits.gerer_le_magasin || chantiers.length)
        ? <Demander article={p} chantiers={chantiers} initial={proche?.installation_id}>{prochain}</Demander>
        : <div className="ch-arrivage">{prochain}</div>}

      {jourJ.erreur ? <EtatLecture erreur={jourJ.erreur} relire={jourJ.relire} /> : null}
      {series.erreur && !serieRefusee ? <EtatLecture erreur={series.erreur} relire={series.relire} /> : null}
      {droits?.charger || serie?.total ? (
        <div className="ch-duo">
          {droits?.charger ? <Link className="ch-second" to={`/stock/rendre${chantier}`}><Icone nom="depot" taille={19} trait={2} />Rendre</Link> : null}
          {serie?.total ? (
            <button type="button" className="ch-second" aria-expanded={numeros} onClick={() => setNumeros((v) => !v)}>
              <Icone nom="scan" taille={19} trait={2} />{serie.total > 1 ? `Les ${serie.total} numéros` : 'Le numéro'}
            </button>
          ) : null}
        </div>
      ) : null}
      {numeros && serie ? <Numeros series={serie.lignes} /> : null}
      {droits?.charger && !toutCharge ? (
        <Link className="st-bouton st-bouton--or ch-or" to={proche ? `/stock/charger?chantier=${proche.installation_id}` : '/stock/charger'}>
          Charger pour {proche ? proche.nom : 'un chantier'}
        </Link>
      ) : null}
    </>
  )
}
