/* Les autres gestes du panneau : sortir, rendre, recevoir, déclarer une casse. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { EtatLecture } from '../../commun/Pieces'
import { compte, jour, libre as auPlusZero, lieu, nombreCourtDe, quantite } from '../../commun/mots'
import { cleJour, nombre } from './journal'
import { Ajout, LigneSaisie } from './articles'
import { auDepot, ligneDe, qte } from './lignesGeste'
import useGeste from './useGeste'
import { MOTS } from './titres'
import { contenu } from './clesGeste'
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
    passee: (id) => setLignes((l) => l.filter((x) => x.produit_id !== id)),
  }
}

function Saisies({ s, produits, reste, servi, dit }) {
  return (
    <>
      <ul className="mv-saisies">
        {s.lignes.map((l, i) => <LigneSaisie key={l.produit_id} reste={reste} servi={servi?.(l.produit_id)} dit={dit?.(l.produit_id)}
          ligne={{ ...l, dispo: auPlusZero(l.produit?.quantite_disponible).disponible }} onQuantite={(v) => s.changer(i, v)} onRetirer={() => s.retirer(i)} />)}
      </ul>
      <Ajout produits={produits} onAjouter={s.ajouter} />
    </>
  )
}

const MOTIFS_SORTIE = ['Dépannage', 'Vente au comptoir', 'Atelier']

export function Sortir({ auj, chantier, article, produits, onFait, onEcrit, onCharger, tenues }) {
  const chantiers = auj?.a_charger || []
  const [choix, setChoix] = useState(null)
  /* Un chantier de l'adresse absent de la liste ne part pas en douce : « Dépannage » s'affiche, rien d'autre ne part. */
  const pour = choix ?? (chantiers.some((c) => String(c.installation.id) === String(chantier)) ? String(chantier) : MOTIFS_SORTIE[0])
  const [reference, setReference] = useState('')
  const s = useLignes(produits, article)
  const choisi = chantiers.find((c) => String(c.installation.id) === pour)
  const installation = choisi?.installation.id ?? null
  const partent = s.lignes.filter((l) => qte(l.quantite) > 0)
  const geste = useGeste(({ garde, cles }) => { onFait({ titre: `Sortie · ${pluriel(partent.length)}`, garde, cles }); s.vider() }, {
    tenues,
    concerne: (g) => g.url === adresses.sortir,
    relire: async () => { onEcrit(); return true },
    // La même sortie, ressaisie pendant qu'elle attendait : elle est faite, elle n'est plus proposée.
    apres: (g) => { if (contenu(envois()[0]) === contenu(g)) s.vider() },
    passe: MOTS.sortir[0],
    refuse: MOTS.sortir[1],
  })
  const envois = () => [{
    id: 'sortir',
    url: adresses.sortir,
    corps: {
      source: null, installation, accepter_depassement: false,
      note: [installation ? '' : pour, reference.trim()].filter(Boolean).join(', '),
      lignes: partent.map((l) => ({ produit: l.produit_id, quantite: qte(l.quantite) })),
    },
  }]
  return (
    <>
      <label className="mv-remis">
        <b>Pour</b>
        <select value={pour} onChange={(e) => setChoix(e.target.value)}>
          {MOTIFS_SORTIE.map((m) => <option key={m} value={m}>{m}</option>)}
          {chantiers.map((c) => <option key={c.installation.id} value={c.installation.id}>{c.installation.nom}</option>)}
        </select>
      </label>
      <label className="mv-remis"><b>Référence</b><input type="text" value={reference} onChange={(e) => setReference(e.target.value)} /></label>
      {choisi?.installation.date_pose >= cleJour()
        ? <button type="button" className="mv-lien" onClick={() => onCharger(installation)}>Charger plutôt la camionnette</button> : null}
      <div className="mv-corps"><Saisies s={s} produits={produits} servi={geste.servi} dit={geste.dit} /></div>
      <p className="mv-rappel">Ce matériel quitte le stock tout de suite.</p>
      <Pied geste={geste} titre="Sortir" envois={envois} pret={partent.length > 0} libelle={`Sortir ${pluriel(partent.length)}`} />
    </>
  )
}

