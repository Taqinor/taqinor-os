import { useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import stockApi from '../../../api/stockApi'
import { useCanCreateProduit, useHasPermission } from '../../../hooks/useHasPermission'
import ProduitForm from '../../../pages/stock/ProduitForm'
import { downloadBlobInGesture } from '../../../utils/downloadBlob'
import { openPdfInGesture } from '../../../utils/pdfBlob'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import { useCoqueStock, useEstPermise } from '../coque/contexteCoque'
import { lectures } from '../commun/api'
import { chiffresDe, compte, quantite } from '../commun/mots'
import useLecture from '../commun/useLecture'
import Icone from '../dessin/Icone'
import { groupesOuverts, peutOuvrir } from '../vues'
import Menu from './produits/Menu'
import Panneau from './produits/Panneau'
import Tableau from './produits/Tableau'
import useListe from './produits/useListe'

const PASTILLES = [
  { etat: 'a_commander', libelle: 'À commander', point: 'manque' },
  { etat: 'bas_en_route', libelle: 'Bas mais en route', point: 'route' },
]
const lireCategories = () => stockApi.getCategories().then((r) => r.data.results ?? r.data)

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
  const [archives, setArchives] = useState(false)
  const [serre, setSerre] = useState(false)
  const [choix, setChoix] = useState(null)
  const [coches, setCoches] = useState(() => new Map())
  const [nouveau, setNouveau] = useState(false)
  const [message, setMessage] = useState(null)

  const params = useMemo(() => ({
    ...(etat ? { etat } : {}), ...(famille ? { categorie: famille.id } : {}), ...(ordre ? { ordering: ordre } : {}),
    ...(archives ? { show_archived: 'true' } : {}),
  }), [etat, famille, ordre, archives])
  const liste = useListe(params)
  const compteurs = useLecture(lectures.compteurs)
  const categories = useLecture(lireCategories)
  const chiffres = compteurs.donnees

  const peutCreer = useCanCreateProduit()
  const peutExporter = useHasPermission('stock_export')
  const droits = {
    commander: peutOuvrir(coque?.config, '/stock/achats', estPermise),
    recevoir: peutOuvrir(coque?.config, '/stock/recevoir', estPermise),
    mouvement: peutOuvrir(coque?.config, '/stock/mouvements', estPermise),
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
    } catch { setMessage("Les étiquettes n'ont pas été préparées. Réessayez.") }
  }

  const seule = cochees.length === 1 ? cochees[0] : null
  const quantiteSeule = Number(seule?.quantite_suggeree) || 0
  const orBarre = Boolean(seule && droits.commander && quantiteSeule > 0)
  const barre = cochees.length ? (
    <div className="pr-barre" role="group" aria-label="Articles cochés">
      <span>
        <strong>{compte(cochees.length, 'article coché', 'articles cochés')}</strong>
        {fournisseurs ? ` · ${compte(fournisseurs, 'fournisseur')}` : ''}
        {cochees.length > 1 && droits.commander ? <small>Pour commander, cochez un seul article.</small> : null}
      </span>
      <button type="button" onClick={etiquettes}>Étiquettes</button>
      {peutExporter ? <button type="button" onClick={exporter}>Exporter la sélection</button> : null}
      <button type="button" onClick={() => setCoches(new Map())}>Décocher</button>
      {orBarre ? <Link className="st-bouton st-bouton--or" to={`/stock/achats?article=${seule.id}&quantite=${quantiteSeule}`}>Préparer la commande</Link> : null}
    </div>
  ) : null

  const total = chiffres?.total ?? null
  const heure = chiffresDe(liste.lueA)
  const autres = [
    ...[['bon', 'Bon'], ['seuil_a_definir', 'Seuil à définir']].filter(() => chiffres).map(([cle, libelle]) => (
      { cle, libelle, coche: etat === cle, agir: () => setEtat(etat === cle ? null : cle) })),
    { cle: 'archives', libelle: 'Articles archivés', coche: archives, agir: () => setArchives((v) => !v) },
    { cle: 'serre', libelle: 'Lignes serrées', coche: serre, agir: () => setSerre((v) => !v) },
  ]

  return (
    <div className="pr">
      <SousTitre>{[total === null ? null : `${quantite(total)} article${total > 1 ? 's' : ''} suivi${total > 1 ? 's' : ''}`, heure].filter(Boolean).join(' · ')}</SousTitre>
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
        <Menu libelle="Autres filtres" icone="filtre" choix={autres} />
        {peutExporter ? (
          <button type="button" className="pr-bouton" onClick={exporter}><Icone nom="telecharger" taille={17} />Exporter</button>
        ) : null}
        <Menu libelle="Plus d'actions" icone="points" choix={outils(coque?.config, estPermise)} />
      </div>
      {message ? <p className="pr-message" role="alert">{message}</p> : null}
      {compteurs.erreur && liste.lignes.length ? (
        <p className="pr-message" role="alert">
          Les compteurs n&apos;ont pas répondu. <button type="button" className="st-bouton st-bouton--lien" onClick={compteurs.relire}>Réessayer</button>
        </p>
      ) : null}
      <div className="pr-corps">
        <Tableau liste={liste} choisi={choisi?.id} choisir={setChoix} coches={coches} cocher={cocher} cocherTout={cocherTout}
          ordre={ordre} trier={setOrdre} serre={serre} filtree={Object.keys(params).length > 0} pied={barre} />
        {choisi ? <Panneau p={choisi} droits={droits} or={!orBarre} /> : <aside className="pr-panneau pr-panneau--vide" />}
      </div>
      {nouveau ? <ProduitForm onClose={() => setNouveau(false)} onSaved={() => { liste.relire(); compteurs.relire() }} /> : null}
    </div>
  )
}

/* Les anciennes adresses `/stock?produit=…` et `/stock?scan=1` mènent où elles menaient. */
export default function Produits() {
  const [q] = useSearchParams()
  if (q.get('produit')) return <Navigate replace to={`/stock/catalogue?produit=${encodeURIComponent(q.get('produit'))}`} />
  if (q.get('scan') === '1') return <Navigate replace to="/stock/chercher?scan=1" />
  return <Ecran />
}
