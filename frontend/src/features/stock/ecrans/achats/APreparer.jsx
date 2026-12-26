import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toNumber } from '../../../../lib/format'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { MOTS, compte, libre, quantite } from '../../commun/mots'
import { Compteur, Nombre } from '../../commun/Pieces'
import { montant, phraseBesoin, phraseDelai, phrasePonctualite, prixDe, quantiteNommee, raison, sansReponse, uniteDite } from './donnees'

const long = (v) => (Math.abs(toNumber(v) ?? 0) >= 1000 ? 'oui' : undefined)

/* Stock L5 — Achats : la carte d'un fournisseur à commander. La quantité tapée n'est jamais arrondie ni refusée. */
function Ligne({ article, q, prix, chantiers, onQuantite, voitPrix, deja, demandee, misChez, onEcarter }) {
  const phrase = phraseBesoin(article)
  const u = uniteDite(article.unite)
  const n = toNumber(q) ?? 0
  /* Ce que le serveur demande encore en plus du brouillon. */
  const manque = toNumber(article.quantite) ?? 0
  return (
    <li className="st-achats__ligne" data-nulle={n === 0 ? 'oui' : undefined}>
      <span className="st-achats__vig"><Vignette produit={{ nom: article.nom }} /></span>
      <Link className="st-achats__nom" to={`/stock/produits/${article.produit_id}`}>
        <strong title={article.nom}>{article.nom}</strong>
        {phrase && (
          <span data-urgent={phrase.urgent ? 'oui' : undefined}>
            {phrase.urgent && <Icone nom="alerte" taille={14} trait={2} />}
            <span>{phrase.avant}{phrase.urgent ? <b>{phrase.fort}</b> : phrase.fort}</span>
          </span>
        )}
        {!article.arrondi && article.conditionnement && <small>vendu par {article.conditionnement.nom.toLowerCase()}</small>}
        {chantiers ? <small>{chantiers}</small> : null}
      </Link>
      <span className="st-achats__dispo" data-long={long(article.disponible)}><Nombre valeur={libre(article.disponible).disponible} unite={u} /></span>
      <span data-long={long(article.seuil)}><Nombre valeur={article.seuil} unite={u} /></span>
      <span data-long={long(article.promis)}><Nombre valeur={article.promis} unite={u} /></span>
      <span data-long={long(article.en_route)}><Nombre valeur={article.en_route} unite={toNumber(article.en_route) ? u : ''} /></span>
      <span aria-hidden="true" />
      <span className="st-achats__saisie" data-long={long(q)}>
        <Compteur valeur={q} onChange={(v) => onQuantite(article.produit_id, v)} libelle={`Quantité à commander : ${article.nom}`} unite={u} />
        {voitPrix && <small>{prix === null ? 'prix à renseigner' : `${quantite(n)} × ${montant(prix)} = ${montant(n * prix)} DH`}</small>}
        {misChez && <small className="st-achats__mis">{quantite(misChez.q, u)} demandés, mis chez {misChez.nom}</small>}
        {deja !== undefined && (demandee === undefined
          ? manque > 0 && n === deja
            ? (
              <span className="st-achats__choix">
                <small>{quantite(deja, u)} au brouillon, il en manque encore {quantite(manque, u)}</small>
                <button type="button" className="st-bouton st-bouton--contour" onClick={() => onQuantite(article.produit_id, Number((deja + manque).toFixed(6)))}>Ajouter {quantite(manque, u)}</button>
              </span>
            )
            : <small>{quantite(deja, u)} déjà au brouillon{n > deja ? `, ${quantite(Number((n - deja).toFixed(6)), u)} en plus` : ''}</small>
          : (
            <span className="st-achats__choix">
              <small>{quantite(deja, u)} déjà au brouillon, {quantite(demandee, u)} demandés</small>
              {[n, demandee].map((v, i) => <button key={i} type="button" className="st-bouton st-bouton--contour" onClick={() => onQuantite(article.produit_id, v)}>{i ? 'Mettre' : 'Garder'} {quantite(v, u)}</button>)}
            </span>
          ))}
      </span>
      <span aria-hidden="true" />
      {onEcarter && deja === undefined && toNumber(article.quantite) > 0
        ? <button type="button" className="st-achats__ecarter" aria-label={`Pas cette fois : ${article.nom}`} onClick={() => onEcarter(article.produit_id)}>Pas cette fois</button>
        : <span aria-hidden="true" />}
    </li>
  )
}

