import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { useActiveDescendant } from '../../../hooks/useActiveDescendant'

// NT-03 — « @ » dans une note de lead propose les collègues qui peuvent ouvrir CE lead ; le serveur prévient
// la personne choisie. Le texte enregistré porte l'identifiant (`@sara`), c'est lui que le serveur relit.

const PROPOSITIONS_MAX = 6
// Un « @ » en début de mot, jusqu'au curseur : une adresse de courriel n'ouvre pas la liste.
const EN_COURS = /(?:^|[^\w.+@-])@([\w.+-]*)$/

const nu = (texte) => (texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Les collègues dont le nom ou l'identifiant contient `saisie` (sans accent ni casse). */
export function collegues(liste, saisie) {
  const cherche = nu(saisie)
  return (liste ?? [])
    .filter((u) => nu(`${u.nom} ${u.username}`).includes(cherche))
    .slice(0, PROPOSITIONS_MAX)
}

export function useCitations({ leadId, champRef, texte, onTexte }) {
  const [liste, setListe] = useState(null)
  const [echec, setEchec] = useState(false)
  // `{ debut, saisie }` : où commence le « @ » et ce qui est tapé derrière ; null = liste fermée.
  const [citation, setCitation] = useState(null)
  const [curseur, setCurseur] = useState(0)
  const caretRef = useRef(null)
  const ouverte = citation !== null

  // Une seule lecture par fiche, à la première citation ; un échec se relit à la suivante.
  useEffect(() => {
    if (!ouverte || liste || !leadId) return undefined
    let annule = false
    crmApi.getAssignableUsers({ permission: 'crm_voir', lead: leadId })
      .then((res) => { if (!annule) { setEchec(false); setListe(res?.data ?? []) } })
      .catch(() => { if (!annule) setEchec(true) })
    return () => { annule = true }
  }, [ouverte, liste, leadId])

  // Le champ est contrôlé : le curseur se repose après le rendu du texte complété.
  useLayoutEffect(() => {
    if (caretRef.current === null || !champRef.current) return
    champRef.current.setSelectionRange(caretRef.current, caretRef.current)
    caretRef.current = null
  }, [texte, champRef])

  const suivre = useCallback((champ) => {
    const avant = champ.value.slice(0, champ.selectionStart ?? champ.value.length)
    const trouve = EN_COURS.exec(avant)
    setCurseur(0)
    setCitation(trouve ? { debut: avant.length - trouve[1].length - 1, saisie: trouve[1] } : null)
  }, [])

  const propositions = ouverte ? collegues(liste, citation.saisie) : []
  const { listId, getOptionId, activeId } = useActiveDescendant(propositions.length ? curseur : -1)

  const choisir = (collegue) => {
    const fin = citation.debut + 1 + citation.saisie.length
    const insere = `@${collegue.username} `
    caretRef.current = citation.debut + insere.length
    setCitation(null)
    onTexte(texte.slice(0, citation.debut) + insere + texte.slice(fin).replace(/^ /, ''))
    champRef.current?.focus()
  }

  /** Vrai si la touche a servi à la liste (l'appelant ne la traite pas). */
  const toucheListe = (e) => {
    if (!ouverte || e.ctrlKey || e.metaKey) return false
    if (e.key === 'Escape') {
      // La fiche, elle aussi, écoute Échap : il ne ferme ici que la liste.
      e.stopPropagation()
      setCitation(null)
    } else if (!propositions.length) return false
    else if (e.key === 'ArrowDown') setCurseur((i) => (i + 1) % propositions.length)
    else if (e.key === 'ArrowUp') setCurseur((i) => (i - 1 + propositions.length) % propositions.length)
    else if (e.key === 'Enter' || e.key === 'Tab') choisir(propositions[curseur])
    else return false
    e.preventDefault()
    return true
  }

  return {
    ouverte, echec, charge: liste !== null, propositions, curseur, choisir, suivre, toucheListe,
    fermer: () => setCitation(null), listId, getOptionId, activeId,
  }
}
