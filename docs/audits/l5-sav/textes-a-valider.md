# SAV : textes à valider par Reda

Brouillons écrits le 02/01/2027 à la demande de Reda (via le poste : « Claude drafts, I validate »).
**Rien n'est allumé.** Aucun de ces textes n'est dans le produit : un message sans texte n'est pas proposé, et la fiche 5 n'existe pas.
Les papiers de garantie du distributeur ne sont pas rédigés ici : ils viennent de Reda.

## Messages au client (WhatsApp)

Le produit prépare le message ; une personne du bureau l'ouvre d'un clic et l'envoie elle-même. Jamais la nuit, jamais à un client qui a
demandé à ne plus en recevoir. Variables : `{reference}` numéro de suivi, `{date}` date du rendez-vous, `{ancienne_date}` date d'avant,
`{lien}` page de suivi, `{societe}` nom de la société. Ni heure, ni délai, ni prix : le produit ne connaît que le jour.

Après accord, le texte se colle dans Paramètres SAV, « Messages au client », dans le champ du même nom.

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
Proposé aux mêmes endroits, quand on retire la date ou qu'on annule un ticket qui avait une visite à venir. Il ne promet pas de nouvelle date.

```text
Bonjour, notre visite prévue le {ancienne_date} est annulée. Votre numéro de suivi : {reference}. Pour toute question, répondez à ce message. {societe}
```

## Fiches d'entretien

Cochées par le technicien pendant la visite ; les points cochés sortent dans le rapport. Une courte par type (D6). Aucun seuil ni
intervalle : ils viennent du contrat ou du fabricant. **À relire aussi par votre technicien**, comme prévu en D6.

Ce qui existe déjà et fonctionne aujourd'hui, sans avoir été relu par Reda dans cette campagne : « Entretien pompage solaire » (10 points) et
« Entretien site professionnel » (10 points). Il manque seulement la maison raccordée au réseau.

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

### 6. Pompage solaire (version courte, pour remplacer les 10 points actuels)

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

## Ce que Reda doit répondre
Pour chacun des six : « oui », ou le texte corrigé. Pour la fiche 6, « garder les 10 points » est aussi une réponse.
