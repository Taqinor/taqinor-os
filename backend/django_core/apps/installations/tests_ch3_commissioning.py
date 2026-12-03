"""
CH3 — Fiche de recette IEC 62446-1 (mise en service structurée).

Couvre :
  * un chantier enregistre un jeu d'essais IEC 62446-1 structuré (une fiche par
    chantier, idempotente) sans détruire les champs libres historiques ;
  * un relevé I-V calcule son écart Pmax et lève le drapeau de défaut ;
  * le gate « Mise en service » (CH2) REQUIERT une fiche PASSÉE : une fiche non
    conforme bloque, une fiche conforme (ou conforme avec réserves) débloque ;
  * repli historique : un chantier d'avant CH3 avec `mes_*` renseignés n'est
    pas bloqué rétroactivement ;
  * scope multi-société de l'API.

Run :
    python manage.py test apps.installations.tests_ch3_commissioning -v2
"""
import itertools
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.installations.models import (
    CommissioningRecord, Installation,
)
from apps.installations.services import (
    DATE_RECETTE_STRUCTUREE,
    ESSAIS_RECETTE, compute_iv_ecart, ensure_commissioning_record,
    seed_stages, verifier_transition_statut,
)

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'
#: ACSV24 — un chantier créé avant la fiche IEC structurée (CH3).
AVANT_CH3 = DATE_RECETTE_STRUCTUREE - timedelta(days=1)


def make_company():
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=f'ch3-co-{n}', defaults={'nom': f'CH3 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable'):
    return User.objects.create_user(
        username=f'ch3-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_installation(company, statut=Installation.Statut.EN_COURS):
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Client', prenom='CH3',
        email=f'ch3-{company.id}-{n}@example.invalid')
    return Installation.objects.create(
        company=company, reference=f'CHT-CH3-{n}', client=client,
        statut=statut)


def _seuil_societe(company, valeur):
    """CIQ626 — écart de Pmax toléré SAISI par la société (CIQ622)."""
    from apps.parametres.models import CompanyProfile
    profil = CompanyProfile.get(company)
    profil.recette_ecart_pmax_pct = Decimal(valeur)
    profil.save()


class CommissioningRecordServiceTests(TestCase):
    def setUp(self):
        self.company = make_company()

    def test_ensure_record_idempotent(self):
        inst = make_installation(self.company)
        r1 = ensure_commissioning_record(inst)
        r2 = ensure_commissioning_record(inst)
        self.assertEqual(r1.id, r2.id)
        self.assertEqual(
            CommissioningRecord.objects.filter(installation=inst).count(), 1)
        self.assertEqual(r1.company_id, self.company.id)

    def test_champs_libres_historiques_conserves(self):
        inst = make_installation(self.company)
        inst.mes_pv_notes = 'PV signé le 12/06'
        inst.mes_production_test = Decimal('5.4')
        inst.save(update_fields=['mes_pv_notes', 'mes_production_test'])
        ensure_commissioning_record(inst)
        inst.refresh_from_db()
        # La fiche structurée ne détruit rien.
        self.assertEqual(inst.mes_pv_notes, 'PV signé le 12/06')
        self.assertEqual(inst.mes_production_test, Decimal('5.4'))

    def test_iv_ecart_et_defaut(self):
        from apps.installations.models import CommissioningIVReading
        inst = make_installation(self.company)
        record = ensure_commissioning_record(inst)
        # CIQ626 — aucune tolérance codée : le seuil est SAISI par la société
        # (5 % ici, explicitement) ; sous-performance de 10 % → défaut.
        _seuil_societe(self.company, '5')
        reading = CommissioningIVReading(
            record=record, company=self.company, string_label='S1',
            pmax_mesure_w=Decimal('900'), pmax_attendu_w=Decimal('1000'))
        compute_iv_ecart(reading)
        self.assertEqual(reading.ecart_pmax_pct, Decimal('-10.00'))
        self.assertTrue(reading.defaut_detecte)
        # Écart faible → pas de défaut.
        ok = CommissioningIVReading(
            record=record, company=self.company, string_label='S2',
            pmax_mesure_w=Decimal('990'), pmax_attendu_w=Decimal('1000'))
        compute_iv_ecart(ok)
        self.assertFalse(ok.defaut_detecte)


