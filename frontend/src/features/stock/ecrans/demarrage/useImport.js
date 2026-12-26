import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import importApi from '../../../../api/importApi'
import { frenchError } from '../../../../lib/frenchError'
import { analyser, colonnesDe, fichierCorrige, fichierDepuis, lireTableur } from './fichier'

/* Démarrage guidé, étape 1 : le fichier choisi, ses corrections, puis l'écriture par l'import existant.
   Le brouillon est gardé sur cet appareil, par compte, pour reprendre où l'on s'est arrêté. */
const relu = (cle) => { try { return JSON.parse(localStorage.getItem(cle)) } catch { return null } }

/* Du serveur, seuls ces trois champs : ses « écrasements » portent les prix d'achat (catalogue et fichier). */
const sansPrix = (conflits) => (conflits || []).map(({ ligne, action, raison }) => ({ ligne, action, raison }))

/* Ce qui reste sur l'appareil : les seules colonnes reprises, et JAMAIS un prix d'achat (colonne non reconnue et
   corrections comprises), quel que soit le droit. */
function aGarder(b) {
  const gardees = new Set(Object.entries(b.colonnes).filter(([champ]) => champ !== 'prix_achat').map(([, i]) => i))
  const achat = b.colonnes.prix_achat
  const corrections = Object.fromEntries(Object.entries(b.corrections).map(([n, c]) => [n, Object.fromEntries(Object.entries(c).filter(([champ]) => champ !== 'prix_achat'))]))
  return {
    ...b,
    conflits: sansPrix(b.conflits),
    // Un refus du serveur cite la valeur refusée.
    refus: Object.fromEntries(Object.entries(b.refus || {}).map(([n, r]) => [n, /prix_achat/.test(r) ? "prix d'achat refusé" : r])),
    corrections,
    lignes: b.lignes.map((l) => l.map((c, i) => (gardees.has(i) ? c : ''))),
    achatRetire: b.achatRetire || (achat !== undefined && b.lignes.some((l) => String(l[achat] ?? '').trim())),
  }
}

/* L'aperçu ne détaille que 200 lignes : on lui redonne la suite jusqu'à ce que tout soit jugé. */
async function apercu(fichier, tableur) {
  const { data } = await importApi.dryRun(fichier, 'products', { mode: 'creer' })
  const conflits = [...(data.conflits || [])]
  let suite = data
  let debut = 0
  while (suite.conflits_tronques && suite.conflits?.length) {
    debut += suite.conflits.at(-1).ligne
    const reste = fichierDepuis(tableur, debut, 'suite')
    suite = (await importApi.dryRun(reste, 'products', { mode: 'creer' })).data
    conflits.push(...(suite.conflits || []).map((c) => ({ ...c, ligne: c.ligne + debut })))
  }
  return { ...data, conflits }
}

