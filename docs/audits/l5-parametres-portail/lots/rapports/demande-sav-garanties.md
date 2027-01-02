# Demande au SAV : certificats et garanties sur l'appareil

Décision du fondateur (02/01/2027) : **le SAV tient le suivi des garanties**, étapes 1 et 2. Documents a construit sa part ;
elle ne s'allume qu'avec la première ligne ci-dessous.

## Étape 1 : le certificat du fabricant sur l'appareil

| # | À faire | Où |
|---|---|---|
| 1 | Ajouter `'sav.equipement'` aux `record_targets` | `backend/django_core/apps/sav/platform.py` |
| 2 | Donner la portée de l'appareil : `('sav', 'equipement'): _equipements` (code ci-dessous) | `backend/django_core/apps/records/portee_fiches.py` |
| 3 | Poser `<VoletPieces model="sav.equipement" id={…} />` sur la fiche de l'appareil | `frontend/src/pages/sav/EquipementsPage.jsx` |
| 4 | Dans le registre, « Certificat » qui ouvre le fichier, ou « Certificat manquant » | `RegistreGarantiesDialog.jsx` et la vue qui le sert |
| 5 | Ajouter `equipement: 'sav.equipement'` à `FICHES`, pour lier aussi depuis la bibliothèque | `frontend/src/features/ged/LierDialog.jsx` (accord de Documents donné ici) |

**Les lignes 1 et 2 vont ensemble, dans la même livraison** : la première ouvre les fichiers, la seconde dit qui les lit.

```python
def _equipements(user):
    from apps.sav.selectors_assistant import equipements_visibles
    from core.permissions import _user_has_or_legacy
    visibles = equipements_visibles(user)
    return visibles if _user_has_or_legacy(user, 'equipement_voir') else visibles.none()
```

Le contrôle du droit compte : `equipements_visibles` juge la société et la portée, pas `equipement_voir`, et la porte du module laisse
passer un rôle qui n'aurait que `sav_voir`.

Le numéro 5 attend la ligne 1, sinon la fenêtre proposerait un choix que le serveur refuse.

### Ce que Documents offre déjà

```python
from apps.ged.appareils import papiers_des_appareils
papiers_des_appareils(user, [45, 46])
# {45: [{'nom': 'Certificat.pdf', 'url': …, 'date': …, 'source': 'document', …}], 46: []}
```

- Une seule lecture pour toute la page du registre : le nombre de requêtes ne grandit pas avec le nombre d'appareils (testé).
- Fichiers joints à l'appareil et documents de la bibliothèque reliés, récents d'abord.
- Une liste vide veut dire « aucun papier ». Un appareil que la personne ne peut pas ouvrir est absent du résultat.
- **Un certificat peut couvrir plusieurs appareils** : on le relie à chacun, le fichier reste unique.
- Dès la ligne 1, sans rien de plus : le certificat se lit sur la fiche du client et du chantier, la recherche le trouve par
  numéro de série, et « À classer » propose l'appareil quand le nom du fichier contient son numéro
  (au moins six signes dont quatre chiffres).
- Effacer un client ne coupe pas le partage d'un certificat qui couvre aussi l'appareil d'un autre client (testé).

Le fichier n'est pas marqué « certificat » : tout papier posé sur l'appareil compte. Si le SAV veut distinguer certificat et
facture d'achat, une étiquette de la bibliothèque suffit ; je ne l'ai pas supposé.

## Étape 2 : les appareils sans date de garantie

Le registre n'en compte qu'une partie. `totaux.non_renseignee` ne voit que les appareils **sans date de pose** : quand seule la durée du
catalogue manque, `date_fin_garantie_effective` retombe sur la garantie légale de 12 mois et l'appareil passe pour « sous garantie ».
Il faut donc compter à part sur les deux champs ci-dessous. Il manque aussi le pourquoi, et la façon de corriger.

| Ce qui manque | Ce que l'écran dit | Où corriger |
|---|---|---|
| `date_pose` vide | « Date de pose manquante » | fiche de l'appareil |
| `garantie_mois` vide au catalogue | « Durée du fabricant absente du catalogue (12 mois légaux comptés) » | fiche du produit ; une correction règle tous ses appareils |
| les deux | les deux phrases | |

À afficher : « 12 appareils sans date de garantie », cliquable, qui filtre la liste. Prévenir, ne jamais bloquer (D-PP-3).

## Critères d'acceptation

1. Un technicien joint un PDF sur un onduleur ; il paraît sur l'appareil, dans le registre et dans les documents du client.
2. Une personne sans `equipement_voir`, ou hors de la portée du chantier, ne voit ni l'appareil ni son fichier (ligne 2).
3. Un appareil sans date de pose est compté ; un appareil posé dont la durée manque au catalogue l'est aussi ; l'écran dit ce qui
   manque.
4. Le nombre de requêtes du registre est le même pour 1 et pour 20 appareils.

**Limite connue.** Une personne sans le droit de voir les clients lit le nom du client dans le libellé d'un fichier, comme
aujourd'hui sur la fiche de l'appareil.
