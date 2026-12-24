"""
FG302 — Calendrier de disponibilité des ressources terrain.

``IndisponibiliteRessource`` (congé/formation/arrêt/autre) marque un TECHNICIEN
(utilisateur) OU une CAMIONNETTE (``stock.EmplacementStock``) comme indisponible
sur une fenêtre [date_debut, date_fin] inclusive. Le plan de charge (FG299), la
détection de conflits (FG300) et le nivellement (FG301) peuvent EXCLURE une
ressource absente via le sélecteur ``ressource_indisponible``.

Couvre :
  * la requête de chevauchement (``ressource_indisponible``), scopée société ;
  * la garde MODÈLE « exactement une / au moins une cible » (ni zéro, ni les
    deux) et l'ordre des dates (fin ≥ début) ;
  * ACHT1900 — l'absence d'une ÉQUIPE vaut pour chacun de ses membres
    (``absences_des_personnes``), jusque dans la proposition de créneau ; une
    ligne retirée n'est plus lue ; les routes de l'équipe.

Run :
    python manage.py test apps.installations.tests_fg302_indispo -v2
"""
import datetime
import itertools
from unittest import skipUnless

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.test import TestCase
from django.utils import timezone

from apps.installations.models import (
    Equipe, IndisponibiliteRessource, Installation, Intervention,
)
from apps.installations.planification_lot import contexte_planification, suggerer_creneaux_lot
from apps.installations.indisponibilites import absences_des_personnes
from apps.installations.selectors import (
    _camionnette_indispo_jours, ressource_indisponible,
    suggerer_creneau,
)
from apps.stock.models import EmplacementStock

User = get_user_model()
_seq = itertools.count(1)


# ── Helpers ──────────────────────────────────────────────────────────────────

def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'fg302-co-{n}', defaults={'nom': nom or f'FG302 Co {n}'})
    return company


