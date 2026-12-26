import { useCallback, useEffect, useRef, useState } from 'react'
import { adresses, lectures } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import useLecture from '../../commun/useLecture'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { frenchError } from '../../../../lib/frenchError'
import { compteEnFile, conflitTardif, lignesVues, poser, suiviDe } from './file'

/* Le serveur pagine (200 au plus) : le catalogue se lit page après page, jusqu'au bout. */
async function toutLeCatalogue() {
  const tous = []
  for (let page = 1; ; page += 1) {
    const d = await lectures.produits({ page, page_size: 200 })
    if (!d.results) return d
    tous.push(...d.results)
    if (!d.next) return tous
  }
}

/* Une feuille de comptage et ses gestes. Chaque nombre part avec `compte_le_lu` (le compte lu à l'écran) : si un
   autre a compté entre-temps, le serveur répond 409 avec les deux nombres et l'écran demande lequel garder (`conflit`). */
export default function useComptage(id) {
  const lire = useCallback(() => lectures.comptage(id), [id])
  const { donnees, erreur, chargement, lueA, relire } = useLecture(id ? lire : null)
  const { donnees: produits } = useLecture(id ? toutLeCatalogue : null)
  const { envoyer, abandonner, gardes = [], refuses = [] } = useEnvois()
  // Le droit d'appliquer est servi (`aujourdhui/.droits`) ; tant qu'il ne l'est pas, `undefined`.
  const droitDAppliquer = useLecture(id ? lectures.aujourdhui : null).donnees?.droits?.appliquer_un_ecart
  const [refus, setRefus] = useState(null)
  const [conflit, setConflit] = useState(null)
  const [posees, setPosees] = useState({})
  // Une feuille relue fait foi : ce qui était posé par-dessus l'ancienne s'efface.
  const [lue, setLue] = useState(donnees)
  if (lue !== donnees) { setLue(donnees); setPosees({}) }
  const [pour, setPour] = useState(id)
  if (pour !== id) { setPour(id); setRefus(null); setConflit(null); setPosees({}) }

  /* La clé d'un geste, stable par case (le nombre d'une ligne, sa raison, l'application) : un second appui ou une
     reprise après panne garde la même ; neuve quand le contenu change, ou après une réussite. */
  const gestes = useRef(new Map())
  const unGeste = (place, args, reprise) => {
    // `compte_le_lu` hors de la marque : « Prendre N » est le même geste, donc la même clé.
    const marque = JSON.stringify({ ...args.corps, compte_le_lu: undefined })
    let geste = gestes.current.get(place)
    const cle = reprise ?? (geste?.marque === marque ? geste.cle : makeOpId())
    if (geste?.marque !== marque || geste.cle !== cle) {
      geste = { marque, cle, enCours: null }
      gestes.current.set(place, geste)
    }
    geste.enCours ??= envoyer({ ...args, cle: geste.cle })
      .then((rendu) => {
        if (rendu.etat === 'envoye') gestes.current.delete(place)
        return rendu
      })
      .finally(() => { geste.enCours = null })
    return geste.enCours
  }

  const session = donnees && String(donnees.id) === String(id) ? donnees : null
  const servies = session?.lignes ?? []
  const lignes = lignesVues(servies, posees, gardes, refuses)
  /* L'article d'une ligne : la fiche du catalogue, et ce que la ligne sert elle-même (nom court, case, unité). */
  const article = useCallback((l) => {
    const p = produits?.find((x) => x.id === l.produit)
    const servi = Object.fromEntries(Object.entries({ nom_court: l.nom_court, rangement: l.rangement, unite_stock: l.unite, sku: l.sku })
      .filter(([, v]) => v))
    if (!p && !Object.keys(servi).length) return null
    return { nom: l.designation, ...p, ...servi }
  }, [produits])

  // Un envoi part ou est refusé après coup : la feuille se relit.
  const suivi = suiviDe(servies, gardes, refuses)
  const suivis = useRef('')
  useEffect(() => {
    if (suivis.current !== suivi) { suivis.current = suivi; relire() }
  }, [suivi, relire])
  const aTrancher = conflit ?? conflitTardif(servies, refuses)

  /* 409 avec `quantite_en_base` : un autre a compté. La feuille relue dit qui et quand. */
  const montrerConflit = async (ligne, { quantite_en_base: enBase, quantite_saisie: tapee }) => {
    // Relecture en échec : les deux nombres du refus suffisent à poser la question.
    const frais = await lectures.comptage(id).then((d) => d.lignes?.find((l) => l.id === ligne.id), () => null)
    setConflit({ ligne: { ...ligne, compte_par: null, compte_le: null, ...frais, quantite_comptee: enBase }, valeur: tapee })
  }

  const ecrireLigne = async (ligne, corps, reprise) => {
    setRefus(null)
    try {
      const rendu = await unGeste(`${ligne.id}:${Object.keys(corps)[0]}`, { titre: `Comptage : ${ligne.designation}`, methode: 'patch', url: adresses.ligneComptage(ligne.id), corps }, reprise)
      // Gardé sur le téléphone : ce compte-là n'a pas encore de date au serveur, on ne la compare plus.
      const pose = { ...corps, ...(rendu.donnees ?? {}), ...(rendu.etat === 'garde' ? { enAttente: true } : {}) }
      delete pose.compte_le_lu
      setPosees((p) => ({ ...p, [ligne.id]: { ...p[ligne.id], ...pose } }))
      relire()
      return poser(ligne, pose)
    } catch (e) {
      const data = e?.response?.data
      if (e?.response?.status === 409 && data?.quantite_en_base !== undefined) await montrerConflit(ligne, data)
      else setRefus(frenchError(e, "Le nombre n'a pas été enregistré."))
      return null
    }
  }

  /* Rend la ligne enregistrée, ou `null` (refus, ou un autre a compté). Un nombre qui attend encore est REMPLACÉ
     (même clé) et garde le `compte_le_lu` de la première saisie : le serveur pose la question s'il le faut. */
  const saisir = async (ligne, valeur, { lu } = {}) => {
    const enFile = compteEnFile(gardes, ligne)
    const depuis = lu !== undefined ? lu : enFile ? enFile.corps.compte_le_lu : ligne.compte_le ?? null
    setConflit(null)
    const corps = { quantite_comptee: valeur, compte: true, ...(depuis === undefined ? {} : { compte_le_lu: depuis }) }
    return ecrireLigne(ligne, corps, enFile?.cle)
  }

  /* « Prendre N » : comparé au compte qui vient d'être montré, pour qu'un troisième ne soit pas écrasé non plus. */
  const prendre = async () => {
    const c = aTrancher
    if (c.cle) await abandonner(c.cle)
    return saisir(c.ligne, c.valeur, { lu: c.ligne.compte_le ?? undefined })
  }
  /* « Garder N » : le nombre de l'autre reste ; il est posé tout de suite, avant même la relecture. */
  const garderLAutre = () => {
    const { ligne, cle } = aTrancher
    setConflit(null)
    if (cle) abandonner(cle)
    const { quantite_comptee, quantite_theorique, compte_par, compte_le } = ligne
    setPosees((p) => ({ ...p, [ligne.id]: { quantite_comptee, compte: true, compte_par, compte_le, ...(quantite_theorique == null ? {} : { quantite_theorique }) } }))
    relire()
  }
  const choisirRaison = (ligne, raison) => ecrireLigne(ligne, { raison })

  /* Jamais gardé : appliquer change le stock, sans réponse rien n'est fait et les raisons restent à l'écran. */
  const appliquer = async (ids) => {
    setRefus(null)
    try {
      await unGeste(`appliquer:${id}`, { titre: `Appliquer les écarts : ${session.reference}`, url: adresses.appliquer(id), corps: { lignes: ids }, gardable: false })
      setPosees({})
      relire()
      return true
    } catch (e) {
      setRefus(frenchError(e, "Rien n'a changé dans le stock."))
      return false
    }
  }

  return {
    session, lignes, article, erreur, chargement: chargement && !session, lueA, relire,
    refus, conflit: aTrancher, saisir, prendre, garderLAutre, choisirRaison, appliquer, droitDAppliquer,
  }
}
