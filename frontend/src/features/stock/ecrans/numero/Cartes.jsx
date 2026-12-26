import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { compte, majuscule, nomCourt, pluriel } from '../../commun/mots'
import { dateComplete, dateDite, dureeGarantie, garantieAppareil, nomChantier, phraseEtat, pourquoiParc } from './donnees'
import { etapesFrise } from './frise'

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
        {p ? <Link to={`/stock/produits/${p.id}`}><em>{[p.nom, p.sku].filter(Boolean).join(', ')}</em></Link> : null}
      </div>
    </section>
  )
}

const joursDepuis = (iso) => Math.round((Date.parse(todayLocalIso()) - Date.parse(iso.slice(0, 10))) / 86400000)

/* Sans la frise (route en panne) : la réception et la pose, lues ailleurs. */
function etapesLues(fiche) {
  const liste = []
  const r = fiche.reception
  const u = fiche.unite
  if (r) {
    const autres = Number(r.quantite) - 1
    liste.push({
      cle: 'recu', icone: 'telecharger', titre: r.fournisseur_nom ? `Reçu ${/^[aeiouéè]/i.test(r.fournisseur_nom) ? "d'" : 'de '}${r.fournisseur_nom}` : 'Reçu',
      detail: [dateComplete(r.date), autres > 0 ? `avec ${compte(autres, 'autre')}` : null, fiche.recuPar && `par ${majuscule(fiche.recuPar)}`].filter(Boolean).join(' · '),
      lien: fiche.commande ? [`/stock/achats?commande=${fiche.commande}`, 'Voir la réception'] : null,
    })
  }
  if (u.appareil) {
    const nom = [nomChantier(fiche, u), fiche.chantiers[u.appareil.installation]?.ville].filter(Boolean).join(', ')
    liste.push({
      cle: 'pose', icone: 'maison', titre: nom ? `Posé à ${nom}` : 'Posé',
      detail: dateDite(u.appareil.date_pose) ?? 'date de pose à renseigner',
      lien: u.appareil.installation ? [`/chantiers?id=${u.appareil.installation}`, 'Ouvrir le chantier'] : null,
    })
  }
  return liste
}

/* « Sa vie » : seulement les étapes que les routes servent, puis aujourd'hui. */
function etapes(fiche) {
  const liste = fiche.frise ? etapesFrise(fiche.frise, { commande: fiche.commande }) : etapesLues(fiche)
  const u = fiche.unite
  const nb = fiche.reclamations?.length
  const suite = nb === 0 ? 'aucune réclamation' : nb ? compte(nb, 'réclamation') : null
  const { etat, mot } = phraseEtat(fiche)
  const jours = etat !== 'pose' ? null : fiche.frise?.jours_depuis_la_pose ?? (u.appareil?.date_pose ? joursDepuis(u.appareil.date_pose) : null)
  liste.push({
    cle: 'auj', point: true, titre: `Aujourd'hui : ${[mot.toLowerCase(), suite].filter(Boolean).join(', ')}`,
    detail: jours != null ? `${compte(jours, 'jour')} après la pose` : '',
  })
  return liste
}