export default function APreparer({ groupe, quantites, onQuantite, details, voitPrix, principal, commander, auj, prixBrouillon, deja, demandees, misChez, onRelire, onGarder, onRelu, onEcarter }) {
  const [etat, setEtat] = useState(null)
  const verrou = useRef(false)
  const id = groupe.fournisseur_id
  const lignes = groupe.articles.map((a) => ({ article: a, q: quantites[a.produit_id] ?? a.quantite, prix: voitPrix ? prixBrouillon[a.produit_id] ?? prixDe(a, id, details) : null }))
  const retenues = lignes.filter((l) => (toNumber(l.q) ?? 0) > 0)
  /* Le total ne compte que les prix connus : s'il en manque, il se dit « au moins » ; jamais 0. */
  const chiffrees = retenues.filter((l) => l.prix !== null)
  const total = chiffrees.reduce((s, l) => s + l.q * l.prix, 0)
  const delai = phraseDelai(groupe.articles, id, details, auj)
  const ponctualite = phrasePonctualite(details?.performances?.[id])
  const contact = groupe.contact
  const sansContact = contact && !contact.email && !contact.telephone
  const dejaBrouillon = groupe.articles.filter((a) => toNumber(a.en_brouillon) > 0)
  /* Le bouton doré : une seule ligne se dit en entier ; trop long pour un bouton, on compte les articles. */
  const enEntier = retenues.map((l) => quantiteNommee(l.q, l.article, retenues.length > 1)).join(', ')
  const resume = enEntier.length > 60 ? compte(retenues.length, 'article') : enEntier

  /* Le brouillon gardé vaut pour CE contenu : une quantité changée rouvre le bouton. */
  const contenu = retenues.map((l) => `${l.article.produit_id}:${l.q}`).join()
  const garde = etat?.contenu === contenu
  const garder = async () => {
    if (verrou.current) return
    verrou.current = true
    setEtat({ encours: true })
    try { await onGarder(retenues); setEtat({ contenu }) } catch (e) {
      /* Réponse perdue : on ne sait pas, la liste des bons se relit. */
      const perdue = !e.phrase && sansReponse(e)
      setEtat(perdue ? { perdue } : { erreur: raison(e) })
      if (perdue) onRelu()
    }
    verrou.current = false
  }

  return (
    <article className="st-carte st-achats__carte" data-fournisseur={id ?? 'aucun'}>
      <header className="st-achats__tete">
        <span>
          <h3>{groupe.nom}</h3>
          {delai && <p>{delai}</p>}
        </span>
        <span className="st-achats__droite">
          {ponctualite && <span data-bon={ponctualite.bon ? 'oui' : undefined}>{ponctualite.bon && <Icone nom="coche" taille={14} trait={2.4} />}{ponctualite.texte}</span>}
          {voitPrix && <small>prix visibles par vous seulement</small>}
        </span>
      </header>
      <div className="st-achats__colonnes" aria-hidden="true">
        <span /><span>Article</span><span>{MOTS.disponible}</span><span>Seuil</span><span>{MOTS.promis}</span><span>{MOTS.enRoute}</span><span /><span>À commander</span><span /><span />
      </div>
      <ul>
        {lignes.map((l) => (
          <Ligne key={l.article.produit_id} {...l} voitPrix={voitPrix} deja={deja[l.article.produit_id]} demandee={demandees[l.article.produit_id]} misChez={misChez[l.article.produit_id]} onQuantite={onQuantite} onEcarter={commander ? onEcarter : undefined}
            chantiers={(details?.promis?.[l.article.produit_id]?.lignes ?? []).map((c) => c.nom).join(', ')} />
        ))}
      </ul>
      {voitPrix && retenues.length > 0 && (
        <p className="st-achats__total">
          <span>Total</span>
          {chiffrees.length
            ? <strong>{chiffrees.length < retenues.length ? 'au moins ' : ''}{montant(total)} <small>DH</small></strong>
            : <span>prix à renseigner</span>}
        </p>
      )}
      {sansContact && <p className="st-achats__avis">Ni courriel ni téléphone pour ce fournisseur.</p>}
      {dejaBrouillon.length > 0 && <p className="st-achats__avis">{compte(dejaBrouillon.length, 'article')} déjà dans un brouillon.</p>}
      {etat?.perdue && <p className="st-achats__avis" data-ton="manque" role="alert">La réponse s&apos;est perdue en route. On ne sait pas s&apos;il est gardé : les brouillons se relisent.</p>}
      {etat?.erreur && <p className="st-achats__avis" data-ton="manque" role="alert">Brouillon pas gardé : {etat.erreur}</p>}
      <span className="st-achats__ressort" />
      {commander && (id == null
        ? (
          <div className="st-achats__gestes">
            <Link className="st-bouton st-bouton--contour st-achats__garder" to={`/stock/produits/${groupe.articles[0].produit_id}`}>Choisir un fournisseur</Link>
          </div>
        )
        : (
          <div className="st-achats__gestes">
            <button type="button" className={`st-bouton st-achats__envoyer ${principal ? 'st-bouton--or' : 'st-achats__second'}`}
              disabled={retenues.length === 0 || etat?.encours} onClick={() => onRelire(groupe, retenues)}>
              {principal && resume ? `Relire et envoyer : ${resume}` : 'Relire et envoyer'}
            </button>
            <button type="button" className="st-bouton st-achats__garder" disabled={retenues.length === 0 || etat?.encours || garde} onClick={garder}>Garder en brouillon</button>
          </div>
        ))}
    </article>
  )
}
