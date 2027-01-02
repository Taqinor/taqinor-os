"""Suivi partagé avec le client (lot 3 des écrans Chantiers).

Trois tables neuves, additives, bornées à la société (socle ``core.models.TenantModel`` : ``company``,
``created_at`` = quand la ligne est née, ``updated_at``) :

``ReponseDatePose`` (ACHT1902, D-CHL5-16) — la réponse du client à la date de
pose annoncée : « je confirme » (par son lien de suivi, ou cochée au téléphone
par le bureau) ou « je propose une autre date ». Une réponse vaut pour UNE date
de pose (``date_pose``) : quand le bureau replanifie, la réponse d'avant reste
en base mais ne compte plus (lecture dérivée dans ``confirmation_pose.py``).
Elle ne change JAMAIS le planning.

``PhotoClient`` (ACHT1903, D-CHL5-4) — une photo du jour que le technicien
propose pour le client (au plus 3 par intervention), relue par le bureau
(acceptée ou retirée). Seule une photo acceptée paraît sur la page publique,
servie par son propre jeton. Aucun envoi automatique vers l'extérieur.

``OuvertureLienSuivi`` (PT-45) — quand le client a ouvert son lien de suivi : la
première et la dernière fois, rien d'autre (ni adresse, ni appareil).
"""
from django.conf import settings
from django.db import models

from core.models import TenantModel


class ReponseDatePose(TenantModel):
    class Reponse(models.TextChoices):
        CONFIRMEE = 'confirmee', 'Date confirmée'
        AUTRE_DATE = 'autre_date', 'Autre date proposée'

    class Canal(models.TextChoices):
        LIEN_CLIENT = 'lien_client', 'Lien de suivi du client'
        TELEPHONE = 'telephone', 'Téléphone (coché par le bureau)'

    installation = models.ForeignKey(
        'installations.Installation',
        on_delete=models.CASCADE,  # on_delete: réponse du client sur CE chantier — n'existe pas sans lui
        related_name='reponses_date_pose')
    # La date de pose à laquelle le client a répondu (règle ``date_de_pose``).
    date_pose = models.DateField()
    reponse = models.CharField(max_length=12, choices=Reponse.choices)
    canal = models.CharField(max_length=12, choices=Canal.choices)
    # « Autre date » : la date que le client propose (jamais un texte libre).
    date_proposee = models.DateField(null=True, blank=True)
    # Qui a coché au téléphone ; vide quand le client répond par son lien.
    par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    # Tâche créée pour le responsable quand le client propose une autre date.
    tache = models.ForeignKey(
        'records.Activity', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    # Critique du lot 3 — toute modification de la date de pose invalide la
    # réponse, même un retour à l'ancienne date (``confirmation_pose.perimer``).
    perimee_le = models.DateTimeField(null=True, blank=True)
    repondu_le = models.DateTimeField()

    class Meta:
        verbose_name = 'Réponse du client à la date de pose'
        verbose_name_plural = 'Réponses du client à la date de pose'
        ordering = ['-repondu_le', '-id']
        constraints = [
            # Une seule réponse en vigueur par chantier et par date de pose.
            models.UniqueConstraint(
                fields=['installation', 'date_pose'],
                name='uniq_reponse_date_pose'),
        ]

    def __str__(self):
        return f'{self.get_reponse_display()} · chantier {self.installation_id} · {self.date_pose}'


class PhotoClient(TenantModel):
    class Etat(models.TextChoices):
        CHOISIE = 'choisie', 'Choisie par le technicien'
        ACCEPTEE = 'acceptee', 'Acceptée par le bureau'
        RETIREE = 'retiree', 'Retirée par le bureau'

    #: D-CHL5-4 — au plus 3 photos par intervention pour le client.
    MAX_PAR_INTERVENTION = 3

    installation = models.ForeignKey(
        'installations.Installation',
        on_delete=models.CASCADE,  # on_delete: photo montrée au client de CE chantier — n'existe pas sans lui
        related_name='photos_client')
    intervention = models.ForeignKey(
        'installations.Intervention',
        on_delete=models.CASCADE,  # on_delete: choix fait sur CETTE intervention — n'existe pas sans elle
        related_name='photos_client')
    attachment = models.ForeignKey(
        'records.Attachment',
        on_delete=models.CASCADE,  # on_delete: la photo supprimée ne peut plus être montrée — le choix part avec elle
        related_name='+')
    etat = models.CharField(
        max_length=10, choices=Etat.choices, default=Etat.CHOISIE)
    choisie_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    relue_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    relue_le = models.DateTimeField(null=True, blank=True)
    # Jeton public PROPRE à la photo (jamais l'identifiant de la pièce jointe).
    # Unique tous clients confondus : la page publique le lit sans société.
    token = models.CharField(max_length=64, unique=True, editable=False)

    class Meta:
        verbose_name = 'Photo pour le client'
        verbose_name_plural = 'Photos pour le client'
        ordering = ['-created_at', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=['intervention', 'attachment'],
                name='uniq_photo_client_piece'),
        ]

    def __str__(self):
        return f'Photo client · intervention {self.intervention_id} ({self.etat})'


class OuvertureLienSuivi(TenantModel):
    """PT-45 — une ligne par LIEN (le jeton), pas par intervention : un lien refait
    repart sans ouverture. Le bureau sait ainsi si le client a vu sa page."""
    intervention = models.ForeignKey(
        'installations.Intervention',
        on_delete=models.CASCADE,  # on_delete: ouverture du lien de CETTE intervention — sans objet sans elle
        related_name='ouvertures_lien')
    token = models.CharField(max_length=64, unique=True, editable=False)
    premiere = models.DateTimeField()
    derniere = models.DateTimeField()

    class Meta:
        verbose_name = 'Ouverture du lien de suivi'
        verbose_name_plural = 'Ouvertures du lien de suivi'

    def __str__(self):
        return f'Lien de suivi ouvert · intervention {self.intervention_id}'
