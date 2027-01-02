// L5F-160 — ce que la page lit en plus de la liste : responsables, délai de contact,
// modèles de message, doublons. Rien ne part avant la première page de leads (`pret`) ; le compte
// des doublons, long au serveur (L5F-168), attend en plus la fin de la lecture (`lue`).
import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import { useCanListAssignableUsers } from '../../../hooks/useHasPermission'

export default function useLecturesAnnexes(pret, lue = pret) {
  // Employés assignables (avatar + nom) pour les sélecteurs de responsable des
  // cartes kanban et de la liste. Ouvert à la Commerciale (endpoint dédié).
  const [users, setUsers] = useState([])
  const peutAssignables = useCanListAssignableUsers() // ADRG113 — sinon 403 (Viewer)
  useEffect(() => {
    if (pret && peutAssignables) crmApi.getAssignableUsers().then(r => setUsers(r.data)).catch(() => {})
  }, [pret, peutAssignables])

  // ACVI73 — le minuteur « À contacter » du kanban lit le réglage servi.
  const [slaBreach, setSlaBreach] = useState(null)
  // WIR229/FG33 — modèles CRM pour le panneau « WhatsApp en masse » (choix
  // du modèle avant `prepare_whatsapp`, jamais un envoi automatique). `null` : pas lus.
  const [messageTemplates, setMessageTemplates] = useState(null)
  // Nombre de groupes de doublons détectés (badge sur le bouton « Doublons »).
  const [doublonsCount, setDoublonsCount] = useState(0)
  const refreshDoublonsCount = () => {
    crmApi.getDoublons()
      .then(r => setDoublonsCount(Array.isArray(r.data) ? r.data.length : 0))
      .catch(() => setDoublonsCount(0))
  }
  useEffect(() => {
    if (!pret) return
    crmApi.getSlaBreach().then(r => setSlaBreach(r.data)).catch(() => {})
    fetchAllPages((page) => crmApi.getMessageTemplates({ page, page_size: 200 }).then((r) => r.data))
      .then((modeles) => setMessageTemplates(modeles ?? [])).catch(() => {})
  }, [pret])
  const [peutCompter, setPeutCompter] = useState(false)
  if (pret && lue && !peutCompter) setPeutCompter(true) // une fois : une relecture ne recompte pas
  useEffect(() => { if (peutCompter) refreshDoublonsCount() }, [peutCompter])

  return { users, slaBreach, messageTemplates, doublonsCount, refreshDoublonsCount }
}
