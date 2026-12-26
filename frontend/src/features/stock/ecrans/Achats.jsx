import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { todayLocalIso } from '../../../lib/dateLocale'
import { toNumber } from '../../../lib/format'
import { makeOpId } from '../../../lib/offlineOutbox'
import useVoitPrixAchat from '../useVoitPrixAchat'
import Icone from '../dessin/Icone'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import { compte, jour, uniteDe } from '../commun/mots'
import { EtatLecture } from '../commun/Pieces'
import useEnvois from '../commun/useEnvois'
import APreparer from './achats/APreparer'
import Envoi from './achats/Envoi'
import EnRoute from './achats/EnRoute'
import Pied from './achats/Pied'
import useAchats from './achats/useAchats'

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
  const nom = fiche.fournisseur?.nom ?? fournisseurs.find((f) => f.id === chez)?.nom ?? 'Sans fournisseur'
  return [...groupes, { fournisseur_id: chez, nom, articles: [article] }]
}

const BONS = '/stock/bons-commande-fournisseur/'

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
  const { aujourdhui, bons, fournisseurs, retours, factures, details, relire } = useAchats({ voitPrix, ajouts: ajouts.map((a) => a.id) })
  const [quantites, setQuantites] = useState({})
  const [relu, setRelu] = useState(null)
  const [gardes, setGardes] = useState({})

  const jourServi = aujourdhui.donnees
  const auj = jourServi?.genere_le?.slice(0, 10) ?? todayLocalIso()
  const droits = jourServi?.droits ?? {}
  const aCommander = jourServi?.a_commander
  const contacts = fournisseurs.donnees ?? []
  const bruts = aCommander
    ? [...aCommander.fournisseurs, ...(aCommander.sans_fournisseur?.length ? [{ fournisseur_id: null, nom: 'Sans fournisseur', articles: aCommander.sans_fournisseur }] : [])]
    : []
  const groupes = ajouts.reduce((liste, a) => avecAjout(liste, details?.fiches?.[a.id], contacts, a.id), bruts)
    .map((g) => ({ ...g, contact: contacts.find((f) => f.id === g.fournisseur_id) ?? null }))
  const choisies = { ...Object.fromEntries(ajouts.filter((a) => a.quantite !== null).map((a) => [a.id, a.quantite])), ...quantites }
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
  /* Un seul brouillon par fournisseur tant qu'il n'est pas parti : même contenu, rien n'est réécrit ;
     contenu changé, ses lignes sont mises à jour. */
  const brouillons = useRef(new Map())
  const contenuDe = (fournisseurId, lignes) => JSON.stringify([fournisseurId, lignes.map((l) => [l.article.produit_id, Number(l.q)])])
  const figer = (lignes) => setQuantites((q) => ({ ...q, ...Object.fromEntries(lignes.map((l) => [l.article.produit_id, l.q])) }))

  const creer = (fournisseurId, lignes) => {
    const contenu = contenuDe(fournisseurId, lignes)
    const avant = brouillons.current.get(fournisseurId)
    if (avant?.contenu === contenu) return avant.promesse
    const ecrireBon = async (bon) => {
      const nom = bon ? `maj:${bon.id}:${contenu}` : `bon:${contenu}`
      const corps = lignes.map((l) => {
        const id = bon?.lignes?.find((x) => x.produit === l.article.produit_id)?.id
        return { ...(id ? { id } : {}), produit: l.article.produit_id, quantite: Number(l.q), ...(l.prix !== null ? { prix_achat_unitaire: l.prix } : {}) }
      })
      try {
        const { donnees } = await envoyer({
          titre: 'Commande en brouillon',
          ...(bon ? { methode: 'patch', url: `${BONS}${bon.id}/`, corps: { lignes: corps } } : { url: BONS, corps: { fournisseur: fournisseurId, lignes: corps } }),
          cle: cleDe(nom),
          gardable: false,
        })
        if (bon) cleFinie(nom)
        return donnees
      } catch (e) {
        if (avant) brouillons.current.set(fournisseurId, avant)
        else brouillons.current.delete(fournisseurId)
        throw bon ? { response: e.response, message: e.message, ancien: bon.reference } : e
      }
    }
    const promesse = avant ? avant.promesse.then(ecrireBon) : ecrireBon(null)
    brouillons.current.set(fournisseurId, { contenu, promesse })
    return promesse
  }

  /* Envoyées ou gardées : ces quantités ne sont plus à l'écran, qui suit de nouveau le serveur. */
  const liberer = (lignes) => {
    const ids = new Set(lignes.map((l) => l.article.produit_id))
    setQuantites((q) => Object.fromEntries(Object.entries(q).filter(([id]) => !ids.has(Number(id)))))
    if (ajouts.some((a) => ids.has(a.id))) setAdresse((a) => sansArticles(a, ids), { replace: true })
  }
  const garder = async (g, lignes) => {
    figer(lignes)
    const bon = await creer(g.fournisseur_id, lignes)
    setGardes((avant) => ({ ...avant, [g.fournisseur_id]: { reference: bon.reference, nom: g.nom } }))
    liberer(lignes)
    relire()
  }
  const partie = (fournisseurId, lignes) => {
    brouillons.current.delete(fournisseurId)
    cleFinie(`bon:${contenuDe(fournisseurId, lignes)}`)
    setGardes((avant) => Object.fromEntries(Object.entries(avant).filter(([id]) => id !== String(fournisseurId))))
    liberer(lignes)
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
        {jourServi?.comptage_initial && !jourServi.comptage_initial.fini && (
          <p className="st-etat">{jourServi.comptage_initial.comptes} articles comptés sur {jourServi.comptage_initial.total}. Les propositions viendront après. <button type="button" className="st-bouton st-bouton--contour" onClick={() => naviguer('/stock/demarrage')}>Reprendre le démarrage</button></p>
        )}
        {aCommander && groupes.length === 0 && (
          <p className="st-etat">Rien à commander.{prochaine ? ` Prochaine livraison : ${jour(prochaine.date_prevue, { auj })}, ${prochaine.fournisseur}.` : ''}</p>
        )}
        {introuvables.map((a) => <p key={a.id} className="st-achats__avis" role="alert">Article n° {a.id} introuvable ou illisible : il n’est pas ajouté.</p>)}
        {Object.entries(gardes).map(([id, g]) => (
          <p key={id} className="st-achats__avis" role="status">Brouillon gardé pour {g.nom} : <Link to={`/stock/bons-commande-fournisseur?ref=${g.reference}`}>{g.reference}</Link></p>
        ))}
        {groupes.map((g, i) => (
          <APreparer key={g.fournisseur_id ?? 'aucun'} groupe={g} quantites={choisies} details={details} voitPrix={voitPrix}
            principal={i === 0 && !relu} commander={Boolean(droits.commander)} auj={auj}
            onQuantite={(id, v) => setQuantites((q) => ({ ...q, [id]: v }))}
            onRelire={(groupe, lignes) => { figer(lignes); setRelu({ groupe, lignes, contenu: contenuDe(groupe.fournisseur_id, lignes) }) }}
            onGarder={(lignes) => garder(g, lignes)} />
        ))}
      </section>

      <aside className="st-achats__cote">
        {relu ? (
          <Envoi key={relu.contenu} groupe={relu.groupe} lignes={relu.lignes} voitPrix={voitPrix} envoyer={envoyer} cleDe={cleDe}
            fiches={fournisseurs} contact={contacts.find((f) => f.id === relu.groupe.fournisseur_id) ?? null}
            creer={(lignes) => creer(relu.groupe.fournisseur_id, lignes)}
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