export default function useImport() {
  const compte = useSelector((s) => s.auth?.user?.id ?? s.auth?.user?.username ?? s.auth?.username ?? 'moi')
  const cle = `stock:demarrage:${compte}`
  const [brouillon, setBrouillon] = useState(() => relu(cle))
  const [bilan, setBilan] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [occupe, setOccupe] = useState(false)
  // Un envoi resté sans réponse : gardé à part, il survit au brouillon et au nouveau choix du fichier.
  const cleSans = `${cle}:sans-reponse`
  const [incertain, setIncertain] = useState(() => Boolean(localStorage.getItem(cleSans)))

  useEffect(() => {
    const ancien = relu(cle)
    if (ancien) try { localStorage.setItem(cle, JSON.stringify(aGarder(ancien))) } catch { localStorage.removeItem(cle) }
  }, [cle])

  const garder = (b) => {
    setBrouillon(b)
    try {
      if (!b) return localStorage.removeItem(cle)
      localStorage.setItem(cle, JSON.stringify(aGarder(b)))
    } catch { /* appareil sans place : le brouillon reste à l'écran */ }
    return undefined
  }

  const choisir = async (fichier) => {
    if (!fichier) return
    setOccupe(true); setErreur(null); setBilan(null)
    try {
      const tableur = await lireTableur(fichier)
      const data = await apercu(fichier, tableur)
      const { entetes, lignes } = tableur
      const colonnes = colonnesDe(entetes, data.mapping)
      if (colonnes.nom === undefined) setErreur("La colonne du nom n'a pas été reconnue. Nommez-la « nom » dans votre fichier.")
      else {
        garder({
          vides: lignes.flatMap((l, i) => (l.some((c) => String(c).trim()) ? [] : [i + 1])),
          nom: fichier.name.replace(/\.(csv|xlsx)$/i, ''), lu: new Date().toISOString(), entetes, lignes, colonnes,
          laissees: data.non_mappees || [], conflits: sansPrix(data.conflits), corrections: {}, ecartees: [], faites: [], refus: {}, ecrits: 0, deja: 0,
        })
      }
    } catch (e) {
      setErreur(frenchError(e, "Le fichier n'a pas pu être lu."))
    }
    setOccupe(false)
  }

  const lignes = useMemo(() => (brouillon ? analyser(brouillon) : []), [brouillon])
  const pretes = lignes.filter((l) => !l.blocage && !l.ecartee && !l.faite)
  const bloquees = lignes.filter((l) => l.blocage)

  const corriger = (n, champ, valeur) => garder({
    ...brouillon, corrections: { ...brouillon.corrections, [n]: { ...brouillon.corrections[n], [champ]: valeur } },
  })
  const ecarter = (n) => garder({ ...brouillon, ecartees: [...brouillon.ecartees, n] })

  const ecrire = async () => {
    setOccupe(true); setErreur(null)
    // Posé avant l'envoi : une page fermée en route compte aussi comme « sans réponse ».
    const marquer = (oui) => { try { if (oui) localStorage.setItem(cleSans, '1'); else localStorage.removeItem(cleSans) } catch { /* sans place */ } }
    marquer(true)
    try {
      const { data } = await importApi.commit(fichierCorrige(brouillon, pretes, brouillon.nom), 'products', { mode: 'creer' })
      marquer(incertain)
      // Les numéros rendus par le serveur sont ceux du fichier envoyé : on revient à ceux du tableur d'origine.
      const ecartes = (data.skipped || []).map((s) => ({ ...s, ligne: pretes[s.ligne - 1]?.n ?? s.ligne }))
      const deja = ecartes.filter((s) => /^doublon/.test(s.raison))
      const refusees = ecartes.filter((s) => !/^doublon/.test(s.raison))
      const refus = { ...brouillon.refus, ...Object.fromEntries(refusees.map((s) => [s.ligne, s.raison])) }
      const faites = [...brouillon.faites, ...pretes.map((l) => l.n).filter((n) => !refus[n])]
      const restees = bloquees.length + refusees.length
      // Totaux depuis le choix du fichier : une écriture en plusieurs fois s'additionne.
      const total = { ecrits: brouillon.ecrits + data.created, deja: brouillon.deja + deja.length }
      setBilan({
        ...total, restees,
        memes: brouillon.ecartees.filter((n) => !brouillon.refus[n]).length, refusees,
      })
      // Les lignes laissées « pour plus tard » restent ; sans elles, le brouillon est terminé.
      garder(restees ? { ...brouillon, ...total, faites, refus } : null)
    } catch (e) {
      // Sans réponse (ou passerelle en panne), l'écriture a pu aboutir : on ne dit pas le contraire.
      const sansReponse = !e?.response || e.response.status >= 500
      if (sansReponse) setIncertain(true)
      else marquer(incertain)
      setErreur(sansReponse
        ? "La réponse n'est pas arrivée : l'écriture a peut-être eu lieu. Vous pouvez relancer : un article déjà au catalogue n'est pas recréé."
        : frenchError(e, "Rien n'a été écrit."))
    }
    setOccupe(false)
  }

  return { incertain, brouillon, lignes, pretes, bloquees, bilan, erreur, occupe, choisir, corriger, ecarter, ecrire }
}
