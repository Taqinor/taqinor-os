import { useState } from 'react'
import { frenchError } from '../../../lib/frenchError'
import { makeOpId } from '../../../lib/offlineOutbox'
import { adresses } from './api'
import { nombreDe } from './mots'
import useEnvois from './useEnvois'

/* Stock L5 — « Demander au bureau » : UN geste, UNE route, UNE clé (accueil du technicien, fiche au téléphone).
   Corps de demander_au_bureau.json : avec `produit` {installation, note, lignes:[{produit, quantite}]}, sans
   {installation, texte}. `installation` obligatoire pour qui n'a pas le magasin : sans chantier, ne pas ouvrir.
   L'entrée suit `droits.demander_au_bureau`. Styles : `.st-demander`.
   Une demande gardée sur le téléphone se voit (`DemandesGardees`) et ne se double pas : refaite, elle garde sa clé.
   Corrigée alors que la première est déjà arrivée (409 « même clé, autre contenu ») : on le dit, rien ne repart. */
const TITRE = 'Demande au bureau : '

/* Ce qui fait « la même demande » : le chantier, et les articles (ou le texte, casse et espaces à part). */
const marque = (c) => JSON.stringify([c.installation ?? null, c.lignes
  ? c.lignes.map((l) => l.produit).sort()
  : String(c.texte ?? '').trim().replace(/\s+/g, ' ').toLowerCase()])

/* La page s'en souvient, formulaire refermé compris ; vidé à la déconnexion, comme la file. */
const partis = new Map() // clé → quantités envoyées sous cette clé
const auBureau = new Map() // « même demande » → la phrase à redire au lieu de renvoyer
window.addEventListener('taqinor:auth-logout', () => { partis.clear(); auBureau.clear() })

const quantiteDe = (c) => c.lignes?.[0]?.quantite
// Le seul 409 sans `error.code` à lui (core/idempotency.py::IdempotencyConflict) : sa phrase le désigne.
const parleDeCle = (err) => /Idempotency-Key/i.test(err?.response?.data?.detail ?? '')
const autreContenu = (err) => err?.response?.status === 409 && parleDeCle(err)
  && err.response.data.code !== 'idempotency_en_cours'
// Le même refus, reçu pendant un renvoi en arrière-plan (phrase de `fileEnvois.js`).
const DEJA_REFUSE = /déjà été reçu avec un autre contenu/
const dejaAuBureau = (n, produit) => `La première demande${produit && n != null ? ` (${nombreDe(n, produit)})` : ''} est déjà au bureau. Pour changer la quantité, appelez le bureau.`

/** Les demandes encore sur le téléphone : leur contenu et leur chantier. Rien quand il n'y en a pas. */
export function DemandesGardees({ chantiers = [] }) {
  const gardees = useEnvois().gardes.filter((g) => g.url === adresses.demander)
  return gardees.map((g) => {
    const nom = chantiers.find((c) => c.id === g.corps.installation)?.nom
    return (
      <p key={g.cle} className="st-demander-garde" role="status">
        <strong>Gardé sur le téléphone : {g.titre.replace(TITRE, '')}</strong>
        <span>{nom ? `Pour ${nom}, pas encore partie.` : 'Pas encore partie.'}</span>
      </p>
    )
  })
}

/** Ce que l'envoi est devenu, dit à l'écran qui a ouvert le formulaire. */
export function ResultatDemande({ etat }) {
  const { gardes } = useEnvois()
  // « Gardé » se lit dans la file : une fois la demande partie, la phrase s'efface.
  if (!etat || (etat === 'garde' && !gardes.some((g) => g.url === adresses.demander))) return null
  return (
    <p className="st-demander-fait" role="status">
      {etat === 'garde' ? 'Gardé sur le téléphone : la demande partira avec le réseau.' : 'Demande envoyée au bureau.'}
    </p>
  )
}

