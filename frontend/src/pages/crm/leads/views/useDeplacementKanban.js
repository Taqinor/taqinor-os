// Le déplacement du kanban : glisser-déposer ET « Déplacer vers… » passent par
// un seul chemin, avec ses confirmations (recul, sortie de Signé, raison de
// Froid). Rend les trois rappels du DndContext, l'entrée du menu et la carte
// en cours de glisser.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  COLD_STAGE, isSortieSigne, isStageMoveAllowed, isStageMoveBackward,
} from '../../../../features/crm/stages'
// ORDRE FONDATEUR 2026-08-01 — un recul d'étape se DEMANDE. La formulation
// (elle nomme le lead et les deux étapes) est mutualisée avec la fenêtre lead :
// une seule phrase pour tous les gestes qui font reculer un lead.
import { useConfirmerRecul } from '../../../../features/crm/confirmRecul'
import { useRaisonFroid } from '../../../../features/crm/useRaisonFroid'

export function useDeplacementKanban(onChangeStage) {
  // ORDRE FONDATEUR 2026-08-01 — le bandeau éphémère « On ne recule pas une
  // étape » DISPARAÎT : il annonçait un refus qui n'existe plus. Un recul se
  // demande maintenant (useConfirmerRecul), il ne se signale plus après coup.
  const confirmerRecul = useConfirmerRecul()
  const { demanderRaisonFroid, dialogueRaisonFroid } = useRaisonFroid()
  const [activeLead, setActiveLead] = useState(null)

  const handleDragStart = ({ active }) => {
    setActiveLead(active.data.current?.lead ?? null)
  }

  // UN SEUL chemin de changement d'étape : le glisser ET « Déplacer vers… » du
  // menu de la carte. « Annuler » vient du parent (`onChangeStage`).
  const deplacer = async (lead, cible) => {
    if (!lead || cible === lead.stage || !onChangeStage) return
    // LB4 — garde-fou UI : MÊME règle que le serveur (isStageMoveAllowed,
    // miroir _bulk_stage_allowed, stages.js). Bug #7 (recon2-03) : l'ancien
    // `stageRank` local classait COLD au rang le plus HAUT → tout drag
    // COLD→actif était refusé comme un recul, alors que le serveur autorise
    // DÉJÀ cette réactivation (COLD est un parking, pas un rang avancé).
    // ORDRE FONDATEUR 2026-08-01 — un drop EN ARRIÈRE n'est plus refusé : il
    // pose une question. Confirmée, elle emprunte le MÊME chemin
    // d'enregistrement avec le marqueur `confirmeRecul` (que LeadsPage traduit
    // en `confirme_recul` dans le PATCH) ; annulée, on ne touche à rien — la
    // carte n'a jamais quitté sa colonne (aucun optimiste n'a été dispatché).
    // Les deux prédicats sont exclusifs et couvrent tout couple distinct : ce
    // `return` défensif ne se déclenche donc jamais en pratique.
    const enAvant = isStageMoveAllowed(lead.stage, cible)
    const enArriere = isStageMoveBackward(lead.stage, cible)
    if (!enAvant && !enArriere) return
    if (enArriere && !(await confirmerRecul(lead, cible))) return
    // Décision fondateur 08/10/2026 — quitter « Signé » vers Froid (pas un
    // recul) dés-accepte AUSSI le devis côté serveur : même question.
    if (!enArriere && isSortieSigne(lead.stage, cible)
        && !(await confirmerRecul(lead, cible))) return
    // ACVI9 — le Froid exige une raison côté serveur : on la demande avant le PATCH.
    // L5F-308 — l'écriture part du dialogue, qui garde le refus sous la raison.
    if (cible === COLD_STAGE) {
      const choisie = await demanderRaisonFroid(lead, (parcRaison) => onChangeStage(
        lead, cible, { confirmeRecul: enArriere, parcRaison, refusSousChamp: true }))
      if (!choisie) return
    } else {
      onChangeStage(lead, cible, { confirmeRecul: enArriere })
    }
    // LB12 — la carte déposée se RE-PARENTE dans sa nouvelle colonne (React
    // démonte/remonte l'instance — un `key={lead.id}` qui change de tableau
    // parent n'est jamais un simple déplacement DOM) : sans ça, le focus
    // retombe sur `<body>` (recon-05 a11y #4). `requestAnimationFrame`
    // laisse le re-rendu déclenché par `onChangeStage` (dispatch Redux
    // optimiste) se poser avant de chercher le nœud dans sa NOUVELLE colonne
    // — même chemin, souris OU clavier (KeyboardSensor passe par ce même
    // `handleDragEnd`). Un drop refusé/annulé/sur-place ne re-parente rien :
    // le focus reste naturellement sur la carte d'origine, aucun code requis.
    requestAnimationFrame(() => {
      document.querySelector(`[data-lead-id="${lead.id}"]`)?.focus()
    })
  }
  // Identité FIXE pour les cartes mémoïsées (LB6) : elle relit le dernier `deplacer`.
  const deplacerRef = useRef(deplacer)
  useEffect(() => { deplacerRef.current = deplacer })
  const deplacerDepuisMenu = useCallback((lead, cible) => deplacerRef.current(lead, cible), [])

  const handleDragEnd = async ({ active, over }) => {
    setActiveLead(null)
    if (over) await deplacer(active.data.current?.lead, over.id)
  }

  const handleDragCancel = () => setActiveLead(null)

  return {
    activeLead, handleDragStart, handleDragEnd, handleDragCancel,
    deplacerDepuisMenu, dialogueRaisonFroid,
  }
}
