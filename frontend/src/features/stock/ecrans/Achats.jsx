import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import stockApi from '../../../api/stockApi'
import { todayLocalIso } from '../../../lib/dateLocale'
import { toNumber } from '../../../lib/format'
import { makeOpId } from '../../../lib/offlineOutbox'
import useVoitPrixAchat from '../useVoitPrixAchat'
import Icone from '../dessin/Icone'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import { compte, jour, quantite, uniteDe } from '../commun/mots'
import { EtatLecture } from '../commun/Pieces'
import useEnvois from '../commun/useEnvois'
import APreparer from './achats/APreparer'
import Envoi from './achats/Envoi'
import EnRoute from './achats/EnRoute'
import Pied from './achats/Pied'
import useAchats, { lireBons } from './achats/useAchats'

/* Stock L5 — Achats : à gauche ce qu'il faut commander, à droite ce qui est en route. La liste complète des bons
   (réviser, annuler, PDF, modèles) reste sur l'écran des bons de commande. */

/* `?article=&quantite=` et `?articles=<id>:<qte>,…` : une quantité qui n'est pas un nombre est ignorée. */
function lireAjouts(adresse) {
  const paires = (adresse.get('articles') ?? '').split(',').map((p) => p.split(':'))
  if (adresse.get('article')) paires.unshift([adresse.get('article'), adresse.get('quantite')])
  const vus = new Map()
  for (const [texte, q] of paires) {
    const id = Number(texte)
    const n = toNumber(q)
    if (Number.isInteger(id) && id > 0 && !vus.has(id)) vus.set(id, n !== null && n >= 0 ? n : null)
  }
  return [...vus].map(([id, quantite]) => ({ id, quantite }))
}

/* La ligne demandée rejoint la carte de son fournisseur (ou « Sans fournisseur »). */
function avecAjout(groupes, fiche, fournisseurs, id) {
  if (!fiche || groupes.some((g) => g.articles.some((a) => a.produit_id === id))) return groupes
  const article = {
    produit_id: fiche.id, nom: fiche.nom, nom_court: fiche.nom_court, unite: uniteDe(fiche), seuil: fiche.seuil_alerte, disponible: fiche.quantite_disponible,
    promis: fiche.quantite_reservee, en_route: fiche.quantite_en_route, en_brouillon: fiche.quantite_en_brouillon, quantite: null,
  }
  const chez = fiche.fournisseur?.id ?? fiche.fournisseur ?? null
  if (groupes.some((g) => g.fournisseur_id === chez)) return groupes.map((g) => (g.fournisseur_id === chez ? { ...g, articles: [...g.articles, article] } : g))
  const nom = fiche.fournisseur_nom ?? fiche.fournisseur?.nom ?? fournisseurs.find((f) => f.id === chez)?.nom ?? 'Sans fournisseur'
  return [...groupes, { fournisseur_id: chez, nom, articles: [article] }]
}

/* Servie « sans fournisseur » mais la fiche connaît son fournisseur habituel : la ligne va dans sa carte. */
function chezLHabituel(aCommander, fiches, fournisseurs) {
  const groupes = [...aCommander.fournisseurs]
  const sans = []
  for (const a of aCommander.sans_fournisseur ?? []) {
    const fiche = fiches?.[a.produit_id]
    const chez = fiche?.fournisseur?.id ?? fiche?.fournisseur ?? null
    const i = groupes.findIndex((g) => g.fournisseur_id === chez)
    const nom = fiche?.fournisseur_nom ?? fiche?.fournisseur?.nom ?? fournisseurs.find((f) => f.id === chez)?.nom
    if (chez === null || (i < 0 && !nom)) sans.push(a)
    else if (i < 0) groupes.push({ fournisseur_id: chez, nom, articles: [a] })
    else groupes[i] = { ...groupes[i], articles: [...groupes[i].articles, a] }
  }
  return sans.length ? [...groupes, { fournisseur_id: null, nom: 'Sans fournisseur', articles: sans }] : groupes
}

