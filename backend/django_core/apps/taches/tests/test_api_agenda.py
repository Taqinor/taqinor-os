"""Agenda (reference/api.md §3.1, §4 `agenda/` ; échantillon `agenda.json`).

Avec base (CI). La route lit l'heure murale du serveur : les jours des tests sont relatifs à
aujourd'hui (`timezone.localdate()`), jamais une date figée qui vieillirait.
"""
import datetime
import json
from pathlib import Path
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.notifications.models import Holiday
from apps.parametres.fetes_mobiles import FETES_MOBILES_CLES, FETES_MOBILES_LIBELLES
from apps.taches.tests import fabriques

URL = '/api/django/taches/agenda/'


def exemple(nom):
    chemin = Path(__file__).resolve().parents[1] / 'contract_samples' / f'{nom}.json'
    return json.loads(chemin.read_text(encoding='utf-8'))['exemple']


CLES_ITEM = set(exemple('item'))


class AgendaTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.societe = fabriques.societe('a')
        cls.u = fabriques.compte(cls.societe, nom='u1')
        cls.projet = fabriques.projet(cls.u, nom='Équipe', priorite=3)

    def setUp(self):
        self.T = timezone.localdate()
        self.client_ = APIClient()
        self.client_.force_authenticate(self.u)

    def jour(self, n):
        return self.T + datetime.timedelta(days=n)

    def tache(self, **champs):
        champs.setdefault('projet', self.projet)
        return fabriques.tache(self.u, **champs)

    def get(self, statut=200, **params):
        reponse = self.client_.get(URL, params)
        self.assertEqual(reponse.status_code, statut, reponse.content[:300])
        return reponse.json()

    def periode(self, **params):
        params.setdefault('du', self.T.isoformat())
        params.setdefault('au', self.jour(6).isoformat())
        return self.get(**params)

    def le_jour(self, rendu, jour):
        return next(j for j in rendu['jours'] if j['jour'] == jour.isoformat())

    def test_forme_de_l_echantillon(self):
        self.tache(jour_prevu=self.T, heure_debut=datetime.time(10, 0))
        self.tache(jour_prevu=self.T)
        self.tache(echeance=self.jour(1))
        self.tache()  # Mes projets
        rendu, modele = self.periode(vue='semaine'), exemple('agenda')
        self.assertEqual(set(rendu), set(modele))
        self.assertEqual(len(rendu['jours']), 7)
        jour = self.le_jour(rendu, self.T)
        self.assertEqual(set(jour), set(modele['jours'][0]))
        for liste in ('sans_heure', 'blocs'):
            self.assertEqual(set(jour[liste][0]), CLES_ITEM)
        self.assertEqual(set(rendu['mes_projets'][0]), set(modele['mes_projets'][0]))
        self.assertEqual(set(rendu['mes_projets'][0]['items'][0]), CLES_ITEM)

    def test_blocs_sans_heure_echeances(self):
        a_onze = self.tache(jour_prevu=self.T, heure_debut=datetime.time(11, 0))
        a_neuf = self.tache(jour_prevu=self.T, heure_debut=datetime.time(9, 0))
        sans = self.tache(jour_prevu=self.T)
        echeance = self.tache(echeance=self.jour(2))
        rendu = self.periode()
        jour = self.le_jour(rendu, self.T)
        self.assertEqual([i['id'] for i in jour['blocs']], [a_neuf.pk, a_onze.pk])
        self.assertEqual([i['id'] for i in jour['sans_heure']], [sans.pk])
        self.assertEqual([i['id'] for i in self.le_jour(rendu, self.jour(2))['echeances']], [echeance.pk])

    def test_capacite_du_jour_servie(self):
        self.assertEqual(self.periode()['capacite'], {'minutes': 240, 'source': 'defaut'})
        self.client_.post('/api/django/taches/preferences/', {'cle': 'capacite_jour_min', 'valeur': 300},
                          format='json')
        self.assertEqual(self.periode()['capacite']['minutes'], 300)

    def test_42_jours_au_plus(self):
        """Règle croisée `du`/`au` (chaque date seule est valide au schéma) : 409, même corps (api-fuzz r2)."""
        self.periode(au=self.jour(41).isoformat())
        rendu = self.periode(statut=409, au=self.jour(42).isoformat())
        self.assertEqual(rendu['au'], ['42 jours au plus.'])

    def test_vue_inconnue_400(self):
        self.assertIn('vue', self.get(statut=400, vue='annee'))

    def test_mes_projets_en_vue_jour_et_semaine_le_meme_volet(self):
        """Le volet « À placer » est le MÊME en vue Jour et en vue Semaine (maquettes `agenda-jour.html` et
        `agenda-semaine.html` : « À placer · 12 » dans les deux ; SCENARIO §4) : « Mes projets » y est servi
        dans les deux vues, jamais en Mois ni À venir (pas de volet)."""
        self.tache()
        jour = self.periode(vue='jour', au=self.T.isoformat())['mes_projets']
        semaine = self.periode(vue='semaine')['mes_projets']
        self.assertEqual(jour, semaine)
        self.assertEqual(semaine[0]['projet']['id'], self.projet.pk)
        self.assertEqual(semaine[0]['items'][0]['raison']['code'], 'prochaine_action')
        self.assertEqual(self.get(vue='mois')['mes_projets'], [])
        self.assertEqual(self.get(vue='a-venir')['mes_projets'], [])

    def test_a_placer_du_jour_sans_heure_et_a_revoir(self):
        sans = self.tache(jour_prevu=self.T)
        self.tache(jour_prevu=self.T, heure_debut=datetime.time(9, 0))
        a_revoir = self.tache(jour_prevu=self.jour(-9))
        ids = [i['id'] for i in self.periode()['a_placer']]
        self.assertEqual(ids, [sans.pk, a_revoir.pk])

    def test_a_placer_les_jours_passes_non_faits(self):
        """C27 — prévue il y a 3 jours, pas faite : à placer, une seule fois, et elle dit son jour."""
        passee = self.tache(jour_prevu=self.jour(-3), heure_debut=datetime.time(9, 0))
        vieille = self.tache(jour_prevu=self.jour(-9))
        rendu = self.periode(du=self.jour(7).isoformat(), au=self.jour(13).isoformat())
        self.assertEqual([i['id'] for i in rendu['a_placer']], [vieille.pk, passee.pk])
        self.assertTrue(rendu['a_placer'][1]['explication'].startswith('prévue '))

    def test_projet_d_un_autre_404(self):
        autre = fabriques.compte(self.societe, nom='u2')
        self.periode(statut=404, projet=str(fabriques.projet(autre).pk))

    def test_filtre_par_projet(self):
        autre_projet = fabriques.projet(self.u, nom='Maison')
        dedans = self.tache(jour_prevu=self.T)
        self.tache(projet=autre_projet, jour_prevu=self.T)
        jour = self.le_jour(self.periode(projet=str(self.projet.pk)), self.T)
        self.assertEqual([i['id'] for i in jour['sans_heure']], [dedans.pk])

    def test_rendez_vous_externes_vides_sans_agenda(self):
        self.assertTrue(all(j['externes'] == [] for j in self.periode()['jours']))

    def test_rendez_vous_minutes_par_jour(self):
        """R2-100 — chaque jour sert `rendez_vous_minutes` (durée des rendez-vous horodatés, invariant 35) : le
        front retranche cette durée de la capacité, il ne la devine pas. La journée entière vaut 0."""
        from unittest import mock

        from apps.taches.moteur.ics import RendezVousPur
        from apps.taches.selectors import journee as sel
        jour_t = datetime.datetime.combine(self.T, datetime.time(0, 0))
        rdv = RendezVousPur('2-x', 2, 'Réunion banque', jour_t.replace(hour=11), jour_t.replace(hour=12), False)
        entiere = RendezVousPur('2-y', 2, 'Congé', jour_t + datetime.timedelta(days=2),
                                jour_t + datetime.timedelta(days=3), True)
        with mock.patch.object(sel, 'rendez_vous_pour', return_value=((rdv, entiere), {2: 'Microsoft 365'})):
            rendu = self.periode()
        self.assertEqual(self.le_jour(rendu, self.T)['rendez_vous_minutes'], 60)
        self.assertEqual(self.le_jour(rendu, self.jour(2))['rendez_vous_minutes'], 0)
        self.assertEqual(self.le_jour(rendu, self.jour(1))['rendez_vous_minutes'], 0)

    def test_pt12_le_ramadan_donne_la_fenetre_d_appels_des_jours_ouvres(self):
        from apps.parametres.models import CompanyProfile
        lundi = datetime.date(2027, 2, 8)
        url = f'{URL}?du={lundi}&au={lundi + datetime.timedelta(days=13)}'
        self.assertEqual({j['appels_ramadan'] for j in self.client_.get(url).json()['jours']}, {None})  # rien de saisi
        profil, _ = CompanyProfile.objects.get_or_create(company=self.societe)
        profil.ramadan_debut, profil.ramadan_fin = datetime.date(2027, 2, 10), datetime.date(2027, 3, 10)
        profil.ramadan_appel_debut, profil.ramadan_appel_fin = datetime.time(9, 30), datetime.time(14, 0)
        profil.save()
        cache.clear()  # la fenêtre est gardée 15 minutes
        servis = {j['jour'][-2:]: j['appels_ramadan'] for j in self.client_.get(url).json()['jours']}
        plage = {'debut': '09:30', 'fin': '14:00'}
        self.assertEqual({jour for jour, vu in servis.items() if vu}, {'10', '11', '12', '15', '16', '17', '18', '19'})
        self.assertEqual([vu for vu in servis.values() if vu], [plage] * 8)

    def test_faites_nb_finies_ce_jour_la(self):
        """R2-102 (règle C-12) — « faites » un jour = les tâches PASSÉES à `fait` CE jour-là (prévues ce jour-là ou
        non), comptées comme Mon rythme : une sous-tâche vaut 0, une ouverte ne compte pas, un jour à venir dit 0."""
        from apps.taches.choix import StatutTache

        def a(jour, heure=10):
            return timezone.make_aware(datetime.datetime.combine(jour, datetime.time(heure, 0)))

        hier, avant, demain = self.jour(-1), self.jour(-2), self.jour(1)
        self.tache(jour_prevu=avant, statut=StatutTache.FAIT, fait_le=a(hier))  # prévue avant-hier, finie hier
        self.tache(jour_prevu=hier, statut=StatutTache.FAIT, fait_le=a(hier, 15))
        parent = self.tache(jour_prevu=hier)
        self.tache(parent=parent, statut=StatutTache.FAIT, fait_le=a(hier, 16))  # sous-tâche : 0
        self.tache(jour_prevu=self.T, statut=StatutTache.FAIT, fait_le=a(self.T, 9))
        rendu = self.get(du=avant.isoformat(), au=demain.isoformat())
        faites = {j['jour']: j['faites_nb'] for j in rendu['jours']}
        self.assertEqual(faites, {avant.isoformat(): 0, hier.isoformat(): 2, self.T.isoformat(): 1,
                                  demain.isoformat(): 0})

    def test_faites_par_jour_vit_dans_les_selecteurs(self):
        """R3-003 (choix C-16) — « faites d'une période » a UNE source, `selectors.journee.faites_par_jour`, que
        l'Agenda importe (la Revue et la Recherche la lisent aussi) : plus de copie dans la vue."""
        from apps.taches.selectors import journee as sel
        from apps.taches.views import agenda
        self.assertIs(agenda.faites_par_jour, sel.faites_par_jour)

    def test_pause_la_tache_posee_aujourdhui_reste_dans_l_agenda(self):
        """R2-031b (règle C-5, « ce que j'ai posé reste posé ») — une tâche OUVERTE d'un projet en pause prévue
        AUJOURD'HUI (à 16:00) reste dans l'agenda du jour ; la pause continue de retirer les jours à venir."""
        from apps.taches.choix import StatutProjet
        en_pause = fabriques.projet(self.u, nom='Salon', statut=StatutProjet.EN_PAUSE)
        posee = self.tache(projet=en_pause, jour_prevu=self.T, heure_debut=datetime.time(16, 0))
        self.tache(projet=en_pause, jour_prevu=self.jour(2))
        rendu = self.periode()
        self.assertEqual([i['id'] for i in self.le_jour(rendu, self.T)['blocs']], [posee.pk])
        self.assertEqual(self.le_jour(rendu, self.jour(2))['sans_heure'], [])

    def test_pause_une_seule_regle_pour_aujourdhui_et_l_agenda(self):
        """Critique serveur n° 2 (C-5) — Aujourd'hui et l'Agenda lisent LA même règle
        (`selectors.journee.gardee_malgre_la_pause`) : projet en pause depuis 14 jours, tâche prévue aujourd'hui →
        absente des deux ; projet mis en pause aujourd'hui → présente dans les deux."""
        from apps.taches.choix import StatutProjet
        from apps.taches.selectors import journee as sel
        from apps.taches.views import agenda
        maintenant_ = timezone.now()
        ancienne = fabriques.projet(self.u, nom='Ancienne pause', statut=StatutProjet.EN_PAUSE,
                                    statut_depuis=maintenant_ - datetime.timedelta(days=14))
        minuit = timezone.make_aware(datetime.datetime.combine(self.T, datetime.time.min))
        du_jour = fabriques.projet(self.u, nom='Pause du jour', statut=StatutProjet.EN_PAUSE, statut_depuis=minuit)
        oubliee = self.tache(projet=ancienne, jour_prevu=self.T)
        gardee = self.tache(projet=du_jour, jour_prevu=self.T)
        journee = set(sel.taches_de_la_journee(self.u, self.T).values_list('pk', flat=True))
        periode = set(agenda.taches_de_la_periode(self.u, self.T, self.jour(6), J=self.T).values_list('pk', flat=True))
        self.assertEqual(({oubliee.pk, gardee.pk} & journee, {oubliee.pk, gardee.pk} & periode),
                         ({gardee.pk}, {gardee.pk}))
        self.assertEqual([i['id'] for i in self.le_jour(self.periode(), self.T)['sans_heure']], [gardee.pk])

    def test_un_jour_non_travaille_n_a_aucune_capacite(self):
        """Critique serveur n° 5 — chaque jour a SA capacité : celle d'un jour travaillé (la capacité du compte, 240
        par défaut) moins ses rendez-vous ; 0 un jour non travaillé (calendrier de la société, jours dits du compte,
        congés : les `travailles` de la période, déjà lus — aucune requête de plus). Avant : la capacité d'aujourd'hui
        pour tous les jours, un samedi chargé de 60 min ne débordait jamais. Aujourd'hui garde la capacité d'Aujourd'hui
        (une source, R4-01)."""
        from unittest import mock

        from apps.taches.views import agenda
        self.tache(jour_prevu=self.jour(1), estimation_minutes=60)
        self.tache(jour_prevu=self.jour(2), estimation_minutes=60)
        with mock.patch.object(agenda, '_travailles_de', return_value={self.T, self.jour(1)}):
            rendu = self.periode()
        travaille, repos = self.le_jour(rendu, self.jour(1)), self.le_jour(rendu, self.jour(2))
        self.assertEqual((travaille['ouvre'], repos['ouvre']), (True, False))
        cles = ('restantes_minutes', 'capacite_minutes', 'disponible_minutes', 'deborde_minutes')
        capacite = rendu['capacite']['minutes']
        self.assertEqual({cle: travaille['charge'][cle] for cle in cles},
                         {'restantes_minutes': 60, 'capacite_minutes': capacite, 'disponible_minutes': capacite,
                          'deborde_minutes': max(0, 60 - capacite)})
        self.assertEqual({cle: repos['charge'][cle] for cle in cles},
                         {'restantes_minutes': 60, 'capacite_minutes': 0, 'disponible_minutes': 0,
                          'deborde_minutes': 60})

    def test_toute_la_journee_sans_la_ligne_des_relances(self):
        """« Toute la journée » = les éléments de l'ERP sans heure (visites, poses, interventions) ; « Suivi des
        relances » est une ligne de Prévu d'Aujourd'hui, jamais une bande d'agenda (textes.md §2, SCENARIO §4)."""
        from unittest import mock

        from apps.taches.selectors import journee as sel
        visite = {'famille': 'visite', 'id': 7, 'titre': 'Visite — Témara', 'jour': self.T.isoformat(),
                  'url': '/visites'}
        touches = {'famille': 'touches', 'id': None, 'titre': 'Suivi des relances', 'jour': self.T.isoformat(),
                   'url': '/crm/relances', 'nb': 5, 'en_retard': 0}
        with mock.patch.object(sel, 'obligations_du_jour', return_value=sel.Obligations(lignes=(visite, touches))):
            rendu = self.periode(vue='semaine')
        self.assertEqual(self.le_jour(rendu, self.T)['toute_la_journee'], [visite])
        self.assertTrue(all(j['toute_la_journee'] == [] for j in rendu['jours'] if j['jour'] != self.T.isoformat()))

    def test_jamais_les_taches_d_un_autre(self):
        autre = fabriques.compte(fabriques.societe('b'), nom='u1')
        fabriques.tache(autre, projet=fabriques.projet(autre), jour_prevu=self.T)
        self.assertEqual(self.le_jour(self.periode(), self.T)['sans_heure'], [])


