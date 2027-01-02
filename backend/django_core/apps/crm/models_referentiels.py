"""Référentiels du CRM : étiquettes, canaux, motifs de perte.

Move only (L5F-053) : corps inchangés, même ``app_label`` (``crm``), mêmes tables :
aucune migration. ``apps.crm.models`` les ré-exporte tout en bas du fichier ;
ce module n'est jamais importé avant lui.
"""
from django.db import models

from core.models import TenantModel


class LeadTag(models.Model):
    """Étiquette de lead gérée (Paramètres → CRM). Le champ Lead.tags reste un
    texte libre ; cette liste sert de suggestions + couleurs. Additif."""
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='lead_tags')
    nom = models.CharField(max_length=80)
    couleur = models.CharField(max_length=7, blank=True, default='')
    archived = models.BooleanField(default=False)

    class Meta:
        ordering = ['nom']
        unique_together = [('company', 'nom')]
        verbose_name = 'Étiquette de lead'

    def __str__(self):
        return self.nom


class Canal(models.Model):
    """Canal / source de lead géré (Paramètres → CRM). Le champ Lead.canal reste
    une clé texte ; cette liste pilote le sélecteur et les libellés. Additif.

    `cle` = clé stockée sur Lead.canal (ex. 'site_web'). `protege` verrouille un
    canal critique contre le renommage/la suppression : 'site_web' est utilisé
    par le webhook du site web — le supprimer/renommer casserait le pipeline."""
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='canaux')
    cle = models.CharField(max_length=40)
    libelle = models.CharField(max_length=80)
    ordre = models.PositiveIntegerField(default=0)
    protege = models.BooleanField(default=False)
    archived = models.BooleanField(default=False)

    class Meta:
        ordering = ['ordre', 'libelle']
        unique_together = [('company', 'cle')]
        verbose_name = 'Canal de lead'
        verbose_name_plural = 'Canaux de lead'

    def __str__(self):
        return self.libelle


class MotifPerte(models.Model):
    """Motif de perte géré (Paramètres → CRM). Le champ Lead.motif_perte reste
    un texte libre ; cette liste sert de choix proposés. Additif.

    PUB28 — ``est_junk`` distingue un motif de perte JUNK (numéro invalide,
    spam/bot, hors zone, jamais répondu — le lead n'était jamais un prospect
    réel) d'un motif RÉEL (prix, concurrent, reporté — un vrai prospect perdu
    pour une raison commerciale). Sert le signal qualité manquant au veto de
    divergence : le taux de junk PAR AD (``apps.adsengine.attribution``)."""
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='motifs_perte')
    nom = models.CharField(max_length=150)
    archived = models.BooleanField(default=False)
    est_junk = models.BooleanField(
        default=False, verbose_name='Motif junk (pas un vrai prospect)',
        help_text='Numéro invalide, spam/bot, hors zone, jamais répondu — '
                  'distinct d\'un motif de perte commercial réel.')

    class Meta:
        ordering = ['nom']
        unique_together = [('company', 'nom')]
        verbose_name = 'Motif de perte'

    def __str__(self):
        return self.nom


class MotifPerteStandardPropose(TenantModel):
    """ACRM25 (C-ACRM-018) — la MÉMOIRE des motifs de perte STANDARD déjà
    proposés à une société.

    ``completer_motifs_perte`` ajoutait à CHAQUE lecture de la liste tout
    motif standard absent par son NOM : un motif renommé (« Prix » → « Prix
    trop élevé ») ou supprimé revenait aussitôt. Un motif standard n'est
    désormais proposé qu'UNE fois par société — renommé ou supprimé ensuite,
    il ne ressuscite jamais ; un motif standard AJOUTÉ plus tard au référentiel
    (AGR521, CIQ514…) est, lui, toujours proposé une fois.

    SCA4 — hérite de ``core.models.TenantModel`` (company + created_at/updated_at) ;
    ``company`` redéclaré pour garder ``related_name='+'``."""

    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,  # on_delete: mémoire de référentiel 100 % fille du tenant
        related_name='+')
    nom = models.CharField(max_length=150)

    class Meta:
        verbose_name = 'Motif de perte standard proposé'
        verbose_name_plural = 'Motifs de perte standard proposés'
        unique_together = [('company', 'nom')]

    def __str__(self):
        return self.nom