export function Rendre({ chantier, onFait, onEcrit, tenues }) {
  const lu = useLecture(lectures.aRendre)
  // Ce qui vient de partir ne se repropose pas avant la relecture suivante.
  const [parti, setParti] = useState({ lu: null, sources: [] })
  const bilans = (lu.donnees?.results || lu.donnees || []).map((b) => ({
    ...b,
    lignes: b.lignes.filter((l) => Number(l.a_rendre) > 0
      && !(parti.lu === lu.lueA && parti.sources.includes(`${b.installation.id}-${l.emplacement?.id}`))),
  })).filter((b) => b.lignes.length)
  const [choix, setChoix] = useState(chantier ? Number(chantier) : null)
  const bilan = bilans.find((b) => b.installation.id === choix) || null
  const [saisie, setSaisie] = useState({})
  // La clé d'une ligne porte son lieu : un article peut être dans deux camionnettes.
  const rang = (l) => `${l.produit_id}-${l.emplacement?.id}`
  const de = (l) => ({ quantite: String(Number(l.a_rendre)), etat: 'bon', ...saisie[rang(l)] })
  const noter = (id, champ, v) => setSaisie((s) => ({ ...s, [id]: { ...s[id], [champ]: v } }))
  const partent = bilan ? bilan.lignes.filter((l) => qte(de(l).quantite) > 0) : []
  const geste = useGeste(({ garde, cles, donnees }) => {
    onFait({ titre: `Retour · ${pluriel(partent.length)}`, garde, cles, annuler: donnees.filter((d) => d.id).map((d) => adresses.annulerGeste(d.id)) })
    setChoix(null)
    lu.relire()
  }, {
    concerne: (g) => g.url === adresses.rendre,
    relire: () => { onEcrit(); return lu.relire() },
    tenues,
    nom: (g) => bilans.flatMap((b) => b.lignes).find((l) => l.emplacement?.id === g.corps?.source)?.emplacement.nom,
    passe: MOTS.rendre[0],
    refuse: MOTS.rendre[1],
  })
  const onPasse = (e) => {
    const source = `${e.corps.installation}-${e.corps.source}`
    setParti((p) => ({ lu: lu.lueA, sources: p.lu === lu.lueA ? [...p.sources, source] : [source] }))
    lu.relire()
  }
  /* Un envoi par lieu d'origine, chacun sa clé. */
  const envois = () => [...new Set(partent.map((l) => l.emplacement?.id))].map((source) => {
    const installation = bilan.installation.id
    return {
      id: `rendre-${installation}-${source}`,
      url: adresses.rendre,
      lieu: partent.find((l) => l.emplacement?.id === source)?.emplacement?.nom,
      vise: (c) => c?.installation === installation && c?.source === source,
      corps: {
        source, destination: null, installation, note: '', accepter_depassement: false,
        lignes: partent.filter((l) => l.emplacement?.id === source)
          .map((l) => ({ produit: l.produit_id, quantite: qte(de(l).quantite), etat: de(l).etat, note: '', numeros_serie: [] })),
      },
    }
  })
  const passage = geste.passage.phrases.map((p) => <p key={p} className="mv-refus" role="status">{p}</p>)
  if (lu.chargement || lu.erreur) {
    return <>{passage}<EtatLecture chargement={lu.chargement} erreur={lu.erreur} relire={geste.passage.reessayer || lu.relire} /></>
  }
  if (!bilan) {
    return <>{passage}{bilans.length ? (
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
    ) : (
      <p className="st-etat">{parti.sources.length ? 'Plus rien à rendre.' : "Aucun retour attendu : aucune pose n'a commencé."}</p>
    )}</>
  }
  return (
    <>
      <p className="mv-phrase mv-phrase--rendre"><button type="button" className="mv-lien" onClick={() => setChoix(null)}>Changer</button> {bilan.installation.nom}</p>
      <div className="mv-corps">
        <ul className="mv-saisies">
          {bilan.lignes.map((l) => (
            <LigneSaisie key={rang(l)} reste={false} dit={geste.dit(l.produit_id)}
              ligne={{ ...l, quantite: de(l).quantite }} onQuantite={(v) => noter(rang(l), 'quantite', v)}>
              <div className="mv-serie">
                <span>À rendre : {quantite(l.a_rendre, l.unite)}</span>
                <select aria-label={`État de ${l.nom}`} value={de(l).etat} onChange={(e) => noter(rang(l), 'etat', e.target.value)}>
                  <option value="bon">En bon état</option>
                  <option value="abime">Abîmé</option>
                </select>
              </div>
            </LigneSaisie>
          ))}
        </ul>
      </div>
      <Pied geste={geste} titre="Rendre" envois={envois} pret={partent.length > 0} libelle={`Rendre ${pluriel(partent.length)}`} onPasse={onPasse} />
    </>
  )
}

