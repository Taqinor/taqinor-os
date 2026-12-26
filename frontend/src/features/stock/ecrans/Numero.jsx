import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { ActionBandeau, SousTitre, TitreBandeau } from '../coque/Bandeau'
import { EtatLecture } from '../commun/Pieces'
import Icone from '../dessin/Icone'
import { Garantie, Heros, NumerosChantier, PasLeBon, SaVie } from './numero/Cartes'
import Liste from './numero/Liste'
import Resultats from './numero/Resultats'
import { nomChantier, phraseEtat } from './numero/donnees'
import useNumero from './numero/useNumero'
import { useEtiquette, useSignalement } from './numero/actions'

/* Stock L5 — un numéro de série, au bureau (planche Numero). */
export default function Numero() {
  const { n, recherche, choisi, fiche, chercher } = useNumero()
  const f = fiche.donnees
  const saisie = useRef(null)
  const signalement = useSignalement(f, fiche.relire)
  const etiquette = useEtiquette(f)
  const trouves = recherche.donnees ? (choisi ? 1 : recherche.donnees.coupe ? recherche.donnees.auMoins : recherche.donnees.trouves.length) : null
  const posee = f?.unite.appareil
  const promis = f && f.chantierId && phraseEtat(f).etat === 'promis'
  return (
    <div className="st-num">
      <TitreBandeau>{choisi?.serie ?? 'Numéro de série'}</TitreBandeau>
      {f?.produit ? <SousTitre>{f.produit.nom} · {phraseEtat(f).court}</SousTitre> : null}
      {f?.produit ? <ActionBandeau><Link className="st-bouton st-bouton--nuit st-num__article" to={`/stock/produits/${f.produit.id}`}>Ouvrir la fiche article</Link></ActionBandeau> : null}
      <form className="st-num__recherche" role="search" key={n} onSubmit={(e) => { e.preventDefault(); chercher(saisie.current.value) }}>
        <label><Icone nom="loupe" taille={20} /><input ref={saisie} type="search" aria-label="Numéro de série" placeholder="Numéro de série" defaultValue={n} /></label>
        <Link className="st-num__scanner" to="/stock/chercher?scan=1"><Icone nom="scan" taille={18} />Scanner</Link>
        {trouves ? <span role="status"><Icone nom="coche" taille={18} trait={2.2} />{!choisi && recherche.donnees.coupe ? `Au moins ${trouves} appareils` : trouves > 1 ? `${trouves} appareils trouvés` : '1 appareil trouvé'}</span> : null}
      </form>
      {!choisi ? <section className="st-num__carte st-num__seule"><Resultats n={n} recherche={recherche} chercher={chercher} /></section> : null}
      {choisi && !f ? <section className="st-num__carte st-num__seule"><EtatLecture chargement={fiche.chargement} erreur={fiche.erreur} relire={fiche.relire} /></section> : null}
      {choisi && f ? (
        <div className="st-num__colonnes">
          <Liste fiche={f} chercher={chercher} />
          <div className="st-num__centre">
            <Heros fiche={f} />
            <SaVie fiche={f}>
              <div className="st-num__gestes">
                <PasLeBon key={f.unite.serie} classe="st-num__bouton" taille={17} mal="Le numéro est mal écrit" corriger={() => { saisie.current.focus(); saisie.current.select() }} />
                {etiquette.imprimer ? <button type="button" className="st-num__bouton" onClick={etiquette.imprimer}><Icone nom="imprimer" taille={17} />Imprimer l&apos;étiquette</button> : null}
              </div>
              {etiquette.erreur ? <p className="st-num__erreur" role="alert">{etiquette.erreur}</p> : null}
            </SaVie>
          </div>
          <div className="st-num__droite">
            <Garantie fiche={f} signalement={signalement}
              repli={promis ? { vers: `/stock/charger?chantier=${f.chantierId}`, mot: `Charger pour ${nomChantier(f, f.unite) ?? 'ce chantier'}` }
                : posee?.installation ? { vers: `/chantiers?id=${posee.installation}`, mot: 'Ouvrir le chantier' }
                : f.produit ? { vers: `/stock/produits/${f.produit.id}`, mot: 'Ouvrir la fiche article' } : null} />
            <NumerosChantier fiche={f} chercher={chercher} />
          </div>
        </div>
      ) : null}
    </div>
  )
}
