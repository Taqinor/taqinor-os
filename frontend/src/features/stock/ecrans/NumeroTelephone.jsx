import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { EtatEnvoi, EtatLecture, TeteTelephone } from '../commun/Pieces'
import { chiffresDe, compte, majuscule } from '../commun/mots'
import Icone from '../dessin/Icone'
import Vignette from '../dessin/Vignette'
import { Retour } from './numero/Cartes'
import Resultats from './numero/Resultats'
import { etapesFrise } from './numero/frise'
import { dateDite, dureeGarantie, etatDe, garantieAppareil, nomArticle, nomChantier, phraseEtat, pourquoiParc } from './numero/donnees'
import useNumero from './numero/useNumero'
import { useEchange, useSignalement } from './numero/actions'

/* La frise sert `appareil.attendus` : les numéros promis du même article, quand celui-ci est libre. */
function attenteServie(frise) {
  if (frise.etat !== 'libre') return null
  const a = [...frise.attendus].sort((x, y) => (x.date_prevue ?? '9999').localeCompare(y.date_prevue ?? '9999'))[0]
  return a ? { serie: a.numero_serie, id: a.chantier?.id, nom: a.chantier?.nom ?? 'un chantier', date: a.date_prevue, servi: true } : null
}

/* Un autre numéro du même article attend un chantier : celui-ci, libre, convient. Sans frise, on lit le registre. */
function attente(fiche) {
  if (fiche.frise?.attendus) return attenteServie(fiche.frise)
  if (etatDe(fiche.unite) !== 'libre') return null
  const date = (u) => fiche.chantiers[u.registre.installation]?.date_pose ?? '9999'
  // Plusieurs chantiers attendent : la pose la plus proche d'abord.
  const autre = fiche.unites.filter((u) => etatDe(u) === 'promis' && u.registre.installation)
    .sort((a, b) => date(a).localeCompare(date(b)))[0]
  return autre ? { serie: autre.serie, id: autre.registre.installation, nom: nomChantier(fiche, autre) ?? 'un chantier' } : null
}

