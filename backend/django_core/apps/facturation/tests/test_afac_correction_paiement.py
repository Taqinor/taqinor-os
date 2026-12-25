"""AFAC17 (C-AFAC-013, D-AFAC-C2 a) — corriger un paiement mal saisi :

* ``POST paiements/<id>/reaffecter/ {facture_cible}`` : vers une facture
  encaissable du MÊME client, sous verrou des deux factures, chatter
  ancien → nouveau, statuts redérivés (ATOT8) ;
* ``POST paiements/<id>/annuler-saisie/ {motif}`` : état ``annule_saisie``
  daté, motivé, signé, hors du payé — distinct d'un rejet bancaire (aucun
  ``paiement_rejete``, plus de quittance, plus rejetable).

Rejoue la sonde FENC-6 (« POST reaffecter, annuler … → 404 ; statuts du
paiement = ['encaisse','rejete'] »). Endpoints, services et modèles réels,
aucun mock.

Test-du-test : ne plus exclure ``annule_saisie`` de ``montant_paye``
(``Paiement.STATUTS_NON_COMPTES``) ⇒ ``test_annuler_saisie_hors_paye``
échoue.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.facturation.tests.test_afac_correction_paiement"
"""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()
BASE = '/api/django/ventes/paiements'
_CTR = [0]


def _nxt():
    _CTR[0] += 1
    return _CTR[0]


class _FabriquesAfac17(TestCase):
    """Société, client, responsable et fabriques — sans test : partagé par
    la correction (AFAC17) et la suppression par le Directeur."""

    def setUp(self):
        from apps.crm.models import Client
        from authentication.models import Company
        n = _nxt()
        self.company = Company.objects.create(
            nom=f'AFAC17 {n}', slug=f'afac17-{n}')
        self.user = User.objects.create_user(
            username=f'afac17_resp_{n}', password='x',
            role_legacy='responsable', company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Correction', prenom='AFAC17',
            email=f'afac17-{n}@example.invalid')
        self.autre_client = Client.objects.create(
            company=self.company, nom='Autre', prenom='AFAC17',
            email=f'afac17-autre-{n}@example.invalid')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _facture(self, client=None, statut='emise', ttc='12000'):
        from apps.ventes.models import Facture
        ttc = Decimal(ttc)
        return Facture.objects.create(
            company=self.company, reference=f'FAC-AFAC17-{_nxt():04d}',
            client=client or self.client_obj, statut=statut,
            taux_tva=Decimal('20'), montant_ht=ttc / Decimal('1.2'),
            montant_tva=ttc - ttc / Decimal('1.2'), montant_ttc=ttc,
            date_echeance=date.today() + timedelta(days=30),
            created_by=self.user)

    def _paiement(self, facture, montant='5000', mode='virement'):
        from apps.ventes.models import Paiement
        return Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal(montant),
            date_paiement=date.today(), mode=mode, created_by=self.user)

    def _relire(self, obj):
        return type(obj).objects.get(pk=obj.pk)