class FeriesNonSaisisTests(TestCase):
    """F15 — ce que Tâches fait sans férié saisi, et ce qu'elle dit au Directeur."""

    @classmethod
    def setUpTestData(cls):
        cls.societe = fabriques.societe('a')
        cls.u = fabriques.compte(cls.societe, nom='u1')
        cls.admin = fabriques.compte(cls.societe, admin=True, nom='admin')

    def setUp(self):
        Holiday.objects.filter(company=self.societe).delete()

    def agenda(self, compte, aujourdhui=datetime.date(2027, 1, 2)):
        client = APIClient()
        client.force_authenticate(compte)
        instant = timezone.make_aware(datetime.datetime.combine(aujourdhui, datetime.time(10, 0)))
        with mock.patch('apps.taches.views.agenda.maintenant', return_value=instant):
            reponse = client.get(URL, {'du': '2027-01-11', 'au': '2027-01-14'})
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()

    def ferie(self, jour, nom, recurrent=False):
        Holiday.objects.create(company=self.societe, date=jour, nom=nom, recurrent_annuel=recurrent)

    def test_sans_ferie_saisi_les_fetes_comptent_comme_travaillees(self):
        rendu = self.agenda(self.admin)
        self.assertEqual([j['ferie'] for j in rendu['jours']], [False] * 4)
        self.assertEqual(rendu.get('feries_manquants'), [{'annee': 2027, 'manque': 'tous'}])

    def test_fixes_recurrents_sans_fete_mobile(self):
        self.ferie(datetime.date(2026, 1, 11), "Manifeste de l'Indépendance", recurrent=True)
        rendu = self.agenda(self.admin)
        self.assertEqual([j['ferie'] for j in rendu['jours']], [True, False, False, False])
        self.assertEqual(rendu.get('feries_manquants'), [{'annee': 2027, 'manque': 'mobiles'}])

    def test_fetes_mobiles_saisies_rien_a_dire_et_decembre_regarde_l_annee_suivante(self):
        self.ferie(datetime.date(2026, 1, 11), 'Fixe', recurrent=True)
        # Dates d'essai quelconques : seul le libellé compte pour le détecteur.
        for rang, cle in enumerate(FETES_MOBILES_CLES, start=1):
            self.ferie(datetime.date(2027, 3, rang), FETES_MOBILES_LIBELLES[cle])
        self.assertEqual(self.agenda(self.admin)['feries_manquants'], [])
        en_decembre = self.agenda(self.admin, datetime.date(2027, 12, 1))['feries_manquants']
        self.assertEqual(en_decembre, [{'annee': 2028, 'manque': 'mobiles'}])

    def test_les_autres_comptes_ne_voient_rien_et_rien_n_est_lu(self):
        with mock.patch('apps.taches.selectors.base.holidays_for_export') as lecture:
            rendu = self.agenda(self.u)
        self.assertEqual(rendu['feries_manquants'], [])
        lecture.assert_not_called()