/* Stock L5 — un numéro de série, au téléphone (planche TelNumero). */
export default function NumeroTelephone() {
  const { n, recherche, choisi, fiche, chercher } = useNumero()
  const f = fiche.donnees
  const saisie = useRef(null)
  const signalement = useSignalement(f, fiche.relire)
  const echange = useEchange(f, fiche.relire)
  const autre = f ? attente(f) : null
  const aPrendre = autre?.servi && autre.id ? autre : null
  const etat = f ? phraseEtat(f) : null
  const servie = garantieAppareil(f?.unite.appareil)
  const duree = f ? dureeGarantie(f.produit) : null
  const nb = f?.reclamations?.length
  const u = f?.unite
  let geste = null
  if (autre?.id && !autre.servi) geste = { vers: `/stock/charger?chantier=${autre.id}`, mot: `Charger pour ${autre.nom}` }
  else if (etat?.etat === 'promis' && f.chantierId) geste = { vers: `/stock/charger?chantier=${f.chantierId}`, mot: `Charger pour ${nomChantier(f, u) ?? 'ce chantier'}` }
  else if (f?.produit) geste = { vers: `/stock/produits/${f.produit.id}`, mot: 'Ouvrir la fiche article' }
  return (
    <div className="st-numtel">
      <TeteTelephone titre="Numéro de série"><EtatEnvoi apres={chiffresDe(fiche.lueA ?? recherche.lueA)} /></TeteTelephone>
      <form className="st-numtel__recherche" role="search" key={n} onSubmit={(e) => { e.preventDefault(); chercher(saisie.current.value) }}>
        <label><input ref={saisie} type="search" enterKeyHint="search" aria-label="Numéro de série" placeholder="Numéro de série" defaultValue={n} /></label>
        <Link to="/stock/chercher?scan=1"><Icone nom="scan" taille={20} />Scanner</Link>
      </form>
      {!choisi ? <section className="st-numtel__carte"><Resultats n={n} recherche={recherche} chercher={chercher} /></section> : null}
      {choisi && !f ? <section className="st-numtel__carte"><EtatLecture chargement={fiche.chargement} erreur={fiche.erreur} relire={fiche.relire} /></section> : null}
      {choisi && f ? (
        <>
          <section className="st-numtel__heros">
            <Vignette produit={f.produit ?? { nom: u.nom }} taille={96} />
            <div>
              <h2>{etat.mot}</h2>
              {etat.detail ? <p className="st-numtel__lieu"><i data-etat={etat.etat} />{etat.detail}</p> : null}
              {f.produit ? <p>{nomArticle(f)}</p> : null}
              <p className="st-numtel__serie">{u.serie}</p>
            </div>
          </section>
          {autre ? (
            <section className="st-numtel__alerte">
              <Icone nom="alerte" taille={22} />
              <div>
                <h2>{autre.nom} attend un autre numéro</h2>
                <p>Promis : <strong>{autre.serie}</strong></p>
                <p>Le vôtre est le même modèle<br />et il est libre : il convient.</p>
              </div>
            </section>
          ) : null}
          <section className="st-numtel__vie">
            <h2>Sa vie</h2>
            {f.frise ? etapesFrise(f.frise, { telephone: true }).map((e) => (
              <div className="st-numtel__etape" key={e.cle}><span><Icone nom={e.icone} taille={18} /></span>
                <div><strong>{e.etape === 'recu' ? 'Reçu au dépôt' : e.titre}</strong><span>{e.detail}</span></div></div>
            )) : null}
            {!f.frise && f.reception ? (
              <div className="st-numtel__etape"><span><Icone nom="telecharger" taille={18} /></span>
                <div><strong>Reçu au dépôt</strong><span>{[dateDite(f.reception.date), f.recuPar && `par ${majuscule(f.recuPar)}`].filter(Boolean).join(' · ')}</span></div></div>
            ) : null}
            {!f.frise && u.appareil ? (
              <div className="st-numtel__etape"><span><Icone nom="maison" taille={18} /></span>
                <div><strong>{etat.etat === 'pose' ? 'Posé' : `Posé, puis ${etat.mot.toLowerCase()}`}</strong><span>{dateDite(u.appareil.date_pose) ?? 'date à renseigner'}</span></div></div>
            ) : null}
            <div className="st-numtel__garantie">
              {servie
                ? <p>Garantie : <strong>{servie.mot.replace('Garantie ', '').toLowerCase()}</strong> {servie.fin}</p>
                : <p>Garantie : {duree ? <strong>{duree}</strong> : "durée non renseignée sur l'article"}</p>}
              {!servie && duree ? <p>départ à confirmer sur le certificat</p> : null}
            </div>
            {nb != null || f.parc !== 'lu' ? <p className="st-numtel__reclamation">{nb === 0 ? 'Réclamation : aucune' : nb ? compte(nb, 'Réclamation', 'Réclamations') : pourquoiParc(f.parc)}</p> : null}
          </section>
          <button type="button" className="st-numtel__contour" onClick={() => { saisie.current.value = ''; saisie.current.focus() }}>
            <Icone nom="crayon" taille={18} />Ce n&apos;est pas le bon appareil
          </button>
          <Retour signalement={signalement} />
          <Retour signalement={echange} />
          {aPrendre ? (
            <>
              <button type="button" className="st-numtel__or" disabled={echange.enCours} onClick={() => echange.prendre(aPrendre)}>Prendre celui-ci pour {aPrendre.nom}</button>
              <p className="st-numtel__sousor">Le numéro {aPrendre.serie} redevient libre.{aPrendre.date ? <><br />La pose de {dateDite(aPrendre.date)} ne change pas.</> : null}</p>
            </>
          ) : signalement.permis && !signalement.fait
            ? <button type="button" className="st-numtel__or" disabled={signalement.enCours} onClick={signalement.signaler}>Signaler un problème</button>
            : geste ? <Link className="st-numtel__or" to={geste.vers}>{geste.mot}</Link> : null}
        </>
      ) : null}
    </div>
  )
}
