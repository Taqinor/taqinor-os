"""ZSTK1 — Action planifiée : recompute réappro + alertes de rupture (cron).

Couvre :
  * un produit sous seuil déclenche exactement UNE notification datée pour
    la société (aucun produit sous seuil = aucune notif) ;
  * idempotence : lancer la tâche deux fois le même jour ne notifie pas deux
    fois ;
  * aucun BCF n'est créé automatiquement (suggestion seulement) ;
  * multi-tenant : les sociétés sont isolées (un produit bas dans l'une ne
    fait pas notifier l'autre).

Run:
    python manage.py test \
        apps.stock.test_zstk1_recompute_reordering_task -v 2
"""
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase

from authentication.models import Company
from apps.roles.models import Role
from apps.stock.models import BonCommandeFournisseur, Produit
from apps.stock.tasks import recompute_reordering_task
from apps.notifications.models import Notification, NotificationRoutingRule
from apps.notifications.types_evenements import EventType

User = get_user_model()


def _company(slug):
    return Company.objects.create(nom=slug, slug=slug)


def _user(company, username, permissions=None):
    # ASOC30 — palier « responsable » porté par le RÔLE (``users_voir``,
    # APAR21) : c'est lui qui fait un manager, plus ``role_legacy``.
    role = Role.objects.create(
        company=company, nom=f'r-{username}',
        permissions=permissions or ['users_voir', 'stock_voir'])
    return User.objects.create_user(
        username=username, password='x', company=company, role=role,
        role_legacy='responsable')


class Zstk1Base(TestCase):
    def setUp(self):
        self.company = _company('zstk1-co')
        self.user = _user(self.company, 'zstk1-user')


