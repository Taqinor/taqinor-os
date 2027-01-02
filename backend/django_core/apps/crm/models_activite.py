"""Historique d'un lead : ``LeadActivity`` et son archive.

Move only (L5F-055) : corps inchangés, même ``app_label`` (``crm``), mêmes tables :
aucune migration. ``apps.crm.models`` les ré-exporte tout en bas du fichier ;
ce module n'est jamais importé avant lui.
"""
from django.conf import settings
from django.db import models

from .models import Lead


class LeadActivity(models.Model):
    """Historique « chatter » d'un lead (style Odoo), modèle maison.

    Deux familles d'entrées :
      - automatiques : création du lead et changements de champs suivis
        (champ, ancienne valeur, nouvelle valeur, utilisateur, horodatage) —
        écrites côté serveur au niveau de l'API, jamais par le navigateur ;
      - manuelles : notes libres (appel passé, commentaire…).
    """

    class Kind(models.TextChoices):
        CREATION = 'creation', 'Création'
        MODIFICATION = 'modification', 'Modification'
        NOTE = 'note', 'Note'
        # FG30 — Interactions de communication typées
        APPEL = 'appel', 'Appel'
        EMAIL = 'email', 'E-mail'
        # MRY10 — un WhatsApp ENVOYÉ est une prise de contact au même titre
        # qu'un e-mail : sans son propre type il se noyait dans les notes,
        # invisible au compteur de tentatives comme au chatter.
        WHATSAPP = 'whatsapp', 'WhatsApp'

    # FG30 — Résultat optionnel d'un appel ou e-mail (affiché dans le chatter).
    OUTCOMES = [
        ('',        '—'),
        ('joint',   'Joint'),
        ('non_joint', 'Non joint'),
        ('rappel',  'À rappeler'),
        ('refuse',  'Refus'),
        ('interesse', 'Intéressé'),
        # VISITE-CADENCE (fondateur 15/09/2026) — une issue de succès d'un
        # genre nouveau : le client n'a ni signé ni refusé, il a accepté de
        # RECEVOIR le technicien. Elle n'arrête pas la cadence (la proposition
        # reste à relancer si la visite tombe à l'eau) mais elle remplace le
        # geste générique suivant par le seul qui compte : caler la date.
        ('visite_acceptee', 'Visite acceptée'),
    ]
    outcome = models.CharField(
        max_length=20, blank=True, default='',
        choices=OUTCOMES,
        verbose_name="Résultat de l'interaction",
    )

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True,
        blank=True,
        related_name='lead_activities',
    )
    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, related_name='activites')
    # on_delete: historique/chatter de Lead — suit son objet
    kind = models.CharField(max_length=15, choices=Kind.choices)
    field = models.CharField(max_length=100, blank=True, null=True)
    field_label = models.CharField(max_length=150, blank=True, null=True)
    old_value = models.TextField(blank=True, null=True)
    new_value = models.TextField(blank=True, null=True)
    body = models.TextField(blank=True, null=True)
    # VX111 — pièce jointe optionnelle sur une note manuelle (kind='note'),
    # ex. photo prise depuis mobile pendant une visite. RÉUTILISE le magasin
    # `records.Attachment` existant (déjà whitelisté ('crm','lead')) — jamais
    # un second magasin de fichiers. SET_NULL : la note reste lisible même si
    # la pièce jointe est supprimée indépendamment (ex. depuis AttachmentsPanel).
    attachment = models.ForeignKey(
        'records.Attachment', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='lead_notes',
        verbose_name='Pièce jointe',
    )
    # Marque une entrée issue d'une action « en masse » (édition groupée de
    # plusieurs leads) — l'Historique l'affiche avec un badge « en masse ».
    bulk = models.BooleanField(default=False)
    # LW28 — note épinglée, en tête de l'Historique (tri `(-pinned,
    # -created_at, -id)`). ``Meta.ordering`` ne départage pas le même instant :
    # un lecteur dont l'ordre compte ajoute ``-id``. Additif, défaut False.
    pinned = models.BooleanField(default=False, verbose_name='Épinglée')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='lead_activities')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Activité lead'
        verbose_name_plural = 'Activités lead'
        ordering = ['-created_at']
        indexes = [models.Index(fields=['lead', '-created_at'])]

    def __str__(self):
        return f"{self.lead_id} {self.kind} {self.field or ''}".strip()


class LeadActivityArchive(models.Model):
    """YOPSB11 — copie FROIDE d'une ``LeadActivity`` archivée.

    Table append-only à forte croissance (le chatter grossit sans borne) : la
    politique de rétention YOPSB11 déplace les lignes anciennes ici puis les
    supprime de la table vive. Schéma miroir SANS index chaud : les FK sont
    DÉNORMALISÉES en identifiants entiers (``company_id``/``lead_id``/…) — une
    archive ne doit dépendre du cycle de vie d'aucune table vive (pas de
    cascade si le lead/l'utilisateur est supprimé plus tard). Les comptages
    agrégés par société survivent via la colonne ``company_id`` conservée."""

    original_id = models.BigIntegerField(
        help_text="PK de la LeadActivity d'origine (table vive).")
    company_id = models.BigIntegerField(null=True, blank=True)
    lead_id = models.BigIntegerField(null=True, blank=True)
    kind = models.CharField(max_length=15)
    field = models.CharField(max_length=100, blank=True, null=True)
    field_label = models.CharField(max_length=150, blank=True, null=True)
    old_value = models.TextField(blank=True, null=True)
    new_value = models.TextField(blank=True, null=True)
    body = models.TextField(blank=True, null=True)
    outcome = models.CharField(max_length=20, blank=True, default='')
    attachment_id = models.BigIntegerField(null=True, blank=True)
    bulk = models.BooleanField(default=False)
    user_id = models.BigIntegerField(null=True, blank=True)
    created_at = models.DateTimeField()
    archived_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Activité lead (archive)'
        verbose_name_plural = 'Activités lead (archive)'

    def __str__(self):
        return f'archive:{self.original_id}'
