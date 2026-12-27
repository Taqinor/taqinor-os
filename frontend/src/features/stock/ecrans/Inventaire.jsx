import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { todayLocalIso } from '../../../lib/dateLocale'
import { useIsAdmin } from '../../../hooks/useHasPermission'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import { useCoqueStock } from '../coque/contexteCoque'
import { lectures } from '../commun/api'
import useLecture from '../commun/useLecture'
import { EtatLecture } from '../commun/Pieces'
import { chiffresDe, compte, heure, lieu } from '../commun/mots'
import CompterTelephone from './CompterTelephone'
import Lieux from './comptage/Lieux'
import Feuille from './comptage/Feuille'
import Ecarts from './comptage/Ecarts'
import useComptage from './comptage/useComptage'
import useCreation from './comptage/useCreation'
import { jourCourt, jourEntier, textesLieu } from './comptage/regles'

/* Stock L5 — inventaire : les lieux à compter, puis la feuille du comptage choisi (`?comptage=<id>`) et ses
   écarts. Au téléphone, la même adresse compte un article à la fois. */
export default function Inventaire() {
  return useCoqueStock()?.telephone ? <CompterTelephone /> : <Bureau />
}

const peutCompter = (l) => l.peut_compter !== false

function Depart({ l, onCommencer, envoi, refus, aReprendre, horsLigne, premier }) {
  const dernier = l.dernier_comptage
  return (
    <section className="st-carte st-inv__depart" aria-label={`Compter : ${lieu(l.nom)}`}>
      <h1>{lieu(l.nom)}</h1>
      {l.articles !== undefined && l.articles !== null && <p>{compte(l.articles, 'article')}</p>}
      <p>{dernier ? `Dernier comptage le ${jourCourt(dernier.date)}${dernier.par ? ` par ${dernier.par}` : ''}` : 'Jamais compté'}</p>
      {refus && <p className="st-inv__refus" role="alert">{refus}</p>}
      {aReprendre ? <Link className="st-bouton st-bouton--or" to={`/stock/inventaire?comptage=${aReprendre}`}>Reprendre ce comptage</Link>
        : !peutCompter(l) ? <p>Vous ne comptez pas ce lieu.</p>
        : horsLigne ? <p>Sans réseau : une nouvelle feuille se crée avec le réseau.</p>
        : <button type="button" className="st-bouton st-bouton--or" disabled={envoi} onClick={() => onCommencer(l)}>Compter ce lieu</button>}
      {premier && <Link className="st-bouton st-bouton--lien" to="/stock/demarrage">Démarrage guidé</Link>}
    </section>
  )
}

/* « Compter un autre lieu » : la liste de tous les lieux ; une feuille déjà ouverte se reprend. */
function Choix({ lieux, auj, onChoisir, onFermer }) {
  return (
    <section className="st-carte st-inv__choix" aria-label="Compter quel lieu ?">
      <h1>Compter quel lieu ?</h1>
      <ul>
        {lieux.map((l) => (
          <li key={l.id}>
            <span><strong>{lieu(l.nom)}</strong><span>{textesLieu(l, auj, heure).filter(Boolean).join(' · ')}</span></span>
            {!l.comptage_en_cours && !peutCompter(l) ? <span>Vous ne comptez pas ce lieu.</span> : (
              <button type="button" className="st-bouton st-bouton--contour" aria-label={`${l.comptage_en_cours ? 'Reprendre' : 'Compter'} : ${lieu(l.nom)}`}
                onClick={() => onChoisir(l)}>
                {l.comptage_en_cours ? 'Reprendre' : 'Compter'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="st-bouton st-bouton--lien" onClick={onFermer}>Fermer</button>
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
  const [neuve, setNeuve] = useState(null) // la feuille qu'on vient d'ouvrir ici : ses cases sont prêtes à la saisie
  const admin = useIsAdmin()

  const demande = params.get('comptage')
  const enCours = lieux.find((l) => l.comptage_en_cours)
  // La feuille montrée d'office reste à l'écran une fois terminée.
  const [tenue, setTenue] = useState(null)
  if (!demande && !lieuChoisi && !tenue && enCours) setTenue(enCours.comptage_en_cours.id)
  const id = demande ?? (lieuChoisi ? null : tenue ?? enCours?.comptage_en_cours.id ?? null)
  const comptage = useComptage(id)
  const { session } = comptage
  const [aChoisir, setAChoisir] = useState(false)

  // Les tuiles suivent la feuille : elle change (un nombre, un écart appliqué, la fin), les lieux se relisent.
  const etat = session ? [session.statut, ...comptage.lignes.map((l) => `${l.compte}/${l.applique_le ?? ''}/${l.quantite_comptee}`)].join() : null
  const vu = useRef(null)
  const { relire: relireLieux } = listeLieux
  useEffect(() => {
    if (!etat) return
    if (vu.current?.id === id && vu.current.etat !== etat) relireLieux()
    vu.current = { id, etat }
  }, [id, etat, relireLieux])
  const depart = id ? null : lieux.find((l) => l.id === lieuChoisi) ?? lieux.find(peutCompter) ?? lieux[0] ?? null
  const choisi = id ? session?.emplacement ?? null : depart?.id ?? null

  const choisir = (l) => {
    creation.oublier()
    setAChoisir(false)
    setTenue(null)
    setLieuChoisi(l.id)
    setParams(l.comptage_en_cours ? { comptage: String(l.comptage_en_cours.id) } : {})
  }
  const commencer = async (l) => {
    const neuf = await creation.creer(l)
    if (!neuf) return
    setNeuve(neuf)
    setParams({ comptage: String(neuf) })
    listeLieux.relire()
  }

  const auj = todayLocalIso()
  // Aucun lieu n'a encore été compté : le premier comptage mène aussi au démarrage guidé.
  const premier = admin && lieux.length > 0 && lieux.every((l) => !l.dernier_comptage)
  return (
    <div className="st-inv">
      <SousTitre>{[jourEntier(auj), chiffresDe(comptage.lueA ?? listeLieux.lueA)].filter(Boolean).join(' · ')}</SousTitre>
      {lieux.length > 1 && (
        <ActionBandeau><button type="button" className="st-bouton st-bouton--nuit" aria-expanded={aChoisir} onClick={() => { setAChoisir((v) => !v); listeLieux.relire() }}>Compter un autre lieu</button></ActionBandeau>
      )}
      <Lieux lieux={lieux} choisi={choisi} auj={auj} onChoisir={choisir} />
      <div className="st-inv__corps">
        {aChoisir ? <Choix lieux={lieux} auj={auj} onChoisir={choisir} onFermer={() => setAChoisir(false)} /> : <>
          <EtatLecture chargement={listeLieux.chargement && !listeLieux.donnees} erreur={listeLieux.erreur} relire={listeLieux.relire}
            vide={listeLieux.donnees && !lieux.length && !id ? 'Aucun lieu à compter.' : null} />
          {id && <EtatLecture chargement={comptage.chargement} erreur={comptage.erreur} relire={comptage.relire} />}
          {session && <><Feuille key={session.id} comptage={comptage} premier={premier} ouverte={session.id === neuve} /><Ecarts key={`e${session.id}`} comptage={comptage} /></>}
          {depart && <Depart l={depart} onCommencer={commencer} envoi={creation.envoi} refus={creation.refus} aReprendre={creation.aReprendre} horsLigne={creation.horsLigne} premier={premier && !session} />}
        </>}
      </div>
    </div>
  )
}
