import { useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import stockApi from '../../../api/stockApi'
import { useCanCreateProduit, useHasPermission, useIsAdmin, useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import ProduitForm from '../../../pages/stock/ProduitForm'
import { downloadBlobInGesture } from '../../../utils/downloadBlob'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import { openPdfInGesture } from '../../../utils/pdfBlob'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import { useCoqueStock, useEstPermise } from '../coque/contexteCoque'
import { lectures } from '../commun/api'
import { chiffresDe, compte, quantite } from '../commun/mots'
import useLecture from '../commun/useLecture'
import Icone from '../dessin/Icone'
import { groupesOuverts, peutOuvrir } from '../vues'
import usePeutEcrireStock from '../../../pages/stock/usePeutEcrireStock'
import Menu from './produits/Menu'
import Panneau from './produits/Panneau'
import Tableau from './produits/Tableau'
import useListe from './produits/useListe'
import { TRI_PAR_URGENCE } from './produits/regles'

const PASTILLES = [
  { etat: 'a_commander', libelle: 'À commander', point: 'manque' },
  { etat: 'bas_en_route', libelle: 'Bas mais en route', point: 'route' },
]
const lireCategories = () => lireToutesLesPages((p) => stockApi.getCategories(p))

/* Les outils du catalogue d'avant, avec les mêmes droits que le menu « Plus ». */
function outils(config, estPermise) {
  const lignes = groupesOuverts(config, estPermise).flatMap((g) => g.lignes)
    .filter((l) => l.vers.startsWith('/stock/catalogue?') && !l.vers.endsWith('=export') || ['/stock/kits', '/stock/categories', '/stock/conditionnements'].includes(l.vers))
  return [
    ...lignes.map((l) => ({ cle: l.vers, libelle: l.nom, to: l.vers })),
    { cle: 'catalogue', libelle: 'Catalogue complet (seuils, prix)', to: '/stock/catalogue' },
  ]
}

/* Stock L5 — Produits au bureau (planche « Produits ») : la liste servie, les compteurs servis, et à droite
   l'article choisi. */
function Ecran() {
  const coque = useCoqueStock()
  const estPermise = useEstPermise()
  const [etat, setEtat] = useState(null)
  const [famille, setFamille] = useState(null)
  const [ordre, setOrdre] = useState('')
  const [lieuChoisi, setLieuChoisi] = useState(null)
  const [serre, setSerre] = useState(false)
  const [choix, setChoix] = useState(null)
  const [coches, setCoches] = useState(() => new Map())
  const [nouveau, setNouveau] = useState(false)
  const [message, setMessage] = useState(null)

  const params = useMemo(() => ({
    ...(etat ? { etat } : {}), ...(famille ? { categorie: famille.id } : {}), ...(ordre ? { ordering: ordre } : TRI_PAR_URGENCE ? { ordering: 'urgence' } : {}),
    ...(lieuChoisi ? { emplacement: lieuChoisi.id } : {}),
  }), [etat, famille, ordre, lieuChoisi])
  const liste = useListe(params)
  const compteurs = useLecture(lectures.compteurs)
  const categories = useLecture(lireCategories)
  const lieux = useLecture(lectures.lieux).donnees ?? []
  // Le premier comptage, tant qu'il n'est pas fini (`null` pour qui n'y a pas droit).
  const comptage = useLecture(lectures.aujourdhui).donnees?.comptage_initial
  const camionnettes = new Set(lieux.filter((l) => l.est_camionnette).map((l) => l.id))
  const chiffres = compteurs.donnees

  const peutCreer = useCanCreateProduit()
  // Le droit d'exporter, comme au catalogue : la permission fine, sinon le rôle pour les comptes sans permissions.
  const permissionsFines = useSelector((s) => (s.auth?.permissions || []).length > 0)
  const exportPermis = useHasPermission('stock_export')
  const exportParRole = useIsAdminOrResponsable()
  const peutExporter = permissionsFines ? exportPermis : exportParRole
  // Les étiquettes : le serveur les réserve à l'administrateur.
  const peutEtiqueter = useIsAdmin()
  // Charger et Sortir écrivent : le droit du magasin, en plus de l'écran ouvert.
  const peutMouvementer = usePeutEcrireStock('stock_magasin')
  const droits = {
    commander: peutOuvrir(coque?.config, '/stock/achats', estPermise),
    recevoir: peutOuvrir(coque?.config, '/stock/recevoir', estPermise),
    mouvement: peutMouvementer && peutOuvrir(coque?.config, '/stock/mouvements', estPermise),
  }
  const choisi = liste.lignes.find((p) => p.id === choix) ?? liste.lignes[0] ?? null
  const cochees = [...coches.values()]
  const fournisseurs = new Set(cochees.map((p) => p.fournisseur?.id).filter(Boolean)).size

  const cocher = (p) => setCoches((avant) => {
    const apres = new Map(avant)
    if (!apres.delete(p.id)) apres.set(p.id, p)
    return apres
  })
  const cocherTout = (oui) => setCoches(new Map(oui ? liste.lignes.map((p) => [p.id, p]) : []))

  const exporter = async () => {
    const attente = downloadBlobInGesture()
    setMessage(null)
    try {
      const ids = cochees.length ? cochees.map((p) => p.id) : await liste.tousLesIds()
      if (!ids.length) { setMessage('Aucun article à exporter.'); return }
      const r = await stockApi.exportProduitsXlsx(ids)
      attente.deliver(new Blob([r.data]), 'produits.xlsx')
    } catch { setMessage("L'export n'a pas répondu. Réessayez.") }
  }
  const etiquettes = async () => {
    const attente = openPdfInGesture()
    setMessage(null)
    try {
      const r = await stockApi.etiquettesProduits(cochees.map((p) => p.id))
      if (!attente.deliver(new Blob([r.data], { type: 'application/pdf' }), 'etiquettes.pdf')) setMessage('Ouverture bloquée par le navigateur.')
    } catch (e) {
      attente.win?.close() // l'onglet ouvert d'avance ne reste pas blanc devant le message
      setMessage(e?.response?.status === 403 ? "Vous n'avez pas le droit de préparer les étiquettes."
        : "Les étiquettes n'ont pas été préparées. Réessayez.")
    }
  }

  // « Commander » ne reprend que les articles dont le serveur propose une quantité.
  const aCommander = droits.commander ? cochees.filter((p) => Number(p.quantite_suggeree) > 0) : []
  const sansQuantite = droits.commander ? cochees.length - aCommander.length : 0
  const orBarre = aCommander.length > 0
  const versAchats = cochees.length === 1
    ? `/stock/achats?article=${aCommander[0]?.id}&quantite=${Number(aCommander[0]?.quantite_suggeree)}`
    : `/stock/achats?articles=${aCommander.map((p) => `${p.id}:${Number(p.quantite_suggeree)}`).join(',')}`
  const barre = cochees.length ? (
    <div className="pr-barre" role="group" aria-label="Articles cochés">
      <span>
        <strong>{compte(cochees.length, 'article coché', 'articles cochés')}</strong>
        {fournisseurs ? ` · ${compte(fournisseurs, 'fournisseur')}` : ''}
        {sansQuantite ? <small>{compte(sansQuantite, 'article')} sans quantité proposée, hors commande.</small> : null}
      </span>
      {peutEtiqueter ? <button type="button" onClick={etiquettes}>Étiquettes</button> : null}
      {peutExporter ? <button type="button" onClick={exporter}>Exporter la sélection</button> : null}
      <button type="button" onClick={() => setCoches(new Map())}>Décocher</button>
      {orBarre ? <Link className="st-bouton st-bouton--or" to={versAchats}>{cochees.length === 1 ? 'Préparer la commande' : 'Commander la sélection'}</Link> : null}
    </div>
  ) : null

  const total = chiffres?.total ?? null
  const heure = chiffresDe(liste.lueA)
  const autres = [
    ...[['bon', 'Bon'], ['seuil_a_definir', 'Seuil à définir']].filter(() => chiffres).map(([cle, libelle]) => (
      { cle, libelle, coche: etat === cle, agir: () => setEtat(etat === cle ? null : cle) })),
    { cle: 'serre', libelle: 'Lignes serrées', coche: serre, agir: () => setSerre((v) => !v) },
  ]

  return (
    <div className="pr">
      <SousTitre>{[total === null ? null : `${quantite(total)} article${total > 1 ? 's' : ''} suivi${total > 1 ? 's' : ''}`,
        comptage && !comptage.fini ? `${quantite(comptage.comptes)} articles comptés sur ${quantite(comptage.total)}` : null, heure].filter(Boolean).join(' · ')}</SousTitre>
      {peutCreer ? (
        <ActionBandeau>
          <button type="button" className="st-bouton st-bouton--nuit" onClick={() => setNouveau(true)}>
            <Icone nom="plus" taille={18} trait={2.2} />Nouvel article
          </button>
        </ActionBandeau>
      ) : null}
      <div className="pr-filtres">
        <button type="button" className="pr-pastille" aria-pressed={!etat} onClick={() => setEtat(null)}>
          Tous{total === null ? null : <b>{quantite(total)}</b>}
        </button>
        {PASTILLES.map((f) => (chiffres?.[f.etat] === null || chiffres?.[f.etat] === undefined ? null : (
          <button key={f.etat} type="button" className="pr-pastille" aria-pressed={etat === f.etat} onClick={() => setEtat(f.etat)}>
            <i data-ton={f.point} aria-hidden="true" />{f.libelle}<b>{quantite(chiffres[f.etat])}</b>
          </button>
        )))}
        <span className="pr-espace" />
        {categories.donnees?.length ? (
          <Menu libelle={famille?.nom ?? 'Toutes les familles'} chevron choix={[
            { cle: 'toutes', libelle: 'Toutes les familles', coche: !famille, agir: () => setFamille(null) },
            ...categories.donnees.map((c) => ({ cle: c.id, libelle: c.nom, coche: famille?.id === c.id, agir: () => setFamille(c) })),
          ]} />
        ) : null}
        {lieux.length ? (
          <Menu libelle={lieuChoisi?.nom ?? 'Tous les lieux'} chevron choix={[
            { cle: 'tous', libelle: 'Tous les lieux', coche: !lieuChoisi, agir: () => setLieuChoisi(null) },
            ...lieux.map((l) => ({ cle: l.id, libelle: l.nom, coche: lieuChoisi?.id === l.id, agir: () => setLieuChoisi(l) })),
          ]} />
        ) : null}
        <Menu libelle="Autres filtres" icone="filtre" choix={autres} />
        <button type="button" className="pr-bouton" onClick={exporter} disabled={!peutExporter}
          title={peutExporter ? undefined : "Demandez le droit d'exporter au gérant"}><Icone nom="telecharger" taille={17} />Exporter</button>
        <Menu libelle="Plus d'actions" icone="points" choix={outils(coque?.config, estPermise)} />
      </div>
      {message ? <p className="pr-message" role="alert">{message}</p> : null}
      {compteurs.erreur && liste.lignes.length ? (
        <p className="pr-message" role="alert">
          Les compteurs n&apos;ont pas répondu. <button type="button" className="st-bouton st-bouton--lien" onClick={compteurs.relire}>Réessayer</button>
        </p>
      ) : null}
      <div className="pr-corps">
        <Tableau liste={liste} choisi={choisi?.id} choisir={setChoix} coches={coches} cocher={cocher} cocherTout={cocherTout} camionnettes={camionnettes}
          ordre={ordre} trier={setOrdre} serre={serre} filtree={Object.keys(params).some((cle) => cle !== 'ordering')} pied={barre} lieuChoisi={lieuChoisi} />
        {choisi ? <Panneau p={choisi} camionnettes={camionnettes} droits={droits} or={!orBarre} /> : <aside className="pr-panneau pr-panneau--vide" />}
      </div>
      {nouveau ? <ProduitForm onClose={() => setNouveau(false)} onSaved={() => { liste.relire(); compteurs.relire() }} /> : null}
    </div>
  )
}

/* Les anciennes adresses `/stock?produit=…`, `?scan=1`, `?ci=…`, `?pompage=…` mènent où elles menaient. */
export default function Produits() {
  const [q] = useSearchParams()
  // Liens du serveur (« à compléter » des devis) : le catalogue les lit, avec la même requête.
  if (q.has('ci') || q.has('pompage')) return <Navigate replace to={`/stock/catalogue?${q}`} />
  if (q.get('produit')) {
    const champ = q.get('champ') ? `&champ=${encodeURIComponent(q.get('champ'))}` : '' // L92K-5 — le champ visé suit
    return <Navigate replace to={`/stock/catalogue?produit=${encodeURIComponent(q.get('produit'))}${champ}`} />
  }
  if (q.get('scan') === '1') return <Navigate replace to="/stock/chercher?scan=1" />
  return <Ecran />
}
