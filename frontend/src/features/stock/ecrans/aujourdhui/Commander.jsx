import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { compte, libre, pluriel, quantite, uniteDe } from '../../commun/mots'
import { dansLaPhrase } from './textes'

/* La carte « À commander ». Le calcul écrit (`raison`), la règle et la quantité sont ceux du serveur. */

const DEUX_FOIS = /deux fois le seuil\.?$/

/* Le nombre ne se sépare pas de son unité en fin de ligne. */
const colle = (t) => t.replace(/(\p{Ll}) (?=\p{Lu}{2,} \d)/gu, '$1\u00a0').replace(/(\d) (kW|kWh|Wc|CV|m|mm²|A)(?![\p{L}])/gu, '$1\u00a0$2').replace(/(\p{Lu}{2,}) (?=\d)/gu, '$1\u00a0')

/* La raison servie commence par le disponible : négatif, il se dit comme sur Produits (0 et « il en manque N »). */
function raisonDe(a) {
  const { manque } = libre(a.disponible)
  return manque ? a.raison?.replace(/^-[\d.,]+ disponible/, `0 disponible, il en manque ${quantite(manque, uniteDe(a))}`) : a.raison
}

function Raison({ texte }) {
  return String(texte ?? '').split('\n').filter(Boolean).map((ligne) => {
    const manque = /^(Il en manque [^,]+)(.*)$/.exec(ligne)
    return <span key={ligne}>{manque ? <><b>{manque[1]}</b>{manque[2]}</> : ligne}</span>
  })
}

function Demarrage({ comptage }) {
  return (
    <section className="st-carte aj-commander" aria-labelledby="aj-commander">
      <header><h2 id="aj-commander">Le premier comptage</h2></header>
      <p className="aj-demarrage">
        {comptage.comptes} {pluriel(comptage.comptes, 'article compté', 'articles comptés')} sur {comptage.total}. Les quantités seront sûres quand tout sera compté.
      </p>
      <Link className="st-bouton st-bouton--or aj-or" to="/stock/demarrage">Continuer le démarrage</Link>
    </section>
  )
}

export default function Commander({ donnees }) {
  const { a_commander: aCommander, comptage_initial: comptage, droits = {} } = donnees
  if (comptage && comptage.fini === false) return <Demarrage comptage={comptage} />
  if (!aCommander) {
    if (donnees.sections_en_erreur?.includes('a_commander')) return null
    return (
      <section className="st-carte aj-commander" aria-labelledby="aj-commander">
        <header><h2 id="aj-commander">À commander</h2></header>
        <p className="st-etat">Vous n&apos;avez pas accès aux commandes.</p>
      </section>
    )
  }
  const groupes = [
    ...(aCommander.fournisseurs ?? []).map((f) => ({ cle: f.fournisseur_id, nom: f.nom, delai: f.delai_jours, articles: f.articles })),
    ...(aCommander.sans_fournisseur?.length ? [{ cle: 'sans', nom: 'Sans fournisseur', articles: aCommander.sans_fournisseur }] : []),
  ]
  const enRoute = aCommander.bas_mais_en_route ?? []
  const commandes = aCommander.fournisseurs?.length ?? 0
  // Achats range un article sans fournisseur chez son fournisseur habituel : tant qu'il en reste, le nombre n'est pas sûr.
  const relire = aCommander.sans_fournisseur?.length ? 'Relire les commandes' : commandes > 1 ? `Relire les ${commandes} commandes` : 'Relire la commande'
  // Une seule phrase en tête quand tous les articles suivent la même règle ; sinon chacun écrit la sienne.
  const regles = groupes.flatMap((g) => g.articles.map((a) => a.regle_quantite))
  const commune = regles.length > 0 && regles.every((r) => DEUX_FOIS.test(r ?? ''))
  return (
    <section className="st-carte aj-commander" aria-labelledby="aj-commander">
      <header>
        <h2 id="aj-commander">À commander</h2>
        {aCommander.total ? <p>{compte(aCommander.total, 'article')}.{commune ? ' On remonte à deux fois le seuil.' : ''}</p> : null}
      </header>
      <div className="aj-defile">
        {groupes.map((g) => (
          <div key={g.cle}>
            <h3>{g.nom}{g.delai > 0 ? <span>· livre en {compte(g.delai, 'jour')}</span> : null}</h3>
            <ul>
              {g.articles.map((a) => (
                <li key={a.produit_id}>
                  <Vignette produit={a} taille={44} />
                  <div><strong>{a.nom}</strong><Raison texte={raisonDe(a)} />{!commune && a.regle_quantite ? <span>{a.regle_quantite}</span> : null}</div>
                  <em>{quantite(a.quantite, uniteDe(a))}</em>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {groupes.length ? null : <p className="st-etat">Rien à commander.</p>}
      </div>
      {enRoute.length ? (
        <p className="aj-calme">
          <Icone nom="boite" taille={18} trait={2} />
          <span>{enRoute.length} {pluriel(enRoute.length, 'autre est bas', 'autres sont bas')}, mais déjà en route : {colle(enRoute.map(dansLaPhrase).join(', '))}.</span>
        </p>
      ) : null}
      {droits.commander && commandes ? (
        <>
          <Link className="st-bouton st-bouton--or aj-or" to="/stock/achats">{relire}</Link>
          <p className="aj-promesse">Rien ne part sans vous. Vous pouvez tout modifier.</p>
        </>
      ) : null}
    </section>
  )
}
