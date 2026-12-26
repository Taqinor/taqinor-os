import { useCallback, useRef, useState } from 'react'
import { adresses, lectures } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import useLecture from '../../commun/useLecture'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { frenchError } from '../../../../lib/frenchError'

/* Une feuille de comptage et ses gestes. Avant d'écrire un nombre, la feuille est relue : le nombre posé entre
   temps par un autre n'est jamais remplacé sans qu'on le demande (`conflit`). */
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
    const marque = JSON.stringify(args.corps)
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

  const ecrireLigne = async (ligne, corps) => {
    setRefus(null)
    try {
      const rendu = await unGeste(`${ligne.id}:${Object.keys(corps)[0]}`, { titre: `Comptage : ${ligne.designation}`, methode: 'patch', url: adresses.ligneComptage(ligne.id), corps })
      setPosees((p) => ({ ...p, [ligne.id]: { ...p[ligne.id], ...corps, ...(rendu.donnees ?? {}) } }))
      relire()
      return { ...ligne, ...corps, ...(rendu.donnees ?? {}) }
    } catch (e) {
      setRefus(frenchError(e, "Le nombre n'a pas été enregistré."))
      return null
    }
  }

  /* Rend la ligne enregistrée, ou `null` (refus, ou un autre a compté : l'écran demande lequel garder). */
  const saisir = async (ligne, valeur, { forcer = false } = {}) => {
    setConflit(null)
    if (!forcer) {
      try {
        const frais = (await lectures.comptage(id)).lignes?.find((l) => l.id === ligne.id)
        if (frais?.compte && frais.compte_le !== ligne.compte_le && frais.quantite_comptee !== valeur) {
          setConflit({ ligne: frais, valeur })
          return null
        }
      } catch { /* la relecture a échoué : l'écriture dira elle-même ce qui ne va pas */ }
    }
    const corps = { quantite_comptee: valeur, compte: true }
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