def make_user(company, role='responsable', username=None):
    return User.objects.create_user(
        username=username or f'fg302-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_camionnette(company, nom=None):
    return EmplacementStock.objects.create(
        company=company, nom=nom or f'Camion {next(_seq)}')


LUNDI = datetime.date(2026, 6, 1)
MERCREDI = datetime.date(2026, 6, 3)
VENDREDI = datetime.date(2026, 6, 5)
SEMAINE_FIN = datetime.date(2026, 6, 7)

#: Retrait marqué (migration 0146) : ces tests sont sautés tant qu'il manque.
RETRAIT_MARQUE = any(
    f.name == 'retiree_le' for f in IndisponibiliteRessource._meta.get_fields())
SANS_RETRAIT_MARQUE = "champ `retiree_le` absent du modèle (migration 0146)"


# ── Gardes de validation MODÈLE ───────────────────────────────────────────────

class TestIndispoGuards(TestCase):
    def setUp(self):
        self.company = make_company()
        self.tech = make_user(self.company)
        self.camion = make_camionnette(self.company)

    def test_model_clean_no_target(self):
        """FG302 — la garde modèle ``clean`` refuse l'absence de cible."""
        indispo = IndisponibiliteRessource(
            company=self.company, type_indispo='conge',
            date_debut=LUNDI, date_fin=VENDREDI)
        with self.assertRaises(DjangoValidationError):
            indispo.clean()

    def test_model_clean_both_targets(self):
        """FG302 — la garde modèle ``clean`` refuse deux cibles à la fois."""
        indispo = IndisponibiliteRessource(
            company=self.company, technicien=self.tech, camionnette=self.camion,
            type_indispo='conge', date_debut=LUNDI, date_fin=VENDREDI)
        with self.assertRaises(DjangoValidationError):
            indispo.clean()

    def test_model_clean_inverted_dates(self):
        """FG302 — la garde modèle ``clean`` refuse fin < début."""
        indispo = IndisponibiliteRessource(
            company=self.company, technicien=self.tech,
            type_indispo='conge', date_debut=VENDREDI, date_fin=LUNDI)
        with self.assertRaises(DjangoValidationError):
            indispo.clean()


# ── Sélecteur de chevauchement ────────────────────────────────────────────────

class TestRessourceIndisponibleSelector(TestCase):
    def setUp(self):
        self.company = make_company()
        self.tech = make_user(self.company)
        self.camion = make_camionnette(self.company)

    def _indispo(self, debut, fin, technicien=None, camionnette=None):
        return IndisponibiliteRessource.objects.create(
            company=self.company, technicien=technicien,
            camionnette=camionnette, type_indispo='conge',
            date_debut=debut, date_fin=fin)

    def test_overlap_detected_for_user_instance(self):
        """FG302 — un technicien en congé chevauchant la fenêtre est
        indisponible (instance utilisateur passée)."""
        self._indispo(LUNDI, VENDREDI, technicien=self.tech)
        self.assertTrue(
            ressource_indisponible(self.company, self.tech, MERCREDI, MERCREDI))

    def test_overlap_detected_for_user_id(self):
        """FG302 — un id entier est interprété comme un technicien (cas
        FG299/300/301)."""
        self._indispo(LUNDI, VENDREDI, technicien=self.tech)
        self.assertTrue(
            ressource_indisponible(self.company, self.tech.id, LUNDI, LUNDI))

    def test_overlap_detected_for_camionnette(self):
        """FG302 — une camionnette en arrêt chevauchant la fenêtre est
        indisponible (instance EmplacementStock passée)."""
        self._indispo(LUNDI, VENDREDI, camionnette=self.camion)
        self.assertTrue(
            ressource_indisponible(
                self.company, self.camion, MERCREDI, SEMAINE_FIN))

    def test_no_overlap_outside_window(self):
        """FG302 — un congé hors fenêtre ne rend pas la ressource
        indisponible."""
        self._indispo(LUNDI, MERCREDI, technicien=self.tech)
        # Fenêtre après la fin du congé.
        self.assertFalse(
            ressource_indisponible(
                self.company, self.tech, VENDREDI, SEMAINE_FIN))

    def test_inverted_window_returns_false(self):
        """FG302 — une fenêtre inversée ne contraint rien (False, jamais une
        exception)."""
        self._indispo(LUNDI, VENDREDI, technicien=self.tech)
        self.assertFalse(
            ressource_indisponible(self.company, self.tech, VENDREDI, LUNDI))

    def test_none_resource_returns_false(self):
        """FG302 — une ressource None ne contraint rien."""
        self.assertFalse(
            ressource_indisponible(self.company, None, LUNDI, VENDREDI))


# ── Scope société (sélecteur) ─────────────────────────────────────────────────

class TestIndispoTenant(TestCase):
    def setUp(self):
        self.company = make_company()
        self.tech = make_user(self.company)

    def test_selector_company_isolation(self):
        """FG302 — le sélecteur ne voit pas l'indisponibilité d'une autre
        société."""
        company_b = make_company()
        tech_b = make_user(company_b)
        IndisponibiliteRessource.objects.create(
            company=company_b, technicien=tech_b, type_indispo='conge',
            date_debut=LUNDI, date_fin=VENDREDI)
        # Société A interroge l'absence du technicien de B : invisible.
        self.assertFalse(
            ressource_indisponible(self.company, tech_b, LUNDI, VENDREDI))
        # Et B la voit bien.
        self.assertTrue(
            ressource_indisponible(company_b, tech_b, LUNDI, VENDREDI))


# ── ACHT1900 — l'absence d'une ÉQUIPE vaut pour ses membres ──────────────────

class TestAbsenceDEquipeLueParPersonne(TestCase):
    """ACHT1900 — une ligne ``equipe=X, technicien=NULL`` rend indisponible
    chaque membre de X, et personne d'autre."""

    def setUp(self):
        self.company = make_company()
        self.membres = [make_user(self.company, role='normal') for _ in range(2)]
        self.hors_equipe = make_user(self.company, role='normal')
        self.equipe = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        self.equipe.membres.set(self.membres)

    def _absence(self, debut=LUNDI, fin=MERCREDI, **champs):
        champs.setdefault('company', self.company)
        return IndisponibiliteRessource.objects.create(
            type_indispo='conge', date_debut=debut, date_fin=fin, **champs)

    def test_l_absence_d_une_equipe_rend_chaque_membre_indisponible(self):
        """Échoue sans la correction : le sélecteur ne lisait que
        ``technicien_id``, NULL sur une ligne d'équipe."""
        self._absence(equipe=self.equipe)
        for membre in self.membres:
            self.assertTrue(ressource_indisponible(self.company, membre, MERCREDI, VENDREDI))
            self.assertTrue(ressource_indisponible(self.company, membre.id, LUNDI, LUNDI))
            # Hors de la fenêtre : disponible.
            self.assertFalse(ressource_indisponible(self.company, membre, VENDREDI, SEMAINE_FIN))
        self.assertFalse(
            ressource_indisponible(self.company, self.hors_equipe, LUNDI, VENDREDI))

    def test_l_absence_d_equipe_reste_dans_sa_societe(self):
        """Une ligne d'équipe ne se lit que dans sa société."""
        autre = make_company()
        self._absence(equipe=self.equipe)
        self.assertFalse(ressource_indisponible(autre, self.membres[0], LUNDI, VENDREDI))
        # Même compte membre d'une équipe d'une AUTRE société : sans effet ici.
        ailleurs = Equipe.objects.create(company=autre, nom='Équipe ailleurs')
        ailleurs.membres.set([self.hors_equipe])
        self._absence(company=autre, equipe=ailleurs)
        self.assertFalse(
            ressource_indisponible(self.company, self.hors_equipe, LUNDI, VENDREDI))

    def test_lecture_en_lot_personne_et_equipe_reunies_en_une_requete(self):
        """Les deux cibles sont réunies ; le nombre de requêtes ne dépend pas du
        nombre de personnes. Échoue sans la correction (lecture inexistante)."""
        membre, collegue = self.membres
        self._absence(equipe=self.equipe)
        self._absence(debut=VENDREDI, fin=VENDREDI, technicien=membre)
        tous = [membre.id, collegue.id, self.hors_equipe.id]
        with self.assertNumQueries(1):
            absences = absences_des_personnes(self.company, tous, LUNDI, SEMAINE_FIN)
        self.assertEqual(absences, {
            membre.id: [(LUNDI, MERCREDI), (VENDREDI, VENDREDI)],
            collegue.id: [(LUNDI, MERCREDI)]})
        with self.assertNumQueries(1):
            seul = absences_des_personnes(self.company, [collegue.id], LUNDI, SEMAINE_FIN)
        self.assertEqual(seul, {collegue.id: [(LUNDI, MERCREDI)]})
        self.assertEqual(absences_des_personnes(self.company, tous, VENDREDI, LUNDI), {})
        self.assertEqual(absences_des_personnes(self.company, [], LUNDI, VENDREDI), {})

    @skipUnless(RETRAIT_MARQUE, SANS_RETRAIT_MARQUE)
    def test_une_ligne_retiree_n_est_plus_lue(self):
        """Échoue sans ``indisponibilites_actives`` : la ligne retirée reste en
        base et serait encore lue."""
        camion = make_camionnette(self.company)
        lignes = [self._absence(equipe=self.equipe),
                  self._absence(technicien=self.hors_equipe),
                  self._absence(camionnette=camion)]
        ressources = [self.membres[0], self.hors_equipe, camion]

        def jours_du_camion():
            return _camionnette_indispo_jours(self.company, [camion.pk], LUNDI, VENDREDI)

        self.assertEqual(len(jours_du_camion()[camion.pk]), 3)
        for ressource in ressources:
            self.assertTrue(ressource_indisponible(self.company, ressource, LUNDI, VENDREDI))
        for ligne in lignes:
            ligne.retiree_le = timezone.now()
            ligne.save()
        for ressource in ressources:
            self.assertFalse(ressource_indisponible(self.company, ressource, LUNDI, VENDREDI))
        self.assertEqual(jours_du_camion(), {})
        ctx = contexte_planification(
            self.company, [*self.membres, self.hors_equipe], LUNDI, 1)
        self.assertEqual(ctx['indispos'], {})


class TestCreneauSansMembreDUneEquipeAbsente(TestCase):
    """ACHT1900 — la proposition de créneau (unitaire et en lot) n'offre jamais
    le membre d'une équipe déclarée absente."""

    def setUp(self):
        self.company = make_company()
        self.membre = make_user(self.company, role='technicien')
        self.libre = make_user(self.company, role='technicien')
        self.equipe = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        self.equipe.membres.set([self.membre])
        self.chantier = Installation.objects.create(
            company=self.company, reference='ACHT1900-1', statut=Installation.Statut.EN_COURS)
        # « Éligibles » : déjà affectés à une intervention passée (XFSM2).
        for tech in (self.membre, self.libre):
            Intervention.objects.create(
                company=self.company, installation=self.chantier,
                type_intervention=Intervention.Type.POSE, technicien=tech,
                date_prevue=LUNDI - datetime.timedelta(days=30))

    def _absence(self, fin):
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=self.equipe, type_indispo='arret',
            date_debut=LUNDI, date_fin=fin)

    def _proposes(self):
        unitaire = suggerer_creneau(
            self.company, chantier_id=self.chantier.id,
            type_intervention=Intervention.Type.POSE, date_cible=LUNDI, n=100)
        lot = suggerer_creneaux_lot(
            self.company, [self.chantier.id], date_cible=LUNDI, n=100)
        self.assertEqual(lot[self.chantier.id], unitaire)
        return {(p['technicien_id'], p['date']) for p in unitaire['propositions']}

    def test_un_membre_d_une_equipe_absente_n_est_jamais_propose(self):
        """Échoue sans la correction : ``contexte_planification`` ne lisait que
        ``technicien_id``, le membre restait proposé."""
        self.assertIn(self.membre.id, {t for t, _j in self._proposes()})
        self._absence(LUNDI + datetime.timedelta(days=60))
        ctx = contexte_planification(self.company, [self.membre, self.libre], LUNDI, 1)
        self.assertEqual(set(ctx['indispos']), {self.membre.id})
        self.assertEqual({t for t, _j in self._proposes()}, {self.libre.id})

    def test_le_membre_redevient_proposable_apres_l_absence(self):
        """Seuls les jours d'absence de l'équipe sont écartés."""
        self._absence(MERCREDI)
        jours = {j for t, j in self._proposes() if t == self.membre.id}
        self.assertNotIn(LUNDI.isoformat(), jours)
        self.assertNotIn(MERCREDI.isoformat(), jours)
        self.assertIn(VENDREDI.isoformat(), jours)


