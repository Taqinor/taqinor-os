"""NTDMO11 — modèles + catalogue onboarding + résolution par rôle."""
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase

from authentication.models import Company
from apps.onboarding.models import (
    OnboardingChecklistItem, OnboardingProgress, PriseEnMainAccord,
    PriseEnMainAvancement, PriseEnMainOuverture, PriseEnMainReglages)
from apps.onboarding.selectors import checklist_pour_utilisateur
from apps.onboarding.services import seed_default_items

User = get_user_model()


class OnboardingModelsTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Co', slug='co-ob')

    def test_default_catalogue_seeded_by_migration(self):
        # Le seed (migration de données) crée le catalogue global.
        self.assertGreaterEqual(OnboardingChecklistItem.objects.count(), 5)
        self.assertTrue(OnboardingChecklistItem.objects.filter(
            key='premier_devis', company__isnull=True).exists())

    def test_seed_is_idempotent(self):
        n = OnboardingChecklistItem.objects.count()
        seed_default_items()
        self.assertEqual(OnboardingChecklistItem.objects.count(), n)

    def test_migration_0008_porte_le_libelle_apar52(self):
        """APAR86 — la migration 0008 rejoue le seed : un item à l'ancien
        libellé reçoit « Envoyer votre 1er devis », rien d'autre ne change."""
        import importlib
        from django.apps import apps as django_apps
        mig = importlib.import_module(
            'apps.onboarding.migrations.0008_reseed_libelle_premier_devis')
        OnboardingChecklistItem.objects.filter(key='premier_devis').update(
            libelle='Créer votre 1er devis')
        autres = dict(OnboardingChecklistItem.objects.exclude(
            key='premier_devis').values_list('key', 'libelle'))
        mig.reseed(django_apps, None)
        item = OnboardingChecklistItem.objects.get(key='premier_devis')
        self.assertEqual(item.libelle, 'Envoyer votre 1er devis')
        self.assertEqual(autres, dict(OnboardingChecklistItem.objects.exclude(
            key='premier_devis').values_list('key', 'libelle')))

    def test_progress_unique_per_user_item(self):
        item = OnboardingChecklistItem.objects.first()
        u = User.objects.create_user('u1', password='x', company=self.company)
        OnboardingProgress.objects.create(
            company=self.company, user=u, item=item)
        from django.db import IntegrityError, transaction
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                OnboardingProgress.objects.create(
                    company=self.company, user=u, item=item)

    def test_role_targeting_differs_between_users(self):
        commercial = User.objects.create_user(
            'com', password='x', company=self.company,
            role_legacy='commercial')
        technicien = User.objects.create_user(
            'tech', password='x', company=self.company,
            role_legacy='technicien')
        # Rôle legacy ne matche pas les noms de Role fins ; on force via Role.
        from apps.roles.models import Role
        rc = Role.objects.create(company=self.company, nom='Commercial')
        rt = Role.objects.create(company=self.company, nom='Technicien')
        commercial.role = rc
        commercial.save()
        technicien.role = rt
        technicien.save()
        keys_com = {i['key'] for i in
                    checklist_pour_utilisateur(self.company, commercial)}
        keys_tech = {i['key'] for i in
                     checklist_pour_utilisateur(self.company, technicien)}
        # « premier_devis » cible Commercial, pas Technicien.
        self.assertIn('premier_devis', keys_com)
        self.assertNotIn('premier_devis', keys_tech)
        # Les listes diffèrent, toujours company-scopées.
        self.assertNotEqual(keys_com, keys_tech)


class PriseEnMainModelsTest(TestCase):
    """PEM3 — les quatre tables de la prise en main."""

    def setUp(self):
        self.company = Company.objects.create(nom='Co', slug='co-pem')
        self.yasmine, self.anas = (
            User.objects.create_user(nom, password='x', company=self.company)
            for nom in ('yasmine', 'anas'))

    def refuse(self, modele, **champs):
        with self.assertRaises(IntegrityError), transaction.atomic():
            modele.objects.create(company=self.company, **champs)

    def test_un_geste_une_ligne_par_employe(self):
        for modele in (PriseEnMainAvancement, PriseEnMainOuverture):
            for user, cle in ((self.yasmine, 'creer_devis'),
                              (self.yasmine, 'envoyer_devis'),
                              (self.anas, 'creer_devis')):
                modele.objects.create(
                    company=self.company, user=user, cle=cle)
            self.refuse(modele, user=self.yasmine, cle='creer_devis')
            self.assertEqual(modele.objects.count(), 3)

    def test_un_accord_par_employe_un_reglage_par_societe(self):
        accord = PriseEnMainAccord.objects.create(
            company=self.company, user=self.yasmine)
        # Rien n'est accordé ni proposé tant que le Directeur n'a rien dit.
        self.assertFalse(accord.accorde)
        self.refuse(PriseEnMainAccord, user=self.yasmine)
        reglages = PriseEnMainReglages.objects.create(company=self.company)
        self.assertEqual(reglages.gestes_masques, [])
        self.assertFalse(reglages.proposer_nouveaux_comptes)
        self.refuse(PriseEnMainReglages)
