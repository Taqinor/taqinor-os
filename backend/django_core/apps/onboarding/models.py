"""Onboarding produit (NTDMO11-13) — checklist « Premiers pas ».

Deux modèles :

* ``OnboardingChecklistItem`` — CATALOGUE d'items (clé stable, libellé FR, ordre,
  rôles cibles, lien vers l'écran, événement d'auto-complétion). Un item est
  GLOBAL par défaut (``company`` NULL = modèle partagé par toutes les sociétés) ;
  le FK ``company`` nullable existe pour la portée multi-tenant (jamais utilisé
  pour les items de catalogue standard). ``roles_cibles`` vide = tous les rôles.
* ``OnboardingProgress`` — avancement PAR utilisateur (company + user + item),
  ``complete_le`` nullable, unique_together (user, item). Company-scopé.
"""
from django.conf import settings
from django.db import models

from core.models import TenantModel


class OnboardingChecklistItem(TenantModel):
    """Item de checklist « Premiers pas » (catalogue, généralement global).

    ARC1 — hérite de ``core.models.TenantModel``; ``company`` redéclaré
    ci-dessous (related_name historique conservé) avec ``null=True,
    blank=True`` — divergence VOLONTAIRE du socle (par défaut obligatoire) :
    ``company`` NULL = item de catalogue GLOBAL (partagé par toutes les
    sociétés)."""
    # ``company`` NULL = item de catalogue GLOBAL (partagé par toutes les
    # sociétés). Présent pour la portée multi-tenant (YDATA4) ; les items seedés
    # sont globaux (company=None).
    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,  # on_delete: purge tenant
        null=True, blank=True, related_name='onboarding_items')
    key = models.SlugField(
        max_length=80,
        help_text='Clé stable (jamais renommée) — identifiant d\'auto-complétion.')
    libelle = models.CharField(max_length=200)
    # Ordre d'affichage dans le widget.
    ordre = models.PositiveIntegerField(default=100)
    # Rôles cibles (noms ``roles.Role``). Liste VIDE = tous les rôles.
    roles_cibles = models.JSONField(default=list, blank=True)
    # Lien vers l'écran cible (route frontend), ex. '/ventes/devis/nouveau'.
    lien = models.CharField(max_length=255, blank=True, default='')
    # Clé d'événement du bus (core.events) qui auto-coche l'item (NTDMO12).
    # Vide = item coché manuellement uniquement.
    event_key = models.CharField(max_length=60, blank=True, default='')
    actif = models.BooleanField(default=True)
    # NTDMO28 — masquage PAR SOCIÉTÉ d'un item de catalogue GLOBAL non
    # pertinent pour son activité (ex. masquer « Configurer le pompage
    # agricole » pour une société 100 % résidentielle). Table de jonction
    # additive : ne supprime JAMAIS l'item du catalogue global, il reste
    # visible pour toutes les AUTRES sociétés qui ne l'ont pas masqué.
    masque_pour = models.ManyToManyField(
        'authentication.Company', blank=True,
        related_name='onboarding_items_masques')

    class Meta:
        ordering = ['ordre', 'key']
        verbose_name = 'Item de checklist onboarding'
        verbose_name_plural = 'Items de checklist onboarding'
        constraints = [
            # ENF15 — unicité BORNÉE à la société (jamais globale par
            # `unique=True`) ; les items de catalogue (company NULL) restent
            # uniques entre eux par la contrainte partielle (NULL ≠ NULL en
            # SQL : sans elle, la clé d'un item partagé pourrait être dupliquée).
            models.UniqueConstraint(
                fields=['company', 'key'],
                name='onboarding_item_cle_societe_unique'),
            models.UniqueConstraint(
                fields=['key'], condition=models.Q(company__isnull=True),
                name='onboarding_item_cle_catalogue_unique'),
        ]

    def __str__(self):
        return f'{self.key} — {self.libelle}'

    def concerne_role(self, role_nom):
        """Vrai si l'item cible ce rôle (liste vide = tous les rôles)."""
        if not self.roles_cibles:
            return True
        return role_nom in self.roles_cibles


