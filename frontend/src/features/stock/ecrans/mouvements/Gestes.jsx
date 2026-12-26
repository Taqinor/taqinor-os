/* Les autres gestes du panneau : sortir, rendre, recevoir, déclarer une casse. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { EtatLecture } from '../../commun/Pieces'
import { jour, quantite } from '../../commun/mots'
import { cleJour, motArticle, nombre } from './journal'
import { Ajout, LigneSaisie } from './articles'
import { auDepot, ligneDe, qte } from './lignesGeste'
import useGeste from './useGeste'
import Pied from './Pied'

const pluriel = (n) => `${n} article${n > 1 ? 's' : ''}`

/* Une liste de lignes libres, préremplie par `?article=`. */
function useLignes(produits, article) {
  const [lignes, setLignes] = useState([])
  const ajouter = (p) => setLignes((l) => (l.some((x) => x.produit_id === p.id) ? l : [...l, ligneDe(p)]))
  const voulu = produits.find((x) => String(x.id) === String(article))
  const [pris, setPris] = useState(null)
  if (voulu && pris !== voulu.id) { setPris(voulu.id); ajouter(voulu) }
  return {
    lignes, ajouter, vider: () => setLignes([]),
    changer: (i, v) => setLignes((l) => l.map((x, k) => (k === i ? { ...x, quantite: v } : x))),
    retirer: (i) => setLignes((l) => l.filter((_, k) => k !== i)),
  }
}

function Saisies({ s, produits, reste }) {
  return (
    <>
      <ul className="mv-saisies">
        {s.lignes.map((l, i) => <LigneSaisie key={l.produit_id} ligne={l} reste={reste} onQuantite={(v) => s.changer(i, v)} onRetirer={() => s.retirer(i)} />)}
      </ul>
      <Ajout produits={produits} onAjouter={s.ajouter} />
    </>
  )
}

const MOTIFS_SORTIE = ['Dépannage', 'Vente au comptoir', 'Atelier']

export function Sortir({ auj, chantier, article, produits, onFait, onCharger }) {
  const chantiers = auj?.a_charger || []
  const [pour, setPour] = useState(chantier ? String(chantier) : MOTIFS_SORTIE[0])
  const [reference, setReference] = useState('')
  const s = useLignes(produits, article)
  const choisi = chantiers.find((c) => String(c.installation.id) === pour)
  const installation = choisi ? choisi.installation.id : (Number(pour) || null)
  const partent = s.lignes.filter((l) => qte(l.quantite) > 0)
  const geste = useGeste(() => { onFait({ titre: `Sortie enregistrée · ${pluriel(partent.length)}` }); s.vider() })
  const envois = () => partent.map((l) => ({
    url: adresses.mouvement,
    corps: {
      produit: l.produit_id, type_mouvement: 'sortie', quantite: qte(l.quantite), installation,
      emplacement_source: l.produit.stock_par_emplacement?.find((e) => e.is_principal)?.emplacement_id ?? null,
      accepter_depassement: false, note: [installation ? '' : pour, reference.trim()].filter(Boolean).join(', '),
    },
  }))
  return (
    <>
      <label className="mv-remis">
        <b>Pour</b>
        <select value={pour} onChange={(e) => setPour(e.target.value)}>
          {MOTIFS_SORTIE.map((m) => <option key={m} value={m}>{m}</option>)}
          {chantiers.map((c) => <option key={c.installation.id} value={c.installation.id}>{c.installation.nom}</option>)}
        </select>
      </label>
      <label className="mv-remis"><b>Référence</b><input type="text" value={reference} onChange={(e) => setReference(e.target.value)} /></label>
      {choisi?.installation.date_pose >= cleJour()
        ? <button type="button" className="mv-lien" onClick={() => onCharger(installation)}>Charger plutôt la camionnette</button> : null}
      <div className="mv-corps"><Saisies s={s} produits={produits} /></div>
      <p className="mv-rappel">Ce matériel quitte le stock tout de suite.</p>
      <Pied geste={geste} titre="Sortir" envois={envois} pret={partent.length > 0} libelle={`Sortir ${pluriel(partent.length)}`} />
    </>
  )
}