class CorrectionPaiementTests(_FabriquesAfac17):

    # ── réaffecter ──────────────────────────────────────────────────────
    def test_reaffecter_meme_client(self):
        from apps.ventes.models import FactureActivity
        a, b = self._facture(), self._facture()
        p = self._paiement(a)
        r = self.api.post(f'{BASE}/{p.id}/reaffecter/',
                          {'facture_cible': b.id}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data),
                         {'paiement', 'facture_source', 'facture_cible'})
        self.assertEqual(r.data['facture_source']['montant_du'], '12000.00')
        self.assertEqual(r.data['facture_cible']['montant_du'], '7000.00')
        # CLAUSE PERSISTANCE — relu en base.
        self.assertEqual(self._relire(p).facture_id, b.id)
        self.assertEqual(self._relire(a).montant_du, Decimal('12000.00'))
        self.assertEqual(self._relire(b).montant_du, Decimal('7000.00'))
        for f in (a, b):
            self.assertTrue(FactureActivity.objects.filter(
                facture=f, field='paiement_reaffecte').exists())

    def test_reaffecter_solde_et_rouvre(self):
        a, b = self._facture(), self._facture(ttc='5000')
        p = self._paiement(a)
        r = self.api.post(f'{BASE}/{p.id}/reaffecter/',
                          {'facture_cible': b.id}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._relire(b).statut, 'payee')
        self.assertEqual(self._relire(a).statut, 'emise')

    def test_reaffecter_autre_client_refuse(self):
        a, c = self._facture(), self._facture(client=self.autre_client)
        p = self._paiement(a)
        r = self.api.post(f'{BASE}/{p.id}/reaffecter/',
                          {'facture_cible': c.id}, format='json')
        # CI #997 (3) — corps conforme, refus d'état : 409.
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['code'], 'facture_autre_client')
        self.assertEqual(self._relire(p).facture_id, a.id)

    def test_reaffecter_cible_non_encaissable(self):
        a, brouillon = self._facture(), self._facture(statut='brouillon')
        p = self._paiement(a)
        r = self.api.post(f'{BASE}/{p.id}/reaffecter/',
                          {'facture_cible': brouillon.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['code'], 'cible_non_encaissable')
        self.assertEqual(self._relire(p).facture_id, a.id)

    def test_reaffecter_vers_sa_propre_facture_409(self):
        """CI #997 (3) (cas m0NLEi) — ``facture_cible`` = la facture qui
        porte déjà le paiement : corps conforme, refus d'ÉTAT (409), plus
        400 ; rien ne bouge."""
        a = self._facture()
        p = self._paiement(a)
        r = self.api.post(f'{BASE}/{p.id}/reaffecter/',
                          {'facture_cible': a.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['code'], 'cible_invalide')
        self.assertEqual(self._relire(p).facture_id, a.id)

    def test_corps_hors_forme_400_cible_inconnue_404(self):
        """CI #997 (2) (cas YBtEw0 / FpSMFC) — un corps tableau ou un motif
        ``[null, null]`` levaient AttributeError (500) ; ``"5"``/``5.5``
        étaient lus en entier. 400 nommé ; un id bien formé inconnu → 404."""
        a, b = self._facture(), self._facture(ttc='5000')
        p = self._paiement(a)
        for corps in ([None, None], {'facture_cible': str(b.id)},
                      {'facture_cible': 1.5}, {'facture_cible': True}):
            r = self.api.post(f'{BASE}/{p.id}/reaffecter/', corps,
                              format='json')
            self.assertEqual(r.status_code, 400, (corps, r.data))
        r = self.api.post(f'{BASE}/{p.id}/reaffecter/',
                          {'facture_cible': b.id + 10_000}, format='json')
        self.assertEqual(r.status_code, 404, r.data)
        for corps in ({'motif': [None, None]}, {'motif': 5}, [None, None]):
            r = self.api.post(f'{BASE}/{p.id}/annuler-saisie/', corps,
                              format='json')
            self.assertEqual(r.status_code, 400, (corps, r.data))
        self.assertEqual(self._relire(p).facture_id, a.id)
        self.assertEqual(self._relire(p).statut, 'encaisse')

    def test_liste_factures_client_entier_strict(self):
        """CI #997 (2) (cas ipA7RV / yHzkf8) — ``?client=null`` était
        ignoré (200, liste entière) : 400 nommé ; un entier filtre."""
        a = self._facture()
        self._facture(client=self.autre_client)
        for url in ('/api/django/ventes/factures/',
                    '/api/django/facturation/factures/'):
            for qs in ('client=null', 'client=null&client=null',
                       'client=abc', f'client={a.client_id}&client=1'):
                r = self.api.get(f'{url}?{qs}')
                self.assertEqual(r.status_code, 400, (url, qs, r.data))
            r = self.api.get(url, {'client': self.client_obj.id})
            self.assertEqual(r.status_code, 200, r.data)
            self.assertEqual([f['id'] for f in r.data['results']], [a.id])

    # ── annuler la saisie ───────────────────────────────────────────────
    def test_annuler_saisie_hors_paye(self):
        from apps.ventes.domain.encaissements import recalculer_statut_paiement
        a = self._facture()
        p = self._paiement(a, montant='12000')
        recalculer_statut_paiement(a)
        self.assertEqual(self._relire(a).statut, 'payee')
        r = self.api.post(f'{BASE}/{p.id}/annuler-saisie/', {},
                          format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertEqual(r.data['code'], 'motif_requis')
        r = self.api.post(f'{BASE}/{p.id}/annuler-saisie/',
                          {'motif': 'Montant saisi 12 000 au lieu de 1 200'},
                          format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'annule_saisie')
        self.assertEqual(r.data['annule_par_nom'], self.user.username)
        self.assertTrue(r.data['annule_le'])
        # CLAUSE PERSISTANCE — paiement conservé, daté ; facture rouverte.
        p = self._relire(p)
        self.assertEqual(p.statut, 'annule_saisie')
        self.assertIsNotNone(p.annule_le)
        self.assertEqual(p.annule_par_id, self.user.id)
        self.assertEqual(p.motif_annulation,
                         'Montant saisi 12 000 au lieu de 1 200')
        a = self._relire(a)
        self.assertEqual(a.montant_paye, Decimal('0'))
        self.assertEqual(a.montant_du, Decimal('12000.00'))
        self.assertEqual(a.statut, 'emise')
        # Jamais une seconde annulation.
        r = self.api.post(f'{BASE}/{p.id}/annuler-saisie/',
                          {'motif': 'encore'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_annuler_saisie_n_est_pas_un_rejet(self):
        from core.events import paiement_rejete
        recus = []

        def _ecoute(sender, **kwargs):
            recus.append(kwargs)
        paiement_rejete.connect(_ecoute, weak=False)
        self.addCleanup(paiement_rejete.disconnect, _ecoute)
        a = self._facture()
        p = self._paiement(a)
        r = self.api.post(f'{BASE}/{p.id}/annuler-saisie/',
                          {'motif': 'Doublon de saisie'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(recus, [])
        self.assertNotEqual(self._relire(p).statut, 'rejete')
        # Plus de quittance, plus de rejet bancaire.
        r = self.api.get(f'{BASE}/{p.id}/recu-pdf/')
        self.assertEqual(r.status_code, 409)
        r = self.api.post(f'{BASE}/{p.id}/rejeter/', {'motif': 'impayé'},
                          format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(recus, [])

    def test_paiement_remis_refuse(self):
        from apps.ventes.models import (
            LigneRemiseEncaissement, RemiseEncaissement,
        )
        a, b = self._facture(), self._facture()
        p = self._paiement(a, mode='especes')
        remise = RemiseEncaissement.objects.create(
            company=self.company, technicien=self.user,
            reference=f'REM-AFAC17-{_nxt()}', date_collecte=date.today(),
            montant_declare=Decimal('5000'), created_by=self.user)
        LigneRemiseEncaissement.objects.create(remise=remise, paiement=p)
        r = self.api.post(f'{BASE}/{p.id}/reaffecter/',
                          {'facture_cible': b.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['code'], 'paiement_remis_en_banque')
        r = self.api.post(f'{BASE}/{p.id}/annuler-saisie/',
                          {'motif': 'Erreur'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['code'], 'paiement_remis_en_banque')
        p = self._relire(p)
        self.assertEqual(p.facture_id, a.id)
        self.assertEqual(p.statut, 'encaisse')

    def test_paiement_remise_cloturee_dit_quoi_faire(self):
        """APOD68 — une remise clôturée ne rend plus ses paiements : le refus
        dit le rejet ou l'annulation, jamais « retirez-le de la remise »."""
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from apps.ventes.models import (
            LigneRemiseEncaissement, RemiseEncaissement,
        )
        directeur = _api_role(self.company, DIRECTEUR_PERMISSIONS)
        facture = self._facture()
        p = self._paiement(facture, mode='cheque')
        remise = RemiseEncaissement.objects.create(
            company=self.company, technicien=self.user,
            reference=f'REM-APOD68-{_nxt()}', date_collecte=date.today(),
            montant_declare=Decimal('5000'), created_by=self.user)
        LigneRemiseEncaissement.objects.create(remise=remise, paiement=p)

        def refus():
            r = self.api.post(f'{BASE}/{p.id}/annuler-saisie/',
                              {'motif': 'Erreur'}, format='json')
            self.assertEqual(r.data['code'], 'paiement_remis_en_banque')
            reponses = [r, directeur.delete(f'{BASE}/{p.id}/', **ENTETE),
                        directeur.delete('/api/django/ventes/factures/'
                                         f'{facture.id}/', **ENTETE)]
            for r in reponses:
                self.assertEqual(r.status_code, 409, r.data)
                self.assertIn(remise.reference, r.data['detail'])
                self.assertNotIn('passe_outre', r.data)
            return [r.data['detail'] for r in reponses]

        for detail in refus():
            self.assertIn('retirez-le de la remise', detail)
        for statut, mot in ((RemiseEncaissement.Statut.CLOTUREE, 'clôturée'),
                            (RemiseEncaissement.Statut.VALIDEE, 'validée')):
            RemiseEncaissement.objects.filter(pk=remise.pk).update(
                statut=statut)
            for detail in refus():
                self.assertIn(f'{remise.reference}, {mot}.', detail)
                self.assertIn('Si le chèque est revenu impayé, rejetez-le ; '
                              'sinon annulez la facture.', detail)
                self.assertNotIn('retirez-le', detail)
        p = self._relire(p)
        self.assertEqual(p.statut, 'encaisse')
        self.assertEqual(p.facture_id, facture.id)


# ── Passe-outre du directeur, vague 2 (règle fondateur du 03/12/2026) ──────
# Un paiement ne se supprime pas (il se rejette ou sa saisie s'annule) : la
# route DELETE n'existe que pour le Directeur, qui passe outre avec l'en-tête.

ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


def _api_role(company, permissions):
    from apps.roles.models import Role
    n = _nxt()
    role = Role.objects.create(company=company, nom=f'Rôle po {n}',
                               est_systeme=True, permissions=list(permissions))
    user = User.objects.create_user(username=f'afac17_po_{n}', password='x',
                                    company=company)
    user.role = role
    user.save(update_fields=['role'])
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _journal(objet_id):
    from django.apps import apps as django_apps
    AuditLog = django_apps.get_model('audit', 'AuditLog')
    return AuditLog.objects.filter(
        object_id=str(objet_id), detail__startswith='Passe-outre du directeur')


class SuppressionPaiementDirecteurTests(_FabriquesAfac17):
    """DELETE paiements/<id>/ : 405 pour tout compte non Directeur ; 409
    marqué sans l'en-tête ; suppression + statut recalculé avec l'en-tête."""

    def setUp(self):
        from apps.roles.permissions_registre import (
            ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS)
        super().setUp()
        self.api_dir = _api_role(self.company, DIRECTEUR_PERMISSIONS)
        self.api_adm = _api_role(self.company, ADMIN_PERMISSIONS)

    def _payee(self):
        from apps.ventes.domain.encaissements import recalculer_statut_paiement
        facture = self._facture()
        paiement = self._paiement(facture, montant='12000')
        recalculer_statut_paiement(facture)
        self.assertEqual(self._relire(facture).statut, 'payee')
        return facture, paiement

    def test_sans_entete_409_marque_pour_le_directeur_405_pour_les_autres(self):
        from apps.facturation.suppression import REFUS_PAIEMENT_SEUL
        facture, paiement = self._payee()
        # Responsable et Administrateur (pas Directeur) : le 405 d'hier,
        # en-tête ou pas.
        for api in (self.api, self.api_adm):
            for entetes in ({}, ENTETE):
                r = api.delete(f'{BASE}/{paiement.id}/', **entetes)
                self.assertEqual(r.status_code, 405,
                                 getattr(r, 'data', r.content))
        r = self.api_dir.delete(f'{BASE}/{paiement.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'], REFUS_PAIEMENT_SEUL)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        effet = r.data['passe_outre_effet']
        self.assertIn(facture.reference, effet)
        self.assertIn('« Payée » aujourd\'hui', effet)
        self.assertIn('son statut est recalculé', effet)
        self.assertTrue(type(paiement).objects.filter(pk=paiement.pk).exists())
        self.assertEqual(self._relire(facture).statut, 'payee')
        self.assertFalse(_journal(paiement.pk).exists())

    def test_directeur_sans_droit_d_encaisser_403_qui_dit_ce_qui_manque(self):
        """Le seul compte qui agit doit porter le droit des gestes d'argent :
        un rôle Directeur privé de ``encaisser`` est refusé, en-tête ou pas,
        par un 403 qui nomme le droit manquant ; rien n'est supprimé."""
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        _facture, paiement = self._payee()
        api = _api_role(self.company, [
            code for code in DIRECTEUR_PERMISSIONS if code != 'encaisser'])
        for entetes in ({}, ENTETE):
            r = api.delete(f'{BASE}/{paiement.id}/', **entetes)
            self.assertEqual(r.status_code, 403, getattr(r, 'data', r.content))
            self.assertIn("droit d'encaissement", str(r.data))
        self.assertTrue(type(paiement).objects.filter(pk=paiement.pk).exists())
        self.assertFalse(_journal(paiement.pk).exists())

    def test_entete_directeur_supprime_et_recalcule_la_facture(self):
        facture, paiement = self._payee()
        pk = paiement.pk
        r = self.api_dir.delete(f'{BASE}/{pk}/', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r.content))
        self.assertFalse(type(paiement).objects.filter(pk=pk).exists())
        facture = self._relire(facture)
        self.assertEqual(facture.statut, 'emise')
        self.assertEqual(facture.montant_du, Decimal('12000.00'))
        ligne = _journal(pk).get()
        self.assertEqual(ligne.action, 'delete')
        champs = {c['field']: c for c in ligne.changes}
        self.assertEqual(champs['montant']['old'], '12000.00')
        self.assertEqual(champs['mode']['old'], 'virement')
        self.assertEqual(champs['facture']['old'], facture.reference)
        self.assertEqual(champs['date_paiement']['old'], str(date.today()))

    def test_quittance_emise_le_dialogue_dit_ce_que_devient_son_numero(self):
        """La dernière quittance émise voit son numéro REPRIS par la suivante
        (plus haut utilisé + 1) ; toute autre laisse un trou."""
        facture, paiement = self._payee()
        type(paiement).objects.filter(pk=paiement.pk).update(
            numero_recu='REC-0007')
        r = self.api_dir.delete(f'{BASE}/{paiement.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        effet = r.data['passe_outre_effet']
        self.assertIn('Sa quittance REC-0007', effet)
        self.assertIn('sera repris par une prochaine quittance', effet)
        autre = self._paiement(self._facture(), montant='100')
        type(autre).objects.filter(pk=autre.pk).update(numero_recu='REC-0008')
        r = self.api_dir.delete(f'{BASE}/{paiement.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        effet = r.data['passe_outre_effet']
        self.assertIn('Sa quittance REC-0007', effet)
        self.assertIn('ne sera pas réattribué', effet)

    def test_avance_non_ventilee_supprimee(self):
        from apps.ventes.models import Paiement
        avance = Paiement.objects.create(
            company=self.company, facture=None, client=self.client_obj,
            montant=Decimal('800'), date_paiement=date.today(),
            mode='especes',
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE)
        r = self.api_dir.delete(f'{BASE}/{avance.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('aucune facture ne change', r.data['passe_outre_effet'])
        r = self.api_dir.delete(f'{BASE}/{avance.id}/', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r.content))
        self.assertFalse(Paiement.objects.filter(pk=avance.pk).exists())

    def test_remise_d_encaissement_bloque_meme_le_directeur(self):
        from apps.ventes.models import (
            LigneRemiseEncaissement, RemiseEncaissement,
        )
        facture = self._facture()
        p = self._paiement(facture, mode='especes')
        remise = RemiseEncaissement.objects.create(
            company=self.company, technicien=self.user,
            reference=f'REM-AFAC17PO-{_nxt()}', date_collecte=date.today(),
            montant_declare=Decimal('5000'), created_by=self.user)
        LigneRemiseEncaissement.objects.create(remise=remise, paiement=p)
        for entetes in ({}, ENTETE):
            r = self.api_dir.delete(f'{BASE}/{p.id}/', **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertTrue(r.data['detail'].startswith(
                'Un paiement ne se supprime pas'))
            self.assertIn(remise.reference, r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.assertTrue(type(p).objects.filter(pk=p.pk).exists())
        self.assertFalse(_journal(p.pk).exists())

    def test_avance_ventilee_bloque_meme_le_directeur(self):
        from apps.ventes.models import AffectationPaiement, Paiement
        facture = self._facture()
        avance = Paiement.objects.create(
            company=self.company, facture=None, client=self.client_obj,
            montant=Decimal('500'), date_paiement=date.today(),
            mode='virement',
            statut_affectation=Paiement.StatutAffectation.AFFECTE)
        AffectationPaiement.objects.create(
            company=self.company, paiement=avance, facture=facture,
            montant=Decimal('500'))
        for entetes in ({}, ENTETE):
            r = self.api_dir.delete(f'{BASE}/{avance.id}/', **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn(facture.reference, r.data['detail'])
            self.assertIn('annulez plutôt sa saisie', r.data['detail'].lower())
            self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Paiement.objects.filter(pk=avance.pk).exists())

    def test_paiement_du_portail_bloque_meme_le_directeur(self):
        from apps.ventes.models import Paiement
        facture = self._facture()
        p = Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal('1000'),
            date_paiement=date.today(), mode='carte',
            note='Paiement encaissé au portail client.')
        for entetes in ({}, ENTETE):
            r = self.api_dir.delete(f'{BASE}/{p.id}/', **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn('portail client', r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Paiement.objects.filter(pk=p.pk).exists())
