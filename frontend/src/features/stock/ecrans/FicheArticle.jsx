import { useCallback, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { usePermissionAchats, useVoitPrixAchat } from '../useVoitPrixAchat'
import usePeutEcrireStock from '../../../pages/stock/usePeutEcrireStock'
import { lectures } from '../commun/api'
import { EtatLecture } from '../commun/Pieces'
import useLecture from '../commun/useLecture'
import { ActionBandeau, SousTitre, TitreBandeau } from '../coque/Bandeau'
import Combien from './fichearticle/Combien'
import Fenetres, { AutresActions } from './fichearticle/Fenetres'
import Historique from './fichearticle/Historique'
import LigneAcces from './fichearticle/LigneAcces'
import Numeros from './fichearticle/Numeros'
import Promis from './fichearticle/Promis'
import { lireSeries, ouEstIl } from './fichearticle/donnees'

/* Stock L5 — la fiche d'un article au bureau (planche Fiche). */
export default function FicheArticle() {
  const { id } = useParams()
  return <Fiche key={id} id={id} />
}

function Fiche({ id }) {
  const article = useLecture(useCallback(() => lectures.produit(id), [id]))
  const promis = useLecture(useCallback(() => lectures.promis(id), [id]))
  const journal = useLecture(useCallback(() => lectures.journal({ produit: id }), [id]))
  const series = useLecture(useCallback(() => lireSeries(id), [id]))
  const lieux = useLecture(lectures.lieux)
  const [fenetre, ouvrir] = useState(null)
  const voitPrix = useVoitPrixAchat()
  const peutCommander = usePermissionAchats('achats_commander')
  const peutRecevoir = usePermissionAchats('achats_receptionner')
  const peutMouvement = usePeutEcrireStock('stock_magasin') // la garde de Mouvements et du serveur
  const peutModifier = usePeutEcrireStock()
  const peutLiberer = usePeutEcrireStock('stock_magasin')
  const moi = useSelector((s) => s.auth.user?.id)
  // Comme le serveur : le magasin annule tout, l'auteur seulement son geste (pas un mouvement).
  const peutAnnuler = useCallback((e) => peutLiberer
    || (moi != null && e.par?.id === moi && String(e.cle).startsWith('geste-')), [peutLiberer, moi])
  const produit = article.donnees

  if (!produit) {
    const inconnu = article.erreur?.response?.status === 404
    return (
      <div className="sfi-vide">
        {inconnu
          ? <p className="st-etat">Cet article n&apos;existe pas. <Link to="/stock">Voir les produits</Link></p>
          : <EtatLecture chargement={article.chargement} erreur={article.erreur} relire={article.relire} />}
      </div>
    )
  }

  const relire = () => { article.relire(); promis.relire(); journal.relire(); series.relire() }
  const sousTitre = [produit.sku, produit.categorie?.nom, produit.suivi_serie ? 'suivi par numéro de série' : null]
    .filter(Boolean).join(' · ')
  return (
    <div className="sfi">
      <TitreBandeau>{produit.nom}</TitreBandeau>
      <SousTitre>{sousTitre}</SousTitre>
      <ActionBandeau><AutresActions ouvrir={ouvrir} peutModifier={peutModifier} peutMouvement={peutMouvement} /></ActionBandeau>
      <LigneAcces produit={produit} peutRecevoir={peutRecevoir} peutMouvement={peutMouvement}
        ouvrirOnglet={(onglet) => ouvrir({ genre: 'detail', onglet })} />
      <div className="sfi-colonnes">
        <Combien produit={produit} voitPrix={voitPrix} peutCommander={peutCommander} peutRegler={peutModifier}
          ou={ouEstIl(produit, lieux.donnees)}
          onRegler={() => ouvrir({ genre: 'modifier', champ: 'pf-seuil' })} />
        <div className="sfi-milieu">
          <Promis produit={produit} lecture={promis} peutLiberer={peutLiberer} apresEcriture={relire} />
          <Numeros produit={produit} lecture={series} promis={promis.donnees?.lignes} />
        </div>
        <Historique produitId={produit.id} lecture={journal} peutAnnuler={peutAnnuler} apresEcriture={relire} />
      </div>
      <Fenetres produit={produit} lieux={lieux.donnees} fenetre={fenetre} ouvrir={ouvrir}
        peutModifier={peutModifier} peutMouvement={peutMouvement} relire={relire} />
    </div>
  )
}