export function SaVie({ fiche, children }) {
  return (
    <section className="st-num__vie st-num__carte">
      <h2>Sa vie</h2>
      {fiche.parc !== 'lu' ? <p className="st-num__note">{pourquoiParc(fiche.parc)} La pose et les réclamations ne sont pas connues.</p> : null}
      {(fiche.frise ? !fiche.frise.reception_connue : !fiche.reception) && fiche.unite.appareil ? <p className="st-num__note">Réception inconnue : posé avant le suivi des numéros.</p> : null}
      <ol>
        {etapes(fiche).map((e) => (
          <li key={e.cle} data-etape={e.etape ?? e.cle}>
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

/* « Ce n'est pas le bon appareil » : les corrections qui mènent quelque part ; rien n'est écrit sur le serveur. */
export function PasLeBon({ classe, mal, corriger, taille }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <button type="button" className={classe} aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <Icone nom="crayon" taille={taille} />Ce n&apos;est pas le bon appareil
      </button>
      {ouvert ? (
        <>
          <button type="button" className={classe} onClick={() => { setOuvert(false); corriger() }}>{mal}</button>
          <Link className={classe} to="/stock/chercher">C&apos;est un autre article</Link>
        </>
      ) : null}
    </>
  )
}

/* « Enregistré · Annuler », ou le refus du serveur en clair. */
export function Retour({ signalement }) {
  const { fait, id, erreur, annuler } = signalement
  return (
    <>
      {fait ? (
        <p className="st-num__fait" role="status">
          Enregistré
          {id ? <> · <button type="button" onClick={annuler}>Annuler</button></> : null}
        </p>
      ) : null}
      {erreur ? <p className="st-num__erreur" role="alert">{erreur}</p> : null}
    </>
  )
}

/* Garantie : la durée saisie sur l'article, les réclamations du parc, et le geste vrai. */
export function Garantie({ fiche, signalement, repli }) {
  const servie = garantieAppareil(fiche.unite.appareil)
  const duree = dureeGarantie(fiche.produit)
  const nb = fiche.reclamations?.length
  const photo = fiche.frise?.photo_etiquette?.url
  return (
    <section className="st-num__garantie st-num__carte">
      <h2>Garantie</h2>
      <p className="st-num__duree">
        {servie ? <><strong>{servie.mot}</strong><span>{servie.fin}</span></>
          : duree ? <><strong>{duree}</strong><span>durée saisie sur l&apos;article</span></> : <span>durée non renseignée sur l&apos;article</span>}
      </p>
      {!servie && duree && phraseEtat(fiche).etat === 'pose' ? <p className="st-num__alerte"><Icone nom="alerte" taille={17} />Départ à confirmer sur le certificat</p> : null}
      {photo ? (
        <p className="st-num__photo">
          <span aria-hidden="true">Photo de l&apos;étiquette</span>
          <a href={photo} target="_blank" rel="noreferrer"><img src={photo} alt="Photo de l’étiquette" /></a>
        </p>
      ) : null}
      <span className="st-num__espace" />
      {nb === 0 ? <p className="st-num__reclamation">Réclamation : aucune</p> : null}
      {nb > 0 ? <p className="st-num__reclamation">{compte(nb, 'Réclamation', 'Réclamations')} · <Link to="/sav/warranty-claims">Voir les garanties</Link></p> : null}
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

export function NumerosChantier({ fiche, chercher }) {
  const [ouvert, setOuvert] = useState(false)
  const { releves } = fiche
  if (!releves?.length) return null
  const total = releves.reduce((s, r) => s + r.releves, 0)
  const attendu = releves.every((r) => r.sur != null) ? releves.reduce((s, r) => s + r.sur, 0) : null
  const releve = `${total} ${pluriel(total, 'relevé')}`
  return (
    <section className="st-num__chantier st-num__carte">
      <h2>Les numéros de {nomChantier(fiche, fiche.unite) ?? 'ce chantier'}</h2>
      <p>{attendu != null ? `${releve} sur ${attendu}` : releve}</p>
      <ul>
        {releves.map((r) => (
          <li key={r.produit.id}>
            <div>
              <Vignette produit={r.produit} taille={40} />
              <span className="st-num__nom">{nomCourt(r.produit)}</span>
              {r.sur != null && r.sur === r.releves ? <b data-ton="ok"><Icone nom="coche" taille={16} trait={2.2} />{r.releves} sur {r.sur}</b> : null}
              {r.sur != null && r.sur > r.releves ? <b><span>{r.releves} sur {r.sur}</span><small><i />{r.sur - r.releves} à relever</small></b> : null}
              {r.sur == null ? <b><span>{r.releves} {pluriel(r.releves, 'relevé')}</span></b> : null}
            </div>
            {ouvert ? r.series.map((serie) => (
              <button key={serie} type="button" className="st-num__bouton" onClick={() => chercher(serie, r.produit.id)}>{serie}</button>
            )) : null}
          </li>
        ))}
      </ul>
      <span className="st-num__espace" />
      {total > 0 ? <button type="button" className="st-num__bouton st-num__voir" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        {ouvert ? 'Masquer les numéros' : total > 1 ? `Voir les ${total} numéros` : 'Voir le numéro'}
      </button> : null}
    </section>
  )
}