class OnboardingProgress(TenantModel):
    """Avancement d'un item de checklist pour un utilisateur (company-scopé).

    ARC1 — hérite de ``core.models.TenantModel``; ``company`` redéclaré à
    l'identique (related_name historique)."""
    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,  # on_delete: purge tenant
        related_name='onboarding_progress')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,  # on_delete: lié à l'utilisateur
        related_name='onboarding_progress')
    item = models.ForeignKey(
        OnboardingChecklistItem, on_delete=models.CASCADE,  # on_delete: composant du parent
        related_name='progress')
    # Horodatage de complétion (NULL = à faire).
    complete_le = models.DateTimeField(null=True, blank=True)
    # NTDMO13 — masquage manuel d'un item (persistant) SANS le marquer fait :
    # NULL = visible, non-NULL = ignoré par l'utilisateur.
    ignore_le = models.DateTimeField(null=True, blank=True)
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [('user', 'item')]
        verbose_name = 'Avancement onboarding'
        verbose_name_plural = 'Avancements onboarding'

    def __str__(self):
        etat = 'fait' if self.complete_le else 'à faire'
        return f'{self.user_id} · {self.item.key} ({etat})'


# NTDMO14 — catalogue statique des visites guidées (« product tours ») +
# suivi de complétion par utilisateur. Distinct de la checklist « Premiers
# pas » ci-dessus (jalons métier auto-cochés) : un tour est une séquence
# d'étapes visuelles (spotlight sur un élément d'écran) jouée UNE fois par
# écran cible pour un utilisateur donné.
class ProductTourStep(TenantModel):
    """Étape d'un tour produit (catalogue, généralement global).

    Un tour = toutes les étapes partageant le même ``tour_key``, ordonnées
    par ``ordre``. ``company`` NULL = étape de catalogue GLOBALE (partagée
    par toutes les sociétés) — même divergence volontaire du socle que
    ``OnboardingChecklistItem`` ci-dessus."""
    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,  # on_delete: purge tenant
        null=True, blank=True, related_name='onboarding_tour_steps')
    # Identifiant stable du tour (un par écran money-path ciblé), ex. 'devis',
    # 'leads', 'factures', 'chantiers', 'stock', 'dashboard'.
    tour_key = models.SlugField(max_length=60)
    # Ordre d'affichage de l'étape DANS son tour.
    ordre = models.PositiveIntegerField(default=10)
    # Sélecteur CSS de l'élément à mettre en valeur (spotlight) ; vide = étape
    # centrée sans cible (ex. écran d'introduction du tour).
    selecteur = models.CharField(max_length=255, blank=True, default='')
    titre = models.CharField(max_length=200)
    texte = models.TextField()
    # Route frontend de l'écran ciblé par ce tour, ex. '/ventes/devis/nouveau'.
    ecran_cible = models.CharField(max_length=255)

    class Meta:
        ordering = ['tour_key', 'ordre']
        unique_together = [('tour_key', 'ordre')]
        verbose_name = 'Étape de visite guidée'
        verbose_name_plural = 'Étapes de visite guidée'

    def __str__(self):
        return f'{self.tour_key}#{self.ordre} — {self.titre}'


class TourProgress(TenantModel):
    """Suivi PAR UTILISATEUR de la complétion d'un tour (company-scopé).

    ``vu_le`` NULL = jamais montré/terminé ; non-NULL = terminé OU fermé
    (« Passer »/Échap) — dans les deux cas le tour ne doit plus jamais se
    redéclencher automatiquement (NTDMO15), seul un « Revoir » explicite
    (NTDMO16) le remet à zéro."""
    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,  # on_delete: purge tenant
        related_name='onboarding_tour_progress')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,  # on_delete: lié à l'utilisateur
        related_name='onboarding_tour_progress')
    tour_key = models.SlugField(max_length=60)
    vu_le = models.DateTimeField(null=True, blank=True)
    # Follow-up NTDMO42 : distingue « vu jusqu'au bout » de « fermé avant la
    # fin ». Vide = ligne historique (la distinction n'était pas journalisée).
    ISSUE_CHOICES = [('termine', 'Terminé'), ('ferme', 'Fermé avant la fin')]
    issue = models.CharField(
        max_length=10, choices=ISSUE_CHOICES, blank=True, default='')

    class Meta:
        unique_together = [('user', 'tour_key')]
        verbose_name = 'Avancement visite guidée'
        verbose_name_plural = 'Avancements visite guidée'

    def __str__(self):
        etat = 'vu' if self.vu_le else 'à faire'
        return f'{self.user_id} · {self.tour_key} ({etat})'


