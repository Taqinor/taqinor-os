# Demande à la campagne des approbations : la liste des suppléants

Votre code est gardé tel quel. Un seul changement demandé, dans `frontend/src/pages/approbations/DelegationsTab.jsx`.

**Constat.** La liste « Suppléant » propose aussi les comptes des clients et les comptes désactivés. Le serveur
les refuse maintenant (`apps/automation/serializers.py`, `ApprovalDelegationSerializer.validate`), avec une phrase
claire sous forme de message : la personne choisit, puis se fait refuser.

**Demande.** Ne pas les proposer :

```jsx
import { comptesProposes } from '../parametres/comptesEquipe'
…
{comptesProposes(users).filter((u) => u.id !== currentUserId && u.is_active !== false).map(…)}
```

**Ce que nous avons gardé dans `apps/automation/views.py`**, parce que votre version ne le fait pas :
chaque délégation créée, modifiée ou supprimée laisse une ligne au journal des réglages
(`services.journaliser_delegation`), et seul le demandeur change sa demande. Nos contrôles « qui peut déléguer »
ont été retirés : `_exiger_absent` et `_DelegantOuAdmin` les font déjà, en plus strict.

## Trouvé au rejeu en direct du 02/01/2027, encore vrai dans votre version (lu dans le code)

- **Types de demande (`MesDemandes.jsx`)** : un type déjà utilisé ne se supprime pas, et aucun bouton ne le désactive,
  alors que le serveur sait le faire (`ApprovalRequestType.enabled`). Demande : un bouton « Désactiver ».
- **Deux types du même nom** sont acceptés. Demande : un refus sous le champ.
- **Formulaires** : « Nom du type requis. » et les refus de la demande ne s'affichent qu'en message fugitif ; le champ
  n'est pas marqué.
- **Personnes** : la liste « Suppléant » montre l'identifiant de connexion (`u.username`), pas le nom complet.
