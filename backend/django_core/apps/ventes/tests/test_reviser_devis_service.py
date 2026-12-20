"""QJR521 (Groupe QJR5, D-QJR5-2) — « Réviser » passe par UN service de
domaine verrouillé (``domain/cycle_vie.reviser_devis``) : une seule V+1,
jamais de fourche, jamais de réactivation, trace au chatter.

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_reviser_devis_service"
"""
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.roles.models import Role
from apps.stock.models import Produit
from apps.ventes.models import Devis, DevisActivity, LigneDevis
from authentication.models import Company

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class ReviserDevisService(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='QJR521 Co', slug='qjr521-co')
        self.user = User.objects.create_user(
            username='qjr521_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = _api(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='QJR521',
            email='qjr521@example.test', telephone='+212600005210')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau Canadien Solar 710W',
            sku='QJR521-PV', prix_vente=Decimal('1000'),
            prix_achat=Decimal('700'), quantite_stock=100)
        self.n = 0

    def _devis(self, statut=Devis.Statut.ENVOYE, auteur=None):
        self.n += 1
        # Références espacées de 10 : « Réviser » numérote la v2 au plus haut
        # numéro utilisé + 1 (core.numbering) ; des références manuelles
        # consécutives entreraient en collision avec elle.
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-521{self.n}0',
            client=self.client_obj, statut=statut, taux_tva=Decimal('20'),
            created_by=auteur or self.user)
        LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation=self.produit.nom,
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        return devis

    def _post(self, devis, api=None):
        return (api or self.api).post(
            f'/api/django/ventes/devis/{devis.id}/reviser/')

    def _v2_de(self, v1):
        return Devis.objects.filter(version_parent=v1)

    def test_double_post_une_seule_v2(self):
        v1 = self._devis()
        r1 = self._post(v1)
        self.assertEqual(r1.status_code, 201, r1.content)
        r2 = self._post(v1)
        self.assertEqual(r2.status_code, 409, r2.content)
        self.assertIn(r1.data['reference'], r2.data['detail'])
        self.assertEqual(self._v2_de(v1).count(), 1)
        v1.refresh_from_db()
        self.assertEqual(v1.superseded_by_id, r1.data['id'])

    def test_brouillon_refuse(self):
        v1 = self._devis(Devis.Statut.BROUILLON)
        r = self._post(v1)
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('brouillon', r.data['detail'].lower())
        self.assertFalse(self._v2_de(v1).exists())
        v1.refresh_from_db()
        self.assertTrue(v1.is_active)

    def test_accepte_refuse_expire_revisables(self):
        for statut in (Devis.Statut.ACCEPTE, Devis.Statut.REFUSE,
                       Devis.Statut.EXPIRE):
            with self.subTest(statut=statut):
                v1 = self._devis(statut)
                r = self._post(v1)
                self.assertEqual(r.status_code, 201, r.content)
                v1.refresh_from_db()
                # Le statut de v1 n'est JAMAIS écrit (règle #4).
                self.assertEqual(v1.statut, statut)
                self.assertFalse(v1.is_active)

    def test_exception_apres_cloner_rien_ne_reste(self):
        from apps.ventes.domain.revision import reviser_devis
        v1 = self._devis()
        nb_avant = Devis.objects.count()
        with patch('apps.ventes.activity.log_devis_note',
                   side_effect=RuntimeError('panne')):
            with self.assertRaises(RuntimeError):
                reviser_devis(v1, user=self.user)
        v1.refresh_from_db()
        self.assertTrue(v1.is_active)
        self.assertIsNone(v1.superseded_by_id)
        self.assertEqual(Devis.objects.count(), nb_avant)
        self.assertFalse(self._v2_de(v1).exists())

    def test_chatter_v1_et_v2(self):
        v1 = self._devis()
        r = self._post(v1)
        self.assertEqual(r.status_code, 201, r.content)
        v2 = Devis.objects.get(pk=r.data['id'])
        corps_v1 = ' '.join(DevisActivity.objects.filter(devis=v1)
                            .values_list('body', flat=True))
        corps_v2 = ' '.join(DevisActivity.objects.filter(devis=v2)
                            .values_list('body', flat=True))
        self.assertIn(f'Remplacé par {v2.reference} (révision)', corps_v1)
        self.assertIn(f'Révision de {v1.reference}', corps_v2)

    def test_reactivation_refusee(self):
        v1 = self._devis()
        self.assertEqual(self._post(v1).status_code, 201)
        r = self.api.patch(f'/api/django/ventes/devis/{v1.id}/',
                           {'is_active': True}, format='json')
        # CI #997 (3) — corps conforme, état refusé : 409, plus 400.
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('is_active', r.data)
        v1.refresh_from_db()
        self.assertFalse(v1.is_active)

    def test_permissions_commercial_201_lecture_seule_403(self):
        commercial = User.objects.create_user(
            username='qjr521_com', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Commercial',
                permissions=['ventes_voir', 'ventes_creer']))
        lecteur = User.objects.create_user(
            username='qjr521_ro', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Lecture',
                permissions=['ventes_voir']))
        self.assertEqual(
            self._post(self._devis(auteur=commercial),
                       api=_api(commercial)).status_code, 201)
        v1 = self._devis(auteur=lecteur)
        self.assertEqual(self._post(v1, api=_api(lecteur)).status_code, 403)
        v1.refresh_from_db()
        self.assertTrue(v1.is_active)

    def test_vnt24_meme_409_successeur_tete_pour_les_quatre_gestes(self):
        """VNT24 — V1 → V2 → V3 : un geste sur V2 (ou V1) rend LA forme 409
        ``{detail, code: version_remplacee, successeur: {id, reference}}``
        où ``successeur`` est la TÊTE (V3), jamais le successeur direct."""
        v1 = self._devis()
        r = self._post(v1)
        self.assertEqual(r.status_code, 201, r.content)
        v2 = Devis.objects.get(pk=r.data['id'])
        Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ENVOYE)
        r = self._post(v2)
        self.assertEqual(r.status_code, 201, r.content)
        v3 = Devis.objects.get(pk=r.data['id'])
        tete = {'id': v3.id, 'reference': v3.reference}
        for version in (v1, v2):
            for action, corps in (('accepter', {'nom': 'Client'}),
                                  ('reviser', None), ('refuser', None),
                                  ('share-link', {'envoi': True})):
                with self.subTest(version=version.version, action=action):
                    r = self.api.post(
                        f'/api/django/ventes/devis/{version.id}/{action}/',
                        corps or {}, format='json')
                    self.assertEqual(r.status_code, 409, r.content)
                    corps_409 = r.json()
                    self.assertEqual(corps_409['code'], 'version_remplacee')
                    self.assertEqual(corps_409['successeur'], tete)
                    self.assertIn(v3.reference, corps_409['detail'])
        for version in (v1, v2):
            version.refresh_from_db()
            self.assertFalse(version.is_active)
            self.assertNotEqual(version.statut, Devis.Statut.ACCEPTE)

    def test_vnt24_brouillon_porte_un_code(self):
        r = self._post(self._devis(Devis.Statut.BROUILLON))
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.data['code'], 'brouillon')

    # ── VNT55 (D-ADEV-1) — abandonner la révision réactive la V1 acceptée ──

    def _v1_acceptee_et_v2(self):
        from apps.ventes.models import BonCommande
        v1 = self._devis(Devis.Statut.ACCEPTE)
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-{MONTH}-5210', devis=v1,
            client=self.client_obj, statut=BonCommande.Statut.EN_ATTENTE)
        r = self._post(v1)
        self.assertEqual(r.status_code, 201, r.content)
        return v1, Devis.objects.get(pk=r.data['id']), bc

    def _assert_v1_reactivee(self, v1, bc):
        v1.refresh_from_db()
        self.assertTrue(v1.is_active)
        self.assertIsNone(v1.superseded_by_id)
        self.assertEqual(v1.statut, Devis.Statut.ACCEPTE)
        bc.refresh_from_db()
        self.assertEqual(bc.devis_id, v1.pk)
        self.assertTrue(DevisActivity.objects.filter(
            devis=v1, body__contains='révision abandonnée').exists())
        # Révisable à nouveau.
        self.assertEqual(self._post(v1).status_code, 201)

    def test_vnt55_suppression_du_brouillon_v2_reactive_v1(self):
        admin = User.objects.create_user(
            username='qjr521_admin', password='x', role_legacy='admin',
            company=self.company)
        v1, v2, bc = self._v1_acceptee_et_v2()
        r = _api(admin).delete(f'/api/django/ventes/devis/{v2.id}/')
        self.assertEqual(r.status_code, 204, r.content)
        self.assertFalse(Devis.objects.filter(pk=v2.pk).exists())
        self._assert_v1_reactivee(v1, bc)

    def test_abandon_emet_revision_abandonnee_avant_suppression(self):
        """ACON41 — DELETE, archivage et refus d'une V2 émettent chacun UN
        ``revision_abandonnee`` (ancien = V2, reactivees = [V1]), reçu V2
        ENCORE en base ; un abonné qui lève ne bloque pas l'abandon."""
        from core.events import revision_abandonnee

        recus = []

        def recepteur(sender, ancien, reactivees, user, **kwargs):
            recus.append((ancien.pk, [v.pk for v in reactivees],
                          Devis.objects.filter(pk=ancien.pk).exists()))

        def en_echec(sender, **kwargs):
            raise RuntimeError('abonné cassé')

        revision_abandonnee.connect(recepteur, dispatch_uid='acon41_test')
        revision_abandonnee.connect(en_echec, dispatch_uid='acon41_echec')
        self.addCleanup(revision_abandonnee.disconnect,
                        dispatch_uid='acon41_test')
        self.addCleanup(revision_abandonnee.disconnect,
                        dispatch_uid='acon41_echec')
        admin = User.objects.create_user(
            username='acon41_admin', password='x', role_legacy='admin',
            company=self.company)
        v1, v2, bc = self._v1_acceptee_et_v2()
        r = _api(admin).delete(f'/api/django/ventes/devis/{v2.id}/')
        self.assertEqual(r.status_code, 204, r.content)
        self.assertEqual(recus, [(v2.pk, [v1.pk], True)])
        self._assert_v1_reactivee(v1, bc)

    def test_vnt55_archivage_de_la_v2_reactive_v1(self):
        v1, v2, bc = self._v1_acceptee_et_v2()
        r = self.api.patch(f'/api/django/ventes/devis/{v2.id}/',
                           {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self._assert_v1_reactivee(v1, bc)

    # ── ADEV16 — le retrait d'une version garde toujours une version active ──

    def _admin(self):
        return _api(User.objects.create_user(
            username='adev16_admin', password='x', role_legacy='admin',
            company=self.company))

    def _chaine_v1_acceptee_v2_envoyee_v3(self):
        v1, v2, _bc = self._v1_acceptee_et_v2()
        Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ENVOYE)
        v2.refresh_from_db()
        r = self._post(v2)
        self.assertEqual(r.status_code, 201, r.content)
        return v1, v2, Devis.objects.get(pk=r.data['id'])

    def _assert_v2_tete_v1_vendue(self, v1, v2):
        v1.refresh_from_db()
        v2.refresh_from_db()
        self.assertTrue(v2.is_active)
        self.assertIsNone(v2.superseded_by_id)
        self.assertEqual(v2.statut, Devis.Statut.ENVOYE)
        self.assertEqual(v1.superseded_by_id, v2.pk)
        self.assertEqual(self._post(v2).status_code, 201)

    def test_adev16_suppression_v3_rend_la_tete_a_la_v2_envoyee(self):
        v1, v2, v3 = self._chaine_v1_acceptee_v2_envoyee_v3()
        r = self._admin().delete(f'/api/django/ventes/devis/{v3.id}/')
        self.assertEqual(r.status_code, 204, r.content)
        self._assert_v2_tete_v1_vendue(v1, v2)

    def test_adev16_archivage_v3_rend_la_tete_a_la_v2_envoyee(self):
        v1, v2, v3 = self._chaine_v1_acceptee_v2_envoyee_v3()
        r = self.api.patch(f'/api/django/ventes/devis/{v3.id}/',
                           {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self._assert_v2_tete_v1_vendue(v1, v2)

    def test_adev16_v1_envoyee_retrouvee_apres_suppression_de_sa_v2(self):
        v1 = self._devis(Devis.Statut.ENVOYE)
        r = self._post(v1)
        self.assertEqual(r.status_code, 201, r.content)
        r = self._admin().delete(f"/api/django/ventes/devis/{r.data['id']}/")
        self.assertEqual(r.status_code, 204, r.content)
        v1.refresh_from_db()
        self.assertTrue(v1.is_active)
        self.assertEqual(v1.statut, Devis.Statut.ENVOYE)
        self.assertTrue(DevisActivity.objects.filter(
            devis=v1, body__contains='révision abandonnée').exists())

    def test_adev16_archivage_et_reactivation_dans_la_meme_transaction(self):
        _v1, v2, _bc = self._v1_acceptee_et_v2()
        api = _api(self.user)
        api.raise_request_exception = False
        with patch('apps.ventes.domain.revision.abandonner_revision',
                   side_effect=RuntimeError('panne')):
            r = api.patch(f'/api/django/ventes/devis/{v2.id}/',
                          {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 500, r.content)
        v2.refresh_from_db()
        self.assertTrue(v2.is_active)

    # ── VNT56 — les jumeaux refus et expiration d'une V2 non acceptée ──────

    def _v2_envoyee(self):
        v1, v2, bc = self._v1_acceptee_et_v2()
        Devis.objects.filter(pk=v2.pk).update(statut=Devis.Statut.ENVOYE)
        v2.refresh_from_db()
        return v1, v2, bc

    def test_vnt56_refus_de_la_v2_reactive_v1(self):
        v1, v2, bc = self._v2_envoyee()
        r = self.api.post(f'/api/django/ventes/devis/{v2.id}/refuser/',
                          {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self._assert_v1_reactivee(v1, bc)

    def test_vnt56_expiration_de_la_v2_reactive_v1(self):
        import datetime
        from apps.ventes.domain.recouvrement import expire_stale_devis
        v1, v2, bc = self._v2_envoyee()
        Devis.objects.filter(pk=v2.pk).update(
            date_validite=datetime.date(2020, 1, 1))
        expire_stale_devis()
        v2.refresh_from_db()
        self.assertEqual(v2.statut, Devis.Statut.EXPIRE)
        self._assert_v1_reactivee(v1, bc)

    # ── VNT60 — POST prix-negocie / avenant/demander-signature ─────────────

    def _api_role(self, nom, permissions):
        role = Role.objects.create(
            company=self.company, nom=nom, permissions=list(permissions))
        return _api(User.objects.create_user(
            username=f'vnt60_{nom.split()[0].lower()}', password='x',
            role=role, role_legacy='normal', company=self.company))

    def _prix_negocie(self, devis, api=None, **corps):
        return (api or self.api).post(
            f'/api/django/ventes/devis/{devis.id}/prix-negocie/', corps,
            format='json')

    def test_vnt60_commercial_et_technicien_responsable_403(self):
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, TECHNICIEN_RESP_PERMISSIONS)
        v1 = self._devis(Devis.Statut.ACCEPTE)
        for nom, perms in (('Commercial VNT60', COMMERCIAL_PERMISSIONS),
                           ('Technicien responsable VNT60',
                            TECHNICIEN_RESP_PERMISSIONS)):
            with self.subTest(role=nom):
                r = self._prix_negocie(v1, api=self._api_role(nom, perms),
                                       prix_ttc='10800', mode='apercu')
                self.assertEqual(r.status_code, 403, r.content)
        v1.refresh_from_db()
        self.assertTrue(v1.is_active)

    def test_vnt60_responsable_apercu_200_appliquer_201(self):
        v1 = self._devis(Devis.Statut.ACCEPTE)
        r = self._prix_negocie(v1, prix_ttc='10800', mode='apercu')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['remise_pct'], '10.00')
        self.assertEqual(r.data['devis_v2']['id'], None)
        self.assertNotIn('_remise', r.data)
        self.assertFalse(self._v2_de(v1).exists())
        r = self._prix_negocie(v1, prix_ttc='10800', mode='appliquer')
        self.assertEqual(r.status_code, 201, r.content)
        v2 = Devis.objects.get(pk=r.data['devis_v2']['id'])
        self.assertEqual(v2.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(v2.remise_globale, Decimal('10.00'))
        # Double clic : 409 au format de VNT24 (successeur).
        r = self._prix_negocie(v1, prix_ttc='10800', mode='appliquer')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.data['code'], 'version_remplacee')
        self.assertEqual(r.data['successeur']['id'], v2.pk)

    def test_vnt60_corps_publie_400_et_refus_du_devis_409(self):
        """ENF11 — forme du corps = schéma publié (400) ; un corps conforme
        que le devis refuse (prix non rond / supérieur au prix actuel) = 409
        au même corps ``{detail, code}``."""
        v1 = self._devis(Devis.Statut.ACCEPTE)
        for corps in ({}, {'prix_ttc': ''}, {'prix_ttc': 'abc'},
                      {'prix_ttc': '0'}, {'remise_pct': '101'},
                      {'prix_ttc': '10800', 'remise_pct': '10'},
                      {'prix_ttc': '10800', 'mode': 'autre'},
                      {'prix_ttc': 10800}):
            with self.subTest(corps=corps):
                r = self._prix_negocie(v1, **corps)
                self.assertEqual(r.status_code, 400, r.content)
        for corps, code in (({'prix_ttc': '10850'}, 'prix_non_rond'),
                            ({'prix_ttc': '99999900'}, 'prix_superieur')):
            with self.subTest(code=code):
                r = self._prix_negocie(v1, mode='apercu', **corps)
                self.assertEqual(r.status_code, 409, r.content)
                self.assertEqual(r.data['code'], code)
        self.assertFalse(self._v2_de(v1).exists())

    def test_vnt60_demander_signature_deux_fois_une_tache_meme_lien(self):
        from apps.crm.models import Lead
        from apps.crm.receivers_cadence import LIBELLE_FAIRE_SIGNER_AVENANT
        lead = Lead.objects.create(company=self.company, nom='Lead VNT60')
        v1 = self._devis(Devis.Statut.ACCEPTE)
        Devis.objects.filter(pk=v1.pk).update(lead=lead)
        r = self._prix_negocie(v1, prix_ttc='10800', mode='appliquer')
        self.assertEqual(r.status_code, 201, r.content)
        url = (f"/api/django/ventes/devis/{r.data['devis_v2']['id']}/"
               'avenant/demander-signature/')
        r1 = self.api.post(url, {}, format='json')
        r2 = self.api.post(url, {}, format='json')
        self.assertEqual(r1.status_code, 200, r1.content)
        self.assertEqual(r2.status_code, 200, r2.content)
        self.assertEqual(r1.data['share_link'], r2.data['share_link'])
        self.assertIn('/proposition/', r1.data['share_link'])
        self.assertEqual(r1.data['tache_id'], r2.data['tache_id'])
        self.assertEqual(lead.relance_etapes.filter(
            libelle=LIBELLE_FAIRE_SIGNER_AVENANT).count(), 1)
        # Un devis qui n'est pas un avenant : 409, aucune tâche.
        r = self.api.post(
            f'/api/django/ventes/devis/{v1.id}/avenant/demander-signature/',
            {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)


class R282EcartInclinaisonRevision(TestCase):
    """R28-2 — mesuré sur la base de test : une V2 révisée d'un devis calculé
    AVANT le 03/12/2026 (bloc sans angle rangé : 30° supposés) est recalculée à
    20° (règle du jour) ; c'est TOUT l'écart de production (même niveau de
    règles, même configuration, angle forcé à 30° ⇒ chiffres identiques). Aucun
    chiffre ne change : l'écran de la V2 le DIT en une phrase servie ici."""

    LIGNES = (('Panneau Canadien Solar 710W', '8', '1166.67'),
              ('Onduleur hybride Deye 5kW Monophasé', '1', '17000.00'),
              ('Batterie Dyness 5 kWh', '1', '16000.00'), ('Installation', '1', '4000.00'))

    def setUp(self):
        from apps.crm.models import Lead
        from apps.parametres import pvgis_profils
        reseau = patch.object(pvgis_profils, '_appel_pvgis', return_value=None)
        reseau.start()
        self.addCleanup(reseau.stop)
        self.company = Company.objects.create(nom='R282 Co', slug='r282-co')
        self.user = User.objects.create_user(username='r282_resp', password='x', role_legacy='responsable',
                                             company=self.company)
        self.api = _api(self.user)
        client = Client.objects.create(company=self.company, nom='Client', prenom='R282')
        self.lead = Lead.objects.create(company=self.company, nom='Lead', prenom='R282', telephone='+212600002820',
                                        ville='Casablanca', facture_hiver=1800, ete_differente=False)
        self.v1 = Devis.objects.create(company=self.company, reference=f'DEV-{MONTH}-28210', client=client,
                                       lead=self.lead, statut=Devis.Statut.BROUILLON, taux_tva=Decimal('20'),
                                       mode_installation='residentiel', etude_params={'scenario': 'Avec batterie'})
        for i, (nom, q, pu) in enumerate(self.LIGNES):
            p = Produit.objects.create(company=self.company, nom=nom, sku=f'R282-{i}', prix_vente=Decimal(pu),
                                       quantite_stock=50)
            LigneDevis.objects.create(devis=self.v1, produit=p, designation=nom, quantite=Decimal(q),
                                      prix_unitaire=Decimal(pu), remise=Decimal('0'))

    def _envoyer_v1(self, *, angle, bloc_avant_le_0312):
        """La V1 calculée à ``angle``, envoyée le 20/11/2026 au niveau 14 ; un bloc
        d'avant le 03/12 ne range aucun angle."""
        from datetime import datetime, timezone as tz
        from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
        with patch('apps.ventes.domain.inclinaison_residentielle.plan_du_devis',
                   return_value={'angle_deg': angle, 'source': 'supposee'}):
            rafraichir_etudes_du_devis(self.v1, force=True)
        ep = Devis.objects.get(pk=self.v1.pk).etude_params
        if bloc_avant_le_0312:
            ep['etude_horaire'].pop('inclinaison_deg')
            ep['etude_horaire'].pop('inclinaison_source', None)
        Devis.objects.filter(pk=self.v1.pk).update(etude_params=ep, statut=Devis.Statut.ENVOYE, regles_calcul=14,
                                                   date_envoi=datetime(2026, 11, 20, 10, tzinfo=tz.utc))
        return Devis.objects.get(pk=self.v1.pk).etude_params

    def _reviser(self):
        r = self.api.post(f'/api/django/ventes/devis/{self.v1.id}/reviser/')
        self.assertEqual(r.status_code, 201, r.content)
        return Devis.objects.get(version_parent=self.v1)

    def _phrase(self, devis):
        r = self.api.get(f'/api/django/ventes/devis/{devis.id}/')
        self.assertEqual(r.status_code, 200, r.content)
        return r.data['ecart_inclinaison_revision']

    def test_v2_dit_l_inclinaison_de_chaque_calcul_et_la_v1_garde_ses_chiffres(self):
        ep_v1 = self._envoyer_v1(angle=30, bloc_avant_le_0312=True)
        v2 = self._reviser()
        prod = lambda d: d.etude_params['etude_horaire']['annuel']['production_kwh']  # noqa: E731
        self.assertLess(prod(v2), prod(Devis.objects.get(pk=self.v1.pk)))  # l'écart mesuré existe
        phrase = self._phrase(v2)
        self.assertEqual(phrase, (
            'Production de cette version calculée à 20° (inclinaison supposée, règle en vigueur depuis le '
            f'3 décembre 2026) ; le devis {self.v1.reference} garde son calcul d’origine à 30° (inclinaison '
            'supposée avant le 3 décembre 2026) : à matériel égal, la production diffère pour cette raison.'))
        self.assertNotIn('inclinaison_deg', phrase)
        self.assertEqual(self._phrase(self.v1), '')  # aucune version précédente
        # La V1 envoyée garde ses chiffres, et un changement de statut seul ne les réécrit pas.
        self.assertEqual(Devis.objects.get(pk=self.v1.pk).etude_params, ep_v1)
        Devis.objects.filter(pk=self.v1.pk).update(statut=Devis.Statut.ACCEPTE)
        self.assertEqual(self._phrase(v2).split(' ; ')[1], phrase.split(' ; ')[1])
        self.assertEqual(Devis.objects.get(pk=self.v1.pk).etude_params, ep_v1)
        # La liste (forme légère) ne porte pas la phrase : aucune requête par ligne.
        r = self.api.get('/api/django/ventes/devis/')
        self.assertNotIn('ecart_inclinaison_revision', r.data['results'][0])

    def test_meme_angle_range_aucune_phrase(self):
        self._envoyer_v1(angle=20, bloc_avant_le_0312=False)
        self.assertEqual(self._phrase(self._reviser()), '')

    def test_commercial_hors_champ_aucune_phrase(self):
        self._envoyer_v1(angle=30, bloc_avant_le_0312=True)
        v2 = self._reviser()
        Devis.objects.filter(pk__in=[self.v1.pk, v2.pk]).update(mode_installation='commercial')
        self.assertEqual(self._phrase(v2), '')