export default function DemanderAuBureau({ produit = null, chantiers = [], initial, onAnnuler, onEnvoyee }) {
  const { envoyer, gardes, refuses } = useEnvois()
  // La même clé tant que le geste n'a pas réussi : second appui, panne ou renvoi ne comptent qu'une fois.
  const [cle, setCle] = useState(makeOpId)
  const [texte, setTexte] = useState('')
  const [combien, setCombien] = useState('1')
  const [chantier, setChantier] = useState(initial ?? chantiers[0]?.id ?? '')
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  const valider = async (e) => {
    e.preventDefault()
    if (!produit && !texte.trim()) { setErreur('Écrivez ce qui manque.'); return }
    setErreur(null)
    const installation = chantier ? { installation: Number(chantier) } : {}
    const nombre = Number(combien.replace(',', '.'))
    const corps = produit ? {
      ...installation,
      ...(texte.trim() ? { note: texte.trim() } : {}),
      // Saisie illisible : envoyée telle quelle, le serveur la refuse et le dit.
      lignes: [{ produit: produit.id ?? produit.produit_id, quantite: combien.trim() && Number.isFinite(nombre) ? nombre : combien }],
    } : { ...installation, texte: texte.trim() }
    let geste = {
      titre: `${TITRE}${produit ? nombreDe(corps.lignes[0].quantite, produit) : texte.trim()}`, url: adresses.demander, corps, cle,
    }
    const meme = marque(corps)
    const refusee = refuses.some((r) => r.url === adresses.demander && DEJA_REFUSE.test(r.raison) && marque(r.corps) === meme)
    if (auBureau.has(meme) || refusee) { setErreur(auBureau.get(meme) ?? dejaAuBureau(null, produit)); return }
    setEnvoi(true)
    // Déjà gardée : on reprend son envoi et sa clé (un texte identique repart tel quel ; une quantité corrigée la remplace).
    const deja = gardes.find((g) => g.url === adresses.demander && marque(g.corps) === meme)
    if (deja) geste = produit ? { ...geste, cle: deja.cle } : { titre: deja.titre, url: deja.url, corps: deja.corps, cle: deja.cle }
    const vues = partis.get(geste.cle) ?? new Set(deja ? [quantiteDe(deja.corps)] : [])
    const avant = [...vues]
    partis.set(geste.cle, vues.add(quantiteDe(geste.corps)))
    try {
      const { etat } = await envoyer(geste)
      setCle(makeOpId())
      setEnvoi(false)
      onEnvoyee?.(etat)
    } catch (err) {
      if (autreContenu(err)) {
        // Deux quantités déjà parties sous cette clé : laquelle est arrivée, on ne le sait pas — on n'en dit aucune.
        auBureau.set(meme, dejaAuBureau(avant.length === 1 ? avant[0] : null, produit))
        setErreur(auBureau.get(meme))
      } else {
        const panne = "La demande n'est pas partie. Réessayez."
        setErreur(parleDeCle(err) ? panne : frenchError(err, panne))
      }
      setEnvoi(false)
    }
  }

  return (
    <form className="st-demander" noValidate onSubmit={valider} aria-label="Demander au bureau">
      <h2>Demander au bureau</h2>
      {/* Pendant l'envoi, le geste est déjà dans la file : il n'est pas encore « gardé ». */}
      {envoi ? null : <DemandesGardees chantiers={chantiers} />}
      {produit ? (
        <>
          <p>{produit.nom_court || produit.nom}</p>
          <label>Combien<input type="number" step="any" inputMode="decimal" value={combien} onChange={(e) => setCombien(e.target.value)} /></label>
          <label>Précision<input type="text" value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
        </>
      ) : <label>Ce qui manque, et combien<input type="text" value={texte} onChange={(e) => setTexte(e.target.value)} /></label>}
      {chantiers.length ? (
        <label>Chantier
          <select value={chantier} onChange={(e) => setChantier(e.target.value)}>
            {chantiers.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </label>
      ) : null}
      {erreur ? <p role="alert">{erreur}</p> : null}
      <button type="submit" className="st-bouton st-bouton--or" disabled={envoi}>Envoyer au bureau</button>
      {onAnnuler ? <button type="button" className="st-bouton st-bouton--contour" onClick={onAnnuler}>Annuler</button> : null}
    </form>
  )
}
