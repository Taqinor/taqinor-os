import { useEffect, useMemo, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import importApi from '../../../../api/importApi'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { adresses } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import { garder as garderIci, relu } from '../../commun/memoire'
import { analyser, colonnesDe, fichierCorrige, fichierDepuis, lireTableur } from './fichier'

/* Démarrage guidé, étape 1 : le fichier choisi, ses corrections (aperçu de l'import), puis l'écriture par
   `demarrage/import/`, qui garde l'import annulable.
   Le brouillon est gardé sur cet appareil, par compte, pour reprendre où l'on s'est arrêté. */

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

const APERCU = { mode: 'creer', muet: true }

/* L'aperçu ne détaille que 200 lignes : on lui redonne la suite jusqu'à ce que tout soit jugé. */
async function apercu(fichier, tableur) {
  const { data } = await importApi.dryRun(fichier, 'products', APERCU)
  const conflits = [...(data.conflits || [])]
  let suite = data
  let debut = 0
  while (suite.conflits_tronques && suite.conflits?.length) {
    debut += suite.conflits.at(-1).ligne
    const reste = fichierDepuis(tableur, debut, 'suite')
    suite = (await importApi.dryRun(reste, 'products', APERCU)).data
    conflits.push(...(suite.conflits || []).map((c) => ({ ...c, ligne: c.ligne + debut })))
  }
  return { ...data, conflits }
}

/* Après une réponse coupée : un aperçu (qui n'écrit rien) dit lesquels des articles envoyés sont au catalogue. */
async function dejaAuCatalogue(brouillon, envoyees) {
  let nombre = 0
  for (let debut = 0; ;) {
    const { data } = await importApi.dryRun(fichierCorrige(brouillon, envoyees.slice(debut), 'relu'), 'products', APERCU)
    nombre += (data.conflits || []).filter((c) => /^doublon/.test(c.raison)).length
    if (!data.conflits_tronques || !data.conflits?.length) return nombre
    debut += data.conflits.at(-1).ligne
  }
}

function formulaire(fichier, ecrire) {
  const f = new FormData()
  f.append('file', fichier)
  f.append('ecrire', ecrire ? 'true' : 'false')
  return f
}

export default function useImport(suivre) {
  const { envoyer } = useEnvois()
  // Même contenu renvoyé = même clé : une réponse perdue n'écrit pas deux fois.
  const cles = useRef({})
  const partir = async (fichier, ecrit, contenu) => {
    cles.current[contenu] ??= makeOpId()
    const { donnees } = await envoyer({ titre: 'Import des articles', methode: 'post', url: adresses.demarrageImport,
      corps: formulaire(fichier, ecrit), cle: cles.current[contenu], gardable: false })
    delete cles.current[contenu]
    return donnees
  }
  const compte = useSelector((s) => s.auth?.user?.id ?? s.auth?.user?.username ?? s.auth?.username ?? 'moi')
  const cle = `stock:demarrage:${compte}`
  const [brouillon, setBrouillon] = useState(() => relu(cle))
  const [bilan, setBilan] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [occupe, setOccupe] = useState(false)
  // Ce qu'une relecture a retrouvé après une réponse coupée ; `null` : on ne sait pas.
  const [relus, setRelus] = useState(null)
  // Un envoi resté sans réponse : gardé à part, il survit au brouillon et au nouveau choix du fichier.
  const cleSans = `${cle}:sans-reponse`
  const [incertain, setIncertain] = useState(() => Boolean(relu(cleSans)))

  useEffect(() => {
    const ancien = relu(cle)
    if (ancien && !garderIci(cle, aGarder(ancien))) garderIci(cle, null)
  }, [cle])

  const garder = (b) => {
    setBrouillon(b)
    garderIci(cle, b ? aGarder(b) : null) // appareil sans place : le brouillon reste à l'écran
  }

  const choisir = async (fichier) => {
    if (!fichier) return
    setOccupe(true); setErreur(null); setBilan(null); setRelus(null)
    const illisible = "Ce fichier ne se lit pas. Essayez de l'enregistrer en .xlsx ou .csv."
    let tableur
    try {
      tableur = await lireTableur(fichier)
    } catch {
      setErreur(illisible); setOccupe(false)
      return
    }
    try {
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
        // Le fichier lu est noté pour la société (étape « en cours ») ; rien n'est écrit, un échec ne gêne pas.
        partir(fichier, false, `lu:${fichier.name}:${fichier.size}`).then(suivre, () => {})
      }
    } catch (e) {
      // Refusé par le serveur (400) : le fichier ; sinon c'est la liaison, pas lui.
      setErreur(e?.response?.status === 400 ? illisible : frenchError(e, "Le fichier n'a pas pu être lu."))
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
    setOccupe(true); setErreur(null); setRelus(null)
    // Posé avant l'envoi : une page fermée en route compte aussi comme « sans réponse ».
    const marquer = (oui) => garderIci(cleSans, oui ? 1 : null)
    marquer(true)
    try {
      const contenu = JSON.stringify([brouillon.lu, pretes.map((l) => l.n), brouillon.corrections])
      const data = await partir(fichierCorrige(brouillon, pretes, brouillon.nom), true, contenu)
      marquer(incertain)
      suivre?.()
      const ecrits = data.import?.ecrits ?? 0
      // Les numéros rendus par le serveur sont ceux du fichier envoyé : on revient à ceux du tableur d'origine.
      const ecartes = (data.lignes_a_corriger || []).map((s) => ({ ...s, ligne: pretes[s.ligne - 1]?.n ?? s.ligne }))
      const deja = ecartes.filter((s) => /^doublon/.test(s.raison))
      const refusees = ecartes.filter((s) => !/^doublon/.test(s.raison))
      const refus = { ...brouillon.refus, ...Object.fromEntries(refusees.map((s) => [s.ligne, s.raison])) }
      const faites = [...brouillon.faites, ...pretes.map((l) => l.n).filter((n) => !refus[n])]
      const restees = bloquees.length + refusees.length
      // Totaux depuis le choix du fichier : une écriture en plusieurs fois s'additionne.
      const total = { ecrits: brouillon.ecrits + ecrits, deja: brouillon.deja + deja.length }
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
      if (sansReponse) {
        const nombre = await dejaAuCatalogue(brouillon, pretes).catch(() => null)
        // Zéro retrouvé ne prouve rien : l'écriture peut encore être en route.
        if (nombre) setRelus({ nombre, sur: pretes.length })
        setErreur(`La réponse n'est pas arrivée. ${nombre
          ? `Relu au catalogue : ${nombre} sur ${pretes.length} ${pretes.length > 1 ? 'articles envoyés y sont' : 'article envoyé y est'}.`
          : "On ne sait pas ce qui est écrit."} Vous pouvez relancer : un article déjà au catalogue n'est pas recréé.`)
      } else setErreur(frenchError(e, "Rien n'a été écrit."))
    }
    setOccupe(false)
  }

  return { incertain, relus, brouillon, lignes, pretes, bloquees, bilan, erreur, occupe, choisir, corriger, ecarter, ecrire }
}
