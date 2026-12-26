/* Charger une camionnette : la liste d'un chantier est lue telle quelle (`gestes/a-charger/`), rien n'est calculé ici. */
import { Fragment, useCallback, useState } from 'react'
import Icone from '../../dessin/Icone'
import { genreArticle } from '../../dessin/genreArticle'
import { adresses, lectures } from '../../commun/api'
import { lieu, pluriel, quantite } from '../../commun/mots'
import { Link } from 'react-router-dom'
import Collegue from '../gestestelephone/Collegue'
import useLecture from '../../commun/useLecture'
import { EtatLecture } from '../../commun/Pieces'
import { jourCourt, prenom } from './journal'
import { Ajout, LigneSaisie } from './articles'
import { ligneDe, pourquoiChoisir, qte } from './lignesGeste'
import useGeste from './useGeste'
import { MOTS } from './titres'
import Pied from './Pied'

const LE = { onduleur: "l'onduleur", cable: 'le câble', panneau: 'les panneaux', batterie: 'la batterie', rail: 'les rails',
  crochet: 'les crochets', coffret: 'le coffret', connecteur: 'les connecteurs', pompe: 'la pompe', variateur: 'le variateur' }
const nomDe = (van) => van.equipe?.nom || van.nom.split(' ').pop()
const articles = (n) => `${n} article${n > 1 ? 's' : ''}`
const FEMININS = ['la batterie', 'la pompe']
const charges = (marques) => {
  const fem = marques.every((m) => FEMININS.includes(m))
  const plusieurs = marques.length > 1 || marques[0]?.startsWith('les ')
  return `chargé${fem ? 'e' : ''}${plusieurs ? 's' : ''}`
}
/* Titre quand aucune liste n'est servie : une panne ou une section absente ne dit jamais « aucun ». */
const sansChantier = (id, auj, aujLu) => {
  if (id) return ''
  if (aujLu.erreur || (auj && !auj.a_charger)) return 'Les chantiers à charger ne sont pas disponibles'
  return auj ? 'Aucun chantier annoncé à charger' : ''
}

function Serie({ numeros, fautif, onChanger }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div className="mv-serie">
      <Icone nom="scan" taille={16} />
      {ouvert ? (
        <input type="text" aria-label="Numéro de série" value={numeros.join(', ')}
          onChange={(e) => onChanger(e.target.value.split(',').map((x) => x.trimStart()))} />
      ) : (
        <span>{numeros.some(Boolean) ? <>Numéro de série : <b>{numeros.map((x, i) => (
          <Fragment key={i}>{i ? ', ' : ''}{x === fautif ? <mark>{x}</mark> : x}</Fragment>
        ))}</b></> : 'Série à compléter'}</span>
      )}
      <button type="button" className="mv-lien" aria-label="Changer le numéro de série" onClick={() => setOuvert(!ouvert)}>
        {ouvert ? 'Garder' : 'Changer'}
      </button>
    </div>
  )
}

/* « 112 au dépôt · 12 camionnette Hamza » : où est le reste, quand le dépôt n'en a pas assez. */
const ailleurs = (produit, ligne) => {
  const vans = (produit?.stock_par_emplacement ?? []).filter((e) => !e.is_principal && !e.is_transit && e.quantite > 0)
  return vans.length ? [`${quantite(ligne.au_depot)} au dépôt`, ...vans.map((e) => `${quantite(e.quantite)} ${e.emplacement_nom.replace(/^C/, 'c')}`)].join(' · ') : ''
}
function AuDela({ ailleurs: ou }) {
  return (
    <p className="mv-ailleurs">
      {ou ? <span>{ou}</span> : null}
      <Link className="mv-lien" to="/stock/mouvements?geste=recevoir">Recevoir une commande</Link>
    </p>
  )
}

