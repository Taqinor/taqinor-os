// Lot 93 (G1) — LES FICHES LEAD ET CLIENT DU GÉNÉRATEUR, lues à la demande.
//
// L'ouverture lisait tous les leads et tous les clients de la société (45 pages, 32 à 50 s) et une seule page
// abandonnée effaçait la liste entière. Rien n'est plus lu d'avance : le serveur cherche à la frappe (20 résultats),
// et une fiche déjà choisie (adresse, brouillon, lead du devis, client lié, organisme financeur) est lue par son id.
// Les fiches connues s'accumulent ; une lecture en échec n'en retire aucune et se relance.
import { useCallback, useEffect, useRef, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { unwrapList } from '../../../../api/resource'

const TAILLE_RECHERCHE = 20

export const optionLead = (l) => ({
  value: String(l.id),
  label: `${l.nom}${l.prenom ? ` ${l.prenom}` : ''}${l.societe ? ` (${l.societe})` : ''}${
    l.facture_hiver ? ` — ${Math.round(parseFloat(l.facture_hiver))} MAD/mois` : ''}`,
})
export const optionClient = (c) => ({
  value: String(c.id),
  label: `${c.nom}${c.prenom ? ` ${c.prenom}` : ''}`,
})

/** Les fiches déjà connues, plus les nouvelles : une fiche connue n'est jamais remplacée ni perdue. */
export const avecFiches = (connues, lues) => {
  const ids = new Set(connues.map((f) => String(f.id)))
  const neuves = lues.filter((f) => f?.id != null && !ids.has(String(f.id)))
  return neuves.length ? [...connues, ...neuves] : connues
}

const criteres = (texte) => {
  const search = (texte || '').trim()
  return search ? { search, page_size: TAILLE_RECHERCHE } : { page_size: TAILLE_RECHERCHE }
}

export function useFichesLeadClient() {
  const [leads, setLeads] = useState([])
  const [clients, setClients] = useState([])
  const [echecs, setEchecs] = useState([]) // { cle, libelle, relancer }

  // Une lecture nommée. `puis` reçoit la fiche, ou `null` quand le serveur dit qu'elle n'existe pas ; une panne ne
  // l'appelle pas : elle est dite, avec de quoi la relancer.
  const lire = useCallback((cle, libelle, lecture, puis) => {
    const lancer = () => {
      setEchecs((es) => (es.some((e) => e.cle === cle) ? es.filter((e) => e.cle !== cle) : es))
      return Promise.resolve().then(lecture)
        .then((rep) => rep?.data ?? null, (err) => {
          if (err?.response?.status === 404) return null
          setEchecs((es) => [...es.filter((e) => e.cle !== cle), { cle, libelle, relancer: lancer }])
          return undefined
        })
        .then((lu) => { if (lu !== undefined) puis(lu) })
    }
    return lancer()
  }, [])

  const lireLead = useCallback((id, puis) => lire(`lead:${id}`, 'le lead', () => crmApi.getLead(id), (lu) => {
    const fiche = lu && String(lu.id) === String(id) ? lu : null
    if (fiche) setLeads((ls) => avecFiches(ls, [fiche]))
    puis?.(fiche)
  }), [lire])

  const lireClient = useCallback((id) => lire(`client:${id}`, 'le client', () => crmApi.getClient(id),
    (lu) => { if (lu) setClients((cs) => avecFiches(cs, [lu])) }), [lire])

  const lireClientsParEmail = useCallback((email) => lire(`email:${email}`, 'le client de même e-mail',
    () => crmApi.getClients(criteres(email)),
    (lu) => setClients((cs) => avecFiches(cs, unwrapList({ data: lu })))), [lire])

  // Références STABLES : le Combobox relance sa recherche quand `onSearch` change, donc une fonction recréée à
  // chaque rendu le laissait sur « Chargement… ».
  const chercher = useCallback(async (appel, poser, enOption, texte) => {
    let fiches
    try {
      fiches = unwrapList(await appel(criteres(texte)))
    } catch (err) {
      throw new Error(err?.response?.status === 403
        ? 'Votre rôle ne permet pas cette recherche.' : 'La recherche n’a pas abouti.', { cause: err })
    }
    poser((connues) => avecFiches(connues, fiches))
    return fiches.map(enOption)
  }, [])
  const onSearchLead = useCallback((q) => chercher(crmApi.getLeads, setLeads, optionLead, q), [chercher])
  const onSearchClient = useCallback((q) => chercher(crmApi.getClients, setClients, optionClient, q), [chercher])

  const relireFiches = () => echecs.forEach((e) => e.relancer())
  return {
    leads, setLeads, clients, setClients, onSearchLead, onSearchClient, lireLead, lireClient, lireClientsParEmail,
    echecsFiches: echecs.map((e) => e.libelle), relireFiches,
  }
}

/** Lit par son id, une fois, chaque fiche CHOISIE que l'écran ne connaît pas encore. */
export function useFichesChoisies({
  editId, leadId, selectedLead, clients, clientId, tiersPayeur, lireLead, lireClient, lireClientsParEmail,
}) {
  const demandes = useRef(new Set())
  const clientLie = selectedLead?.client_id ?? null
  // Le lead sans client lié peut avoir un client de même e-mail : le serveur le reprendra, le bandeau le dit.
  const email = selectedLead && !clientLie && !selectedLead.client_nom ? (selectedLead.email || '').trim() : ''
  useEffect(() => {
    const uneFois = (cle, lancer) => {
      if (demandes.current.has(cle)) return
      demandes.current.add(cle)
      lancer()
    }
    // En édition, le chargeur du devis relit déjà son lead.
    if (leadId && !selectedLead && !editId) uneFois(`lead:${leadId}`, () => lireLead(leadId))
    for (const id of [clientId, clientLie, tiersPayeur]) {
      if (id && !clients.some((c) => String(c.id) === String(id))) uneFois(`client:${id}`, () => lireClient(id))
    }
    if (email) uneFois(`email:${email}`, () => lireClientsParEmail(email))
  }, [editId, leadId, selectedLead, clients, clientId, clientLie, tiersPayeur, email, lireLead, lireClient, lireClientsParEmail])
}
