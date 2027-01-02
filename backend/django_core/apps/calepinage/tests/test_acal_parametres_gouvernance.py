"""ACAL302 — clés de gouvernance = ``calepinage_approuver`` ; chaque
changement de réglage calepinage est journalisé (auteur, avant, après).

Constat C-ACAL-069 (audit 2026-10-04) : un porteur de ``calepinage_gerer``
seul pouvait, par un simple PUT, couper la vue restreinte au responsable,
l'approbation exigée ou le feu vert bureau d'études — et aucun changement
de réglage n'était tracé.

Rôles RÉELS (``Responsable`` : gérer sans approuver ; ``Directeur`` :
approbateur), route réelle, ``SettingsAuditLog`` réel — aucun mock.

D-ACAL-61 (= b, fondateur 19/12/2026) : l'état « a » (un Commercial change les
réglages société et lance le recalcul en masse) est retiré — ``DecisionACAL61Test``
le prouve sur les rôles SYSTÈME par défaut (Commercial / Commercial responsable /
Directeur) : écrire une section société ou « tout recalculer » exige
``calepinage_approuver`` ; lire et régler UN calepinage restent au Commercial.

Run :
    python manage.py test apps.calepinage.tests.test_acal_parametres_gouvernance -v2
"""
from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import ParametresCalepinage
from apps.calepinage.services.parametres import enregistrer_parametres
from apps.calepinage.services.rapport.production import (
    _ligne_co2, facteur_co2_imprimable,
)
from apps.parametres.models_audit import SettingsAuditLog
from apps.parametres.models_company import CompanyProfile
from apps.parametres.selectors import facteur_co2_reseau
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    DIRECTEUR_PERMISSIONS, RESPONSABLE_PERMISSIONS,
)
from authentication.models import Company

User = get_user_model()
URL = '/api/django/calepinage/parametres/'

GOUVERNANCE = {'vue_restreinte_au_responsable': True,
               'approbation_exigee': True,
               'feu_vert_bureau_etudes': True}


def _client(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class GouvernanceTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Gouvernance Co',
                                              slug='acal302-gouv')
        responsable = Role.objects.create(
            company=self.company, nom='Responsable',
            permissions=list(RESPONSABLE_PERMISSIONS))
        directeur = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.resp = User.objects.create_user(
            username='acal302_resp', password='x', company=self.company,
            role=responsable)
        self.dir = User.objects.create_user(
            username='acal302_dir', password='x', company=self.company,
            role=directeur)
        self.api_resp = _client(self.resp)
        self.api_dir = _client(self.dir)
        enregistrer_parametres(self.company, {'presets': dict(
            GOUVERNANCE, jeux=[{'id': 'std', 'nom': 'Standard'}])})
        SettingsAuditLog.objects.filter(company=self.company).delete()

    def _presets(self):
        return ParametresCalepinage.objects.get(company=self.company).presets

    def _journal(self):
        return SettingsAuditLog.objects.filter(company=self.company,
                                               section='calepinage')

    def _put_presets(self, api, **changes):
        presets = dict(self._presets(), **changes)
        return api.put(URL, {'presets': presets}, format='json')

    def test_gerer_seul_ne_desactive_pas_la_vue_restreinte(self):
        avant = self._presets()
        reponse = self._put_presets(self.api_resp,
                                    vue_restreinte_au_responsable=False)
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.assertIn('reglages_societe', reponse.data)  # D-ACAL-104
        self.assertEqual(self._presets(), avant)
        self.assertFalse(self._journal().exists())

    def test_gerer_seul_ne_desactive_pas_l_approbation_exigee_ni_le_feu_vert(
            self):
        for cle in ('approbation_exigee', 'feu_vert_bureau_etudes'):
            with self.subTest(cle=cle):
                reponse = self._put_presets(self.api_resp, **{cle: False})
                self.assertEqual(reponse.status_code, 403, reponse.data)
                # D-ACAL-104 : le refus vient désormais d'AVANT la clé (écrire un réglage société exige
                # ``calepinage_approuver``) ; la garde par clé reste en seconde ligne pour un appel système.
                self.assertIn('reglages_societe', reponse.data)
                self.assertIs(self._presets()[cle], True)

    def test_section_recopiee_inchangee_passe(self):
        reponse = self._put_presets(
            self.api_dir, jeux=[{'id': 'std', 'nom': 'Standard v2'}])
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(self._presets()['jeux'][0]['nom'], 'Standard v2')
        reponse = self.api_dir.put(
            URL, {'degagements': {'retrait_rive_m': 0.5}}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)

    def test_approbateur_change_la_gouvernance(self):
        reponse = self._put_presets(self.api_dir,
                                    vue_restreinte_au_responsable=False)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIs(self._presets()['vue_restreinte_au_responsable'], False)

    def test_chaque_changement_est_journalise_avec_auteur_avant_apres(self):
        self._put_presets(self.api_dir, vue_restreinte_au_responsable=False)
        self.api_dir.put(URL, {'degagements': {'retrait_rive_m': 0.5}},
                         format='json')
        lignes = {ligne.field: ligne for ligne in self._journal()}
        self.assertEqual(sorted(lignes), [
            'degagements.retrait_rive_m',
            'presets.vue_restreinte_au_responsable'])
        gouv = lignes['presets.vue_restreinte_au_responsable']
        self.assertEqual((gouv.user_id, gouv.old_value, gouv.new_value),
                         (self.dir.pk, 'True', 'False'))
        allee = lignes['degagements.retrait_rive_m']
        self.assertEqual((allee.user_id, allee.old_value, allee.new_value),
                         (self.dir.pk, '', '0.5'))

    def test_jeux_de_reglages_passent_par_le_put_fusionne(self):
        """ACAL347 (c) : un jeu s'ajoute par le PUT ``parametres/``, les
        jumeaux ``enregistrer_jeu`` / ``retirer_jeu`` n'existent plus."""
        from apps.calepinage.services import presets
        for nom in ('enregistrer_jeu', 'retirer_jeu'):
            self.assertFalse(hasattr(presets, nom), nom)
        jeux = self._presets()['jeux'] + [{'id': 'nouveau', 'nom': 'Nouveau'}]
        reponse = self._put_presets(self.api_dir, jeux=jeux)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual([jeu['id'] for jeu in self._presets()['jeux']],
                         ['std', 'nouveau'])

    def test_put_sans_changement_ne_journalise_rien(self):
        reponse = self._put_presets(self.api_dir)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertFalse(self._journal().exists())