export function Recevoir({ auj, aujLu, article, produits, onFait, onEcrit, tenues }) {
  const [libre, setLibre] = useState(false)
  const [raison, setRaison] = useState('')
  const s = useLignes(produits, article)
  const partent = s.lignes.filter((l) => qte(l.quantite) > 0)
  const [passees, setPassees] = useState(0)
  const geste = useGeste(({ garde, cles }) => {
    onFait({ titre: `Entrée · ${pluriel(passees + partent.length)}`, garde, cles })
    setPassees(0)
    s.vider()
  }, {
    concerne: (g) => g.url === adresses.mouvement && g.corps?.type_mouvement === 'entree',
    relire: async () => { onEcrit(); return true },
    apres: (g) => envois().filter((e) => contenu(e) === contenu(g)).forEach((e) => s.passee(e.id)),
    tenues,
    passe: MOTS.recevoir[0],
    refuse: MOTS.recevoir[1],
  })
  const onPasse = (e) => { s.passee(e.id); setPassees((n) => n + 1); onEcrit() }
  const envois = () => partent.map((l) => ({
    id: l.produit_id,
    url: adresses.mouvement,
    corps: { produit: l.produit_id, type_mouvement: 'entree', quantite: qte(l.quantite), note: raison.trim() },
  }))
  // Les commandes en retard d'abord : ce sont elles qu'on attend le plus.
  const livraisons = [...(auj?.en_retard || []), ...(auj?.livraisons || [])]
  return (
    <>
      <div className="mv-corps">
        <h3>Recevoir une commande</h3>
        {aujLu.erreur ? <EtatLecture erreur={aujLu.erreur} relire={aujLu.relire} /> : null}
        {auj && !auj.livraisons ? <p>Les livraisons attendues ne sont pas disponibles.</p> : null}
        <ul className="mv-choisir">
          {livraisons.map((l) => (
            <li key={l.bon_commande_id}>
              <Link to={`/stock/recevoir?commande=${l.bon_commande_id}`}>
                <Icone nom="boite" taille={20} />
                {[l.fournisseur, l.articles.map((a) => nombreCourtDe(a.reste, a)).join(', '),
                  l.date_prevue ? jour(l.date_prevue, { relatif: true, auj: cleJour() }) : '',
                  l.jours_de_retard > 0 ? `${compte(l.jours_de_retard, 'jour')} de retard` : ''].filter(Boolean).join(' · ')}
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
      {libre ? <Pied geste={geste} titre="Entrer" envois={envois} pret={partent.length > 0 && raison.trim() !== ''} libelle={`Entrer ${pluriel(partent.length)}`} onPasse={onPasse} /> : null}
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
  const geste = useGeste(({ garde }) => { onFait({ titre: 'Casse', garde }); setProduit('') })
  const lieuChoisi = lieux.find((l) => String(l.id) === emplacement)
  const ligneLieu = p?.stock_par_emplacement?.find((e) => String(e.emplacement_id) === emplacement)
  const stock = emplacement ? (ligneLieu ? Number(ligneLieu.quantite) : null) : auDepot(p)
  const entiere = Number.isInteger(qte(q)) && qte(q) >= 1
  const envois = () => [{
    id: `casse-${p.id}`,
    gardable: false, // la route rebuter ne dédoublonne pas la clé : jamais rejouée toute seule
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
        {stock !== null ? <p>{nombre(stock)} {emplacement ? `à ${lieu(lieuChoisi?.nom || 'ce lieu')}` : 'au dépôt'} aujourd&apos;hui.</p> : null}
        {q.trim() && !entiere ? <p role="alert" className="mv-trop">La casse se déclare en unités entières, 1 ou plus.</p> : null}
      </div>
      <p className="mv-rappel">Ce matériel quitte le stock tout de suite.</p>
      <Pied geste={geste} titre="Déclarer" envois={envois} pret={Boolean(p) && entiere} libelle="Déclarer la casse" />
    </>
  )
}
