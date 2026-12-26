import { useEffect, useRef, useState } from 'react'
import stockApi from '../../../../api/stockApi'
import { lectures } from '../../commun/api'
import { quantite } from '../../commun/mots'
import { depuisBrouillon, lignesDuBrouillon, nombre, nomCourt } from './modele'
import { aNous } from './serveur'
import { lireLocal, oublierLocal, ecrireLocal } from './local'

const liste = (d) => d?.results ?? d ?? []
/* Ce que cet appareil avait envoyé sans réponse, quand la réception part dans la file : pour reconnaître son brouillon. */
const memoire = (nom) => nom.replace(':brouillon:', ':envois:')
export const retenirEnvois = (nom, envois) => { if (envois?.length) ecrireLocal(memoire(nom), { envois }) }
const fiche = (r) => stockApi.getReceptionFournisseur(r.id).then(({ data }) => ({ ...r, ...data }))

/* Le corps refusé, remis dans la forme d'un brouillon : la saisie tapée se relit comme lui. */
const saisieDuCorps = (lignes, corps) => depuisBrouillon(lignes, {
  numero_bon: corps.numero_bon,
  lignes: corps.receptions.map((r) => ({ id: r.ligne, ligne_commande: r.ligne, quantite: r.quantite, numeros_serie: r.numeros_serie })),
  abimes: corps.receptions.filter((r) => r.abimes).map((r) => ({ ...r.abimes, ligne_reception: r.ligne })),
})

/* « Votre brouillon a été enregistré à 71 » : seuls les nombres qui diffèrent de la saisie tapée. */
const autrement = (brouillon, corps, lignes) => {
  const autres = lignesDuBrouillon(brouillon)
    .filter((x) => nombre(x.quantite) !== nombre(corps.receptions.find((r) => r.ligne === x.ligne_commande)?.quantite))
  if (!autres.length) return ''
  const nomDe = (x) => nomCourt(lignes.find((l) => l.id === x.ligne_commande) ?? {})
  return ` à ${autres.map((x) => (autres.length > 1 ? `${quantite(nombre(x.quantite))} ${nomDe(x)}` : quantite(nombre(x.quantite)))).join(', ')}`
}

/* Stock L5 — ce qui suit la file d'envoi : un refus abandonné (la commande se relit, la saisie tapée reste) et une
   réception partie alors que notre brouillon est resté ouvert (on propose de l'annuler). */
export default function useApresFile({ nom, commande, moi, donnees, relire, refus, attente, etat, setEtat, setSaisie, setBl, setEnPlus, setEssai }) {
  const refusee = useRef(null)
  const reprise = useRef(null)
  const [orphelin, setOrphelin] = useState(null)

  useEffect(() => {
    if (refus) { refusee.current = refus; return }
    const r = refusee.current
    refusee.current = null
    // Plus de refus et rien qui attende : abandonné. « Réessayer » le remet, lui, dans la file.
    if (!r?.corps?.receptions || attente || etat.fait) return
    Promise.all((r.corps.autres ?? []).map(async (a) => ({
      produit: a.produit, quantite: nombre(a.quantite), series: (a.numeros_serie ?? []).join(', '),
      article: await lectures.produit(a.produit).catch(() => null),
    }))).then((enPlus) => { reprise.current = { ...r, enPlus }; relire() })
  }, [refus, attente, etat.fait, relire])

  useEffect(() => {
    const r = reprise.current
    if (!r || !donnees?.lignes) return
    reprise.current = null
    const { corps } = r
    const { brouillon } = donnees
    // Le brouillon repris n'est plus là (validé, annulé) : la saisie tapée compterait deux fois, on garde la relecture.
    if (corps.brouillon && brouillon?.id !== corps.brouillon) { setEtat((e) => ({ ...e, erreur: r.raison })); return }
    const change = Boolean(brouillon) && brouillon.modifiee_le !== corps.modifiee_le_lu
    const envois = lireLocal(memoire(nom))?.envois
    const nous = change && Boolean(envois) && aNous(brouillon, { envois }, moi)
    const tape = saisieDuCorps(donnees.lignes, corps)
    setSaisie(tape.saisie)
    setBl(tape.bl)
    setEnPlus(r.enPlus)
    setEssai((n) => n + 1)
    oublierLocal(memoire(nom))
    if (nous) setEtat((e) => ({ ...e, avis: `Votre brouillon a été enregistré${autrement(brouillon, corps, donnees.lignes)} entre-temps.` }))
    // Modifié par quelqu'un d'autre : sa raison, et « Relire » avant toute écriture.
    else if (change) setEtat((e) => ({ ...e, erreur: r.raison, conflit: true }))
  }, [donnees, nom, moi, setEtat, setSaisie, setBl, setEnPlus, setEssai])

  const partie = Boolean(etat.partie)
  useEffect(() => {
    const envois = partie ? lireLocal(memoire(nom))?.envois : null
    if (!envois) return
    const chercher = async () => {
      const { data } = await stockApi.getReceptionsFournisseur({ bon_commande: commande })
      for (const r of liste(data).filter((x) => x.statut === 'brouillon')) {
        const f = await fiche(r)
        if (aNous(f, { envois }, moi)) { setOrphelin(f); break }
      }
      oublierLocal(memoire(nom))
    }
    chercher().catch(() => {}) // introuvable : il reste dans la liste des brouillons de l'écran
  }, [partie, nom, commande, moi])

  return partie ? orphelin : null
}