class ReglagesSocieteReserveAuxApprobateursTest(TestCase):
    """D-ACAL-104 — « Managers only, both » : écrire un réglage de la SOCIÉTÉ exige le droit
    d'appliquer / retirer le profil de départ (``calepinage_approuver``) ; un Responsable
    (``calepinage_gerer`` sans approuver) LIT toujours et règle toujours SON calepinage."""

    BASE = '/api/django/calepinage/'

    def setUp(self):
        from apps.calepinage.models import Calepinage
        self.company = Company.objects.create(nom='Reserve Co', slug='acal104-reserve')
        responsable = Role.objects.create(
            company=self.company, nom='Responsable',
            permissions=list(RESPONSABLE_PERMISSIONS))
        directeur = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.resp = User.objects.create_user(
            username='acal104_resp', password='x', company=self.company, role=responsable)
        self.dir = User.objects.create_user(
            username='acal104_dir', password='x', company=self.company, role=directeur)
        self.api_resp = _client(self.resp)
        self.api_dir = _client(self.dir)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=9_999_999, titre='Projet')

    def _refuse(self, reponse):
        self.assertEqual(reponse.status_code, 403, getattr(reponse, 'data', None))
        self.assertIn('reglages_societe', reponse.data)

    def test_les_routes_d_ecriture_de_la_societe_refusent_qui_ne_peut_pas_approuver(self):
        b = self.BASE
        self._refuse(self.api_resp.put(b + 'parametres/', {'imagerie': {}}, format='json'))
        self._refuse(self.api_resp.put(b + 'parametres/profils-types/', {'profils': []}, format='json'))
        self._refuse(self.api_resp.post(b + 'gabarits-dossiers/', {}, format='json'))
        self._refuse(self.api_resp.patch(b + 'gabarits-dossiers/1/', {}, format='json'))
        self._refuse(self.api_resp.delete(b + 'gabarits-dossiers/1/'))
        self._refuse(self.api_resp.post(b + 'calepinages/systemes-fixation/', {}, format='json'))
        self._refuse(self.api_resp.patch(b + 'calepinages/systemes-fixation/1/', {}, format='json'))
        self._refuse(self.api_resp.delete(b + 'calepinages/systemes-fixation/1/'))

    def test_lire_reste_ouvert_a_qui_ne_peut_pas_approuver(self):
        b = self.BASE
        for chemin in ('parametres/', 'parametres/profils-types/', 'gabarits-dossiers/',
                       'calepinages/systemes-fixation/'):
            with self.subTest(chemin=chemin):
                self.assertEqual(self.api_resp.get(b + chemin).status_code, 200, chemin)

    def test_un_approbateur_ecrit_toujours(self):
        b = self.BASE
        self.assertEqual(self.api_dir.put(b + 'parametres/', {'imagerie': {}}, format='json').status_code, 200)
        self.assertEqual(self.api_dir.put(
            b + 'parametres/profils-types/', {'profils': []}, format='json').status_code, 200)
        for reponse in (self.api_dir.post(b + 'gabarits-dossiers/', {}, format='json'),
                        self.api_dir.post(b + 'calepinages/systemes-fixation/', {}, format='json')):
            self.assertNotEqual(reponse.status_code, 403, reponse.data)

    def test_source_partagee_des_degagements_aller_retour(self):
        """D-ACAL-105 — UNE source (``degagements.source``) couvre l'allée par défaut et le retrait de
        bord par défaut : écrite, relue par ``GET parametres/`` ; vidée, elle disparaît (« non sourcée »)."""
        b = self.BASE + 'parametres/'
        corps = {'degagements': {'allee_technique_m': 0.9, 'retrait_rive_m': 0.5,
                                 'source': '  notice X  '}}
        self.assertEqual(self.api_dir.put(b, corps, format='json').status_code, 200)
        servi = self.api_resp.get(b).data['degagements']
        self.assertEqual(servi['source'], 'notice X')
        corps['degagements']['source'] = ''
        self.assertEqual(self.api_dir.put(b, corps, format='json').status_code, 200)
        self.assertNotIn('source', self.api_resp.get(b).data['degagements'])

    def test_le_reglage_d_un_calepinage_reste_a_qui_peut_gerer(self):
        """La ligne entre société et projet : `PATCH calepinages/<id>/` (le calepinage d'UN projet)
        reste ``calepinage_gerer`` ; les routes ``parametres/``, ``gabarits-dossiers/`` et
        ``systemes-fixation/`` sont la société."""
        reponse = self.api_resp.patch(
            f'{self.BASE}calepinages/{self.calepinage.pk}/', {'titre': 'Réglé par le vendeur'},
            format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)


