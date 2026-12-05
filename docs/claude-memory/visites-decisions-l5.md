---
name: visites-decisions-l5
description: Décisions de Reda du 05/12/2026 pour la campagne L5 du module Visites (créneau, source unique, messages, signature)
metadata:
  type: project
---

Campagne go-deep L5 « module Visites » lancée le 05/12/2026 (état : `docs/audits/l5-visites/ETAT.md`, branche de notes
`claude/visites-l5-notes`). Réponses de Reda au lot de décisions du tour 0 (toutes l'option recommandée) :

- **D-VIS-1** : une visite a une HEURE et une DURÉE (créneau) ; durée par défaut selon le type (résidentiel, C&I,
  pompage), modifiable.
- **D-VIS-2** : la visite (`VisiteTerrain`) est la SEULE source du rendez-vous ; le RDV du CRM (`Appointment`) et les
  champs du lead (`visite_prevue_le`, `visite_effectuee`, `visite_notes`) en découlent ; données anciennes reprises,
  rien supprimé.
- **D-VIS-3** : messages client (confirmation, rappel la veille, « technicien en route », compte rendu) prêts en un
  toucher WhatsApp (wa.me, FR + darija), journalisés ; envoi automatique seulement le jour où la clé WhatsApp Cloud
  est posée en prod (D-ADEP-3).
- **D-VIS-4** : signature du client facultative en fin de visite + compte rendu PDF de visite (photos, relevés) SANS
  aucun prix ; ce n'est pas un PDF de devis (règle #4 non concernée).

**Why:** Reda veut un module visites « parfait » en fonctions, simplicité et beauté, et bien relié au CRM, aux
chantiers et à la fiche client.
**How to apply:** toute lane de la campagne part de ces quatre règles ; ne pas reposer ces questions.
