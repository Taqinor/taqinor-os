"""Tests YDOCF2 — un devis figé (accepté/refusé/expiré) n'est plus librement
éditable : PATCH direct refusé sur DevisViewSet et LigneDevisViewSet, sauf
désactivation (is_active=False, révision superseded). Un devis brouillon reste
librement éditable (non-régression)."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.stock.models import Produit
from core.conflit_etat import ConflitEtat
from apps.ventes.models import Devis, LigneDevis

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


def make_company(slug='ydocf2-co', nom='YDOCF2 Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class TestDevisFreezeOnUpdate(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='ydocf2_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='F2',
            email='ydocf2@example.com', telephone='+212600000002')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='YDOCF2-P',
            prix_vente=Decimal('1000'), prix_achat=Decimal('700'),
            quantite_stock=100)

    def _devis(self, num, statut):
        return Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-{9000 + num}',
            client=self.client_obj, statut=statut, taux_tva=Decimal('20'))

    def test_patch_accepted_devis_rejected(self):
        devis = self._devis(1, Devis.Statut.ACCEPTE)
        r = self.api.patch(
            f'/api/django/ventes/devis/{devis.id}/', {'note': 'edit'},
            format='json')
        self.assertEqual(r.status_code, 409, r.data)
        # CI #997 — refus d'ÉTAT (corps conforme) : 409, corps {statut} gardé.
        self.assertIn('Devis figé', str(r.data['statut']))
        r = self.api.put(
            f'/api/django/ventes/devis/{devis.id}/', {'note': 'edit'},
            format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('statut', r.data)
        devis.refresh_from_db()
        self.assertNotEqual(devis.note, 'edit')

    def test_patch_refused_devis_rejected(self):
        devis = self._devis(2, Devis.Statut.REFUSE)
        r = self.api.patch(
            f'/api/django/ventes/devis/{devis.id}/', {'note': 'edit'},
            format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_patch_expired_devis_rejected(self):
        devis = self._devis(3, Devis.Statut.EXPIRE)
        r = self.api.patch(
            f'/api/django/ventes/devis/{devis.id}/', {'note': 'edit'},
            format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_patch_draft_devis_still_editable(self):
        devis = self._devis(4, Devis.Statut.BROUILLON)
        r = self.api.patch(
            f'/api/django/ventes/devis/{devis.id}/', {'note': 'edit ok'},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        devis.refresh_from_db()
        self.assertEqual(devis.note, 'edit ok')

    def test_desactiver_un_accepte_refuse_409(self):
        """ASUP54 — un accepté ne sort du CA signé que par révision (le
        service désactive la V1) : le PATCH ``is_active=false`` est refusé ;
        un envoyé se désactive comme avant."""
        devis = self._devis(5, Devis.Statut.ACCEPTE)
        r = self.api.patch(
            f'/api/django/ventes/devis/{devis.id}/', {'is_active': False},
            format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['is_active'],
                         'Devis accepté : il ne se désactive pas — révisez-le.')
        devis.refresh_from_db()
        self.assertTrue(devis.is_active)
        envoye = self._devis(10, Devis.Statut.ENVOYE)
        r = self.api.patch(
            f'/api/django/ventes/devis/{envoye.id}/', {'is_active': False},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        envoye.refresh_from_db()
        self.assertFalse(envoye.is_active)

    def test_patch_ligne_of_accepted_devis_rejected(self):
        devis = self._devis(6, Devis.Statut.ACCEPTE)
        ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        r = self.api.patch(
            f'/api/django/ventes/devis-lignes/{ligne.id}/',
            {'quantite': '2'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite, Decimal('1'))

    def test_patch_ligne_of_draft_devis_still_editable(self):
        devis = self._devis(7, Devis.Statut.BROUILLON)
        ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        r = self.api.patch(
            f'/api/django/ventes/devis-lignes/{ligne.id}/',
            {'quantite': '3'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite, Decimal('3'))

    def test_create_ligne_on_accepted_devis_rejected(self):
        devis = self._devis(8, Devis.Statut.ACCEPTE)
        r = self.api.post(
            '/api/django/ventes/devis-lignes/',
            {'devis': devis.id, 'produit': self.produit.id,
             'designation': 'Extra', 'quantite': '1',
             'prix_unitaire': '1000', 'remise': '0'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_delete_ligne_of_accepted_devis_rejected(self):
        devis = self._devis(9, Devis.Statut.ACCEPTE)
        ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        r = self.api.delete(f'/api/django/ventes/devis-lignes/{ligne.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(LigneDevis.objects.filter(id=ligne.id).exists())


# ── Passe-outre du directeur (règle fondateur du 03/12/2026) ───────────────
#
# Le gel d'un devis ACTIF accepté / refusé / expiré reste la règle de l'équipe
# (les tests ci-dessus, inchangés). Le Directeur reçoit le même refus, marqué
# ``passe_outre`` ; rejoué avec l'en-tête, le geste passe sur place et laisse
# UNE ligne « Passe-outre du directeur » au journal d'activité.

ENTETE_PASSE_OUTRE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


def make_directeur(company, username):
    """Directeur : rôle fin portant ``DIRECTEUR_PERMISSIONS`` (dont
    ``journal_activite_voir``), comme ``tests_aud326_cloture_gelee``."""
    from apps.roles.models import Role
    from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
    role = Role.objects.create(
        company=company, nom=f'Directeur {username}', est_systeme=True,
        permissions=list(DIRECTEUR_PERMISSIONS))
    u = User.objects.create_user(username=username, password='x',
                                 company=company)
    u.role = role
    u.save(update_fields=['role'])
    return u


def make_administrateur(company, username):
    """Administrateur : palier admin (``roles_gerer``, ``ventes_supprimer``)
    SANS ``journal_activite_voir`` — il n'est PAS Directeur."""
    from apps.roles.models import Role
    from apps.roles.permissions_registre import ADMIN_PERMISSIONS
    role = Role.objects.create(
        company=company, nom=f'Administrateur {username}', est_systeme=True,
        permissions=list(ADMIN_PERMISSIONS))
    u = User.objects.create_user(username=username, password='x',
                                 company=company)
    u.role = role
    u.save(update_fields=['role'])
    return u


