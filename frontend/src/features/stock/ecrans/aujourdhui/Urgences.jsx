import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { compte, majuscule, nombreDe, quantite, uniteDe } from '../../commun/mots'
import { avancement, de, equipe, liste, manques, ranger, rendu, suiteManque } from './textes'

/* La carte de gauche : « À faire, par urgence ». */

function Dessin({ noms = [], icone = null, ton = null }) {
  if (icone) return <span className="aj-dessin aj-dessin--icone" data-ton={ton} aria-hidden="true"><Icone nom={icone} taille={28} trait={2} /></span>
  if (noms.length < 2) return <span className="aj-dessin"><Vignette produit={{ nom: noms[0] }} taille={56} /></span>
  return (
    <span className="aj-dessin aj-dessin--deux" aria-hidden="true">
      <span><Vignette produit={{ nom: noms[0] }} taille={40} /></span>
      <span><Vignette produit={{ nom: noms[1] }} taille={34} /></span>
    </span>
  )
}

function Ligne({ dessin, titre, phrase, geste, ton }) {
  return (
    <li className="aj-ligne" data-ton={ton}>
      {dessin}
      <div className="aj-ligne__textes"><strong>{titre}</strong><span>{phrase}</span></div>
      <div className="aj-ligne__geste">{geste}</div>
    </li>
  )
}

const Bouton = ({ vers, children }) => <Link className="st-bouton st-bouton--contour aj-bouton" to={vers}>{children}</Link>
const Pastille = ({ ton, icone, children }) => <span className="aj-pastille" data-ton={ton}><Icone nom={icone} taille={18} trait={2.2} />{children}</span>

function uneLigne(x, droits, dire) {
  if (x.genre === 'retard') {
    const arts = x.articles ?? []
    const quoi = arts.length > 2 ? compte(arts.length, 'article') : liste(arts)
    return (
      <Ligne key={x.cle} ton="retard" dessin={<Dessin noms={[arts[0]?.nom]} />}
        titre={quoi ? `${quoi}, chez ${x.fournisseur}` : `Commande chez ${x.fournisseur}`}
        phrase={<>Attendue {dire(x.date_prevue, { relatif: false })} : <strong>{compte(x.jours_de_retard, 'jour')} de retard.</strong></>}
        geste={droits.commander ? <Bouton vers={`/stock/achats?commande=${x.bon_commande_id}`}>Relancer</Bouton> : null} />
    )
  }
  if (x.genre === 'livraison') {
    const aujourdhui = dire(x.date_prevue) === "aujourd'hui"
    return (
      <Ligne key={x.cle} dessin={<Dessin noms={(x.articles ?? []).slice(0, 2).map((a) => a.nom)} />}
        titre={`Livraison ${de(x.fournisseur)}`}
        phrase={aujourdhui ? `${liste(x.articles)}.` : `${majuscule(dire(x.date_prevue, { relatif: false }))} : ${liste(x.articles)}.`}
        geste={aujourdhui && droits.recevoir ? <Bouton vers={`/stock/recevoir?commande=${x.bon_commande_id}`}>Voir la livraison</Bouton> : null} />
    )
  }
  if (x.genre === 'rendre') {
    const arts = x.articles ?? []
    const qui = equipe(x.equipe)
    const lieu = qui ?? x.emplacement?.nom
    const ou = !x.emplacement?.est_camionnette ? 'sur place' : `dans ${qui ? 'sa' : 'la'} camionnette`
    return (
      <Ligne key={x.cle} dessin={<Dessin noms={arts.slice(0, 2).map((a) => a.nom)} />}
        titre={`À rendre : ${lieu ? `${lieu}, ` : ''}${x.nom}`}
        phrase={`${arts.map(rendu).join(', ')}, encore ${ou}.`} />
    )
  }
  const chantier = x.installation ?? {}
  const nom = [chantier.nom, chantier.ville].filter(Boolean).join(', ')
  const manque = manques(x)
  const pose = chantier.date_pose
  const quand = (options) => (pose ? dire(pose, options) : null)
  const qui = equipe(x.equipe)
  const dateEtEquipe = [majuscule(quand({ relatif: false })), qui].filter(Boolean).join(', ')
  if (manque.length) {
    const seul = manque.length === 1 ? manque[0] : null
    const suite = seul ? suiteManque(seul, pose, dire, qui) : null
    return (
      <Ligne key={x.cle} dessin={<Dessin noms={[manque[0].nom]} />}
        titre={`${nom} : il manque ${seul ? nombreDe(seul.quantite, seul) : compte(manque.length, 'article')}`}
        phrase={suite ?? (dateEtEquipe ? `${dateEtEquipe}.` : null)}
        geste={<Pastille ton="manque" icone="alerte">{seul ? `Il en manque ${quantite(seul.quantite, uniteDe(seul))}` : `Il manque ${manque.length} articles`}</Pastille>} />
    )
  }
  if (x.charge) {
    return (
      <Ligne key={x.cle} dessin={<Dessin icone="coche" ton="ok" />} titre={nom}
        phrase={[dateEtEquipe && `${dateEtEquipe}.`, 'Déjà chargé.'].filter(Boolean).join(' ')}
        geste={<Pastille ton="ok" icone="coche">Chargé</Pastille>} />
    )
  }
  return (
    <Ligne key={x.cle} dessin={<Dessin icone="camion" />} titre={`Charger pour ${nom}`}
      phrase={[pose ? `Pose ${quand()}${qui ? `, ${qui}` : ''}.` : qui && `${qui}.`, avancement(x)].filter(Boolean).join(' ')}
      geste={droits.charger ? <Bouton vers={`/stock/mouvements?geste=charger&chantier=${chantier.id}`}>Voir le chargement</Bouton> : null} />
  )
}