export function Rendre({ chantier, onFait }) {
  const lu = useLecture(lectures.aRendre)
  const bilans = (lu.donnees?.results || lu.donnees || []).map((b) => ({
    ...b, lignes: b.lignes.filter((l) => Number(l.a_rendre) > 0),
  })).filter((b) => b.lignes.length)
  const [choix, setChoix] = useState(chantier ? Number(chantier) : null)
  const bilan = bilans.find((b) => b.installation.id === choix) || null
  const [saisie, setSaisie] = useState({})
  const de = (l) => ({ quantite: String(Number(l.a_rendre)), etat: 'bon', ...saisie[l.produit_id] })
  const noter = (id, champ, v) => setSaisie((s) => ({ ...s, [id]: { ...s[id], [champ]: v } }))
  const partent = bilan ? bilan.lignes.filter((l) => qte(de(l).quantite) > 0) : []
  const geste = useGeste(() => { onFait({ titre: `Retour enregistré · ${pluriel(partent.length)}` }); setChoix(null); lu.relire() })
  const envois = () => [{
    url: adresses.rendre,
    corps: {
      source: bilan.lignes[0].emplacement?.id, destination: null, installation: bilan.installation.id, note: '', accepter_depassement: false,
      lignes: partent.map((l) => ({ produit: l.produit_id, quantite: qte(de(l).quantite), etat: de(l).etat, note: '' })),
    },
  }]
  if (lu.chargement || lu.erreur) return <EtatLecture chargement={lu.chargement} erreur={lu.erreur} relire={lu.relire} />
  if (!bilan) {
    return bilans.length ? (
      <ul className="mv-choisir">
        {bilans.map((b) => (
          <li key={b.installation.id}>
            <button type="button" onClick={() => setChoix(b.installation.id)}>
              <Icone nom="camion" taille={20} />
              {[b.lignes[0].emplacement?.nom, b.installation.nom, pluriel(b.lignes.length)].filter(Boolean).join(' · ')}
            </button>
          </li>
        ))}
      </ul>
    ) : <p className="st-etat">Aucune camionnette n&apos;a de matériel à rendre.</p>
  }
  return (
    <>
      <p className="mv-phrase"><button type="button" className="mv-lien" onClick={() => setChoix(null)}>Changer</button> {bilan.installation.nom}</p>
      <div className="mv-corps">
        <ul className="mv-saisies">
          {bilan.lignes.map((l) => (
            <LigneSaisie key={l.produit_id} reste={false}
              ligne={{ ...l, quantite: de(l).quantite }} onQuantite={(v) => noter(l.produit_id, 'quantite', v)}>
              <div className="mv-serie">
                <span>À rendre : {quantite(l.a_rendre, l.unite)}</span>
                <select aria-label={`État de ${l.nom}`} value={de(l).etat} onChange={(e) => noter(l.produit_id, 'etat', e.target.value)}>
                  <option value="bon">En bon état</option>
                  <option value="abime">Abîmé</option>
                </select>
              </div>
            </LigneSaisie>
          ))}
        </ul>
      </div>
      <Pied geste={geste} titre="Rendre" envois={envois} pret={partent.length > 0} libelle={`Rendre ${pluriel(partent.length)}`} />
    </>
  )
}