class DecisionACAL61Test(TestCase):
    """D-ACAL-61 = b — les réglages de SOCIÉTÉ (toutes les sections : hypothèses de pertes,
    mode météo, dégagements, préréglages…) et le recalcul en masse sont réservés au droit
    d'approbation, porté par défaut par Directeur, Administrateur et Commercial responsable
    (``permissions_registre.py`` : ``COMMERCIAL_RESP_PERMISSIONS``, D-ACAL-117). Le Commercial
    (``calepinage_gerer`` sans ``parametres_modifier``) LIT, et règle SON calepinage."""

    BASE = '/api/django/calepinage/'
    RECALCUL = BASE + 'parametres/recalculer-simulations/'
    #: Une écriture valide par geste refusé au Commercial : une perte (salissure), le mode
    #: météo, un dégagement, un préréglage sans clé de gouvernance.
    ECRITURES = {
        'pertes': {'simulation': {'salissure_mensuelle_pct': {
            'valeur': 2, 'source': 'texte', 'reference': 'relevé interne'}}},
        'meteo': {'simulation': {'mode_meteo': {
            'valeur': 'pluriannuel', 'source': 'societe', 'reference': 'fenêtre pluriannuelle'}}},
        'degagements': {'degagements': {'retrait_rive_m': 0.5}},
        'presets': {'presets': {'jeux': [{'id': 'std', 'nom': 'Standard'}]}},
    }

    def setUp(self):
        from apps.calepinage.models import Calepinage
        from apps.crm.models import Lead
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS,
        )

        self.company = Company.objects.create(nom='Decision 61 Co', slug='dacal61')
        comptes = {}
        for nom, permissions in (('Commercial', COMMERCIAL_PERMISSIONS),
                                 ('Commercial responsable', COMMERCIAL_RESP_PERMISSIONS),
                                 ('Directeur', DIRECTEUR_PERMISSIONS)):
            role = Role.objects.create(company=self.company, nom=nom,
                                       permissions=list(permissions))
            comptes[nom] = User.objects.create_user(
                username=f'dacal61_{len(comptes)}', password='x', company=self.company, role=role)
        self.commercial = comptes['Commercial']
        self.api_com = _client(self.commercial)
        self.api_resp = _client(comptes['Commercial responsable'])
        self.api_dir = _client(comptes['Directeur'])
        lead = Lead.objects.create(company=self.company, nom='Toiture 61', owner=self.commercial)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=lead.pk, titre='Projet du commercial',
            cree_par=self.commercial)

    def _recalculer(self, api):
        from unittest import mock

        with mock.patch('apps.calepinage.tasks.recalculer_pose_calepinage.delay'):
            return api.post(self.RECALCUL, {}, format='json')

    def test_commercial_ne_change_aucune_section_societe_et_le_motif_le_dit(self):
        from apps.calepinage.permissions import MESSAGE_REGLAGES_SOCIETE

        avant = self.api_com.get(self.BASE + 'parametres/').data
        corps = dict(self.ECRITURES, **{
            f'section_{section}': {section: {}} for section in ParametresCalepinage.SECTIONS})
        for geste, corps_put in corps.items():
            with self.subTest(geste=geste):
                reponse = self.api_com.put(self.BASE + 'parametres/', corps_put, format='json')
                self.assertEqual(reponse.status_code, 403, reponse.data)
                self.assertEqual(reponse.data['reglages_societe'], MESSAGE_REGLAGES_SOCIETE)
        self.assertEqual(self.api_com.get(self.BASE + 'parametres/').data, avant)
        self.assertFalse(SettingsAuditLog.objects.filter(company=self.company).exists())

    def test_commercial_ne_lance_pas_le_recalcul_en_masse_et_le_motif_le_dit(self):
        from apps.calepinage.views.parametres import MESSAGE_RECALCUL_SOCIETE
        from core.models import BackgroundJob

        reponse = self._recalculer(self.api_com)
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.assertEqual(reponse.data['reglages_societe'], MESSAGE_RECALCUL_SOCIETE)
        self.assertFalse(BackgroundJob.objects.filter(company=self.company).exists())

    def test_commercial_lit_les_reglages_societe(self):
        reponse = self.api_com.get(self.BASE + 'parametres/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(set(ParametresCalepinage.SECTIONS) - set(reponse.data), set())

    def test_responsable_et_directeur_changent_et_recalculent(self):
        for nom, api in (('Commercial responsable', self.api_resp), ('Directeur', self.api_dir)):
            for geste, corps_put in self.ECRITURES.items():
                with self.subTest(role=nom, geste=geste):
                    reponse = api.put(self.BASE + 'parametres/', corps_put, format='json')
                    self.assertEqual(reponse.status_code, 200, reponse.data)
            with self.subTest(role=nom, geste='recalcul'):
                reponse = self._recalculer(api)
                self.assertEqual(reponse.status_code, 202, reponse.data)
        reglages = ParametresCalepinage.objects.get(company=self.company)
        self.assertEqual(reglages.simulation['mode_meteo']['valeur'], 'pluriannuel')
        self.assertEqual(reglages.degagements['retrait_rive_m'], 0.5)

    def test_commercial_regle_toujours_son_calepinage(self):
        reponse = self.api_com.patch(
            f'{self.BASE}calepinages/{self.calepinage.pk}/', {'titre': 'Réglé par le commercial'},
            format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.titre, 'Réglé par le commercial')


URL_CO2 = f'{URL}facteur-co2/'
URL_PROFIL = '/api/django/parametres/update/'

#: Valeurs d'ESSAI (aucune n'est un facteur publié ni un défaut).
SAISIE_CO2 = {'valeur_kg_kwh': '0.5', 'date': '2026-01-15',
              'source': 'Source d’essai'}


class FacteurCo2SaisissableTest(TestCase):
    """D-ACAL-374 — le facteur d'émission de la société se saisit (valeur, date,
    source) : sans écran d'écriture, la ligne CO₂ ne revenait sur aucun
    document. Même droit que les autres réglages du calepinage."""

    def setUp(self):
        self.company = Company.objects.create(nom='CO2 Co', slug='co2-reglage')
        self.voisine = Company.objects.create(nom='CO2 Voisine',
                                              slug='co2-voisine')
        roles = {nom: Role.objects.create(
            company=self.company, nom=nom, permissions=list(perms))
            for nom, perms in (('Responsable', RESPONSABLE_PERMISSIONS),
                               ('Directeur', DIRECTEUR_PERMISSIONS))}
        self.resp = User.objects.create_user(
            username='co2_resp', password='x', company=self.company,
            role=roles['Responsable'])
        self.dir = User.objects.create_user(
            username='co2_dir', password='x', company=self.company,
            role=roles['Directeur'])
        self.api_resp = _client(self.resp)
        self.api_dir = _client(self.dir)

    def test_rien_tant_que_personne_n_a_saisi(self):
        reponse = self.api_dir.get(URL_CO2)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data, {
            'valeur_kg_kwh': None, 'date': None, 'source': '',
            'complet': False})

    def test_la_saisie_complete_rend_la_ligne_imprimable(self):
        reponse = self.api_dir.put(
            URL_CO2, dict(SAISIE_CO2, company=self.voisine.pk), format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data, dict(SAISIE_CO2, complet=True))
        self.assertEqual(self.api_dir.get(URL_CO2).data, reponse.data)
        facteur = facteur_co2_reseau(self.company)
        self.assertTrue(facteur_co2_imprimable(facteur))
        ligne = str(_ligne_co2({'p50_kwh': 10000}, facteur))
        for morceau in ('5,0 t', '0,5', 'Source d’essai', '15/01/2026'):
            self.assertIn(morceau, ligne)
        self.assertIsNone(facteur_co2_reseau(self.voisine))
        lignes = SettingsAuditLog.objects.filter(
            company=self.company, field__startswith='facteur_co2_reseau')
        self.assertEqual(lignes.count(), 3)
        self.assertEqual({ligne.user_id for ligne in lignes}, {self.dir.pk})

    def test_tout_vider_retire_le_facteur(self):
        self.api_dir.put(URL_CO2, SAISIE_CO2, format='json')
        reponse = self.api_dir.put(
            URL_CO2, {'valeur_kg_kwh': None, 'date': None, 'source': ''},
            format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIsNone(facteur_co2_reseau(self.company))
        self.assertIs(reponse.data['complet'], False)

    def test_un_refus_nomme_le_champ_et_n_ecrit_rien(self):
        demain = (timezone.localdate() + timedelta(days=1)).isoformat()
        for champ, valeur in (
                ('valeur_kg_kwh', '0'), ('valeur_kg_kwh', '-0.5'),
                ('valeur_kg_kwh', '500'), ('valeur_kg_kwh', None),
                ('valeur_kg_kwh', 'abc'), ('date', demain), ('date', None),
                ('date', '15/01'), ('source', '   '), ('source', 'x' * 201)):
            with self.subTest(champ=champ, valeur=valeur):
                reponse = self.api_dir.put(
                    URL_CO2, dict(SAISIE_CO2, **{champ: valeur}),
                    format='json')
                self.assertEqual(reponse.status_code, 400, reponse.data)
                self.assertIn(champ, reponse.data)
                self.assertIsNone(facteur_co2_reseau(self.company))

    def test_une_seule_validation_pour_les_deux_routes(self):
        demain = (timezone.localdate() + timedelta(days=1)).isoformat()
        complet = {'facteur_co2_reseau_g_kwh': '500.00',
                   'facteur_co2_reseau_date': '2026-01-15',
                   'facteur_co2_reseau_source': 'Source d’essai'}
        for champ, kg, champ_profil, valeur in (
                ('valeur_kg_kwh', '0', 'facteur_co2_reseau_g_kwh', '0'),
                ('valeur_kg_kwh', '500', 'facteur_co2_reseau_g_kwh',
                 '50000'),
                ('date', demain, 'facteur_co2_reseau_date', demain),
                ('source', '   ', 'facteur_co2_reseau_source', '   ')):
            with self.subTest(champ=champ, valeur=valeur):
                calepinage = self.api_dir.put(
                    URL_CO2, dict(SAISIE_CO2, **{champ: kg}), format='json')
                self.assertEqual(calepinage.status_code, 400)
                self.assertIn(champ, calepinage.data)
                profil = self.api_dir.patch(
                    URL_PROFIL, dict(complet, **{champ_profil: valeur}),
                    format='json')
                self.assertEqual(profil.status_code, 409, profil.data)
                self.assertIn(champ_profil, profil.data)
                self.assertIsNone(facteur_co2_reseau(self.company))

    def test_une_valeur_ancienne_invalide_ne_bloque_pas_le_reste(self):
        profil = CompanyProfile.get(company=self.company)
        profil.facteur_co2_reseau_g_kwh = Decimal('50000.00')
        profil.facteur_co2_reseau_source = ''
        profil.save()
        for corps in ({'rib': '1' * 24},
                      {'rib': '2' * 24,
                       'facteur_co2_reseau_g_kwh': '50000.00',
                       'facteur_co2_reseau_source': ''}):
            reponse = self.api_dir.patch(URL_PROFIL, corps, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.data)
        profil.refresh_from_db()
        self.assertEqual(profil.rib, '2' * 24)

    def test_meme_droit_que_les_autres_reglages(self):
        reponse = self.api_resp.put(URL_CO2, SAISIE_CO2, format='json')
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.assertIn('reglages_societe', reponse.data)
        self.assertIsNone(facteur_co2_reseau(self.company))
        self.assertEqual(self.api_resp.get(URL_CO2).status_code, 200)
