import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import importApi from '../../../../api/importApi'
import { frenchError } from '../../../../lib/frenchError'
import { useVoitPrixAchat } from '../../useVoitPrixAchat'
import { analyser, colonnesDe, fichierCorrige, lireTableur } from './fichier'

/* Démarrage guidé, étape 1 : le fichier choisi, ses corrections, puis l'écriture par l'import existant.
   Le brouillon est gardé sur cet appareil, par compte, pour reprendre où l'on s'est arrêté. */
const relu = (cle) => { try { return JSON.parse(localStorage.getItem(cle)) } catch { return null } }

export default function useImport() {
  const compte = useSelector((s) => s.auth?.user?.id ?? s.auth?.user?.username ?? s.auth?.username ?? 'moi')
  const voitPrix = useVoitPrixAchat()
  const cle = `stock.demarrage.${compte}`
  const [brouillon, setBrouillon] = useState(() => relu(cle))
  const [bilan, setBilan] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [occupe, setOccupe] = useState(false)

  const garder = (b) => {
    setBrouillon(b)
    try {
      if (!b) return localStorage.removeItem(cle)
      const prix = voitPrix ? undefined : b.colonnes.prix_achat
      const lignes = prix === undefined ? b.lignes : b.lignes.map((l) => l.map((c, i) => (i === prix ? '' : c)))
      localStorage.setItem(cle, JSON.stringify({ ...b, lignes }))
    } catch { /* appareil sans place : le brouillon reste à l'écran */ }
    return undefined
  }

  const choisir = async (fichier) => {
    if (!fichier) return
    setOccupe(true); setErreur(null); setBilan(null)
    try {
      const { data } = await importApi.dryRun(fichier, 'products', { mode: 'creer' })
      const { entetes, lignes } = await lireTableur(fichier)
      const colonnes = colonnesDe(entetes, data.mapping)
      if (colonnes.nom === undefined) setErreur("La colonne du nom n'a pas été reconnue. Nommez-la « nom » dans votre fichier.")
      else {
        garder({
          nom: fichier.name.replace(/\.(csv|xlsx)$/i, ''), lu: new Date().toISOString(), entetes, lignes, colonnes,
          laissees: data.non_mappees || [], conflits: data.conflits || [], corrections: {}, ecartees: [],
        })
      }
    } catch (e) {
      setErreur(frenchError(e, "Le fichier n'a pas pu être lu."))
    }
    setOccupe(false)
  }

  const lignes = useMemo(() => (brouillon ? analyser(brouillon) : []), [brouillon])
  const pretes = lignes.filter((l) => !l.blocage && !l.ecartee)
  const bloquees = lignes.filter((l) => l.blocage)

  const corriger = (n, champ, valeur) => garder({
    ...brouillon, corrections: { ...brouillon.corrections, [n]: { ...brouillon.corrections[n], [champ]: valeur } },
  })
  const ecarter = (n) => garder({ ...brouillon, ecartees: [...brouillon.ecartees, n] })

  const ecrire = async () => {
    setOccupe(true); setErreur(null)
    try {
      const { data } = await importApi.commit(fichierCorrige(brouillon, pretes, brouillon.nom), 'products', { mode: 'creer' })
      // Les numéros rendus par le serveur sont ceux du fichier envoyé : on revient à ceux du tableur d'origine.
      setBilan({
        ecrits: data.created, lus: lignes.length, restees: bloquees.length,
        refusees: (data.skipped || []).map((s) => ({ ...s, ligne: pretes[s.ligne - 1]?.n ?? s.ligne })),
      })
      garder(null)
    } catch (e) {
      setErreur(frenchError(e, "Rien n'a été écrit : le serveur n'a pas répondu."))
    }
    setOccupe(false)
  }

  return { brouillon, lignes, pretes, bloquees, bilan, erreur, occupe, choisir, corriger, ecarter, ecrire }
}
