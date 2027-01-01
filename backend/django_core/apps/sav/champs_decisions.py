"""Champs facultatifs nés des décisions D3, D4, D5, D17, D1/D18 et D19 (L5 SAV).

Une seule migration additive (0078) : chaque champ accepte le vide, rien
d'existant n'est modifié. Vide = comportement d'avant. Les classes sont
abstraites : ``models.py`` les ajoute aux modèles concernés.

Les listes JSON sont des JOURNAUX : on y ajoute une ligne, on n'en réécrit
aucune. Chaque ligne porte qui et quand ; l'auteur et la date viennent du
serveur, jamais du corps d'une requête.
"""
from django.db import models


class ChampsReglagesSav(models.Model):
    # D4 — {"Deye": {"declarer_jours": 30, "renvoyer_jours": 15}}. Vide tant
    # que le bureau n'a pas saisi les papiers du distributeur : aucune
    # échéance n'est alors affichée, et rien n'est prérempli.
    delais_garantie_marques = models.JSONField(
        null=True, blank=True, verbose_name='Délais de garantie par marque')
    # D1/D18 — {"recue": "…", "rouverte": "…", "rdv_pose": "…",
    # "rdv_deplace": "…", "rdv_annule": "…"}. Un texte vide = aucun message
    # proposé (le fondateur valide chaque texte avant qu'il serve).
    textes_client = models.JSONField(
        null=True, blank=True, verbose_name='Textes des messages au client')

    class Meta:
        abstract = True


class ChampsTicketDecisions(models.Model):
    class AttenteMotif(models.TextChoices):
        CLIENT = 'client', 'Réponse du client'
        PIECE = 'piece', 'Pièce'
        FABRICANT = 'fabricant', 'Fabricant'
        RETOUR = 'retour', 'Retour à prévoir'

    # D5 — pourquoi le ticket attend, et quand il revient dans « Action
    # requise ». Seul le motif « client » met le délai en pause
    # (``en_attente_client``) ; les autres le laissent courir.
    attente_motif = models.CharField(
        max_length=12, choices=AttenteMotif.choices,
        null=True, blank=True, verbose_name="Motif de l'attente")
    attente_retour_le = models.DateField(
        null=True, blank=True, verbose_name='À revoir le')
    # D3 — décisions d'un responsable sur ce ticket (voir couverture.py).
    couverture_decisions = models.JSONField(
        null=True, blank=True, verbose_name='Décisions de couverture')
    # D19 — appareil du client emporté puis rendu (voir garde_appareil.py).
    gardes_appareil = models.JSONField(
        null=True, blank=True, verbose_name="Gardes de l'appareil du client")

    class Meta:
        abstract = True


class ChampsEquipementDecisions(models.Model):
    # D3 — décisions valables pour cet appareil, quel que soit le ticket.
    couverture_decisions = models.JSONField(
        null=True, blank=True, verbose_name='Décisions de couverture')
    # D17 — garantie « par le fabricant », distincte de celle que nous donnons
    # au client. Vide = « à confirmer » : jamais déduite de la date de pose.
    garantie_fabricant_debut = models.DateField(
        null=True, blank=True, verbose_name='Départ de la garantie fabricant')
    garantie_fabricant_fin = models.DateField(
        null=True, blank=True, verbose_name='Fin de la garantie fabricant')
    garantie_fabricant_source = models.CharField(
        max_length=160, null=True, blank=True,
        verbose_name='Source de la garantie fabricant')

    class Meta:
        abstract = True


class ChampsReclamationDecisions(models.Model):
    # D4 — les étapes du dossier fabricant qui n'avaient pas de date.
    accord_recu_le = models.DateField(
        null=True, blank=True, verbose_name='Accord du fabricant reçu le')
    piece_recue_le = models.DateField(
        null=True, blank=True, verbose_name='Pièce reçue le')
    ancienne_piece_renvoyee_le = models.DateField(
        null=True, blank=True, verbose_name='Ancienne pièce renvoyée le')
    relance_le = models.DateField(
        null=True, blank=True, verbose_name='À relancer le')
    # {"facture": true, "photos": true, "code_erreur": "F24"} — le numéro de
    # série se lit sur l'équipement, il n'est pas recopié ici.
    pieces_dossier = models.JSONField(
        null=True, blank=True, verbose_name='Pièces du dossier')

    class Meta:
        abstract = True