const BONS = '/stock/bons-commande-fournisseur/'
const relireBon = (id) => stockApi.getBonCommandeFournisseur(id).then((r) => r.data)

/* La quantité de chaque article d'un bon (deux lignes du même article s'additionnent). */
const parArticle = (bon) => (bon?.lignes ?? []).reduce((m, l) => (l.produit ? m.set(l.produit, (m.get(l.produit) ?? 0) + toNumber(l.quantite)) : m), new Map())

/* Les lignes du brouillon que la carte ne proposait pas la rejoignent : elles se voient et se retirent (à 0). */
function avecBrouillon(groupe, bon, fiches) {
  const vus = new Set(groupe.articles.map((a) => a.produit_id))
  const enPlus = []
  for (const l of bon?.lignes ?? []) {
    if (!l.produit || vus.has(l.produit)) continue
    vus.add(l.produit)
    const fiche = { id: l.produit, nom: l.produit_nom || l.designation || `Article n° ${l.produit}`, ...fiches?.[l.produit] }
    enPlus.push(...avecAjout([], fiche, [], l.produit)[0].articles)
  }
  return enPlus.length ? { ...groupe, articles: [...groupe.articles, ...enPlus] } : groupe
}

/* L'adresse sans les articles déjà envoyés ou gardés : un retour sur la page ne les propose pas une seconde fois. */
function sansArticles(adresse, ids) {
  const suite = new URLSearchParams(adresse)
  if (ids.has(Number(suite.get('article')))) { suite.delete('article'); suite.delete('quantite') }
  const reste = (suite.get('articles') ?? '').split(',').filter((p) => p && !ids.has(Number(p.split(':')[0])))
  if (reste.length) suite.set('articles', reste.join(','))
  else suite.delete('articles')
  return suite
}

