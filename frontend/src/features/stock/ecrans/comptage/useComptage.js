import { useCallback, useRef, useState } from 'react'
import { adresses, lectures } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import useLecture from '../../commun/useLecture'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { frenchError } from '../../../../lib/frenchError'

/* Une feuille de comptage et ses gestes. Chaque nombre part avec `compte_le_lu` (le compte lu à l'écran) : si un
   autre a compté entre-temps, le serveur répond 409 avec les deux nombres et l'écran demande lequel garder (`conflit`). */
export default function useComptage(id) {
  const lire = useCallback(() => lectures.comptage(id), [id])
  const { donnees, erreur, chargement, lueA, relire } = useLecture(id ? lire : null)
  const catalogue = useCallback(() => lectures.produits({ page_size: 500 }).then((d) => d.results ?? d), [])
  const { donnees: produits } = useLecture(id ? catalogue : null)
  const { envoyer } = useEnvois()
  const [refus, setRefus] = useState(null)
  const [conflit, setConflit] = useState(null)
  const [posees, setPosees] = useState({})
  const [pour, setPour] = useState(id)
  if (pour !== id) { setPour(id); setRefus(null); setConflit(null); setPosees({}) }

  /* La clé d'un geste, stable par case (le nombre d'une ligne, sa raison, l'application) : un second appui ou une
     reprise après panne garde la même ; neuve quand le contenu change, ou après une réussite. */
  const gestes = useRef(new Map())
  const unGeste = (place, args) => {
    // `compte_le_lu` hors de la marque : « Prendre N » est le même geste, donc la même clé.
    const marque = JSON.stringify({ ...args.corps, compte_le_lu: undefined })
    let geste = gestes.current.get(place)
    if (geste?.marque !== marque) {
      geste = { marque, cle: makeOpId(), enCours: null }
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
  const lignes = (session?.lignes ?? []).map((l) => ({ ...l, ...posees[l.id] }))
  const article = useCallback((l) => produits?.find((p) => p.id === l.produit) ?? null, [produits])

  /* 409 avec `quantite_en_base` : un autre a compté. La feuille relue dit qui et quand. */
  const montrerConflit = async (ligne, { quantite_en_base: enBase, quantite_saisie: tapee }) => {
    let frais = null
    try { frais = (await lectures.comptage(id)).lignes?.find((l) => l.id === ligne.id) } catch { /* les deux nombres suffisent */ }
    setConflit({ ligne: { ...ligne, compte_par: null, compte_le: null, ...frais, quantite_comptee: enBase }, valeur: tapee })
  }

  const ecrireLigne = async (ligne, corps) => {
    setRefus(null)
    try {
      const rendu = await unGeste(`${ligne.id}:${Object.keys(corps)[0]}`, { titre: `Comptage : ${ligne.designation}`, methode: 'patch', url: adresses.ligneComptage(ligne.id), corps })
      // Gardé sur le téléphone : ce compte-là n'a pas encore de date au serveur, on ne la compare plus.
      const pose = { ...corps, ...(rendu.donnees ?? {}), ...(rendu.etat === 'garde' ? { enAttente: true } : {}) }
      delete pose.compte_le_lu
      setPosees((p) => ({ ...p, [ligne.id]: { ...p[ligne.id], ...pose } }))
      relire()
      return { ...ligne, ...pose }
    } catch (e) {
      const data = e?.response?.data
      if (e?.response?.status === 409 && data?.quantite_en_base !== undefined) await montrerConflit(ligne, data)
      else setRefus(frenchError(e, "Le nombre n'a pas été enregistré."))
      return null
    }
  }

  /* Rend la ligne enregistrée, ou `null` (refus, ou un autre a compté). `forcer` : « Prendre N », comparé au compte
     qui vient d'être montré, pour qu'un troisième ne soit pas écrasé non plus. */
  const saisir = async (ligne, valeur, { forcer = false } = {}) => {
    const lu = forcer ? (conflit?.ligne.id === ligne.id ? conflit.ligne.compte_le ?? undefined : undefined)
      : ligne.enAttente ? undefined : ligne.compte_le ?? null
    setConflit(null)
    const corps = { quantite_comptee: valeur, compte: true, ...(lu === undefined ? {} : { compte_le_lu: lu }) }
    return ecrireLigne(ligne, corps)
  }

  const garderLAutre = () => { setConflit(null); setPosees({}); relire() }
  const choisirRaison = (ligne, raison) => ecrireLigne(ligne, { raison })

  const appliquer = async (ids) => {
    setRefus(null)
    try {
      await unGeste(`appliquer:${id}`, { titre: `Appliquer les écarts : ${session.reference}`, url: adresses.appliquer(id), corps: { lignes: ids } })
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
    refus, conflit, saisir, garderLAutre, choisirRaison, appliquer,
  }
}
