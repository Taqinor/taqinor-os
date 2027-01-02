# SAV : textes validés par Reda

**VALIDÉ le 02/01/2027, les six sans changement** : « yes to all six » (fenêtre du poste), « Approve all six texts » (session SAV).
Ils sont dans le produit, mot pour mot ; un test compare les deux fiches à ce fichier, un autre fixe les quatre messages.
Votre technicien doit encore lire les deux fiches (D6).
Les papiers de garantie du distributeur ne sont pas rédigés ici : ils viennent de Reda.

## Messages au client (WhatsApp)

Le produit prépare le message ; une personne du bureau l'ouvre d'un clic et l'envoie elle-même. Jamais la nuit, jamais à un client qui a
demandé à ne plus en recevoir. Variables : `{reference}` numéro de suivi, `{date}` date du rendez-vous, `{ancienne_date}` date d'avant,
`{lien}` page de suivi, `{societe}` nom de la société. Ni heure, ni délai, ni prix : le produit ne connaît que le jour.

Ils servent par défaut. Paramètres SAV, « Messages au client » : chacun se modifie ; un texte vidé éteint son message.

### 1. Demande rouverte
Proposé depuis la fiche du ticket, quand on rouvre une demande déjà résolue ou clôturée.

```text
Bonjour, nous avons rouvert votre demande. Votre numéro de suivi : {reference}. Vous pouvez suivre son avancement ici : {lien}. {societe}
```

### 2. Rendez-vous posé
Proposé depuis la fiche du ticket ou la liste, quand on donne une première date de visite. Sert aussi aux visites d'entretien.

```text
Bonjour, notre visite est prévue le {date}. Votre numéro de suivi : {reference}. Si cette date ne vous convient pas, répondez à ce message. {societe}
```

### 3. Rendez-vous déplacé
Proposé aux mêmes endroits, quand on change la date d'une visite.

```text
Bonjour, notre visite prévue le {ancienne_date} est déplacée au {date}. Votre numéro de suivi : {reference}. Si cette date ne vous convient pas, répondez à ce message. {societe}
```

### 4. Rendez-vous annulé
Proposé quand on annule depuis sa fiche un ticket qui avait une visite à venir, ou quand on retire la date depuis la liste. Il ne promet pas de nouvelle date.

```text
Bonjour, notre visite prévue le {ancienne_date} est annulée. Votre numéro de suivi : {reference}. Pour toute question, répondez à ce message. {societe}
```

## Fiches d'entretien

Cochées par le technicien pendant la visite, sur la fiche du ticket (le PDF du rapport d'intervention ne les imprime pas). Une courte par type (D6). Aucun seuil ni
intervalle : ils viennent du contrat ou du fabricant.

« Entretien site professionnel » (10 points) ne change pas.

### 5. Maison raccordée au réseau (nouvelle)

```text
1. Photos de l'installation à l'arrivée
2. Panneaux : casse, saleté, nouvelle ombre ; nettoyage si besoin
3. Fixations et toiture : rien de desserré, aucune trace d'infiltration
4. Câbles et connecteurs : ni abîmés, ni trace de chauffe
5. Coffrets, hors tension : bornes serrées, parafoudres et câble de terre en bon état
6. Onduleur : défauts enregistrés, ventilation dégagée, suivi à distance actif
7. Batterie (si posée) : aucun défaut, ni gonflement, ni chaleur anormale
8. Production relevée au compteur, photos de fin, anomalies montrées au client
```

### 6. Pompage solaire (remplace les 10 points d'avant)
Pour les nouvelles visites seulement : une fiche déjà posée sur un ticket garde ses 10 points. Un modèle que la société a retouché n'est pas remplacé.

```text
1. Photos de l'installation à l'arrivée
2. Panneaux : casse, saleté, sable ; nettoyage si besoin
3. Connexions et terre, hors tension : bornes serrées, aucune trace de chauffe
4. Variateur : défauts enregistrés et réglages contrôlés
5. Moteur et câble : isolement mesuré, courant de chaque phase comparé à la plaque
6. Eau : débit relevé, niveau dynamique relevé si possible, aucune fuite aux raccords
7. Sonde de marche à sec (si posée) : arrêt de la pompe vérifié
8. Heures et index m³ relevés, photos de fin, anomalies montrées au client
```