class CommissioningGateTests(TestCase):
    def setUp(self):
        self.company = make_company()
        seed_stages(self.company)

    def test_fiche_non_conforme_bloque_le_gate(self):
        inst = make_installation(self.company)
        record = ensure_commissioning_record(inst)
        record.resultat = CommissioningRecord.Resultat.NON_CONFORME
        record.save(update_fields=['resultat'])
        inst.refresh_from_db()
        raisons = verifier_transition_statut(
            inst, Installation.Statut.INSTALLE)
        self.assertTrue(any('62446' in r for r in raisons), raisons)

    def test_fiche_conforme_debloque(self):
        inst = make_installation(self.company)
        record = ensure_commissioning_record(inst)
        record.resultat = CommissioningRecord.Resultat.CONFORME
        record.save(update_fields=['resultat'])
        inst.refresh_from_db()
        raisons = verifier_transition_statut(
            inst, Installation.Statut.INSTALLE)
        self.assertEqual(raisons, [])

    def test_fiche_reserves_debloque(self):
        inst = make_installation(self.company)
        record = ensure_commissioning_record(inst)
        record.resultat = CommissioningRecord.Resultat.RESERVES
        record.save(update_fields=['resultat'])
        inst.refresh_from_db()
        raisons = verifier_transition_statut(
            inst, Installation.Statut.INSTALLE)
        self.assertEqual(raisons, [])

    def test_repli_historique_ne_bloque_pas(self):
        # Aucune fiche structurée, mais des mes_* renseignés (chantier d'avant
        # CH3) → pas de blocage rétroactif.
        inst = make_installation(self.company)
        inst.mes_production_test = Decimal('6.0')
        inst.save(update_fields=['mes_production_test'])
        # ACSV24 — repli `mes_*` réservé aux chantiers d'avant CH3.
        Installation.objects.filter(pk=inst.pk).update(date_creation=AVANT_CH3)
        inst.refresh_from_db()
        raisons = verifier_transition_statut(
            inst, Installation.Statut.INSTALLE)
        self.assertEqual(raisons, [])

    def test_repli_mes_refuse_apres_ch3(self):
        """ACSV24 (C-ACSV-139) — chantier créé aujourd'hui, sans fiche, avec
        `mes_production_test` : refusé au gate. ROUGE AVANT : aucune raison."""
        inst = make_installation(self.company)
        inst.mes_production_test = Decimal('6.0')
        inst.save(update_fields=['mes_production_test'])
        raisons = verifier_transition_statut(
            inst, Installation.Statut.INSTALLE)
        # Raison préfixée par l'étape franchie (« Étape « … » : … »).
        self.assertTrue(any(r.endswith('Fiche de recette IEC 62446-1 non enregistrée.')
                            for r in raisons), raisons)


class CommissioningApiTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)

    def test_ouvrir_et_lire_recette(self):
        inst = make_installation(self.company)
        r = self.api.post(f'{BASE}/chantiers/{inst.id}/recette/')
        self.assertEqual(r.status_code, 201, r.data)
        rid = r.data['id']
        r2 = self.api.get(f'{BASE}/chantiers/{inst.id}/recette/')
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data['id'], rid)

    def test_maj_resultat_et_iv(self):
        inst = make_installation(self.company)
        rec = ensure_commissioning_record(inst, self.user)
        # CIQ625 — le résultat est CALCULÉ : un seul essai vrai ne suffit
        # plus (« conforme » demandé, « en cours » servi) ; tous les essais
        # vrais ⇒ conforme, donc fiche passée.
        r = self.api.patch(
            f'{BASE}/recettes-commissioning/{rec.id}/',
            {'resultat': 'conforme', 'isolement_mohm': '2.5',
             'isolement_ok': True}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['resultat'], 'en_cours')
        self.assertFalse(r.data['passe'])
        tous_vrais = {champ: True for champ in ESSAIS_RECETTE}
        r = self.api.patch(
            f'{BASE}/recettes-commissioning/{rec.id}/', tous_vrais,
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['resultat'], 'conforme')
        self.assertTrue(r.data['passe'])
        _seuil_societe(self.company, '5')  # CIQ626 — seuil saisi
        r2 = self.api.post(
            f'{BASE}/recettes-commissioning/{rec.id}/ajouter-iv/',
            {'string_label': 'S1', 'pmax_mesure_w': '800',
             'pmax_attendu_w': '1000'}, format='json')
        self.assertEqual(r2.status_code, 201, r2.data)
        self.assertTrue(r2.data['defaut_detecte'])
        self.assertEqual(Decimal(str(r2.data['ecart_pmax_pct'])),
                         Decimal('-20.00'))
        # Un string en défaut est un essai faux : la fiche n'est plus passée.
        rec.refresh_from_db()
        self.assertEqual(rec.resultat, 'non_conforme')
        self.assertFalse(rec.passe)

    def test_fiche_verrouillee_apres_pv_signe(self):
        """ACSV19 (C-ACSV-024) — PV du chantier signé : la fiche IEC est
        figée (PATCH, ajouter-iv : 409 ``verrouillee`` ; DELETE refusé), le
        résultat reste conforme ; servie avec ``verrouillee: true``.
        ROUGE AVANT : PATCH 200, résultat non conforme."""
        from django.utils import timezone
        inst = make_installation(self.company)
        rec = ensure_commissioning_record(inst, self.user)
        url = f'{BASE}/recettes-commissioning/{rec.id}/'
        r = self.api.patch(url, {champ: True for champ in ESSAIS_RECETTE}, format='json')
        self.assertEqual(r.data['resultat'], 'conforme')
        self.assertFalse(r.data['verrouillee'])
        Installation.objects.filter(pk=inst.pk).update(signe_le=timezone.now())
        msg = 'Recette IEC 62446-1 verrouillée : le PV de réception est signé.'
        r = self.api.patch(url, {'isolement_ok': False}, format='json')
        self.assertEqual(r.status_code, 409, r.data)  # ENF11 : refus d'état
        self.assertEqual(r.data['verrouillee'], msg)
        corps_iv = {'string_label': 'S1', 'pmax_mesure_w': '800', 'pmax_attendu_w': '1000'}
        r = self.api.post(f'{url}ajouter-iv/', corps_iv, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(self.api.delete(url).status_code, (400, 409))
        rec.refresh_from_db()
        self.assertEqual(rec.resultat, 'conforme')
        self.assertTrue(self.api.get(url).data['verrouillee'])

    def test_ecart_iv_hors_colonne_409_sans_ecriture(self):
        """ENF48 — api-fuzz : mesuré 469 W / attendu -0,30 W donnait un écart
        hors de la colonne (6 chiffres) → 500. Refus 409 nommé, rien d'écrit."""
        from .models import CommissioningIVReading
        inst = make_installation(self.company)
        rec = ensure_commissioning_record(inst, self.user)
        r = self.api.post(
            f'{BASE}/recettes-commissioning/{rec.id}/ajouter-iv/',
            {'string_label': '0', 'pmax_mesure_w': '469.',
             'pmax_attendu_w': '-.30'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('pmax_attendu_w', r.data)
        self.assertFalse(
            CommissioningIVReading.objects.filter(record=rec).exists())

    def test_scope_par_societe(self):
        autre = make_company()
        inst_autre = make_installation(autre)
        rec = ensure_commissioning_record(inst_autre)
        # Le demandeur ne voit jamais la fiche d'une autre société.
        r = self.api.get(f'{BASE}/recettes-commissioning/{rec.id}/')
        self.assertEqual(r.status_code, 404)


# ── Le directeur peut tout (règle fondateur du 03/12/2026) ─────────────────
# Le verrou « PV signé » (ACSV19) et la fiche PASSÉE sont des gels PAR STATUT :
# le PV signé est figé en GED à la signature (ADOC71), il ne relit pas la
# fiche. L'équipe garde le 409 d'hier ; le Directeur passe outre.

ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
MSG_VERROU = 'Recette IEC 62446-1 verrouillée : le PV de réception est signé.'


def _compte_role(company, nom, permissions):
    from apps.roles.models import Role
    role = Role.objects.create(company=company, nom=nom, est_systeme=True,
                               permissions=list(permissions))
    return User.objects.create_user(
        username=f'ch3-{nom}-{next(_seq)}', password='x', company=company,
        role=role)


def _lignes_passe_outre():
    from apps.audit.models import AuditLog
    return AuditLog.objects.filter(
        detail__startswith='Passe-outre du directeur')


class RecettePasseOutreTests(TestCase):
    def setUp(self):
        from django.utils import timezone
        from apps.roles import permissions_registre as registre
        self.company = make_company()
        self.directeur = _compte_role(
            self.company, 'Directeur', registre.DIRECTEUR_PERMISSIONS)
        self.administrateur = _compte_role(
            self.company, 'Administrateur', registre.ADMIN_PERMISSIONS)
        self.inst = make_installation(self.company)
        self.rec = ensure_commissioning_record(self.inst, self.directeur)
        CommissioningRecord.objects.filter(pk=self.rec.pk).update(
            **{champ: True for champ in ESSAIS_RECETTE}, resultat='conforme')
        Installation.objects.filter(pk=self.inst.pk).update(
            signe_le=timezone.now())
        self.url = f'{BASE}/recettes-commissioning/{self.rec.id}/'
        self.iv = {'string_label': 'S1', 'pmax_mesure_w': '990',
                   'pmax_attendu_w': '1000'}

    def test_sans_entete_409_marque_pour_le_directeur_seulement(self):
        from .models import CommissioningIVReading
        api = auth(self.directeur)
        for r in (api.patch(self.url, {'isolement_ok': False}, format='json'),
                  api.post(f'{self.url}ajouter-iv/', self.iv, format='json')):
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['verrouillee'], MSG_VERROU)
            self.assertEqual(r.data['detail'], MSG_VERROU)
            self.assertEqual(r.data['passe_outre'], 'directeur')
            self.assertIn('PV de réception signé garde les valeurs signées',
                          r.data['passe_outre_effet'])
        r = api.delete(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'], MSG_VERROU)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        api = auth(self.administrateur)
        r = api.patch(self.url, {'isolement_ok': False}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['verrouillee'], MSG_VERROU)
        self.assertNotIn('passe_outre', r.data)
        r = api.delete(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data, {'detail': MSG_VERROU})
        self.rec.refresh_from_db()
        self.assertTrue(self.rec.isolement_ok)
        self.assertFalse(CommissioningIVReading.objects.filter(
            record=self.rec).exists())
        self.assertFalse(_lignes_passe_outre().exists())

    def test_entete_et_directeur_modifie_ajoute_supprime_et_journalise(self):
        from .models import CommissioningIVReading
        api = auth(self.directeur)
        r = api.patch(self.url, {'isolement_mohm': '3.1'}, format='json',
                      **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.rec.refresh_from_db()
        self.assertEqual(self.rec.isolement_mohm, Decimal('3.1'))
        r = api.post(f'{self.url}ajouter-iv/', self.iv, format='json',
                     **ENTETE)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(CommissioningIVReading.objects.filter(
            record=self.rec).exists())
        r = api.delete(self.url, **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(CommissioningRecord.objects.filter(
            pk=self.rec.pk).exists())
        lignes = list(_lignes_passe_outre().order_by('id'))
        self.assertEqual([ligne.action for ligne in lignes],
                         ['update', 'update', 'delete'])
        for ligne in lignes:
            self.assertIn(self.inst.reference, ligne.detail)
            self.assertEqual(ligne.user, self.directeur)

    def test_pv_signe_fige_avant_l_ecriture_sinon_refus_pour_tous(self):
        """Le PV signé garde les valeurs signées : il est figé dans les
        documents AVANT la correction ou la suppression, et on VÉRIFIE qu'il
        l'est (le dépôt avale ses pannes) ; pas figé : rien n'est écrit."""
        from unittest import mock
        api = auth(self.directeur)
        gel = 'apps.documents.builders.figer_documents_signes'
        fige = 'apps.documents.builders.pv_signe_est_fige'
        with mock.patch(gel, return_value={}) as appel,                 mock.patch(fige, return_value=False):
            r = api.patch(self.url, {'isolement_mohm': '3.1'}, format='json',
                          **ENTETE)
            suppression = api.delete(self.url, **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(r.data['verrouillee'].startswith(MSG_VERROU))
        self.assertIn('figé', r.data['verrouillee'])
        self.assertNotIn('passe_outre', r.data)
        self.assertEqual(suppression.status_code, 409, suppression.data)
        self.assertIn('figé', suppression.data['detail'])
        self.assertNotIn('passe_outre', suppression.data)
        self.assertEqual(appel.call_args.args[0].pk, self.inst.pk)
        self.rec.refresh_from_db()  # toujours là, inchangée
        self.assertNotEqual(self.rec.isolement_mohm, Decimal('3.1'))
        self.assertFalse(_lignes_passe_outre().exists())
        with mock.patch(gel, return_value={}),                 mock.patch(fige, return_value=True):
            r = api.patch(self.url, {'isolement_mohm': '3.1'}, format='json',
                          **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)

    def test_entete_et_autre_role_reponse_d_hier(self):
        api = auth(self.administrateur)
        r = api.patch(self.url, {'isolement_ok': False}, format='json',
                      **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = api.delete(self.url, **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data, {'detail': MSG_VERROU})
        self.assertTrue(CommissioningRecord.objects.filter(
            pk=self.rec.pk).exists())
        self.assertFalse(_lignes_passe_outre().exists())

    def test_fiche_passee_sans_pv_signe_supprimee_par_le_directeur(self):
        """Le motif « fiche PASSÉE » est aussi un gel par statut (l'équipe le
        lève en corrigeant le résultat) : marqué, puis franchi."""
        Installation.objects.filter(pk=self.inst.pk).update(signe_le=None)
        r = auth(self.administrateur).delete(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = auth(self.directeur).delete(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('PASSÉE', r.data['detail'])
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = auth(self.directeur).delete(self.url, **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertEqual(_lignes_passe_outre().get().action, 'delete')
