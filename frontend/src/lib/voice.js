/* VX154/VX156 — VOIX TAQINOR : une microcopie qui a un point de vue.
   ----------------------------------------------------------------------------
   Guide d'une page (à lire avant d'ajouter une chaîne) :
     • VOUVOIEMENT toujours ("vous", jamais "tu").
     • FIER DU SOLAIRE, sobre : on parle kWc, chantier, mise en service, panneaux
       — le vocabulaire métier, pas le jargon SaaS interchangeable ("workflow",
       "item", "onboarding").
     • CHALEUREUX mais BREF : une phrase, pas un paragraphe ; jamais familier,
       jamais exubérant. On reconnaît le travail réel (poser des panneaux, signer
       une affaire), on ne félicite pas pour un clic.
     • HONNÊTE : une erreur reste une erreur ; on rassure sans minimiser.
   Ce module N'EST PAS un rewrite de toute l'interface (VX45 possède la microcopie
   générale) : il porte SEULEMENT les ~5 moments à forte charge émotionnelle.

   NOTE d'intégration : chaque moment expose une chaîne prête à l'emploi que
   l'écran concerné importe (`import { voice } from '../../lib/voice'`). */

export const voice = {
  // 1) File de travail vide (rien en attente).
  emptyQueue: 'Tout est à jour — belle journée pour poser des panneaux.',
  // 2) Devis envoyé au client.
  devisSent: 'Devis envoyé. La balle est dans le camp du client.',
  // 3) Affaire signée (le moment le plus important de l’ERP).
  dealSigned: 'Affaire signée. Un toit de plus qui passe au solaire.',
  // 4) Chantier terminé / mis en service.
  chantierDone: 'Chantier livré. L’installation produit désormais ses kWh.',
  // 5) Erreur réseau : phrase de TOUTES les requêtes, donc sans promesse de renvoi. Les files hors ligne qui
  //    renvoient vraiment (tâches, visites, chantiers, photos) portent leur propre message.
  networkError: 'Connexion perdue. Vérifiez le réseau, puis réessayez.',
}

/* Les 5 clés de moment (dans l’ordre du guide) : sert de contrat testable —
   chaque moment DOIT porter une chaîne non vide. */
export const VOICE_MOMENTS = [
  'emptyQueue',
  'devisSent',
  'dealSigned',
  'chantierDone',
  'networkError',
]