/* `null` = le serveur refuse la section à ce compte (sauf panne, dite à part). Le nom commun quand tout le
   groupe est refusé, sinon le nom de la seule section refusée. « À commander » le dit dans sa propre carte. */
const GROUPES = [
  ['Achats', [['en_retard', 'Commandes en retard'], ['livraisons', 'Livraisons attendues']]],
  ['Chargements', [['a_charger', 'Chargements'], ['a_rendre', 'Retours de chantier']]],
  ['Comptages', [['comptages', 'Comptages']]],
  ['Points à vérifier', [['a_verifier', 'Points à vérifier']]],
]

export function interdits(donnees) {
  const refusee = ([cle]) => donnees[cle] === null && !donnees.sections_en_erreur?.includes(cle)
  return GROUPES.flatMap(([nom, sections]) => {
    const refusees = sections.filter(refusee)
    return refusees.length === sections.length ? [nom] : refusees.map(([, seul]) => seul)
  })
}

/* Ce que la carte de droite a à montrer. */
const aDroite = (d) => Boolean(d.a_commander?.total || d.a_commander?.bas_mais_en_route?.length || d.a_verifier?.total
  || d.comptages?.length || d.demandes?.length || d.comptage_initial?.fini === false)

export default function Urgences({ donnees, auj }) {
  const range = ranger(donnees, auj)
  const droits = donnees.droits ?? {}
  const refus = interdits(donnees)
  const groupes = [
    ['retard', 'En retard', range.retard],
    ['aujourdhui', "Aujourd'hui", range.aujourdhui],
    ['apres', 'Demain et après', range.apres],
  ].filter(([, , lignes]) => lignes.length)
  return (
    <section className="st-carte aj-urgences" aria-labelledby="aj-urgences">
      <header><h2 id="aj-urgences">À faire, par urgence</h2></header>
      {groupes.map(([cle, titre, lignes]) => (
        <div key={cle} className="aj-groupe" data-groupe={cle}>
          <h3>{cle === 'retard' ? <Icone nom="alerte" taille={16} trait={2.2} /> : null}{titre}</h3>
          <ul>{lignes.map((x) => uneLigne(x, droits, range.jour))}</ul>
        </div>
      ))}
      {groupes.length || refus.length || donnees.sections_en_erreur?.length ? null
        : <p className="st-etat">{aDroite(donnees) ? "Rien d'urgent pour le moment." : 'Rien à faire pour le moment.'}</p>}
      {refus.map((nom) => <p key={nom} className="st-etat">{nom} : votre compte n&apos;y a pas accès</p>)}
    </section>
  )
}
