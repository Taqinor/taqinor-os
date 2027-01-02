import { useState } from 'react'
import ventesApi from '../../../api/ventesApi'
import { toast } from '../../../ui'
import { errorMessageFrom } from '../../../lib/toast'
import { buildRelanceWaUrl } from '../../../pages/ventes/devisList/devisListHelpers'

/* Ventes L5 (V-F-02) — relancer en deux clics, avec une trace honnête :
   1. « Relancer » ouvre WhatsApp avec le message prêt et note « préparée » ;
   2. « Oui, envoyé » note la relance envoyée, parce que la personne le dit.
   Mêmes gestes serveur que les listes ; WhatsApp n'envoie jamais rien tout seul. */

/** La page dit elle-même l'erreur : sans cela, `api/axios.js` l'affiche une deuxième fois. */
export const ERREUR_DITE_ICI = { suppressErrorToast: true }

/** `etat` : « préparée » (WhatsApp ouvert) ou « envoyée » (la personne l'a dit). */
export const noterRelanceDevis = (d, etat, config) =>
  // parametres-requete: (aucun — `config` est la config axios : toast coupé, jamais un paramètre de requête)
  ventesApi.noterDevis(d.id, `Relance du devis ${d.reference} ${etat} par WhatsApp.`, ...(config ? [config] : []))

const GESTES = {
  facture: {
    lien: async (f) => (await ventesApi.whatsappFacture(f.id, { modele: 'relance' }, ERREUR_DITE_ICI)).data?.wa_url,
    tracer: null, // `factures/<id>/whatsapp/` pose lui-même la note du rappel préparé
    confirmer: (f) => ventesApi.relancerFacture(f.id, {}, ERREUR_DITE_ICI),
  },
  devis: {
    lien: async (d) => buildRelanceWaUrl((await ventesApi.whatsappPreviewDevis(d.id)).data),
    tracer: (d) => noterRelanceDevis(d, 'préparée', ERREUR_DITE_ICI),
    confirmer: (d) => noterRelanceDevis(d, 'envoyée', ERREUR_DITE_ICI),
  },
}

export default function useRelances(recharger) {
  const [occupe, setOccupe] = useState(null)

  const faire = async (cle, geste, repli) => {
    setOccupe(cle)
    try {
      await geste()
      await recharger()
    } catch (err) {
      toast.error(errorMessageFrom(err, repli))
    } finally {
      setOccupe(null)
    }
  }

  const relancer = (genre, ligne) => {
    // L'onglet s'ouvre dans le clic même : ouvert après l'attente, Safari le bloque.
    const onglet = window.open('', '_blank')
    if (onglet) onglet.opener = null
    return faire(`${genre}-${ligne.id}`, async () => {
      try {
        const url = await GESTES[genre].lien(ligne)
        if (!url) throw new Error("Le message n'a pas pu être préparé.")
        await GESTES[genre].tracer?.(ligne)
        if (onglet) onglet.location.href = url
        else window.open(url, '_blank', 'noopener')
      } catch (err) {
        onglet?.close()
        throw err
      }
    }, "WhatsApp n'a pas pu s'ouvrir. Réessayez.")
  }

  const confirmer = (genre, ligne) => faire(`${genre}-${ligne.id}`, async () => {
    await GESTES[genre].confirmer(ligne)
    toast.success('Relance notée.')
  }, "La relance n'a pas été notée. Réessayez.")

  return { occupe, relancer, confirmer }
}
