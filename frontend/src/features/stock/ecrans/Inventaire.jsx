import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { todayLocalIso } from '../../../lib/dateLocale'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import { useCoqueStock } from '../coque/contexteCoque'
import { lectures } from '../commun/api'
import useLecture from '../commun/useLecture'
import { EtatLecture } from '../commun/Pieces'
import { chiffresDe, compte, lieu } from '../commun/mots'
import CompterTelephone from './CompterTelephone'
import Lieux from './comptage/Lieux'
import Feuille from './comptage/Feuille'
import Ecarts from './comptage/Ecarts'
import useComptage from './comptage/useComptage'
import useCreation from './comptage/useCreation'
import { jourCourt, jourEntier } from './comptage/regles'

/* Stock L5 — inventaire : les lieux à compter, puis la feuille du comptage choisi (`?comptage=<id>`) et ses
   écarts. Au téléphone, la même adresse compte un article à la fois. */
export default function Inventaire() {
  return useCoqueStock()?.telephone ? <CompterTelephone /> : <Bureau />
}

function Depart({ l, onCommencer, envoi, refus, aReprendre, horsLigne }) {
  const dernier = l.dernier_comptage
  return (
    <section className="st-carte st-inv__depart" aria-label={`Compter : ${lieu(l.nom)}`}>
      <h1>{lieu(l.nom)}</h1>
      {l.articles !== undefined && l.articles !== null && <p>{compte(l.articles, 'article')}</p>}
      <p>{dernier ? `Dernier comptage le ${jourCourt(dernier.date)}${dernier.par ? ` par ${dernier.par}` : ''}` : 'Jamais compté'}</p>
      {refus && <p className="st-inv__refus" role="alert">{refus}</p>}
      {aReprendre ? <Link className="st-bouton st-bouton--or" to={`/stock/inventaire?comptage=${aReprendre}`}>Reprendre ce comptage</Link>
        : horsLigne ? <p>Sans réseau : une nouvelle feuille se crée avec le réseau.</p>
        : <button type="button" className="st-bouton st-bouton--or" disabled={envoi} onClick={() => onCommencer(l)}>Compter ce lieu</button>}
    </section>
  )
}

function Bureau() {
  const [params, setParams] = useSearchParams()
  const lireLieux = useCallback(() => lectures.lieux(), [])
  const listeLieux = useLecture(lireLieux)
  const lieux = listeLieux.donnees ?? []
  const [lieuChoisi, setLieuChoisi] = useState(null)
  const creation = useCreation()

  const demande = params.get('comptage')
  const enCours = lieux.find((l) => l.comptage_en_cours)
  const id = demande ?? (lieuChoisi ? null : enCours?.comptage_en_cours.id ?? null)
  const comptage = useComptage(id)
  const { session } = comptage
  const depart = id ? null : lieux.find((l) => l.id === lieuChoisi) ?? lieux[0] ?? null
  const choisi = id ? session?.emplacement ?? null : depart?.id ?? null

  const choisir = (l) => {
    creation.oublier()
    setLieuChoisi(l.id)
    setParams(l.comptage_en_cours ? { comptage: String(l.comptage_en_cours.id) } : {})
  }
  // « Un autre lieu » : le premier sans comptage ouvert, jamais compté d'abord, sinon le plus ancien.
  const autre = () => {
    const libres = lieux.filter((l) => !l.comptage_en_cours && l.id !== choisi)
    const date = (l) => l.dernier_comptage?.date ?? ''
    const suivant = [...libres].sort((a, b) => date(a).localeCompare(date(b)))[0]
    if (suivant) choisir(suivant)
  }
  const commencer = async (l) => {
    const neuf = await creation.creer(l)
    if (!neuf) return
    setParams({ comptage: String(neuf) })
    listeLieux.relire()
  }

  const auj = todayLocalIso()
  return (
    <div className="st-inv">
      <SousTitre>{[jourEntier(auj), chiffresDe(comptage.lueA ?? listeLieux.lueA)].filter(Boolean).join(' · ')}</SousTitre>
      {lieux.length > 1 && (
        <ActionBandeau><button type="button" className="st-bouton st-bouton--nuit" onClick={autre}>Compter un autre lieu</button></ActionBandeau>
      )}
      <Lieux lieux={lieux} choisi={choisi} auj={auj} onChoisir={choisir} />
      <div className="st-inv__corps">
        <EtatLecture chargement={listeLieux.chargement && !listeLieux.donnees} erreur={listeLieux.erreur} relire={listeLieux.relire}
          vide={listeLieux.donnees && !lieux.length && !id ? 'Aucun lieu à compter.' : null} />
        {id && <EtatLecture chargement={comptage.chargement} erreur={comptage.erreur} relire={comptage.relire} />}
        {session && <><Feuille key={session.id} comptage={comptage} /><Ecarts key={`e${session.id}`} comptage={comptage} /></>}
        {depart && <Depart l={depart} onCommencer={commencer} envoi={creation.envoi} refus={creation.refus} aReprendre={creation.aReprendre} horsLigne={creation.horsLigne} />}
      </div>
    </div>
  )
}
