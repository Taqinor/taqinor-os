import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { dateLongue, dureeGarantie, etatDe, phraseEtat } from './donnees'

/* La grande carte nuit : le dessin, le numéro, l'état. */
export function Heros({ fiche }) {
  const { mot, detail } = phraseEtat(fiche)
  const p = fiche.produit
  return (
    <section className="st-num__heros">
      <Vignette produit={p ?? { nom: fiche.unite.nom }} taille={128} />
      <div>
        <h1>{fiche.unite.serie}</h1>
        <strong>{mot}</strong>
        {detail ? <span>{detail}</span> : null}
        {p ? <Link to={`/stock/produits/${p.id}`}>{[p.nom, p.sku].filter(Boolean).join(', ')}</Link> : null}
      </div>
    </section>
  )
}

const joursDepuis = (iso) => Math.round((Date.parse(todayLocalIso()) - Date.parse(iso.slice(0, 10))) / 86400000)

/* « Sa vie » : seulement les étapes que les routes servent. */
function etapes(fiche) {
  const liste = []
  const r = fiche.reception
  const u = fiche.unite
  const annee = (iso) => (iso ? `${dateLongue(iso)} ${iso.slice(0, 4)}` : null)
  if (r) {
    const autres = Number(r.quantite) - 1
    liste.push({
      cle: 'recu', icone: 'telecharger', titre: r.fournisseur_nom ? `Reçu ${/^[aeiouéè]/i.test(r.fournisseur_nom) ? "d'" : 'de '}${r.fournisseur_nom}` : 'Reçu',
      detail: [annee(r.date), autres > 0 ? `avec ${autres} ${autres > 1 ? 'autres' : 'autre'}` : null].filter(Boolean).join(' · '),
      lien: fiche.commande ? [`/stock/achats?commande=${fiche.commande}`, 'Voir la réception'] : null,
    })
  }
  if (u.appareil) {
    const c = fiche.chantiers[u.appareil.installation]
    const nom = [c?.nom ?? u.appareil.client_nom, c?.ville].filter(Boolean).join(', ')
    liste.push({
      cle: 'pose', icone: 'maison', titre: nom ? `Posé à ${nom}` : 'Posé',
      detail: dateLongue(u.appareil.date_pose) ?? 'date de pose à renseigner',
      lien: u.appareil.installation ? [`/chantiers?id=${u.appareil.installation}`, 'Ouvrir le chantier'] : null,
    })
  }
  const nb = fiche.reclamations?.length
  const suite = nb === 0 ? 'aucune réclamation' : nb ? `${nb} ${nb > 1 ? 'réclamations' : 'réclamation'}` : null
  liste.push({
    cle: 'auj', point: true, titre: `Aujourd'hui : ${[phraseEtat(fiche).mot.toLowerCase(), suite].filter(Boolean).join(', ')}`,
    detail: u.appareil?.date_pose ? `${joursDepuis(u.appareil.date_pose)} jours après la pose` : '',
  })
  return liste
}

export function SaVie({ fiche, children }) {
  return (
    <section className="st-num__vie st-num__carte">
      <h2>Sa vie</h2>
      {!fiche.reception && fiche.unite.appareil ? <p className="st-num__note">Réception inconnue : posé avant le suivi des numéros.</p> : null}
      <ol>
        {etapes(fiche).map((e) => (
          <li key={e.cle}>
            <span className="st-num__jalon" data-point={e.point || undefined}>{e.point ? <i /> : <Icone nom={e.icone} taille={20} />}</span>
            <span><strong>{e.titre}</strong><span>{e.detail}</span></span>
            {e.lien ? <Link to={e.lien[0]}>{e.lien[1]}<Icone nom="droite" taille={16} /></Link> : null}
          </li>
        ))}
      </ol>
      {children}
    </section>
  )
}

/* « Enregistré · Annuler », ou le refus du serveur en clair. */
export function Retour({ signalement }) {
  const { fait, id, erreur, annuler } = signalement
  return (
    <>
      {fait ? (
        <p className="st-num__fait" role="status">
          {fait === 'envoye' ? 'Enregistré' : 'Gardé, partira avec le réseau'}
          {id ? <> · <button type="button" onClick={annuler}>Annuler</button></> : null}
        </p>
      ) : null}
      {erreur ? <p className="st-num__erreur" role="alert">{erreur}</p> : null}
    </>
  )
}

/* Garantie : la durée saisie sur l'article, les réclamations du parc, et le geste vrai. */
export function Garantie({ fiche, signalement, repli }) {
  const duree = dureeGarantie(fiche.produit)
  const nb = fiche.reclamations?.length
  return (
    <section className="st-num__garantie st-num__carte">
      <h2>Garantie</h2>
      <p className="st-num__duree">{duree ? <><strong>{duree}</strong><span>durée saisie sur l&apos;article</span></> : <span>durée non renseignée sur l&apos;article</span>}</p>
      {duree && etatDe(fiche.unite) === 'pose' ? <p className="st-num__alerte"><Icone nom="alerte" taille={17} />Départ à confirmer sur le certificat</p> : null}
      {nb === 0 ? <p className="st-num__reclamation">Réclamation : aucune</p> : null}
      {nb > 0 ? <p className="st-num__reclamation">Réclamation : {nb} · <Link to="/sav/warranty-claims">Voir les garanties</Link></p> : null}
      <span className="st-num__espace" />
      <Retour signalement={signalement} />
      {signalement.permis && !signalement.fait ? (
        <>
          <button type="button" className="st-num__or" disabled={signalement.enCours} onClick={signalement.signaler}>Signaler une panne au fabricant</button>
          <p className="st-num__sousor">Remplit la demande de garantie.<br />Rien ne part tout seul.</p>
        </>
      ) : null}
      {!signalement.permis && repli ? <Link className="st-num__or" to={repli.vers}>{repli.mot}</Link> : null}
    </section>
  )
}

export function NumerosChantier({ fiche }) {
  const { releves, chantierId } = fiche
  if (!releves?.length) return null
  const total = releves.reduce((s, r) => s + r.releves, 0)
  const attendu = releves.every((r) => r.sur != null) ? releves.reduce((s, r) => s + r.sur, 0) : null
  const nom = fiche.chantiers[chantierId]?.nom ?? fiche.unite.appareil?.client_nom
  return (
    <section className="st-num__chantier st-num__carte">
      <h2>Les numéros de {nom ?? 'ce chantier'}</h2>
      <p>{attendu != null ? `${total} relevés sur ${attendu}` : `${total} ${total > 1 ? 'relevés' : 'relevé'}`}</p>
      <ul>
        {releves.map((r) => (
          <li key={r.produit.id}>
            <Vignette produit={r.produit} taille={40} />
            <span className="st-num__nom">{r.produit.nom}</span>
            {r.sur != null && r.sur === r.releves ? <b data-ton="ok"><Icone nom="coche" taille={16} trait={2.2} />{r.releves} sur {r.sur}</b> : null}
            {r.sur != null && r.sur > r.releves ? <b><span>{r.releves} sur {r.sur}</span><small><i />{r.sur - r.releves} à relever</small></b> : null}
            {r.sur == null ? <b><span>{r.releves} {r.releves > 1 ? 'relevés' : 'relevé'}</span></b> : null}
          </li>
        ))}
      </ul>
      <span className="st-num__espace" />
      <Link className="st-num__bouton" to={`/chantiers?id=${chantierId}`}>Ouvrir le chantier</Link>
    </section>
  )
}