# ── PEM3 — Prise en main (accord, avancement, ouvertures, réglages) ─────────


class PriseEnMainAccord(TenantModel):
    """La prise en main d'UN employé : accord, référent, mot et validation."""
    PROFIL_CHOICES = [
        ('debute', 'Débute dans le métier'),
        ('metier', 'A déjà du métier')]
    REPONSE_CHOICES = [
        ('vu_faire', "Je l'ai vu faire"), ('pas_encore', 'Pas encore')]

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,  # on_delete: lié à l'utilisateur
        related_name='prise_en_main')
    accorde = models.BooleanField(default=False)
    accorde_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    # Un fait ne coche un geste que s'il est postérieur à cette date.
    accorde_le = models.DateTimeField(null=True, blank=True)
    profil = models.CharField(
        max_length=10, choices=PROFIL_CHOICES, blank=True, default='')
    referent = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='prises_en_main_suivies')
    mot = models.TextField(blank=True, default='')
    mot_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    mot_le = models.DateTimeField(null=True, blank=True)
    plus_tard_le = models.DateTimeField(null=True, blank=True)
    reponse_referent = models.CharField(
        max_length=10, choices=REPONSE_CHOICES, blank=True, default='')
    reponse_referent_le = models.DateTimeField(null=True, blank=True)
    pret_le = models.DateTimeField(null=True, blank=True)
    pret_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    # Le Directeur a validé à la place du référent (« Valider moi-même »).
    valide_soi_meme = models.BooleanField(default=False)

    class Meta:
        verbose_name = 'Prise en main'
        verbose_name_plural = 'Prises en main'

    def __str__(self):
        etat = 'accordée' if self.accorde else 'non accordée'
        return f'{self.user_id} ({etat})'


class PriseEnMainAvancement(TenantModel):
    """Où en est un employé sur UN geste du registre."""
    ETAT_CHOICES = [
        ('a_faire', 'À faire'), ('fait', 'Fait'),
        ('sait_deja', 'Sait déjà'), ('nouveau', 'Nouveau')]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,  # on_delete: lié à l'utilisateur
        related_name='prise_en_main_gestes')
    cle = models.SlugField(max_length=60)
    version = models.PositiveSmallIntegerField(default=1)
    etat = models.CharField(
        max_length=10, choices=ETAT_CHOICES, default='a_faire')
    fait_le = models.DateTimeField(null=True, blank=True)
    preuve = models.CharField(max_length=255, blank=True, default='')
    sait_deja_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=['user', 'cle'], name='pem_un_geste_par_employe')]
        verbose_name = 'Geste de prise en main'
        verbose_name_plural = 'Gestes de prise en main'

    def __str__(self):
        return f'{self.user_id} · {self.cle} ({self.etat})'


class PriseEnMainOuverture(TenantModel):
    """Combien de fois un employé a ouvert l'écran d'un geste, et quand."""
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,  # on_delete: lié à l'utilisateur
        related_name='prise_en_main_ouvertures')
    cle = models.SlugField(max_length=60)
    nombre = models.PositiveIntegerField(default=0)
    premiere_le = models.DateTimeField(null=True, blank=True)
    derniere_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=['user', 'cle'], name='pem_une_ouverture_par_geste')]
        verbose_name = "Ouverture d'un geste"
        verbose_name_plural = "Ouvertures d'un geste"

    def __str__(self):
        return f'{self.user_id} · {self.cle} ({self.nombre})'


class PriseEnMainReglages(TenantModel):
    """Réglages de la société : une seule ligne, créée au premier réglage."""
    gestes_masques = models.JSONField(default=list, blank=True)
    proposer_nouveaux_comptes = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=['company'], name='pem_un_reglage_par_societe')]
        verbose_name = 'Réglages de la prise en main'
        verbose_name_plural = 'Réglages de la prise en main'

    def __str__(self):
        return f'{self.company_id} ({len(self.gestes_masques)} masqués)'