class TestRecomputeReordering(Zstk1Base):
    def test_produit_sous_seuil_declenche_une_notification(self):
        Produit.objects.create(
            company=self.company, nom='Câble ZSTK1', sku='CAB-ZSTK1',
            prix_vente=Decimal('50'), quantite_stock=2, seuil_alerte=10)
        result = recompute_reordering_task()
        self.assertEqual(result[self.company.id], 1)
        notifs = Notification.objects.filter(
            company=self.company, event_type=EventType.STOCK_LOW)
        self.assertEqual(notifs.count(), 1)

    def test_aucun_produit_sous_seuil_aucune_notif(self):
        Produit.objects.create(
            company=self.company, nom='Câble haut ZSTK1', sku='CAB-ZSTK1H',
            prix_vente=Decimal('50'), quantite_stock=100, seuil_alerte=10)
        result = recompute_reordering_task()
        self.assertEqual(result[self.company.id], 0)
        self.assertEqual(
            Notification.objects.filter(
                company=self.company,
                event_type=EventType.STOCK_LOW).count(), 0)

    def test_idempotent_deux_appels_meme_jour(self):
        Produit.objects.create(
            company=self.company, nom='Visserie ZSTK1', sku='VIS-ZSTK1',
            prix_vente=Decimal('10'), quantite_stock=1, seuil_alerte=5)
        recompute_reordering_task()
        result2 = recompute_reordering_task()
        self.assertEqual(result2[self.company.id], 0)
        self.assertEqual(
            Notification.objects.filter(
                company=self.company,
                event_type=EventType.STOCK_LOW).count(), 1)

    def _jour(self, produit, stock, n):
        """Le balayage du ``n``-ième jour, avec ``stock`` en rayon."""
        Produit.objects.filter(pk=produit.pk).update(quantite_stock=stock)
        jour = self.depart + timedelta(days=n)
        with mock.patch('apps.notifications.etats.timezone.localdate',
                        return_value=jour):
            return recompute_reordering_task()[self.company.id]

    def _lignes(self):
        return Notification.objects.filter(
            company=self.company, event_type=EventType.STOCK_LOW)

    def test_dix_jours_sous_le_seuil_une_alerte(self):
        cable, self.depart = self._produit_sous_seuil(), date(2026, 11, 2)
        self.assertEqual(
            [self._jour(cable, 2, n) for n in range(10)], [1] + [0] * 9)
        ligne = self._lignes().get()
        self._jour(cable, 1, 10)
        self.assertEqual(self._lignes().get().created_at, ligne.created_at)
        self.assertIn('stock : 1', self._lignes().get().phrase.lower())

        # Une autre référence sous son seuil : une nouvelle alerte, à jour.
        Produit.objects.create(
            company=self.company, nom='Vis', sku='VIS-2',
            prix_vente=Decimal('1'), quantite_stock=1, seuil_alerte=5)
        self.assertEqual(self._jour(cable, 1, 11), 2)
        ouverte = self._lignes().get(terminee_le__isnull=True)
        self.assertIn('2 référence(s)', ouverte.title)

    def test_un_aller_retour_autour_du_seuil_n_envoie_rien(self):
        cable, self.depart = self._produit_sous_seuil(), date(2026, 11, 2)
        self.assertEqual(self._jour(cable, 2, 0), 1)
        self.assertEqual(self._jour(cable, 90, 0), 0)
        self.assertFalse(self._lignes().filter(terminee_le=None).exists())
        self.assertEqual(self._jour(cable, 2, 0), 0)
        self.assertEqual(
            self._lignes().filter(terminee_le=None).count(), 1)

        # Resté au-dessus d'un jour à l'autre, puis redescendu : nouvel état.
        for n in (1, 2):
            self._jour(cable, 90, n)
        self.assertEqual(self._jour(cable, 2, 3), 1)

    def _produit_sous_seuil(self):
        return Produit.objects.create(
            company=self.company, nom='Câble APAR72', sku='CAB-APAR72',
            prix_vente=Decimal('50'), quantite_stock=2, seuil_alerte=10)

    def _destinataires(self):
        return set(Notification.objects.filter(
            company=self.company, event_type=EventType.STOCK_LOW,
        ).values_list('recipient__username', flat=True))

    def test_regle_stock_low_vers_commercial_respectee(self):
        # APAR72 — une règle de routage « stock_low → X » fait notifier X, et
        # ni l'admin ni le responsable (repli historique) de la société.
        User.objects.create_user(
            username='zstk1-admin', password='x', company=self.company,
            role_legacy='admin')
        commercial = User.objects.create_user(
            username='zstk1-commercial', password='x', company=self.company,
            role_legacy='normal')
        NotificationRoutingRule.objects.create(
            company=self.company, event_type=EventType.STOCK_LOW,
            target_user=commercial, enabled=True)
        self._produit_sous_seuil()
        recompute_reordering_task()
        self.assertEqual(self._destinataires(), {'zstk1-commercial'})

    def test_sans_regle_seul_le_directeur_est_notifie(self):
        # NT-06 — sans règle, le Directeur ; plus tous les responsables.
        User.objects.create_user(
            username='zstk1-admin', password='x', company=self.company,
            role_legacy='admin')
        self._produit_sous_seuil()
        recompute_reordering_task()
        self.assertEqual(self._destinataires(), {'zstk1-admin'})

    def test_destinataires_internes_jamais_portail(self):
        # ASOC30 — un Directeur à rôle fin (sans ``role_legacy`` manager) est
        # notifié ; un compte portail actif ne l'est jamais (plus de repli
        # « tous les actifs »).
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        directeur = Role.objects.create(
            company=self.company, nom='Directeur ASOC30',
            permissions=['roles_gerer'])
        User.objects.create_user(
            username='zstk1-directeur', password='x', company=self.company,
            role=directeur, role_legacy='normal')
        User.objects.create_user(
            username='zstk1-portail', password='x', company=self.company,
            role_legacy='normal', portee=User.PORTEE_PORTAIL_CLIENT)
        self._produit_sous_seuil()
        recompute_reordering_task()
        self.assertEqual(self._destinataires(), {'zstk1-directeur'})

    def test_aucun_bcf_cree_automatiquement(self):
        Produit.objects.create(
            company=self.company, nom='Onduleur ZSTK1', sku='OND-ZSTK1',
            prix_vente=Decimal('2000'), quantite_stock=0, seuil_alerte=5)
        recompute_reordering_task()
        self.assertEqual(
            BonCommandeFournisseur.objects.filter(
                company=self.company).count(), 0)


class TestMultiTenant(Zstk1Base):
    def test_societes_isolees(self):
        autre = _company('zstk1-autre')
        _user(autre, 'zstk1-autre-user')
        Produit.objects.create(
            company=self.company, nom='Panneau ZSTK1', sku='PAN-ZSTK1',
            prix_vente=Decimal('2000'), quantite_stock=1, seuil_alerte=10)
        # `autre` n'a aucun produit sous seuil.
        result = recompute_reordering_task()
        self.assertEqual(result[self.company.id], 1)
        self.assertEqual(result[autre.id], 0)
        self.assertEqual(
            Notification.objects.filter(company=autre).count(), 0)