export default function Charger({ auj, aujLu, chantier, article, onChantier, produits, lieux, personnes, onFait, onEcrit, tenues }) {
  const liste = auj?.a_charger || []
  const id = Number(chantier) || liste[0]?.installation.id || null
  const lire = useCallback(() => (id ? lectures.aCharger(id) : Promise.resolve(null)), [id])
  const lu = useLecture(lire)
  const d = lu.donnees
  const [etat, setEtat] = useState({ source: null, article: null, lignes: [], remis: '', choisie: '' })
  const p = produits.find((x) => String(x.id) === String(article))
  if (d && (etat.source !== d || etat.article !== (p?.id ?? null))) {
    const base = etat.source === d ? etat.lignes : d.lignes.map((l) => ({
      ...l, quantite: String(Number(l.quantite)), numeros: l.numeros_serie || [], attendue: l.numeros_serie?.length > 0,
    }))
    setEtat({
      source: d, article: p?.id ?? null, remis: etat.source === d ? etat.remis : '', choisie: etat.source === d ? etat.choisie : '',
      lignes: p && !base.some((x) => x.produit_id === p.id) ? [...base, ligneDe(p)] : base,
    })
  }
  const { lignes, remis, choisie } = etat
  const setLignes = (f) => setEtat((x) => ({ ...x, lignes: f(x.lignes) }))
  const setRemis = (v) => setEtat((x) => ({ ...x, remis: v }))
  const ajouter = (x) => setLignes((l) => (l.some((y) => y.produit_id === x.id) ? l : [...l, ligneDe(x)]))

  const vans = lieux.filter((l) => l.est_camionnette)
  const personne = remis || d?.equipe || ''
  // Une camionnette choisie à part ne touche pas à « Remis à » : le geste garde le nom de la personne.
  const van = vans.find((v) => String(v.id) === choisie) || (remis && vans.find((v) => nomDe(v) === remis)) || d?.camionnette || null
  const aChoisir = Boolean(d && !d.camionnette && (!van || choisie))
  const noms = [...new Set([d?.equipe, ...vans.filter((v) => v.equipe?.nom || v.nom.includes(' ')).map(nomDe),
    ...personnes.map((p) => prenom({ nom: p.mot }))].filter(Boolean))]

  const aPartir = lignes.filter((l) => qte(l.quantite) > 0)
  const geste = useGeste(({ garde, cles, donnees }) => onFait({
    garde, cles,
    titre: `${van ? `${lieu(van.nom)}${garde ? '' : ' chargée'}` : 'Chargement'} · ${articles(donnees[0]?.lignes?.length ?? aPartir.length)}`,
    annuler: donnees.filter((d) => d.id).map((d) => adresses.annulerGeste(d.id)),
  }), {
    concerne: (g) => g.url === adresses.charger && g.corps?.installation === id,
    relire: () => { onEcrit(); return lu.relire() },
    tenues,
    passe: MOTS.charger[0],
    refuse: MOTS.charger[1],
  })
  const marques = [...new Set(aPartir.filter((l) => l.pret === false).map((l) => LE[genreArticle({ nom: l.nom })]).filter(Boolean))]
  const n = articles(aPartir.length)
  const aVerifier = aPartir.filter((l) => l.au_depot !== null && l.au_depot !== undefined && qte(l.quantite) > l.au_depot).length
  const changer = (i, champ, v) => setLignes((l) => l.map((x, k) => (k === i ? { ...x, [champ]: v } : x)))
  const envois = () => [{
    id: `charger-${id}`,
    url: adresses.charger,
    vise: (c) => c?.installation === id,
    corps: {
      destination: van?.id, source: null, installation: id, intervention: null,
      remis_a: personne, note: '', accepter_depassement: false,
      lignes: aPartir.map((l) => ({ produit: l.produit_id, quantite: qte(l.quantite), numeros_serie: (l.numeros || []).filter(Boolean) })),
    },
  }]

  // liste d'un chantier en erreur : son nom reste celui d'Aujourd'hui, et le bouton ne compte pas
  const inst = d?.installation || liste.find((c) => c.installation.id === id)?.installation

  const toutCharge = Boolean(d?.lignes.length) && d.lignes.every((l) => !Number(l.quantite))

  return (
    <>
      <div className="mv-chantier">
        <Icone nom="camion" taille={24} />
        <span>
          <b>{inst ? [inst.nom, inst.ville].filter(Boolean).join(', ') : sansChantier(id, auj, aujLu)}</b>
          <span>
            {[van ? `Dépôt → ${lieu(van.nom).replace(/^C/, 'c')}` : '',
              d?.installation.date_pose ? `pose ${jourCourt(d.installation.date_pose)}` : ''].filter(Boolean).join(' · ')}
          </span>
        </span>
        {liste.length ? (
          <label className="mv-changer">
            Changer
            <select aria-label="Changer de chantier" value={id || ''} onChange={(e) => onChantier(e.target.value)}>
              {liste.map((c) => <option key={c.installation.id} value={c.installation.id}>{c.installation.nom}</option>)}
            </select>
          </label>
        ) : null}
      </div>
      <p className="mv-phrase">
        {d?.commence_par && !toutCharge ? `Commencé par ${d.commence_par} : ${d.articles_prets} ${pluriel(d.articles_prets, 'prêt')} sur ${d.articles_total}. ` : ''}
        {marques.length ? `Charger ${n} marque aussi ${marques.join(' et ')} comme ${charges(marques)}.` : ''}
      </p>
      <div className="mv-corps">
        {!id && aujLu.erreur ? <EtatLecture erreur={aujLu.erreur} relire={aujLu.relire} /> : null}
        {lu.chargement || lu.erreur ? <EtatLecture chargement={lu.chargement} erreur={lu.erreur} relire={geste.passage.reessayer || lu.relire} /> : null}
        {toutCharge
          ? <Collegue chantier={id} genre="chargement" auj={auj} className="mv-phrase mv-collegue" /> : null}
        <ul className="mv-saisies">
          {lignes.map((l, i) => (
            <LigneSaisie key={l.produit_id} ligne={l} servi={geste.servi(l.produit_id)} dit={geste.dit(l.produit_id)} onQuantite={(v) => changer(i, 'quantite', v)}
              onRetirer={() => setLignes((x) => x.filter((_, k) => k !== i))}>
              {l.attendue ? <Serie numeros={l.numeros} fautif={geste.fautif(l.produit_id)} onChanger={(v) => changer(i, 'numeros', v)} /> : null}
              {l.au_depot !== null && qte(l.quantite) > l.au_depot ? <AuDela ailleurs={ailleurs(produits.find((x) => x.id === l.produit_id), l)} /> : null}
            </LigneSaisie>
          ))}
        </ul>
      </div>
      <Ajout produits={produits} onAjouter={ajouter} />
      <label className="mv-remis">
        <b>Remis à</b>
        <span className="mv-choix">
          {personne || 'Choisir'}<Icone nom="bas" taille={16} />
          <select aria-label="Remis à" value={personne} onChange={(e) => setRemis(e.target.value)}>
            <option value="">Choisir</option>
            {noms.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </span>
      </label>
      {aChoisir ? (
        <>
          <p className="mv-refus" role="status">
            {pourquoiChoisir(d.equipe, d.camionnette_raison)}
          </p>
          <label className="mv-remis">
            <b>Camionnette</b>
            <select value={choisie} onChange={(e) => setEtat((x) => ({ ...x, choisie: e.target.value }))}>
              <option value="">Choisir</option>
              {vans.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
            </select>
          </label>
        </>
      ) : null}
      <p className="mv-rappel"><b>Le total ne change pas.</b><br />Le matériel sortira du stock à la pose.</p>
      <Pied geste={geste} titre="Charger" envois={envois} pret={Boolean(id && van && aPartir.length)}
        libelle={lu.erreur && !d ? 'Charger' : d && !van ? `Charger ${n} : choisissez la camionnette`
          : aVerifier ? `Charger ${n}, ${aVerifier} à vérifier` : `Charger ${n}`} />
    </>
  )
}
