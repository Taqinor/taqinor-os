import { Link } from 'react-router-dom'
import { manquesAtelierPompage } from '../../ventes/quote/entreesPompageLead'
import { PHRASE_SANS_VARIATEUR } from '../../ventes/etudePompagePreviewPur'
import { totalPose } from '../surfacePose'
import { compte } from '@roofpro/accord'

/* ACAL1268 (D-ACAL-66 = outil_pose) — l'atelier d'un lead de POMPAGE est un outil de pose : le renvoi clair vers le devis
   agricole, là où le pompage se chiffre. `phrase` dit ce que l'écran ne montre pas. Le lien ouvre le devis agricole dont la
   pose reprend les panneaux (servi : `cible.devis_agricole`) ; sans lui, l'écran de création — et le libellé le dit.
   Rien n'est calculé ici. D-ACAL-106 — à qui ne lit pas les devis, le serveur sert `{id: null, reference: null}` : le
   devis existe, il n'est ni nommé ni lié (jamais « Créer » quand il existe). */
const PHRASE_DEVIS_AGRICOLE_NON_NOMME = 'Un devis agricole du lead porte ce champ (accès réservé aux rôles du module Ventes).'

/* Lot 69 (agricole-atelier) — le MÊME renvoi sert de bouton principal de l'atelier d'un lead agricole : jamais
   « Générer le devis » (le serveur refuse ce devis à un lead agricole), toujours le devis agricole. LE seul endroit qui
   décide cible et libellé : le panneau, l'outil de pose et la barre du haut le rendent tous trois. */
export function LienDevisAgricole({ contexte, className = 'cal-res-lien', style = { alignSelf: 'flex-start' }, ...attributs }) {
  const lead = contexte?.calepinage?.lead ?? null
  const devis = contexte?.cible?.devis_agricole ?? null
  const ouvrir = devis?.id != null
  // Le calepinage voyage avec le lead : le générateur reprend le dimensionnement rangé dans l'atelier.
  const calepinage = contexte?.calepinage?.id != null ? `&calepinage=${contexte.calepinage.id}` : ''
  const creation = lead != null ? `/ventes/devis/nouveau?lead=${lead}${calepinage}` : '/ventes/devis'
  if (devis != null && !ouvrir) return <p className="cal-res-sourdine m-0">{PHRASE_DEVIS_AGRICOLE_NON_NOMME}</p>
  return (
    <Link to={ouvrir ? `/ventes/devis/${devis.id}` : creation} className={className} style={style} {...attributs}>
      {ouvrir ? `Ouvrir le devis agricole${devis.reference ? ` ${devis.reference}` : ''}` : 'Créer le devis agricole'}
    </Link>
  )
}

/* Ce qui manque avant de créer le devis, avec le geste qui le règle ; rien quand le devis existe déjà. */
function PrealablesDevisAgricole({ contexte }) {
  if (contexte?.calepinage?.id == null || contexte?.cible?.devis_agricole != null) return null
  const manques = manquesAtelierPompage(contexte)
  if (!manques.champ && !manques.pompe) return null
  return (
    <ul className="m-0 flex flex-col gap-1 pl-4">
      {manques.champ && <li>Aucun panneau dessiné : <Link to="?onglet=terrain" className="cal-res-lien">dessiner le champ</Link>.</li>}
      {manques.pompe && <li>Aucun pompage calculé : <Link to="?onglet=pompage" className="cal-res-lien">calculer le pompage</Link>.</li>}
    </ul>
  )
}

/* P99-15 — le brouillon et la pose ne comptent pas les mêmes panneaux : les deux nombres (servis) et le geste. Le devis lié
   propose l'aperçu avant → après ; un devis envoyé garde ses lignes, rien n'est dit. */
function EcartDevisPompage({ contexte }) {
  const devis = contexte?.devis_pompage
  const poses = totalPose(contexte?.geometrie?.roof_layout)?.panneaux ?? 0
  if (!devis?.brouillon || !(devis.panneaux > 0) || !(poses > 0) || devis.panneaux === poses) return null
  const id = devis.lie ? contexte?.cible?.devis_agricole?.id : null
  return (
    <p role="alert" className="m-0">
      {devis.panneaux} {devis.panneaux === 1 ? 'panneau' : 'panneaux'} au devis, {compte(poses, 'posé')} dans l’atelier.
      {id != null && <> <Link to={`/ventes/devis/${id}`} className="cal-res-lien">Mettre à jour le devis</Link></>}
    </p>
  )
}

export default function OutilPosePompage({ contexte, phrase }) {
  return (
    <section className="cal-res-carte flex flex-col gap-1" data-zone="pompage-outil-pose" role="status">
      <p className="m-0">{phrase}</p>
      <p className="cal-res-sourdine m-0">Le pompage se chiffre depuis le devis agricole.</p>
      <PrealablesDevisAgricole contexte={contexte} />
      <EcartDevisPompage contexte={contexte} />
      {contexte?.devis_pompage?.variateur === false && <p role="alert" className="m-0">{PHRASE_SANS_VARIATEUR}</p>}
      {/* Le parcours Guidé n'a pas d'étape Pompage : son entrée est ici, que le pompage soit déjà calculé ou non. */}
      {(contexte?.pompage_saisie || contexte?.cible?.devis_agricole?.id != null) && <Link to="?onglet=pompage" className="cal-res-lien" style={{ alignSelf: 'flex-start' }}>Ouvrir le calcul du pompage</Link>}
      <LienDevisAgricole contexte={contexte} />
    </section>
  )
}
