// Lectures partagées de la fiche : à l'ouverture, la frise, le champ « Relance
// le », la ligne d'action et la section Visite demandaient chacun la même liste.
// Les lecteurs d'un même rendu partagent UNE requête. Rien n'est mis en cache :
// le partage s'arrête à la microtâche suivante, donc une relecture après une
// écriture repart toujours du serveur.
import crmApi from '../../../api/crmApi'
import { prendreEtapesAmorcees } from '../lectureAmorcee'

const enCours = new Map()

function partager(cle, appel) {
  if (!enCours.has(cle)) {
    // La promesse rejette (au lieu de lever) si la méthode manque au client.
    enCours.set(cle, new Promise((resoudre) => { resoudre(appel()) }))
    queueMicrotask(() => { enCours.delete(cle) })
  }
  return enCours.get(cle)
}

// Un objet « …Api » : les gardes CI y reconnaissent un appel au serveur.
export const lecturesApi = {
  // Fiche ouverte par son adresse : la lecture partie au démarrage de l'appli sert la première demande, une fois.
  etapes: (leadId) => partager(`etapes:${leadId}`, () => {
    const amorcee = prendreEtapesAmorcees(leadId)
    return amorcee ? amorcee.catch(() => crmApi.getRelanceEtapesLead(leadId)) : crmApi.getRelanceEtapesLead(leadId)
  }),
  visites: (leadId) => partager(`visites:${leadId}`, () => crmApi.getLeadVisites(leadId)),
}