def lignes_passe_outre(objet_id):
    from django.apps import apps as django_apps
    AuditLog = django_apps.get_model('audit', 'AuditLog')
    return AuditLog.objects.filter(
        object_id=str(objet_id),
        detail__startswith='Passe-outre du directeur')


def traces_passe_outre(devis_id):
    """``(lignes du journal, notes au fil)`` du passe-outre sur ce devis."""
    from apps.ventes.models import DevisActivity
    return (lignes_passe_outre(devis_id).count(),
            DevisActivity.objects.filter(
                devis_id=devis_id,
                body__startswith='Passe-outre du directeur').count())


class PasseOutreDirecteurDevisTests(TestCase):
    def setUp(self):
        self.company = make_company('ydocf2-po', 'YDOCF2 Passe-outre')
        self.responsable = User.objects.create_user(
            username='ydocf2_po_resp', password='x',
            role_legacy='responsable', company=self.company)
        self.directeur = make_directeur(self.company, 'ydocf2_po_dir')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='PO',
            email='ydocf2po@example.com', telephone='+212600000092')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='YDOCF2-PO-P',
            prix_vente=Decimal('1000'), prix_achat=Decimal('700'),
            quantite_stock=100)

    def _devis(self, num, statut, **extra):
        return Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-{9500 + num}',
            client=self.client_obj, statut=statut, taux_tva=Decimal('20'),
            **extra)

    def _ligne(self, devis):
        return LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))

    def test_entete_accepte_sans_entete_409_marque_pour_le_directeur_seul(self):
        devis = self._devis(1, Devis.Statut.ACCEPTE)
        url = f'/api/django/ventes/devis/{devis.id}/'
        r = auth(self.directeur).patch(url, {'note': 'x'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('Devis figé', str(r.data['detail']))
        self.assertIn('reste accepté', r.data['passe_outre_effet'])
        r = auth(self.responsable).patch(url, {'note': 'x'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertNotIn('passe_outre_effet', r.data)
        devis.refresh_from_db()
        self.assertNotEqual(devis.note, 'x')
        self.assertFalse(lignes_passe_outre(devis.id).exists())

    def test_entete_accepte_directeur_avec_entete_passe_et_journal(self):
        devis = self._devis(2, Devis.Statut.ACCEPTE)
        r = auth(self.directeur).patch(
            f'/api/django/ventes/devis/{devis.id}/', {'note': 'corrigée'},
            format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        devis.refresh_from_db()
        self.assertEqual(devis.note, 'corrigée')
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(lignes_passe_outre(devis.id).count(), 1)
        from apps.ventes.models import DevisActivity
        self.assertTrue(DevisActivity.objects.filter(
            devis=devis, body__startswith='Passe-outre du directeur').exists())

    def test_entete_accepte_responsable_avec_entete_toujours_409(self):
        devis = self._devis(3, Devis.Statut.ACCEPTE)
        r = auth(self.responsable).patch(
            f'/api/django/ventes/devis/{devis.id}/', {'note': 'x'},
            format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        devis.refresh_from_db()
        self.assertNotEqual(devis.note, 'x')
        self.assertFalse(lignes_passe_outre(devis.id).exists())

    def test_refuse_et_expire_directeur_avec_entete_passent(self):
        for num, statut in ((4, Devis.Statut.REFUSE),
                            (5, Devis.Statut.EXPIRE)):
            with self.subTest(statut=statut):
                devis = self._devis(num, statut)
                url = f'/api/django/ventes/devis/{devis.id}/'
                r = auth(self.directeur).patch(url, {'note': 'x'},
                                               format='json')
                self.assertEqual(r.status_code, 409, r.data)
                self.assertEqual(r.data['passe_outre'], 'directeur')
                r = auth(self.directeur).patch(
                    url, {'note': 'y'}, format='json', **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 200, r.data)
                devis.refresh_from_db()
                self.assertEqual((devis.note, devis.statut), ('y', statut))
                self.assertEqual(lignes_passe_outre(devis.id).count(), 1)

    def test_devis_remplace_reste_de_l_histoire(self):
        """Un devis INACTIF (remplacé, archivé) : refus jamais marqué, jamais
        franchi, en-tête ou pas."""
        devis = self._devis(6, Devis.Statut.ACCEPTE, is_active=False)
        url = f'/api/django/ventes/devis/{devis.id}/'
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = auth(self.directeur).patch(url, {'note': 'x'},
                                           format='json', **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('passe_outre', r.data)
        ligne = self._ligne(devis)
        r = auth(self.directeur).patch(
            f'/api/django/ventes/devis-lignes/{ligne.id}/',
            {'quantite': '2'}, format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertFalse(lignes_passe_outre(devis.id).exists())

    def test_ligne_accepte_quatre_cas_et_total_trace(self):
        devis = self._devis(7, Devis.Statut.ACCEPTE)
        ligne = self._ligne(devis)
        url = f'/api/django/ventes/devis-lignes/{ligne.id}/'
        r = auth(self.directeur).patch(url, {'quantite': '2'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = auth(self.responsable).patch(url, {'quantite': '2'},
                                         format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = auth(self.responsable).patch(url, {'quantite': '2'},
                                         format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite, Decimal('1'))
        r = auth(self.directeur).patch(url, {'quantite': '2'}, format='json',
                                       **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite, Decimal('2'))
        journal = lignes_passe_outre(devis.id)
        self.assertEqual(journal.count(), 1)
        changes = journal.get().changes or []
        self.assertEqual([c['field'] for c in changes], ['total_ttc'])
        self.assertNotEqual(changes[0]['old'], changes[0]['new'])

    def test_ligne_ajoutee_et_retiree_sur_accepte_avec_entete(self):
        devis = self._devis(8, Devis.Statut.ACCEPTE)
        corps = {'devis': devis.id, 'produit': self.produit.id,
                 'designation': 'Extra', 'quantite': '1',
                 'prix_unitaire': '1000', 'remise': '0'}
        r = auth(self.directeur).post('/api/django/ventes/devis-lignes/',
                                      corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = auth(self.directeur).post('/api/django/ventes/devis-lignes/',
                                      corps, format='json',
                                      **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 201, r.data)
        r = auth(self.directeur).delete(
            f'/api/django/ventes/devis-lignes/{r.data["id"]}/',
            **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertEqual(lignes_passe_outre(devis.id).count(), 2)

    def test_lots_accepte_garde_commune_des_vues(self):
        """``_refus_modifiabilite`` / ``_reponse_non_modifiable`` (geste
        LIGNES) : marqué pour le Directeur, franchi avec l'en-tête."""
        devis = self._devis(9, Devis.Statut.ACCEPTE)
        url = f'/api/django/ventes/devis/{devis.id}/lots/'
        r = auth(self.directeur).post(url, {'nom_lot': 'Lot A'},
                                      format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertTrue(r.data['revision_possible'])
        r = auth(self.responsable).post(url, {'nom_lot': 'Lot A'},
                                        format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = auth(self.directeur).post(url, {'nom_lot': 'Lot A'},
                                      format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(lignes_passe_outre(devis.id).count(), 1)

    def test_etude_params_accepte_avec_entete(self):
        devis = self._devis(10, Devis.Statut.ACCEPTE)
        url = f'/api/django/ventes/devis/{devis.id}/etude-params/'
        r = auth(self.directeur).patch(url, {'recommended_option': 'Sans batterie'},
                                       format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = auth(self.directeur).patch(url, {'recommended_option': 'Sans batterie'},
                                       format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(lignes_passe_outre(devis.id).count(), 1)

    def test_signe_electroniquement_ferme_a_tous_chaque_geste(self):
        """Un devis SIGNÉ ÉLECTRONIQUEMENT ne se corrige par personne : le
        Directeur avec l'en-tête reçoit, sur chaque geste que le gel par
        statut lui ouvre ailleurs, un 409 non marqué qui dit pourquoi."""
        from apps.ventes.models import DevisSignature
        devis = self._devis(11, Devis.Statut.ACCEPTE)
        ligne = self._ligne(devis)
        DevisSignature.objects.create(
            company=self.company, devis=devis, signataire_nom='Signataire',
            consentement_explicite=True, signed_at=timezone.now())
        api = auth(self.directeur)
        base = f'/api/django/ventes/devis/{devis.id}/'
        url_ligne = f'/api/django/ventes/devis-lignes/{ligne.id}/'
        gestes = (
            ('entete', 'patch', base, {'note': 'x'}),
            ('ligne modifiée', 'patch', url_ligne, {'quantite': '2'}),
            ('ligne ajoutée', 'post', '/api/django/ventes/devis-lignes/', {
                'devis': devis.id, 'produit': self.produit.id,
                'designation': 'Panneau', 'quantite': '1',
                'prix_unitaire': '1000'}),
            ('ligne supprimée', 'delete', url_ligne, None),
            ('lots', 'post', f'{base}lots/', {'nom_lot': 'Lot A'}),
            ('remplacer les lignes', 'post', f'{base}replace-lines/',
             {'lignes': []}),
            ('etude-params', 'patch', f'{base}etude-params/',
             {'recommended_option': 'Sans batterie'}),
            ('surcharges', 'patch', f'{base}overrides/', {}),
            ('BOQ électrique', 'post', f'{base}ajouter-boq-electrique/', {}),
            ('étude électrique', 'post', f'{base}conception-electrique/', {}),
            ('simuler', 'post', f'{base}simuler/', {}),
            ('image de toit', 'post', f'{base}roof-image/', {}),
            ('taille (config)', 'patch', f'{base}offres-tailles/config/',
             {'cle': 'recommande', 'nb_panneaux': 21}),
            ('taille (régénérer)', 'post',
             f'{base}offres-tailles/regenerer/', {}),
            ('taille (appliquer)', 'post',
             f'{base}offres-tailles/appliquer/', {'cle': 'recommande'}),
            ('dérive (ré-appliquer)', 'post', f'{base}reappliquer-lead/', {}),
            ('dérive (acquitter)', 'post', f'{base}acquitter-derive/', {}),
        )
        for nom, methode, url, corps in gestes:
            with self.subTest(geste=nom):
                r = getattr(api, methode)(
                    url, corps, format='json', **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 409,
                                 (nom, getattr(r, 'data', None)))
                corps_refus = str(getattr(r, 'data', None) or r.content)
                self.assertIn('signé électroniquement', corps_refus)
                self.assertNotIn('passe_outre', corps_refus)
        with self.subTest(geste='suppression'):
            r = api.delete(base, **ENTETE_PASSE_OUTRE)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('passe_outre', r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite, Decimal('1'))
        self.assertEqual(devis.lignes.count(), 1)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertNotEqual(devis.note, 'x')
        self.assertFalse(lignes_passe_outre(devis.id).exists())

    # ── D3 (relecture du lot 5) : accepté au bureau ≠ signé par le client ───

    def test_accepte_au_bureau_reste_modifiable_par_le_directeur(self):
        """« Accepter » au bureau écrit une trace SANS consentement : ce n'est
        pas une signature électronique, le Directeur passe toujours outre."""
        from apps.ventes.models import DevisSignature
        devis = self._devis(18, Devis.Statut.ENVOYE)
        self._ligne(devis)
        url = f'/api/django/ventes/devis/{devis.id}/'
        r = auth(self.directeur).post(
            f'{url}accepter/', {'nom': 'M. Bennani', 'date': '2026-06-10'},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # Témoin : la trace existe bien, sans consentement électronique.
        trace = DevisSignature.objects.get(devis=devis)
        self.assertFalse(trace.consentement_explicite)
        self.assertFalse(trace.consent_esign)
        servi = auth(self.directeur).get(url).data
        self.assertIs(servi['gel_par_statut'], True)
        self.assertNotIn('signé électroniquement',
                         str(servi['raison_non_modifiable']))
        r = auth(self.responsable).patch(url, {'note': 'x'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = auth(self.directeur).patch(url, {'note': 'x'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = auth(self.directeur).patch(
            url, {'note': 'x'}, format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        r = self._remplacer(devis, '1200', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(devis.note, 'x')

    def test_signe_par_le_client_le_dit_avant_l_editeur(self):
        """Signé par le client : le détail sert le gel et sa raison, l'écran
        n'ouvre donc pas un éditeur qui refuserait à l'enregistrement."""
        from django.utils import timezone

        from apps.ventes.models import DevisSignature
        for num, preuve in ((19, 'consentement_explicite'),
                            (20, 'consent_esign')):
            with self.subTest(preuve=preuve):
                devis = self._devis(num, Devis.Statut.ACCEPTE)
                DevisSignature.objects.create(
                    company=self.company, devis=devis,
                    signataire_nom='Client', signed_at=timezone.now(),
                    **{'consentement_explicite': False,
                       'consent_esign': False, preuve: True})
                servi = auth(self.directeur).get(
                    f'/api/django/ventes/devis/{devis.id}/').data
                self.assertIs(servi['gel_par_statut'], False)
                self.assertIn('signé électroniquement',
                              servi['raison_non_modifiable'])

    # ── APOD31 : la version acceptée est gardée, la modification datée ──────

    def _remplacer(self, devis, prix, **entetes):
        return auth(self.directeur).post(
            f'/api/django/ventes/devis/{devis.id}/replace-lines/',
            {'lignes': [{'produit': self.produit.id, 'quantite': '1',
                         'prix_unitaire': prix, 'ordre': 0,
                         'designation': 'Panneau'}]},
            format='json', **entetes)

    def _prix_des_instantanes(self, devis):
        r = auth(self.directeur).get(
            f'/api/django/ventes/devis/{devis.id}/historique-configuration/')
        self.assertEqual(r.status_code, 200, r.data)
        return {s['id']: [Decimal(li['prix_unitaire'])
                          for li in s['contenu']['lignes']]
                for s in r.data['snapshots']}

    def test_accepte_modifie_garde_la_version_acceptee(self):
        devis = self._devis(12, Devis.Statut.ACCEPTE)
        self._ligne(devis)
        self.assertEqual(self._remplacer(devis, '1200').status_code, 409)
        self.assertEqual(self._prix_des_instantanes(devis), {})
        r = self._remplacer(devis, '1200', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        devis.refresh_from_db()
        marque = devis.etude_params['modifie_apres_acceptation']
        self.assertEqual(set(marque), {'date', 'instantane'})
        self.assertEqual(self._prix_des_instantanes(devis),
                         {marque['instantane']: [Decimal('1000')]})
        # 2e geste : la date avance, la version acceptée reste la même.
        r = self._remplacer(devis, '1300', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        devis.refresh_from_db()
        seconde = devis.etude_params['modifie_apres_acceptation']
        self.assertEqual(seconde['instantane'], marque['instantane'])
        self.assertGreater(seconde['date'], marque['date'])
        self.assertEqual(self._prix_des_instantanes(devis),
                         {marque['instantane']: [Decimal('1000')]})
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)

    def test_accepte_instantane_identique_id_repris(self):
        from apps.ventes.domain.historique_config import (
            capturer_configuration_devis)
        devis = self._devis(13, Devis.Statut.ENVOYE)
        self._ligne(devis)
        devis.refresh_from_db()  # le contenu capturé est celui de la base
        envoi = capturer_configuration_devis(devis, envoye=True)
        Devis.objects.filter(pk=devis.pk).update(
            statut=Devis.Statut.ACCEPTE)
        r = self._remplacer(devis, '1200', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        devis.refresh_from_db()
        self.assertEqual(
            devis.etude_params['modifie_apres_acceptation']['instantane'],
            envoi.pk)
        self.assertEqual(self._prix_des_instantanes(devis),
                         {envoi.pk: [Decimal('1000')]})

    def test_entete_accepte_sans_changement_aucune_trace(self):
        """APOD35 — des valeurs déjà en base : 200, ni journal ni note."""
        from apps.ventes.models import DevisActivity
        devis = self._devis(14, Devis.Statut.ACCEPTE, note='A')
        ligne = self._ligne(devis)
        notes = DevisActivity.objects.filter(
            devis=devis, body__startswith='Passe-outre du directeur')
        url = f'/api/django/ventes/devis/{devis.id}/'
        url_ligne = f'/api/django/ventes/devis-lignes/{ligne.id}/'
        for adresse, corps, lignes in (
                (url, {'note': 'A'}, 0),
                (url_ligne, {'quantite': '1'}, 0),
                (url, {'note': 'B'}, 1),
                (url_ligne, {'quantite': '2'}, 2)):
            with self.subTest(corps=corps):
                r = auth(self.directeur).patch(
                    adresse, corps, format='json', **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(lignes_passe_outre(devis.id).count(), lignes)
                self.assertEqual(notes.count(), lignes)

    def test_surcharges_et_taille_a_l_identique_aucune_trace(self):
        """C-APOD-008 — surcharge posée puis renvoyée, « Régénérer » sans rien
        à régénérer, configuration de taille renvoyée : seul l'appel qui change
        le devis laisse une ligne ; un autre rôle reste refusé."""
        devis = self._devis(24, Devis.Statut.ACCEPTE)
        self._ligne(devis)
        base = f'/api/django/ventes/devis/{devis.id}/'
        surcharge = {'scenario': {'valeur': 'Sans batterie',
                                  'origine': 'import'}}
        taille = {'cle': 'eco', 'config': {'nb_panneaux': 4}}
        api = auth(self.directeur)
        gestes = (
            ('delete', 'overrides/scenario/', None, 0),
            ('patch', 'overrides/', surcharge, 1),
            ('patch', 'overrides/', surcharge, 1),
            ('delete', 'overrides/scenario/', None, 2),
            ('delete', 'overrides/scenario/', None, 2),
            ('post', 'offres-tailles/regenerer/', {'cle': 'eco'}, 2),
            ('patch', 'offres-tailles/config/', taille, 3),
            ('patch', 'offres-tailles/config/', taille, 3),
            ('post', 'offres-tailles/regenerer/', {'cle': 'eco'}, 4),
            ('post', 'offres-tailles/regenerer/', {'cle': 'eco'}, 4))
        for rang, (verbe, chemin, corps, traces) in enumerate(gestes):
            with self.subTest(rang=rang, geste=chemin):
                r = getattr(auth(self.responsable), verbe)(
                    base + chemin, corps, format='json', **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 409, r.data)
                r = getattr(api, verbe)(base + chemin, corps, format='json',
                                        **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(traces_passe_outre(devis.id),
                                 (traces, traces))

    def test_enregistrement_a_l_identique_aucune_trace(self):
        """D1 (relecture du lot 5) — l'éditeur renvoie le même contenu
        (``replace-lines`` puis ``etude-params``) : 200, le devis n'est pas
        daté « modifié après acceptation » et le journal ne prend rien. Une
        vraie modification, elle, est datée et journalisée."""
        from apps.ventes.domain.lignes import creer_ligne
        devis = self._devis(21, Devis.Statut.ACCEPTE, note='A',
                            etude_params={'scenario': 'Sans batterie'})
        # Par l'écrivain unique, comme l'écran : rôle et taux déjà rangés.
        creer_ligne(devis, produit=self.produit, designation='Panneau',
                    quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
                    remise=Decimal('0'))
        base = f'/api/django/ventes/devis/{devis.id}/'

        def lignes(prix, note, scenario):
            return ('post', f'{base}replace-lines/', {
                'lignes': [{'produit': self.produit.id, 'quantite': '1',
                            'prix_unitaire': prix, 'ordre': 3,
                            'designation': 'Panneau'}],
                'entete': {'note': note, 'client': self.client_obj.id},
                'etude_params': {'scenario': scenario}})

        def etude(scenario):
            return ('patch', f'{base}etude-params/',
                    {'scenario': scenario, 'nombre_proprietes': None})

        sans, deux = 'Sans batterie', 'Les deux (Sans + Avec)'
        # (geste, lignes au journal après lui, devis daté ?)
        for (methode, url, corps), attendu, date in (
                (lignes('1000', 'A', sans), 0, False),
                (etude(sans), 0, False),
                (lignes('1000', 'B', sans), 1, True),
                (lignes('1200', 'B', sans), 2, True),
                (lignes('1200', 'B', sans), 2, True),
                (etude(deux), 3, True),
                (etude(deux), 3, True)):
            with self.subTest(corps=corps):
                marque = Devis.objects.get(pk=devis.pk).etude_params.get(
                    'modifie_apres_acceptation')
                trace_avant = lignes_passe_outre(devis.id).count()
                r = getattr(auth(self.directeur), methode)(
                    url, corps, format='json', **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(
                    lignes_passe_outre(devis.id).count(), attendu)
                apres = Devis.objects.get(pk=devis.pk).etude_params.get(
                    'modifie_apres_acceptation')
                self.assertIs(apres is not None, date)
                if attendu == trace_avant:
                    self.assertEqual(apres, marque)

    def test_accepte_modifie_emet_devis_modifie_apres_acceptation(self):
        """APOD80 — un geste qui change un accepté s'annonce UNE fois, devis
        relu et auteur compris ; sans changement, ou sur un envoyé : rien."""
        from core.events import devis_modifie_apres_acceptation
        recus = []

        def temoin(sender, devis, user=None, **_reste):
            self.assertIn('modifie_apres_acceptation', devis.etude_params)
            recus.append((devis.pk, devis.statut, getattr(user, 'pk', None)))

        devis = self._devis(16, Devis.Statut.ACCEPTE)
        url = f'/api/django/ventes/devis-lignes/{self._ligne(devis).id}/'
        envoye = self._devis(17, Devis.Statut.ENVOYE)
        url_envoye = f'/api/django/ventes/devis-lignes/{self._ligne(envoye).id}/'
        devis_modifie_apres_acceptation.connect(temoin)
        self.addCleanup(devis_modifie_apres_acceptation.disconnect, temoin)
        annonce = [(devis.pk, Devis.Statut.ACCEPTE, self.directeur.pk)]
        for adresse, quantite, attendu in (
                (url, '2', annonce), (url, '2', []), (url_envoye, '2', [])):
            with self.subTest(adresse=adresse, attendu=attendu):
                recus.clear()
                r = auth(self.directeur).patch(
                    adresse, {'quantite': quantite}, format='json',
                    **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 200, r.data)
                self.assertEqual(recus, attendu)
        recus.clear()
        r = self._remplacer(devis, '1200', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(recus, annonce)

    def test_entete_accepte_client_change_effet_nomme_bc_et_factures(self):
        """APOD34 — changer le client d'un accepté : l'effet annoncé nomme le
        bon de commande et la facture, qui gardent bien l'ancien client."""
        from apps.ventes.models import BonCommande, Facture
        devis = self._devis(15, Devis.Statut.ACCEPTE)
        self._ligne(devis)
        bon = BonCommande.objects.create(
            company=self.company, reference='BC-YDOCF2-PO-15',
            client=self.client_obj, devis=devis,
            statut=BonCommande.Statut.EN_ATTENTE)
        facture = Facture.objects.create(
            company=self.company, reference='FAC-YDOCF2-PO-15', devis=devis,
            client=self.client_obj, statut='emise', type_facture='acompte',
            montant_ht=Decimal('100'), montant_tva=Decimal('20'),
            montant_ttc=Decimal('120'))
        autre = Client.objects.create(
            company=self.company, nom='Autre', prenom='B',
            email='ydocf2po-b@example.com', telephone='+212600000094')
        url = f'/api/django/ventes/devis/{devis.id}/'
        api = auth(self.directeur)
        r = api.patch(url, {'note': 'x'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('Les documents déjà créés',
                         r.data['passe_outre_effet'])
        r = api.patch(url, {'client': autre.pk}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('1 bon de commande, 1 facture',
                      r.data['passe_outre_effet'])
        self.assertIn("gardent le client, le lead et le tiers payeur d'avant",
                      r.data['passe_outre_effet'])
        r = api.patch(url, {'client': autre.pk}, format='json',
                      **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        for objet, client in ((devis, autre), (bon, self.client_obj),
                              (facture, self.client_obj)):
            objet.refresh_from_db()
            self.assertEqual(objet.client_id, client.pk)

    def test_lignes_accepte_livraisons_gardees(self):
        """APOD30 — remplacer les lignes d'un accepté garde ses livraisons
        partielles ; retirer une ligne déjà livrée est refusé à tous."""
        from apps.ventes.models import BonCommande, LigneLivraisonBC
        cable = Produit.objects.create(
            company=self.company, nom='Câble', sku='APOD30-C',
            prix_vente=Decimal('10'), quantite_stock=100)
        devis = self._devis(12, Devis.Statut.ACCEPTE)
        ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-{MONTH}-9512', devis=devis,
            client=self.client_obj, statut=BonCommande.Statut.CONFIRME)
        r = auth(self.responsable).post(
            f'/api/django/ventes/bons-commande/{bc.id}/livrer-partiel/',
            {'lignes': [{'ligne_devis': ligne.id, 'quantite': '5'}]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        api = auth(self.directeur)
        url = f'/api/django/ventes/devis/{devis.id}/replace-lines/'
        autre = {'produit': cable.id, 'designation': 'Câble',
                 'quantite': '3', 'prix_unitaire': '10'}
        panneau = {'produit': self.produit.id, 'designation': 'Panneau',
                   'quantite': '10', 'prix_unitaire': '1100'}
        r = api.post(url, {'lignes': [autre, panneau]}, format='json',
                     **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        neuve = devis.lignes.get(produit=self.produit)
        self.assertEqual(neuve.prix_unitaire, Decimal('1100'))
        livree = LigneLivraisonBC.objects.get(livraison__bon_commande=bc)
        self.assertEqual(livree.ligne_devis_id, neuve.id)
        self.assertEqual(livree.quantite_livree, Decimal('5'))
        reliquat = {x['ligne_devis_id']: x for x in BonCommande.objects.get(
            pk=bc.pk).reliquat_par_ligne}[neuve.id]
        self.assertEqual(reliquat['quantite_livree'], Decimal('5'))
        self.assertEqual(reliquat['reliquat'], Decimal('5'))
        # Sans la ligne livrée, ou en la supprimant : 409, rien ne bouge.
        for reponse in (
                api.post(url, {'lignes': [autre]}, format='json',
                         **ENTETE_PASSE_OUTRE),
                api.delete(f'/api/django/ventes/devis-lignes/{neuve.id}/',
                           **ENTETE_PASSE_OUTRE)):
            self.assertEqual(reponse.status_code, 409, reponse.data)
            self.assertEqual(reponse.data['code'], 'livraison_enregistree')
            self.assertNotIn('passe_outre', reponse.data)
        self.assertEqual(devis.lignes.count(), 2)
        livree.refresh_from_db()
        self.assertEqual(livree.ligne_devis_id, neuve.id)

    def test_lignes_accepte_jamais_sous_le_livre(self):
        """Ramener une ligne livrée sous ce qui est sorti : 409 sur les deux
        routes, avec les deux quantités ; le reste à livrer jamais négatif."""
        from apps.ventes.domain.lignes import porter_quantite
        from apps.ventes.models import BonCommande, LigneLivraisonBC
        devis = self._devis(14, Devis.Statut.ACCEPTE)
        ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-{MONTH}-9514', devis=devis,
            client=self.client_obj, statut=BonCommande.Statut.CONFIRME)
        r = auth(self.responsable).post(
            f'/api/django/ventes/bons-commande/{bc.id}/livrer-partiel/',
            {'lignes': [{'ligne_devis': ligne.id, 'quantite': '5'}]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        api = auth(self.directeur)
        url_ligne = f'/api/django/ventes/devis-lignes/{ligne.id}/'
        for reponse in (
                api.post(f'/api/django/ventes/devis/{devis.id}/replace-lines/',
                         {'lignes': [{'produit': self.produit.id,
                                      'designation': 'Panneau',
                                      'quantite': '3',
                                      'prix_unitaire': '1000'}]},
                         format='json', **ENTETE_PASSE_OUTRE),
                api.patch(url_ligne, {'quantite': '3'}, format='json',
                          **ENTETE_PASSE_OUTRE)):
            self.assertEqual(reponse.status_code, 409, reponse.data)
            self.assertEqual(reponse.data['code'], 'livraison_enregistree')
            self.assertIn('5 déjà livré(s), vous en demandez 3',
                          reponse.data['detail'])
            self.assertIn('retour', reponse.data['detail'])
        r = api.patch(url_ligne, {'optionnelle': True}, format='json',
                      **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite, Decimal('10'))
        with self.assertRaises(ConflitEtat):
            porter_quantite(ligne, Decimal('3'))
        r = api.patch(url_ligne, {'quantite': '5'}, format='json',
                      **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        # Des données déjà sous le livré se lisent à zéro, jamais en négatif.
        LigneDevis.objects.filter(pk=ligne.pk).update(quantite=Decimal('3'))
        reste = BonCommande.objects.get(pk=bc.pk).reliquat_par_ligne[0]
        self.assertEqual(reste['reliquat'], Decimal('0'))
        self.assertEqual(
            LigneLivraisonBC.objects.get(livraison__bon_commande=bc)
            .quantite_livree, Decimal('5'))

    def test_livraison_d_un_bon_annule_ne_retient_plus_la_ligne(self):
        """Défaut attrapé : bon livré de 5 sur 10, annulé par le Directeur
        (stock rendu) ; baisser ou supprimer la ligne répondait encore 409
        « 5 déjà livré(s) », sans issue. Un bon vivant, lui, retient toujours
        la ligne, à SA seule quantité livrée."""
        from apps.ventes.domain.lignes import porter_quantite, quantites_livrees
        from apps.ventes.models import BonCommande, LigneLivraisonBC
        devis = self._devis(16, Devis.Statut.ACCEPTE)
        ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        LigneDevis.objects.create(
            devis=devis, designation='Pose', quantite=Decimal('1'),
            prix_unitaire=Decimal('500'), remise=Decimal('0'))
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-{MONTH}-9516', devis=devis,
            client=self.client_obj, statut=BonCommande.Statut.CONFIRME)
        base = f'/api/django/ventes/bons-commande/{bc.id}'
        r = auth(self.responsable).post(
            f'{base}/livrer-partiel/',
            {'lignes': [{'ligne_devis': ligne.id, 'quantite': '5'}]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(quantites_livrees(devis), {ligne.pk: Decimal('5')})
        api = auth(self.directeur)
        r = api.post(f'{base}/annuler/', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 100)
        # L'histoire du bon annulé reste en base ; elle ne retient plus rien.
        self.assertTrue(LigneLivraisonBC.objects.filter(
            livraison__bon_commande=bc).exists())
        self.assertEqual(quantites_livrees(devis), {})
        url_ligne = f'/api/django/ventes/devis-lignes/{ligne.id}/'
        r = api.patch(url_ligne, {'quantite': '4'}, format='json',
                      **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite, Decimal('4'))
        porter_quantite(ligne, Decimal('3'))
        # (Un devis ne porte qu'un bon de commande : le cas « bon vivant qui
        # retient la ligne » est tenu par les tests APOD30 ci-dessus.)
        r = api.delete(url_ligne, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(LigneDevis.objects.filter(pk=ligne.pk).exists())


class PasseOutreSuppressionDevisTests(TestCase):
    """Supprimer un devis non brouillon : règle de l'équipe inchangée ; le
    Directeur le supprime avec l'en-tête TANT QUE RIEN N'EN DÉPEND."""

    def setUp(self):
        self.company = make_company('ydocf2-sup', 'YDOCF2 Suppression')
        self.directeur = make_directeur(self.company, 'ydocf2_sup_dir')
        self.admin = make_administrateur(self.company, 'ydocf2_sup_adm')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='SUP',
            email='ydocf2sup@example.com', telephone='+212600000093')

    def _devis(self, num, statut, **extra):
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-{9600 + num}',
            client=self.client_obj, statut=statut, taux_tva=Decimal('20'),
            **extra)
        LigneDevis.objects.create(
            devis=devis, designation='Prestation', quantite=Decimal('1'),
            prix_unitaire=Decimal('1000'), remise=Decimal('0'))
        return devis

    def test_accepte_sans_dependance_quatre_cas(self):
        devis = self._devis(1, Devis.Statut.ACCEPTE)
        url = f'/api/django/ventes/devis/{devis.id}/'
        r = auth(self.admin).delete(url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(
            r.data['detail'],
            'Devis accepté : il ne se supprime pas — révisez-le.')
        self.assertNotIn('passe_outre', r.data)
        r = auth(self.admin).delete(url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = auth(self.directeur).delete(url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('ses lignes', r.data['passe_outre_effet'])
        self.assertTrue(Devis.objects.filter(pk=devis.pk).exists())
        r = auth(self.directeur).delete(url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Devis.objects.filter(pk=devis.pk).exists())
        self.assertEqual(lignes_passe_outre(devis.pk).count(), 1)

    def test_envoye_message_d_equipe_inchange_et_passe_outre(self):
        devis = self._devis(2, Devis.Statut.ENVOYE)
        url = f'/api/django/ventes/devis/{devis.id}/'
        r = auth(self.admin).delete(url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(r.data['detail'].startswith(
            'Seul un brouillon se supprime'))
        self.assertNotIn('passe_outre', r.data)
        r = auth(self.directeur).delete(url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))

    def test_dependance_liste_et_jamais_franchie(self):
        from apps.ventes.models import BonCommande
        devis = self._devis(3, Devis.Statut.ACCEPTE)
        BonCommande.objects.create(
            company=self.company, reference='BC-YDOCF2-SUP-1',
            client=self.client_obj, devis=devis,
            statut=BonCommande.Statut.EN_ATTENTE)
        url = f'/api/django/ventes/devis/{devis.id}/'
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = auth(self.directeur).delete(url, **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('passe_outre', r.data)
            self.assertIn('1 bon de commande', r.data['dependances'])
        self.assertTrue(Devis.objects.filter(pk=devis.pk).exists())
        self.assertTrue(BonCommande.objects.filter(devis=devis).exists())
        self.assertFalse(lignes_passe_outre(devis.pk).exists())

    def test_acceptation_au_bureau_nommee_dans_les_dependances(self):
        """D3 — la trace d'acceptation bloque la suppression sous son vrai
        nom, jamais « signature électronique »."""
        from django.utils import timezone

        from apps.ventes.models import DevisSignature
        devis = self._devis(6, Devis.Statut.ACCEPTE)
        DevisSignature.objects.create(
            company=self.company, devis=devis, signataire_nom='M. Bennani',
            consentement_explicite=False, consent_esign=False,
            signed_at=timezone.now())
        r = auth(self.directeur).delete(
            f'/api/django/ventes/devis/{devis.id}/', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('1 acceptation enregistrée au bureau',
                      r.data['dependances'])
        self.assertNotIn('signature électronique', str(r.data['dependances']))
        self.assertTrue(Devis.objects.filter(pk=devis.pk).exists())

    def test_devis_inactif_jamais_supprime_par_passe_outre(self):
        devis = self._devis(4, Devis.Statut.ENVOYE, is_active=False)
        r = auth(self.directeur).delete(
            f'/api/django/ventes/devis/{devis.id}/', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Devis.objects.filter(pk=devis.pk).exists())

    def test_accepte_commission_apporteur_annoncee(self):
        """APOD40 — la commission à payer du lead est nommée avant le oui, et
        reste à payer après la suppression."""
        from apps.crm.models import Apporteur, DealEnregistre, Lead
        lead = Lead.objects.create(company=self.company, nom='Lead SUP')
        devis = self._devis(5, Devis.Statut.ACCEPTE, lead=lead)
        url = f'/api/django/ventes/devis/{devis.id}/'
        api = auth(self.directeur)
        r = api.delete(url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('commission', r.data['passe_outre_effet'])
        deal = DealEnregistre.objects.create(
            company=self.company, lead=lead,
            apporteur=Apporteur.objects.create(
                company=self.company, nom='Apporteur SUP'),
            statut=DealEnregistre.Statut.A_PAYER,
            montant_commission_du=Decimal('10000'))
        r = api.delete(url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn("commission d'apporteur de 10 000,00 MAD à payer",
                      r.data['passe_outre_effet'])
        self.assertIn('reste due', r.data['passe_outre_effet'])
        r = api.delete(url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        deal.refresh_from_db()
        self.assertEqual(deal.statut, DealEnregistre.Statut.A_PAYER)
        self.assertEqual(deal.montant_commission_du, Decimal('10000'))


# ── Passe-outre du directeur, vague 2 : appliquer une taille d'offre ────────
# La route ``offres-tailles/appliquer`` sur un devis figé par son statut. Ces
# tests vivent ici, avec ceux du gel d'un devis : le module de test des tailles
# est un fichier mur (il ne grossit pas).
from types import SimpleNamespace  # noqa: E402
from unittest import mock  # noqa: E402

from apps.ventes import offres_tailles as ot  # noqa: E402
from apps.ventes.tests.test_offres_tailles import (  # noqa: E402
    _Base as _FabriquesOffres)


class PasseOutreTailleOffreTests(_FabriquesOffres):
    """« Appliquer » une taille sur un devis accepté : règle de l'équipe
    inchangée ; le Directeur passe outre avec l'en-tête, sur place, sans V2."""

    URL = '/api/django/ventes/devis/%s/offres-tailles/appliquer/'

    def _api(self, company):
        api = APIClient()
        api.force_authenticate(self._user(company))
        return api

    def _contexte(self, devis):
        return SimpleNamespace(panel_watt=710.0,
                               entrees={'company': devis.company})

    def _accepte_et_directeur(self, slug):
        devis = self._devis(slug)
        ot.enregistrer_config(devis, 'recommande', {'nb_panneaux': 21})
        Devis.objects.filter(pk=devis.pk).update(statut='accepte')
        devis.refresh_from_db()
        api = APIClient()
        api.force_authenticate(make_directeur(devis.company, f'dir-{slug}'))
        return devis, api

    def test_passe_outre_sans_entete_409_marque_pour_le_directeur_seul(self):
        devis, api = self._accepte_et_directeur('api-app-po1')
        with mock.patch.object(ot, '_contexte', side_effect=self._contexte):
            resp = api.post(self.URL % devis.pk, {'cle': 'recommande'},
                            format='json')
            autre = self._api(devis.company).post(
                self.URL % devis.pk, {'cle': 'recommande'}, format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertIs(resp.json()['revision_possible'], True)
        self.assertEqual(resp.json()['passe_outre'], 'directeur')
        self.assertIn('reste accepté', resp.json()['passe_outre_effet'])
        self.assertEqual(autre.status_code, 409, autre.content)
        self.assertEqual(autre.json()['detail'], resp.json()['detail'])
        self.assertNotIn('passe_outre', autre.json())
        self.assertNotIn('passe_outre_effet', autre.json())
        self.assertFalse(lignes_passe_outre(devis.pk).exists())

    def test_passe_outre_directeur_avec_entete_applique_sur_place(self):
        devis, api = self._accepte_et_directeur('api-app-po2')
        with mock.patch.object(ot, '_contexte', side_effect=self._contexte):
            resp = api.post(self.URL % devis.pk, {'cle': 'recommande'},
                            format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.json()['applique']['panneaux'], 21)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, 'accepte')
        self.assertEqual(Devis.objects.filter(
            company=devis.company).count(), 1)  # aucune V2
        self.assertEqual(
            int(devis.lignes.get(designation__startswith='Panneau').quantite),
            21)
        self.assertEqual(lignes_passe_outre(devis.pk).count(), 1)

    def test_passe_outre_autre_role_avec_entete_toujours_409(self):
        devis, _api = self._accepte_et_directeur('api-app-po3')
        avant = sorted(devis.lignes.values_list('designation', 'quantite'))
        with mock.patch.object(ot, '_contexte', side_effect=self._contexte):
            resp = self._api(devis.company).post(
                self.URL % devis.pk, {'cle': 'recommande'}, format='json',
                **ENTETE_PASSE_OUTRE)
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertNotIn('passe_outre', resp.json())
        devis.refresh_from_db()
        self.assertEqual(
            sorted(devis.lignes.values_list('designation', 'quantite')),
            avant)
        self.assertFalse(lignes_passe_outre(devis.pk).exists())

    def test_appliquer_une_taille_sous_le_livre_est_refuse(self):
        """La resynchronisation d'une taille ne baisse jamais une ligne sous
        la quantité déjà livrée : 409, rien ne bouge."""
        from apps.ventes.models import BonCommande, LigneLivraisonBC, LivraisonBC
        devis, api = self._accepte_et_directeur('api-app-po4')
        panneau = devis.lignes.get(designation__startswith='Panneau')
        bc = BonCommande.objects.create(
            company=devis.company, reference='BC-YDOCF2-TAILLE', devis=devis,
            client=devis.client, statut=BonCommande.Statut.CONFIRME)
        LigneLivraisonBC.objects.create(
            livraison=LivraisonBC.objects.create(
                company=devis.company, bon_commande=bc,
                date_livraison=timezone.now().date()),
            ligne_devis=panneau, quantite_livree=panneau.quantite)
        ot.enregistrer_config(devis, 'recommande', {'nb_panneaux': 4})
        avant = sorted(devis.lignes.values_list('designation', 'quantite'))
        with mock.patch.object(ot, '_contexte', side_effect=self._contexte):
            resp = api.post(self.URL % devis.pk, {'cle': 'recommande'},
                            format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertIn('livré', resp.json()['detail'])
        self.assertEqual(
            sorted(devis.lignes.values_list('designation', 'quantite')), avant)
