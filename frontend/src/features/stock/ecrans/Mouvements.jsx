/* Stock L5 — Mouvements au bureau : le journal à gauche, le geste en cours à droite (`?geste=`). */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import '../../../styles/stock/84-mouvements-l5.css'
import { lectures } from '../commun/api'
import useLecture from '../commun/useLecture'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import Icone from '../dessin/Icone'
import { useHasPermission } from '../../../hooks/useHasPermission'
import Journal from './mouvements/Journal'
import Panneau from './mouvements/Panneau'
import { TITRES } from './mouvements/titres'
import { cleJour, jourLong } from './mouvements/journal'

const uniques = (liste) => [...new Map(liste.map((x) => [x.cle, x])).values()]

/* Le serveur plafonne la page à 200 : on suit `next` pour que chaque article reste choisissable et scannable. */
const lireProduits = async () => {
  const tous = []
  for (let page = 1; page <= 50; page += 1) {
    const d = await lectures.produits({ page_size: 200, page })
    tous.push(...(d.results || d))
    if (!d.next) break
  }
  return tous
}

export default function Mouvements() {
  const [recherche, setRecherche] = useSearchParams()
  const magasin = useHasPermission('stock_magasin')
  const geste = recherche.get('nouveau') === '1' ? 'sortir' : recherche.get('geste')
  const ouvert = magasin && Boolean(TITRES[geste])
  const [filtres, setFiltres] = useState({
    genre: '', periode: '7', chantier: (!geste && Number(recherche.get('chantier'))) || '', personne: '',
    // La fiche écrit `article=` ; avec un geste ouvert, ce paramètre préremplit le panneau et ne filtre pas le journal.
    article: recherche.get('produit') || (!geste && recherche.get('article')) || '',
  })
  const [version, setVersion] = useState(0)
  const [reperes, setReperes] = useState({ auj: 0, lignes: [] })
  const aujourdhui = useLecture(lectures.aujourdhui)
  const lieuxLus = useLecture(lectures.lieux)
  const produitsLus = useLecture(lireProduits)
  const lieux = lieuxLus.donnees
  const produits = produitsLus.donnees
  const auj = cleJour()

  /* Le sous-titre compte les lignes du jour ; les listes de filtres viennent des 100 dernières lignes. */
  useEffect(() => {
    let vivant = true
    Promise.all([
      lectures.journal({ date_min: auj, date_max: auj, page_size: 1 }),
      lectures.journal({ page_size: 100 }),
    ]).then(([jour, tout]) => { if (vivant) setReperes({ auj: jour.count, lignes: tout.results }) })
      .catch(() => { if (vivant) setReperes({ auj: null, lignes: [] }) })
    return () => { vivant = false }
  }, [auj, version])

  const personnes = useMemo(() => uniques(reperes.lignes.filter((l) => l.par).map((l) => ({ cle: l.par.id, mot: l.par.nom }))), [reperes])
  const chantiers = useMemo(() => uniques([
    ...reperes.lignes.filter((l) => l.installation).map((l) => ({ cle: l.installation.id, mot: l.installation.nom })),
    ...(aujourdhui.donnees?.a_charger || []).map((c) => ({ cle: c.installation.id, mot: c.installation.nom })),
  ]), [reperes, aujourdhui.donnees])
  const listeProduits = useMemo(() => produits || [], [produits])
  const listeLieux = useMemo(() => lieux || [], [lieux])
  const articles = useMemo(() => listeProduits.map((p) => ({ cle: p.id, mot: p.nom })), [listeProduits])

  const aller = (champs) => setRecherche((p) => {
    const q = new URLSearchParams(p)
    q.delete('nouveau')
    Object.entries(champs).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k)))
    return q
  }, { replace: true })
  const ecrit = () => { setVersion((v) => v + 1); aujourdhui.relire() }

  return (
    <div className="mv-ecran">
      <SousTitre>
        {jourLong(auj)}{reperes.auj ? ` · ${reperes.auj} ligne${reperes.auj > 1 ? 's' : ''} depuis ce matin` : ''}
      </SousTitre>
      {magasin && !ouvert ? (
        <ActionBandeau>
          <button type="button" className="st-bouton st-bouton--nuit" onClick={() => aller({ geste: 'charger' })}>
            <Icone nom="plus" taille={18} />Nouveau mouvement
          </button>
        </ActionBandeau>
      ) : null}
      <Journal filtres={filtres} onFiltre={(k, v) => setFiltres((f) => ({ ...f, [k]: v }))} personnes={personnes}
        chantiers={chantiers} articles={articles} version={version} onChange={ecrit} />
      {ouvert ? (
        <Panneau geste={geste} onGeste={(g) => aller({ geste: g })} onFermer={() => aller({ geste: '', article: '', chantier: '' })}
          onChantier={(c) => aller({ chantier: String(c) })} onEcrit={ecrit}
          auj={aujourdhui.donnees} aujLu={aujourdhui} listes={[lieuxLus, produitsLus]} chantier={recherche.get('chantier')} article={recherche.get('article')}
          produits={listeProduits} lieux={listeLieux} personnes={personnes} />
      ) : null}
    </div>
  )
}