export default function Achats() {
  const naviguer = useNavigate()
  const [adresse, setAdresse] = useSearchParams()
  const voitPrix = useVoitPrixAchat()
  const { envoyer } = useEnvois()
  const ajouts = lireAjouts(adresse)
  const [quantites, setQuantites] = useState({})
  const [relu, setRelu] = useState(null)
  const [tapes, setTapes] = useState({})
  /* Les fournisseurs dont cette page a créé le brouillon. */
  const [crees, setCrees] = useState([])
  /* Rien n'est gardé dans le navigateur : les brouillons se lisent sur le serveur, de n'importe quel poste.
     Ici, seulement ce que cette page vient d'écrire, d'envoyer, ou ne sait pas parti. */
  const [ecrits, setEcrits] = useState({})
  const [retenus, setRetenus] = useState([])
  const [partis, setPartis] = useState([])
  const [incertains, setIncertains] = useState({})
  const ecritsRef = useRef(new Map())
  const signales = useRef(new Set())
  const { aujourdhui, bons, fournisseurs, retours, factures, details, relire } = useAchats({ voitPrix, ajouts: [...new Set([...ajouts.map((a) => a.id), ...retenus])] })

  const jourServi = aujourdhui.donnees
  const auj = jourServi?.genere_le?.slice(0, 10) ?? todayLocalIso()
  const droits = jourServi?.droits ?? {}
  const aCommander = jourServi?.a_commander
  const contacts = fournisseurs.donnees ?? []
  const bruts = aCommander ? chezLHabituel(aCommander, details?.fiches, contacts) : []
  const servis = bons.donnees ?? []
  const ouvert = (b) => !partis.includes(b.id) && (servis.find((x) => x.id === b.id)?.statut ?? 'brouillon') === 'brouillon'
  const brouillonsOuverts = [...Object.values(ecrits), ...servis.filter((b) => b.statut === 'brouillon')]
    .filter((b, i, tous) => ouvert(b) && tous.findIndex((x) => x.id === b.id) === i)
  const bonDe = (fournisseurId) => brouillonsOuverts.find((b) => b.fournisseur === fournisseurId) ?? null
  const demandes = [...ajouts, ...retenus.map((id) => ({ id }))]
  const proposes = demandes.reduce((liste, a) => avecAjout(liste, details?.fiches?.[a.id], contacts, a.id), bruts)
  /* Un brouillon chez un fournisseur que le serveur ne propose plus garde sa carte. */
  const seuls = (aCommander ? brouillonsOuverts : []).filter((b) => (b.lignes ?? []).some((l) => l.produit) && !proposes.some((g) => g.fournisseur_id === b.fournisseur))
  const groupes = [...proposes, ...seuls.map((b) => ({ fournisseur_id: b.fournisseur, nom: b.fournisseur_nom, articles: [] }))]
    .map((g) => avecBrouillon(g, bonDe(g.fournisseur_id), details?.fiches))
    .map((g) => ({ ...g, contact: contacts.find((f) => f.id === g.fournisseur_id) ?? null }))
  /* Règle : un article déjà au brouillon montre et envoie la quantité du brouillon. La quantité servie retire déjà
     les brouillons : ce qu'il en reste est un manque, dit sur la ligne et ajouté seulement d'un geste, jamais tout seul.
     Un article absent du brouillon garde la quantité servie.
     Tout se range par fournisseur PUIS par article : le même article peut être sur deux cartes. */
  /* La quantité d'un lien va à une seule carte, parmi celles qui proposent l'article : celle qui a un brouillon
     ouvert (de préférence avec l'article), sinon la première. Un brouillon créé par cette page ne la déplace pas. */
  const proposant = (id) => proposes.filter((g) => g.articles.some((a) => a.produit_id === id))
  const carteDuLien = (id) => {
    const toutes = proposant(id).map((g) => g.fournisseur_id)
    const avecUn = toutes.filter((fid) => bonDe(fid) && !crees.includes(fid))
    return avecUn.find((fid) => parArticle(bonDe(fid)).has(id)) ?? avecUn[0] ?? toutes[0]
  }
  const cartes = new Map(groupes.map((g) => {
    const fid = g.fournisseur_id
    const bon = bonDe(fid)
    const porte = parArticle(bon)
    const liens = ajouts.filter((a) => a.quantite !== null && carteDuLien(a.id) === fid)
    const deja = {}
    const prixBrouillon = {}
    for (const { produit_id: id } of g.articles) {
      if (porte.has(id)) deja[id] = porte.get(id)
      const ligne = bon?.lignes?.find((x) => x.produit === id)
      if (toNumber(ligne?.prix_achat_unitaire) > 0) prixBrouillon[id] = toNumber(ligne.prix_achat_unitaire)
    }
    const tapees = quantites[fid] ?? {}
    /* Une quantité demandée par un lien sur un article déjà au brouillon se dit et se choisit, jamais écartée. */
    const demandees = Object.fromEntries(liens.filter((a) => a.id in deja && tapees[a.id] === undefined && a.quantite !== deja[a.id]).map((a) => [a.id, a.quantite]))
    const misChez = Object.fromEntries(liens.filter((a) => proposant(a.id).length > 1).map((a) => [a.id, { q: a.quantite, nom: g.nom }]))
    return [fid, { deja, prixBrouillon, demandees, misChez, quantites: { ...Object.fromEntries(liens.map((a) => [a.id, a.quantite])), ...deja, ...tapees } }]
  }))
  /* Une quantité tapée dont la ligne a disparu (besoin couvert ailleurs) se dit : elle ne part nulle part. */
  const orphelines = aCommander && bons.donnees
    ? Object.values(tapes).filter((t) => toNumber(t.q) > 0 && !groupes.some((g) => g.fournisseur_id === t.fid && g.articles.some((a) => a.produit_id === t.id)))
    : []
  const taper = (g, id, q) => {
    const a = g.articles.find((x) => x.produit_id === id)
    setQuantites((tout) => ({ ...tout, [g.fournisseur_id]: { ...tout[g.fournisseur_id], [id]: q } }))
    setTapes((tout) => ({ ...tout, [`${g.fournisseur_id}:${id}`]: { fid: g.fournisseur_id, id, q, nom: a.nom, unite: a.unite, chez: g.nom } }))
  }
  const oublier = (fid) => setTapes((tout) => Object.fromEntries(Object.entries(tout).filter(([, t]) => t.fid !== fid)))
  const nbArticles = groupes.reduce((s, g) => s + g.articles.length, 0)

  const envoyes = (bons.donnees ?? []).filter((b) => b.statut === 'envoye')
  const attendue = (b) => b.date_confirmee_fournisseur || b.date_livraison_prevue || '9999'
  /* Sans la page du jour, le retard se lit sur les dates du bon. */
  const retardDe = (b) => {
    if (jourServi?.en_retard) return jourServi.en_retard.find((r) => r.bon_commande_id === b.id) ?? null
    return attendue(b) < auj ? { jours_de_retard: Math.round((Date.parse(auj) - Date.parse(attendue(b))) / 86400000) } : null
  }
  const enRoute = [...envoyes].sort((a, b) => Number(!retardDe(a)) - Number(!retardDe(b)) || attendue(a).localeCompare(attendue(b)))
  const choisie = Number(adresse.get('commande')) || null

  /* Clés stables : un second appui, une panne ou un nouvel essai rejouent le MÊME geste. */
  const cles = useRef(new Map())
  const cleDe = (nom) => cles.current.get(nom) ?? cles.current.set(nom, makeOpId()).get(nom)
  const cleFinie = (nom) => cles.current.delete(nom)
  /* Un seul brouillon par fournisseur : celui que le serveur a déjà est repris. Les écritures se suivent. */
  const file = useRef(new Map())
  const contenuDe = (fournisseurId, lignes) => JSON.stringify([fournisseurId, lignes.map((l) => [l.article.produit_id, Number(l.q)]).sort((x, y) => x[0] - y[0])])
  const figer = (fid, lignes) => setQuantites((q) => ({ ...q, [fid]: { ...q[fid], ...Object.fromEntries(lignes.map((l) => [l.article.produit_id, l.q])) } }))
  /* Envoyés ou écrits sur un bon, les articles sortent de l'adresse : un retour sur la page ne les commande pas deux fois. */
  const sortirDeLAdresse = (ids) => { if (ajouts.some((a) => ids.has(a.id))) setAdresse((a) => sansArticles(a, ids), { replace: true }) }
  const noter = (fournisseurId, bon) => {
    ecritsRef.current.set(fournisseurId, bon)
    setEcrits((tous) => ({ ...tous, [fournisseurId]: bon }))
  }
  const retenir = (fournisseurId, lignes, bon) => {
    const carte = groupes.find((g) => g.fournisseur_id === fournisseurId)
    noter(fournisseurId, { ...bon, fournisseur: fournisseurId, fournisseur_nom: bon.fournisseur_nom ?? carte?.nom })
    const ids = new Set(lignes.map((l) => l.article.produit_id).filter((id) => carteDuLien(id) === fournisseurId))
    setRetenus((r) => [...new Set([...r, ...ajouts.map((a) => a.id).filter((id) => ids.has(id))])])
    sortirDeLAdresse(ids)
    oublier(fournisseurId)
  }

  const ecrireBon = async (fournisseurId, lignes) => {
    const connu = ecritsRef.current.get(fournisseurId) ?? bonDe(fournisseurId)
    const vu = connu && !partis.includes(connu.id) ? connu : null
    let bon = null
    let envoye = null
    try {
      if (vu) bon = await relireBon(vu.id)
      else {
        const chez = (await lireBons()).filter((b) => b.fournisseur === fournisseurId)
        bon = chez.find((b) => b.statut === 'brouillon' && !partis.includes(b.id)) ?? null
        envoye = chez.find((b) => b.statut === 'envoye' && lignes.some((l) => parArticle(b).has(l.article.produit_id))) ?? null
      }
    } catch {
      throw { phrase: "Les brouillons n'ont pas pu se lire : rien n'est écrit." }
    }
    if (bon && bon.statut !== 'brouillon') {
      setPartis((p) => [...p, bon.id])
      ecritsRef.current.delete(fournisseurId)
      relire()
      throw { phrase: `Le bon ${bon.reference} n'est plus en brouillon : rien n'est écrit, vérifiez-le avant de commander à nouveau.` }
    }
    const porte = parArticle(bon)
    const voulu = new Map(lignes.map((l) => [l.article.produit_id, Number(l.q)]))
    if (bon && !vu && [...voulu].some(([id, q]) => porte.has(id) && porte.get(id) !== q)) {
      noter(fournisseurId, bon)
      throw { phrase: `Un brouillon ${bon.reference} existe déjà pour ce fournisseur : la carte le montre, relisez avant de recommencer.` }
    }
    /* Jamais un second bon pour les mêmes articles sans le dire : le geste se refait en connaissance de cause. */
    if (!bon && envoye && !signales.current.has(envoye.id)) {
      signales.current.add(envoye.id)
      throw { phrase: `Le bon ${envoye.reference}, envoyé et pas encore reçu, porte déjà un de ces articles. Recommencez pour commander quand même.` }
    }
    const contenu = contenuDe(fournisseurId, lignes)
    const neuve = (l) => ({ produit: l.article.produit_id, quantite: Number(l.q), ...(l.prix !== null ? { prix_achat_unitaire: l.prix } : {}) })
    const carte = groupes.find((g) => g.fournisseur_id === fournisseurId)
    /* Retirées : seulement les lignes que la carte montrait et qu'on a mises à 0. */
    const montrees = parArticle(vu)
    const retirees = new Set((carte?.articles ?? []).map((a) => a.produit_id).filter((id) => montrees.has(id) && !voulu.has(id)))
    let corps = null
    if (bon) {
      const faits = new Set()
      let change = false
      corps = []
      for (const x of bon.lignes ?? []) {
        const q = voulu.get(x.produit)
        if (q === undefined) {
          if (retirees.has(x.produit)) change = true
          else corps.push({ id: x.id, produit: x.produit, quantite: x.quantite })
        } else if (porte.get(x.produit) === q) {
          faits.add(x.produit)
          corps.push({ id: x.id, produit: x.produit, quantite: toNumber(x.quantite) })
        } else if (!faits.has(x.produit)) {
          faits.add(x.produit)
          change = true
          /* Une ligne déjà écrite garde son prix. */
          corps.push({ id: x.id, produit: x.produit, quantite: q })
        } else change = true
      }
      const neuves = lignes.filter((l) => !porte.has(l.article.produit_id))
      corps.push(...neuves.map(neuve))
      if (!change && neuves.length === 0) return bon
    }
    const nom = bon ? `maj:${bon.id}:${contenu}` : `bon:${contenu}`
    try {
      const { donnees } = await envoyer({
        titre: 'Commande en brouillon',
        ...(bon ? { methode: 'patch', url: `${BONS}${bon.id}/`, corps: { lignes: corps } } : { url: BONS, corps: { fournisseur: fournisseurId, lignes: lignes.map(neuve) } }),
        cle: cleDe(nom),
        gardable: false,
      })
      cleFinie(nom)
      if (!bon) setCrees((c) => [...c, fournisseurId])
      return donnees
    } catch (e) {
      throw bon ? { response: e.response, message: e.message, ancien: bon.reference } : e
    }
  }
  const creer = (fournisseurId, lignes) => {
    const suite = (file.current.get(fournisseurId) ?? Promise.resolve()).catch(() => {})
      .then(() => ecrireBon(fournisseurId, lignes))
      /* Relu aussitôt : le manque dit sur la carte suit le bon qui vient d'être écrit. */
      .then((bon) => { retenir(fournisseurId, lignes, bon); relire(); return bon })
    file.current.set(fournisseurId, suite)
    return suite
  }

  /* Relu pour l'envoi : la carte suit ce que le bon porte vraiment. */
  const relirePour = (groupe, id) => relireBon(id).then((bon) => {
    if (bon.statut === 'brouillon') noter(groupe.fournisseur_id, { fournisseur: groupe.fournisseur_id, fournisseur_nom: groupe.nom, ...bon })
    return bon
  })

  const garder = async (g, lignes) => {
    figer(g.fournisseur_id, lignes)
    await creer(g.fournisseur_id, lignes)
  }
  /* Parties : ces quantités ne sont plus à l'écran, qui suit de nouveau le serveur. */
  const partie = (fournisseurId, lignes) => {
    const ids = new Set(lignes.map((l) => l.article.produit_id))
    const bon = ecritsRef.current.get(fournisseurId)
    ecritsRef.current.delete(fournisseurId)
    file.current.delete(fournisseurId)
    if (bon) setPartis((p) => [...p, bon.id])
    setEcrits((tous) => Object.fromEntries(Object.entries(tous).filter(([f]) => f !== String(fournisseurId))))
    setIncertains((tous) => Object.fromEntries(Object.entries(tous).filter(([f]) => f !== String(fournisseurId))))
    const duLien = new Set([...ids].filter((id) => carteDuLien(id) === fournisseurId))
    setRetenus((r) => r.filter((id) => !duLien.has(id)))
    setQuantites((q) => ({ ...q, [fournisseurId]: Object.fromEntries(Object.entries(q[fournisseurId] ?? {}).filter(([id]) => !ids.has(Number(id)))) }))
    sortirDeLAdresse(duLien)
    oublier(fournisseurId)
  }
  const introuvables = ajouts.filter((a) => details?.fiches?.[a.id] === null && !bruts.some((g) => g.articles.some((x) => x.produit_id === a.id)))

  const sous = [aCommander && `${compte(groupes.length, 'commande')} à préparer`, bons.donnees && `${envoyes.length} en route`].filter(Boolean).join(' · ')
  const prochaine = jourServi?.livraisons?.[0]

  return (
    <div className="st-achats">
      {sous && <SousTitre>{sous}</SousTitre>}
      {droits.commander && (
        <ActionBandeau>
          <button type="button" className="st-bouton st-bouton--nuit"
            onClick={() => naviguer('/stock/bons-commande-fournisseur', { state: { prefillBcf: { produit: '' } } })}>
            <Icone nom="plus" taille={18} trait={2.2} /> Nouvelle commande
          </button>
        </ActionBandeau>
      )}

      <section className="st-achats__gauche" aria-label="À commander">
        {(aCommander || !jourServi) && (
          <header className="st-achats__titre">
            <h2>À commander</h2>
            {nbArticles > 0 && <span>{compte(nbArticles, 'article')}, {compte(groupes.length, 'fournisseur')} · on remonte à deux fois le seuil</span>}
          </header>
        )}
        <EtatLecture chargement={aujourdhui.chargement} erreur={aujourdhui.erreur} relire={aujourdhui.relire}
          vide={jourServi && !aCommander ? (jourServi.sections_en_erreur?.includes('a_commander') ? "La liste à commander n'a pas pu se lire." : 'La liste à commander n\'est pas ouverte à votre compte.') : null} />
        {jourServi?.comptage_initial && !jourServi.comptage_initial.fini && groupes.length === 0 && (
          <p className="st-etat">{jourServi.comptage_initial.comptes} articles comptés sur {jourServi.comptage_initial.total}. Les propositions viendront après. <button type="button" className="st-bouton st-bouton--contour" onClick={() => naviguer('/stock/demarrage')}>Reprendre le démarrage</button></p>
        )}
        {aCommander && groupes.length === 0 && (
          <p className="st-etat">Rien à commander.{prochaine ? ` Prochaine livraison : ${jour(prochaine.date_prevue, { auj }) ?? 'sans date'}, ${prochaine.fournisseur}.` : ''}</p>
        )}
        {introuvables.map((a) => <p key={a.id} className="st-achats__avis" role="alert">Article n° {a.id} introuvable ou illisible : il n’est pas ajouté.</p>)}
        {brouillonsOuverts.map((b) => (
          <p key={b.id} className="st-achats__avis" role="status">Brouillon gardé pour {b.fournisseur_nom} : <Link to={`/stock/bons-commande-fournisseur?ref=${b.reference}`}>{b.reference}</Link></p>
        ))}
        {orphelines.map((t) => (
          <p key={`${t.fid}:${t.id}`} className="st-achats__avis" role="status">{quantite(t.q, t.unite && t.unite !== 'u' ? t.unite : '')} × {t.nom} tapé chez {t.chez} : la ligne n’est plus à commander, rien n’est envoyé.</p>
        ))}
        {groupes.map((g, i) => (
          <APreparer key={g.fournisseur_id ?? 'aucun'} groupe={g} {...cartes.get(g.fournisseur_id)} details={details} voitPrix={voitPrix}
            principal={i === 0 && !relu} commander={Boolean(droits.commander)} auj={auj}
            onQuantite={(id, v) => taper(g, id, v)}
            onRelire={(groupe, lignes) => { figer(groupe.fournisseur_id, lignes); setRelu({ groupe, lignes, contenu: contenuDe(groupe.fournisseur_id, lignes) }) }}
            onGarder={(lignes) => garder(g, lignes)} onRelu={relire} />
        ))}
      </section>

      <aside className="st-achats__cote">
        {relu ? (
          <Envoi key={relu.contenu} groupe={relu.groupe} lignes={relu.lignes} voitPrix={voitPrix} envoyer={envoyer} cleDe={cleDe}
            fiches={fournisseurs} contact={contacts.find((f) => f.id === relu.groupe.fournisseur_id) ?? null}
            creer={(lignes) => creer(relu.groupe.fournisseur_id, lignes)} relireBon={(id) => relirePour(relu.groupe, id)}
            incertain={incertains[relu.groupe.fournisseur_id] ?? null}
            onIncertain={(bon) => setIncertains((tous) => ({ ...tous, [relu.groupe.fournisseur_id]: bon }))}
            onPartie={() => partie(relu.groupe.fournisseur_id, relu.lignes)}
            onFermer={(change) => { setRelu(null); if (change) relire() }} />
        ) : (
          <>
            <section className="st-achats__route" aria-label="En route">
              <header className="st-achats__titre">
                <h2>En route</h2>
                {bons.donnees && <span>{compte(envoyes.length, 'commande envoyée', 'commandes envoyées')}</span>}
              </header>
              <EtatLecture chargement={bons.chargement} erreur={bons.erreur} relire={bons.relire}
                vide={bons.donnees && envoyes.length === 0 ? 'Aucune commande en route.' : null} />
              {aujourdhui.erreur && enRoute.length > 0 && <p className="st-etat">Vos droits ne se sont pas lus : « Relancer » et « Recevoir » reviendront avec la liste à commander.</p>}
              {enRoute.map((b) => (
                <EnRoute key={b.id} bon={b} retard={retardDe(b)} choisie={b.id === choisie} droits={droits} envoyer={envoyer} cleDe={cleDe} cleFinie={cleFinie} onChange={relire} auj={auj} />
              ))}
            </section>
            <Pied retours={retours.donnees} factures={voitPrix ? factures.donnees : null} bons={bons.donnees} fournisseurs={fournisseurs.donnees} auj={auj} />
          </>
        )}
      </aside>
    </div>
  )
}