export function Recevoir({ auj, article, produits, onFait }) {
  const [libre, setLibre] = useState(false)
  const [raison, setRaison] = useState('')
  const s = useLignes(produits, article)
  const partent = s.lignes.filter((l) => qte(l.quantite) > 0)
  const geste = useGeste(() => { onFait({ titre: `Entrée enregistrée · ${pluriel(partent.length)}` }); s.vider() })
  const envois = () => partent.map((l) => ({
    url: adresses.mouvement,
    corps: { produit: l.produit_id, type_mouvement: 'entree', quantite: qte(l.quantite), note: raison.trim() },
  }))
  const livraisons = auj?.livraisons || []
  return (
    <>
      <div className="mv-corps">
        <h3>Recevoir une commande</h3>
        <ul className="mv-choisir">
          {livraisons.map((l) => (
            <li key={l.bon_commande_id}>
              <Link to={`/stock/recevoir?commande=${l.bon_commande_id}`}>
                <Icone nom="boite" taille={20} />
                {[l.fournisseur, l.articles.map((a) => `${nombre(a.reste)} ${motArticle(a.nom) || a.nom}`).join(', '),
                  l.date_prevue ? jour(l.date_prevue, { relatif: true, auj: cleJour() }) : ''].filter(Boolean).join(' · ')}
              </Link>
            </li>
          ))}
        </ul>
        {auj?.livraisons && !livraisons.length ? <p>Aucune livraison attendue.</p> : null}
        <button type="button" className="mv-lien" aria-expanded={libre} onClick={() => setLibre(!libre)}>Entrée sans commande</button>
        {libre ? (
          <>
            <label className="mv-remis"><b>Raison (obligatoire)</b><input type="text" value={raison} onChange={(e) => setRaison(e.target.value)} /></label>
            <Saisies s={s} produits={produits} reste={false} />
          </>
        ) : null}
      </div>
      {libre ? <Pied geste={geste} titre="Entrer" envois={envois} pret={partent.length > 0 && raison.trim() !== ''} libelle={`Entrer ${pluriel(partent.length)}`} /> : null}
    </>
  )
}

const MOTIFS_CASSE = [['casse', 'Casse'], ['defaut', 'Défaut'], ['erreur', 'Erreur'], ['obsolete', 'Obsolète'], ['perime', 'Périmé'], ['vol', 'Vol'], ['autre', 'Autre']]

export function Casse({ article, produits, lieux, onFait }) {
  const [produit, setProduit] = useState(article || '')
  const [q, setQ] = useState('1')
  const [motif, setMotif] = useState('casse')
  const [emplacement, setEmplacement] = useState('')
  const p = produits.find((x) => String(x.id) === String(produit))
  const geste = useGeste(() => { onFait({ titre: 'Casse enregistrée' }); setProduit('') })
  const stock = auDepot(p)
  const envois = () => [{
    url: `/stock/produits/${p.id}/rebuter/`,
    corps: { quantite: qte(q), motif, ...(emplacement ? { emplacement: Number(emplacement) } : {}) },
  }]
  return (
    <>
      <div className="mv-corps">
        <label className="mv-remis"><b>Article</b>
          <select value={produit} onChange={(e) => setProduit(e.target.value)}>
            <option value="">Choisir</option>
            {produits.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
        </label>
        <label className="mv-remis"><b>Quantité</b><input type="text" inputMode="numeric" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label className="mv-remis"><b>Motif</b>
          <select value={motif} onChange={(e) => setMotif(e.target.value)}>
            {MOTIFS_CASSE.map(([v, m]) => <option key={v} value={v}>{m}</option>)}
          </select>
        </label>
        <label className="mv-remis"><b>Lieu</b>
          <select value={emplacement} onChange={(e) => setEmplacement(e.target.value)}>
            <option value="">Dépôt</option>
            {lieux.filter((l) => !l.est_principal && !l.is_principal).map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
          </select>
        </label>
        {stock !== null ? <p>{nombre(stock)} au dépôt aujourd&apos;hui.</p> : null}
      </div>
      <p className="mv-rappel">Ce matériel quitte le stock tout de suite.</p>
      <Pied geste={geste} titre="Déclarer" envois={envois} pret={Boolean(p) && qte(q) >= 1} libelle="Déclarer la casse" />
    </>
  )
}