# ── ACHT1900 — indisponibilité d'une ÉQUIPE (routes de l'équipe) ─────────────

class TestIndisponibiliteEquipeRoutes(TestCase):
    """ACHT1900 — saisie, lecture et retrait par ``equipes/{id}/indisponibilites/``.
    Un geste écrit UNE ligne qui vise l'équipe ; un retrait la marque."""

    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = self._client(self.user)
        self.equipe = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        self.membres = [make_user(self.company, role='normal') for _ in range(2)]
        for membre, prenom in zip(self.membres, ('Karim', 'Youssef')):
            membre.first_name, membre.last_name = prenom, 'Test'
            membre.save()
        self.equipe.membres.set(self.membres)
        self.url = self._url(self.equipe)

    @staticmethod
    def _client(user):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    @staticmethod
    def _url(equipe):
        return f'/api/django/installations/equipes/{equipe.pk}/indisponibilites/'

    def _lignes(self):
        return IndisponibiliteRessource.objects.filter(company=self.company)

    def _poser(self, **corps):
        corps.setdefault('du', LUNDI.isoformat())
        return self.api.post(self.url, corps, format='json')

    def _lire(self):
        r = self.api.get(self.url, {'debut': LUNDI.isoformat(), 'fin': VENDREDI.isoformat()})
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_un_geste_ecrit_une_ligne_d_equipe_sans_doublon(self):
        geste = dict(au=MERCREDI.isoformat(), motif='véhicule au garage', type='arret')
        r = self._poser(**geste)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['type'], r.data['motif'], r.data['libelle']),
                         ('arret', 'véhicule au garage', 'véhicule au garage'))
        self.assertIs(r.data['toute_l_equipe'], True)
        self.assertEqual(sorted(r.data['personnes']), ['Karim Test', 'Youssef Test'])
        ligne = self._lignes().get()
        self.assertEqual(r.data['ids'], [ligne.pk])
        self.assertEqual((ligne.equipe_id, ligne.technicien_id, ligne.created_by_id),
                         (self.equipe.pk, None, self.user.pk))
        # La proposition de créneau lit cette absence pour chaque membre (FG302).
        for membre in self.membres:
            self.assertTrue(ressource_indisponible(self.company, membre, LUNDI, LUNDI))
        # Rejouer le même geste ne crée rien.
        again = self._poser(**geste)
        self.assertEqual(again.status_code, 201, again.data)
        self.assertEqual(again.data['ids'], r.data['ids'])
        self.assertEqual(self._lignes().count(), 1)

    def test_une_equipe_sans_membre_est_acceptee(self):
        vide = Equipe.objects.create(company=self.company, nom='Équipe vide')
        r = self.api.post(self._url(vide), {'du': LUNDI.isoformat()}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        ligne = self._lignes().get()
        self.assertEqual((ligne.equipe_id, ligne.technicien_id), (vide.pk, None))
        self.assertEqual((r.data['ids'], r.data['personnes']), ([ligne.pk], []))

    def test_lecture_sur_la_fenetre(self):
        cree = self._poser().data
        self.assertEqual(self._lire(), [cree])
        hors = self.api.get(self.url, {'debut': MERCREDI.isoformat(), 'fin': VENDREDI.isoformat()})
        self.assertEqual(hors.data, [])

    @skipUnless(RETRAIT_MARQUE, SANS_RETRAIT_MARQUE)
    def test_un_retrait_marque_la_ligne_sans_rien_supprimer(self):
        """Échoue si le retrait supprime la ligne : qui l'a retirée, et quand,
        serait perdu."""
        cree = self._poser().data
        r = self.api.post(f'{self.url}retirer/', {'ids': cree['ids']}, format='json')
        self.assertEqual(r.status_code, 204)
        ligne = self._lignes().get()
        self.assertEqual([ligne.pk], cree['ids'])
        self.assertIsNotNone(ligne.retiree_le)
        self.assertEqual(ligne.retiree_par_id, self.user.pk)
        self.assertEqual(self._lire(), [])
        self.assertFalse(ressource_indisponible(self.company, self.membres[0], LUNDI, LUNDI))

    def test_une_borne_seule_ou_une_fenetre_inversee_ne_refuse_jamais(self):
        """Constat du fuzz d'API : une requête conforme au schéma ne reçoit
        jamais 400. ``fin`` seule lit les 60 jours qui la précèdent ; une
        fenêtre inversée rend une liste vide ; une fenêtre immense est bornée."""
        cree = self._poser().data
        seule = self.api.get(self.url, {'fin': '2000-01-01'})
        self.assertEqual((seule.status_code, seule.data), (200, []))
        jusqua = self.api.get(self.url, {'fin': VENDREDI.isoformat()})
        self.assertEqual((jusqua.status_code, jusqua.data), (200, [cree]))
        inversee = self.api.get(self.url, {'debut': VENDREDI.isoformat(), 'fin': LUNDI.isoformat()})
        self.assertEqual((inversee.status_code, inversee.data), (200, []))
        for bornes in ({'debut': '0001-01-01', 'fin': '9999-12-31'}, {'debut': '9999-12-31'},
                       {'fin': '0001-01-01'}):
            self.assertEqual(self.api.get(self.url, bornes).status_code, 200, bornes)

    def test_refus_nommes(self):
        r = self._poser(au=(LUNDI - datetime.timedelta(days=1)).isoformat())
        self.assertEqual(r.status_code, 400)
        self.assertIn('au', r.data)
        self.assertEqual(self.api.post(self.url, {}, format='json').status_code, 400)
        self.assertEqual(self._poser(type='vacances').status_code, 400)
        self.assertFalse(self._lignes().exists())

    def test_une_autre_societe_ou_une_autre_equipe_ne_retire_rien(self):
        cree = self._poser().data
        autre = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        r = self.api.post(f'{self._url(autre)}retirer/', {'ids': cree['ids']}, format='json')
        self.assertEqual(r.status_code, 404)
        intrus = self._client(make_user(make_company()))
        self.assertEqual(intrus.get(self.url).status_code, 404)
        self.assertEqual(intrus.post(self.url, {'du': LUNDI.isoformat()}, format='json').status_code, 404)
        self.assertEqual(
            intrus.post(f'{self.url}retirer/', {'ids': cree['ids']}, format='json').status_code, 404)
        self.assertEqual(self._lire(), [cree])
