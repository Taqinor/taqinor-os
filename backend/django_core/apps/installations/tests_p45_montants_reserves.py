"""P45-01 / P45-02 (rejeu des droits du tour 5, lot 3 des chantiers).

P45-01 — « aucun montant visible sans le droit » : le texte libre d'une
réserve et sa trace (fil, historiques) ne montrent aucun montant écrit à qui
ne voit pas les montants de vente (Technicien) ; le Responsable et le
Directeur lisent le texte entier. Un test par lecteur.
P45-02 — la liste des équipes se lit par qui ouvre le Planning."""
import json
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company

from apps.installations import activity, intervention_activity, texte_libre
from apps.installations.models import Equipe, Installation, Intervention, Reserve
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_VENTES_PERMISSIONS, COMMERCIAL_PERMISSIONS, PERIMETRE_VENTES,
    TECHNICIEN_PERMISSIONS,
)

User = get_user_model()
BASE = '/api/django/installations'
CHIFFRE = '98765'
TEXTE = f'Carrelage fendu à l\'entrée.\nRetenue de {CHIFFRE} DH sur le solde.'


def _compte(codes):
    return SimpleNamespace(is_authenticated=True, is_superuser=False, role_id=1,
                           role=SimpleNamespace(permissions=list(codes)))


class RegleSansBaseTests(SimpleTestCase):
    def test_la_ligne_entiere_part_jamais_le_seul_mot(self):
        lu = texte_libre.sans_montant(TEXTE, _compte(TECHNICIEN_PERMISSIONS))
        self.assertEqual(
            lu, f"Carrelage fendu à l'entrée.\n{texte_libre.MENTION}")
        self.assertNotIn(CHIFFRE, lu)

    def test_qui_voit_les_montants_lit_tout(self):
        for user in (_compte(['ventes_voir', 'prix_vente_voir']),
                     SimpleNamespace(is_authenticated=True, is_superuser=False,
                                     role_id=None)):
            self.assertEqual(texte_libre.sans_montant(TEXTE, user), TEXTE)

    def test_hors_requete_et_sans_compte_rien_n_est_touche(self):
        self.assertEqual(texte_libre.sans_montant(TEXTE), TEXTE)
        anonyme = SimpleNamespace(is_authenticated=False)
        self.assertEqual(texte_libre.sans_montant(TEXTE, anonyme), TEXTE)

    def test_un_texte_sans_montant_est_inchange(self):
        tech = _compte(TECHNICIEN_PERMISSIONS)
        for texte in ('Joint à refaire', '', None, 'Rangée 3, panneau 12'):
            self.assertEqual(texte_libre.sans_montant(texte, tech), texte)


def _api(user):
    api = APIClient()
    api.force_authenticate(user)
    return api


class LecteursDesReservesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='P45', slug='co-p45')
        self.resp = User.objects.create_user(
            username='resp-p45', password='x', company=self.company,
            role_legacy='responsable')
        self.directeur = User.objects.create_user(
            username='dir-p45', password='x', company=self.company,
            role_legacy='admin')
        self.tech = User.objects.create_user(
            username='tech-p45', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Technicien',
                permissions=list(TECHNICIEN_PERMISSIONS)))
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-P45',
            technicien_responsable=self.tech, created_by=self.resp)
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=self.tech,
            type_intervention='controle', created_by=self.resp)
        Reserve.objects.create(
            company=self.company, installation=self.inst, origine='reception',
            description=TEXTE)
        Reserve.objects.create(
            company=self.company, intervention=self.iv, description=TEXTE,
            resolution=f'Soldé contre {CHIFFRE} DH.', statut='resolue')
        Reserve.objects.create(
            company=self.company, installation=self.inst, origine='reception',
            description='Saisie par erreur', retiree_le=timezone.now(),
            retiree_par=self.resp, motif_retrait=f'Doublon ({CHIFFRE} DH)')
        activity.log_note(self.inst, self.resp, f'Réserve levée : {TEXTE}')
        intervention_activity.log_note(
            self.iv, self.resp, f'Réserve créée : {TEXTE}')

    def _lu(self, user, url):
        r = _api(user).get(url)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return json.dumps(r.json(), ensure_ascii=False)

    def _un_lecteur(self, url, mention=True):
        lu = self._lu(self.tech, url)
        self.assertNotIn(CHIFFRE, lu, url)
        if mention:
            self.assertIn(texte_libre.MENTION, lu, url)
            self.assertIn('Carrelage fendu', lu, url)  # le reste demeure
        for user in (self.resp, self.directeur):
            self.assertIn(f'{CHIFFRE} DH', self._lu(user, url), url)

    def test_reserves_du_chantier(self):
        self._un_lecteur(f'{BASE}/chantiers/{self.inst.id}/reserves/')

    def test_reserves_de_l_intervention(self):
        self._un_lecteur(f'{BASE}/interventions/{self.iv.id}/reserves/')

    def test_fil_du_chantier(self):
        self._un_lecteur(f'{BASE}/chantiers/{self.inst.id}/fil/')

    def test_historique_du_chantier(self):
        self._un_lecteur(f'{BASE}/chantiers/{self.inst.id}/historique/')

    def test_historique_de_l_intervention(self):
        self._un_lecteur(f'{BASE}/interventions/{self.iv.id}/historique/')

    def test_reception_du_chantier(self):
        lu = self._lu(self.tech, f'{BASE}/chantiers/{self.inst.id}/reception/')
        self.assertNotIn(CHIFFRE, lu)

    def test_le_texte_enregistre_n_est_jamais_modifie(self):
        self._lu(self.tech, f'{BASE}/chantiers/{self.inst.id}/reserves/')
        self._lu(self.tech, f'{BASE}/interventions/{self.iv.id}/reserves/')
        self.assertEqual(
            set(Reserve.objects.filter(statut='ouverte', retiree_le__isnull=True)
                .values_list('description', flat=True)), {TEXTE})


class ListeDesEquipesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='P45-2', slug='co-p45-2')
        Equipe.objects.create(company=self.company, nom='Équipe Karim')

    def _role(self, nom, codes, **champs):
        return User.objects.create_user(
            username=f'{nom}-p45', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom=nom,
                                     permissions=list(codes), **champs))

    def test_admin_ventes_lit_la_liste_et_rien_d_autre(self):
        admin = _api(self._role('Admin Ventes', ADMIN_VENTES_PERMISSIONS,
                                perimetre=PERIMETRE_VENTES))
        r = admin.get(f'{BASE}/equipes/?actif=true')
        self.assertEqual(r.status_code, 200, r.data)
        noms = [e['nom'] for e in (r.data.get('results', r.data)
                                   if isinstance(r.data, dict) else r.data)]
        self.assertEqual(noms, ['Équipe Karim'])
        equipe = Equipe.objects.get()
        self.assertEqual(admin.post(
            f'{BASE}/equipes/', {'nom': 'X'}, format='json').status_code, 403)
        self.assertEqual(admin.patch(
            f'{BASE}/equipes/{equipe.id}/', {'nom': 'X'},
            format='json').status_code, 403)
        equipe.refresh_from_db()
        self.assertEqual(equipe.nom, 'Équipe Karim')

    def test_commercial_reduit_a_l_etat_ne_lit_pas_les_equipes(self):
        commercial = _api(self._role('Commercial', COMMERCIAL_PERMISSIONS))
        self.assertEqual(
            commercial.get(f'{BASE}/equipes/').status_code, 403)

    def test_technicien_lit_toujours_la_liste(self):
        tech = _api(self._role('Technicien', TECHNICIEN_PERMISSIONS))
        self.assertEqual(tech.get(f'{BASE}/equipes/').status_code, 200)
