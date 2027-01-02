"""COCKPIT-CONTRÔLE B3 — la file du cockpit suit la cadence.

Ordre fondateur du 30/09/2026. Une TÂCHE (préparer le devis, planifier la
visite, décider la suite, devis modifié, question de prix) est « possible dès
maintenant » quelle que soit son échéance :

  * ``relance_etapes_dues(scope='all')`` (« maintenant ») = échéances du jour
    et en retard PLUS les tâches ouvertes à toute date ;
  * ``tomorrow`` et ``week`` n'en reprennent aucune, et ``week`` = les 7
    prochains jours HORS « maintenant » — jamais un doublon entre segments ;
  * l'ordre : en retard (la plus ancienne d'abord), puis aujourd'hui à
    l'heure, puis les tâches à venir par échéance ;
  * la liste porte le bloc ``file`` quand ``scope`` est demandé, dans la
    même portée que la liste ;
  * la reconnaissance SQL d'une tâche (``suite_touche.q_tache``) est
    confrontée à ``type_etape`` sur CHAQUE type de la table du parcours.

Horloge FIXE : mercredi 30/09/2026, 10 h à Casablanca (jour ouvré).
"""
import base64
import datetime
import itertools
import json
from pathlib import Path
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core.models import ModuleToggle
from testkit.time import frozen

from apps.crm import horaires, stages, cadence_reperes
from apps.crm import (
    cadence_placement, cadence_plan, cadence_selectors, cadence_signaux,
    cadence_visite, panneau_appel, views_assistant)
from apps.crm import file_suivi as fs
from apps.crm import suite_touche as st
from apps.crm.cadence_config import (
    CADENCE_DE_LA_CLE, CLE_DEBRIEF, CLE_DEVIS, CLE_PLANIFIER)
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.selectors import relance_etapes_dues
from apps.onboarding.models import PriseEnMainAccord
from apps.parametres.models import CompanyProfile
from apps.parametres.models_relance import Cadence, barreau_par_defaut
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF

User = get_user_model()

GEL = datetime.datetime(2026, 9, 30, 10, 0, tzinfo=horaires.CASABLANCA)
URL = '/api/django/crm/relance-etapes/'
_SIX = ('limite', 'curseur', 'canal', 'depuis', 'compte', 'ordre')
TABLE = json.loads(
    (Path(__file__).resolve().parents[4] / 'frontend' / 'src' / 'features'
     / 'crm' / 'relances' / 'parcours_suivi.json').read_text(encoding='utf-8'))

_seq = itertools.count(1)

COMPTEURS = ('maintenant', 'demain', 'semaine', 'traitees_aujourdhui',
             'faites_aujourdhui', 'restantes', 'suite_demain')


def _compteurs(file):
    return {cle: file[cle] for cle in COMPTEURS}


def _a(jours, heure=10, minute=0):
    jour = GEL.date() + datetime.timedelta(days=jours)
    return datetime.datetime.combine(
        jour, datetime.time(heure, minute), tzinfo=horaires.CASABLANCA)


def _formes(etape_table):
    """``(cadence, canal, libelle, cle)`` — chaque forme RÉELLE sous laquelle
    une étape de ce type existe (même inventaire que la garde E14 : posée
    depuis la clé sous un libellé renommé, posée avant la clé sous son
    libellé par défaut, libellés historiques, chaque cadence et canal)."""
    reconnaissance = etape_table['reconnaissance']
    if 'cles' in reconnaissance:
        for cle in reconnaissance['cles']:
            if cle not in CADENCE_DE_LA_CLE:
                # Étape du MOTEUR hors gabarit (``pieces_recues``) : elle n'existe
                # que posée DEPUIS sa clé, jamais sous un libellé par défaut.
                yield 'generique', 'whatsapp', 'Libellé renommé', cle
                continue
            gabarit = CADENCE_DE_LA_CLE[cle]
            defaut = barreau_par_defaut(gabarit, cle)
            cadence = ('apres_devis' if gabarit == Cadence.VISITE
                       else 'generique')
            canal = cadence_reperes._canal_configure(defaut)
            yield cadence, canal, 'Libellé renommé', cle
            yield cadence, canal, defaut['libelle'], ''
            for libelle in reconnaissance.get('libelles', ()):
                yield cadence, canal, libelle, ''
        return
    if 'libelles' in reconnaissance:
        for libelle in reconnaissance['libelles']:
            yield 'generique', 'appel', libelle, ''
        return
    for cadence in reconnaissance['cadences']:
        for canal in reconnaissance.get('canaux') or ('appel', 'whatsapp'):
            yield cadence, canal, 'Touche', ''


class _Base(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        n = next(_seq)
        self.n = n
        self.company = Company.objects.create(
            nom=f'Cockpit file {n}', slug=f'cockpit-file-{n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username=f'cockpit-file-resp-{n}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self._tel = itertools.count(1)
        # ACRM55 — une seule touche OUVERTE par barreau (lead, cadence, ordre,
        # devis) : chaque touche du fixture porte son propre `ordre`.
        self._ordre = itertools.count(2)
        self.lead = self._lead()

    def _lead(self, owner=None):
        return Lead.objects.create(
            company=self.company, nom=f'Prospect file {self.n}',
            stage=stages.CONTACTED, owner=owner or self.acteur,
            telephone=f'+2126618{self.n:03d}{next(self._tel):02d}')

    def _etape(self, quand, *, lead=None, cadence='contact', canal='appel',
               libelle='Appel', cle='', due_date=None, **champs):
        jour = due_date or quand.astimezone(horaires.CASABLANCA).date()
        return RelanceEtape.objects.create(
            company=self.company, lead=lead or self.lead, cadence=cadence,
            ordre=next(self._ordre), canal=canal, libelle=libelle, cle=cle,
            due_at=quand,
            due_date=jour, **champs)

    def _devis(self, quand, **champs):
        return self._etape(quand, cadence='generique', cle=CLE_DEVIS,
                           libelle='Préparer le devis', **champs)

    def _ids(self, scope, **kw):
        return list(relance_etapes_dues(
            self.company, self.acteur, scope=scope, **kw).values_list(
                'pk', flat=True))


class ReconnaissanceDesTachesTests(_Base):
    """``q_tache`` (SQL) == ``type_etape`` ∈ TYPES_TACHE, forme par forme."""

    def test_q_tache_dit_la_meme_chose_que_type_etape(self):
        attendues, toutes = set(), set()
        for etape_table in TABLE['etapes']:
            for cadence, canal, libelle, cle in _formes(etape_table):
                etape = self._etape(GEL, cadence=cadence, canal=canal,
                                    libelle=libelle, cle=cle)
                toutes.add(etape.pk)
                with self.subTest(type=etape_table['id'], cadence=cadence,
                                  canal=canal, libelle=libelle, cle=cle):
                    self.assertEqual(st.type_etape(etape),
                                     etape_table['id'])
                if st.type_etape(etape) in st.TYPES_TACHE:
                    attendues.add(etape.pk)
        self.assertTrue(attendues)
        self.assertTrue(toutes - attendues)
        en_sql = set(RelanceEtape.objects.filter(pk__in=toutes)
                     .filter(st.q_tache()).values_list('pk', flat=True))
        self.assertEqual(en_sql, attendues)
        for etape in RelanceEtape.objects.filter(pk__in=toutes):
            with self.subTest(pk=etape.pk, libelle=etape.libelle):
                self.assertEqual(st.est_tache(etape), etape.pk in en_sql)

    def test_chaque_type_tache_de_la_table_est_reconnu(self):
        taches = {e['id'] for e in TABLE['etapes'] if e.get('tache')}
        self.assertEqual(taches, set(st.TYPES_TACHE))


class SegmentsTests(_Base):

    def setUp(self):
        super().setUp()
        self.retard = self._etape(_a(-2))
        self.aujourdhui = self._etape(_a(0, 15))
        self.tache_demain = self._etape(
            _a(1), cadence='generique', libelle=cadence_reperes.QUESTION_PRIX_LIBELLE)
        self.tache_future = self._devis(_a(2))
        self.tache_lointaine = self._etape(
            _a(20), cadence=cadence_reperes.VISITE_CADENCE, cle=CLE_PLANIFIER,
            libelle='Planifier la visite')
        self.demain = self._etape(_a(1))
        self.semaine = self._etape(_a(6), cadence='apres_devis')
        self.lointaine = self._etape(_a(20))

    def test_maintenant_reprend_les_taches_a_toute_date(self):
        self.assertEqual(
            set(self._ids('all')),
            {self.retard.pk, self.aujourdhui.pk, self.tache_demain.pk,
             self.tache_future.pk, self.tache_lointaine.pk})

    def test_demain_et_semaine_ne_reprennent_aucune_tache(self):
        self.assertEqual(set(self._ids('tomorrow')), {self.demain.pk})
        self.assertEqual(set(self._ids('week')),
                         {self.demain.pk, self.semaine.pk})

    def test_aucun_doublon_entre_segments(self):
        maintenant = set(self._ids('all'))
        self.assertFalse(maintenant & set(self._ids('tomorrow')))
        self.assertFalse(maintenant & set(self._ids('week')))

    def test_les_scopes_historiques_ne_bougent_pas(self):
        self.assertEqual(set(self._ids('today')), {self.aujourdhui.pk})
        self.assertEqual(set(self._ids('overdue')), {self.retard.pk})

    def test_une_tache_close_quitte_maintenant(self):
        RelanceEtape.objects.filter(pk=self.tache_lointaine.pk).update(
            statut=RelanceEtape.Statut.FAIT, traite_le=GEL,
            traite_par=self.acteur)
        self.assertNotIn(self.tache_lointaine.pk, self._ids('all'))


class OrdreTests(_Base):

    def test_retard_puis_aujourdhui_puis_taches_a_venir(self):
        sans_heure = RelanceEtape.objects.create(
            company=self.company, lead=self._lead(), cadence='contact',
            ordre=1, canal='appel', libelle='Sans heure',
            due_date=_a(-5).date())
        retard = self._etape(_a(-2, 16))
        tache_loin = self._devis(_a(9))
        aujourdhui = self._etape(_a(0, 15), lead=self._lead())
        tache_demain = self._etape(
            _a(1), cadence='generique', libelle=cadence_reperes.QUESTION_PRIX_LIBELLE)
        # La plus ancienne d'abord — même SANS heure (d'avant MRY5) : avant
        # ce correctif, `due_at` passait en premier et la reléguait derrière
        # les tâches à venir.
        self.assertEqual(
            self._ids('all'),
            [sans_heure.pk, retard.pk, aujourdhui.pk, tache_demain.pk,
             tache_loin.pk])


# L5S-001 (SS01, GEL) — les NEUF copies du tri « prochaine étape ». Le jeu est
# écrit dans l'ordre ATTENDU : (nom, échéance à l'heure ou None, jour, ordre,
# canal). Le couple (échéance, canal) est unique : il suffit à reconnaître une
# étape pour les copies qui ne rendent pas d'identifiant.
JEU_TRI = (
    ('heure la plus tôt, jour le plus tard', _a(1, 9), 5, 80, 'appel'),
    ('heure suivante', _a(2, 9), 2, 10, 'appel'),
    ('même heure, jour avant', _a(3, 9), 3, 30, 'appel'),
    ('même heure, jour après', _a(3, 9), 4, 20, 'whatsapp'),
    ('même heure même jour, ordre bas', _a(4, 9), 4, 40, 'whatsapp'),
    ('même heure même jour, ordre haut', _a(4, 9), 4, 50, 'appel'),
    ('sans heure, jour le plus ancien', None, -5, 70, 'appel'),
    ('sans heure, même jour, ordre bas', None, -4, 55, 'whatsapp'),
    ('sans heure, même jour, ordre haut', None, -4, 60, 'email'),
)
#: Ordre d'INSERTION, mélangé : l'ordre de la base ne doit rien prouver.
INSERTION = (5, 8, 1, 3, 6, 0, 7, 2, 4)


class OrdreNeufCopiesTests(_Base):
    """L5S-001 — chaque copie du tri désigne la même étape, rang après rang."""

    def setUp(self):
        super().setUp()
        # Constat : « joint sans devis » écarte tout lead qui porte un barreau
        # ``apres_devis`` (suivi de proposition = devis parti), la cadence même
        # que lit la visite. ``chaine_commerciale`` lit donc un JUMEAU, qui
        # porte le même jeu en cadence ``contact``.
        self.jumeau = self._lead()
        # Le « joint » AVANT le jeu : il arrête la cadence en cours et pose sa
        # propre étape moteur, qui n'est pas du jeu.
        LeadActivity.objects.create(
            company=self.company, lead=self.jumeau, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, outcome='joint')
        self.jumeau.relance_etapes.all().delete()

    def _poser(self, nom, quand, jour, ordre, canal='appel',
               cadence=cadence_reperes.VISITE_CADENCE, **champs):
        for lead, sa_cadence in ((self.lead, cadence),
                                 (self.jumeau, 'contact')):
            RelanceEtape.objects.create(
                company=self.company, lead=lead, cadence=sa_cadence,
                libelle=nom, due_at=quand, due_date=_a(jour).date(),
                ordre=ordre, canal=canal, **champs)

    def _copies(self):
        """Les dix copies, nommées : chacune rend le LIBELLÉ de l'étape
        qu'elle place en tête."""
        lead, company = self.lead, self.company
        etapes = list(lead.relance_etapes.all())
        par_cle = {(e.due_at, e.canal): e.libelle for e in etapes}
        cadence = cadence_reperes.VISITE_CADENCE

        def par_lead():
            due_at, _jour, _cadence, canal = (
                cadence_selectors.prochaine_touche_par_lead(
                    company, [lead.pk])[lead.pk])
            return par_cle[(due_at, canal)]

        def chaine():
            bloc = cadence_selectors.chaine_commerciale(self.acteur, company)
            (ligne,) = bloc['joints_sans_devis']['leads']
            return ligne['prochaine_etape']

        def annotation():
            annote = cadence_selectors.annoter_prochaine_touche(
                Lead.objects.filter(pk=lead.pk)).get()
            return par_cle[(annote.prochaine_touche_at,
                            annote.prochaine_touche_canal)]

        return {
            '_prochaine_touche_a_faire': lambda: (
                cadence_plan._prochaine_touche_a_faire(lead).libelle),
            '_touche_en_cours': lambda: (
                panneau_appel._touche_en_cours(lead).libelle),
            'prochaine_touche_par_lead': par_lead,
            'chaine_commerciale': chaine,
            '_prochaine_touche_du_plan': lambda: (
                cadence_signaux._prochaine_touche_du_plan(
                    lead, cadence_signaux._libelles_touche_signal()).libelle),
            '_touche_pendante_du_plan': lambda: (
                cadence_visite._touche_pendante_du_plan(lead).libelle),
            '_placement_touches_creees': lambda: (
                cadence_placement._placement_touches_creees(
                    lead, cadence)[0].libelle),
            'prochaine_touche_at (liste des leads)': annotation,
            'prochaines_touches': lambda: (
                views_assistant.prochaines_touches(
                    company, [lead.pk])[lead.pk].libelle),
            # L5S-217 — la dixième, en Python.
            'journal_relance': lambda: (
                cadence_selectors.journal_relance(
                    company, self.acteur, lead.pk)['etat'][
                        'prochaine_touche']['libelle']),
        }

    def _tetes(self):
        return {nom: copie() for nom, copie in self._copies().items()}

    def test_les_dix_copies_rendent_le_meme_ordre(self):
        for rang in INSERTION:
            self._poser(*JEU_TRI[rang])
        noms = list(self._copies())
        self.assertEqual(len(noms), 10)
        rendus = {nom: [] for nom in noms}
        attendu = [ligne[0] for ligne in JEU_TRI]
        # On retire la tête attendue à chaque tour : l'ordre ENTIER est lu.
        # (Retrait et non clôture : le placement ignore le statut.)
        for tete in attendu:
            for nom, rendu in self._tetes().items():
                rendus[nom].append(rendu)
            RelanceEtape.objects.filter(
                company=self.company, libelle=tete).delete()
        self.assertEqual(rendus, {nom: attendu for nom in noms})

    def _assert_tetes(self, commune, **ecarts):
        noms = list(self._copies())
        attendu = {nom: commune for nom in noms}
        attendu.update(ecarts)
        self.assertEqual(self._tetes(), attendu)

    def test_constat_signaux_et_visite_ecartent_un_geste_de_visite(self):
        self._poser('barreau du plan', _a(2), 2, 1)
        for rang, cle in enumerate((CLE_PLANIFIER, CLE_DEBRIEF), start=2):
            self._poser(f'geste {cle}', _a(1, 8 + rang), 1, rang, cle=cle)
        self._assert_tetes(
            f'geste {CLE_PLANIFIER}',
            _prochaine_touche_du_plan='barreau du plan',
            _touche_pendante_du_plan='barreau du plan')

    def test_constat_seuls_les_signaux_ecartent_un_filet(self):
        self._poser('barreau du plan', _a(2), 2, 1)
        self._poser('filet devis', _a(1), 1, 2, cle=CLE_DEVIS)
        self._assert_tetes(
            'filet devis', _prochaine_touche_du_plan='barreau du plan')

    def test_constat_seuls_les_signaux_ecartent_une_touche_signal(self):
        self._poser('barreau du plan', _a(2), 2, 1)
        signal = cadence_signaux._libelles_touche_signal()[0]
        self._poser(signal, _a(1), 1, 2)
        self._assert_tetes(
            signal, _prochaine_touche_du_plan='barreau du plan')

    def test_constat_seule_la_visite_ecarte_une_autre_cadence(self):
        self._poser('barreau après devis', _a(2), 2, 1)
        self._poser('barreau contact', _a(1), 1, 2, cadence='contact')
        # Le placement est borné à la cadence qu'on lui demande.
        self._assert_tetes(
            'barreau contact',
            _touche_pendante_du_plan='barreau après devis',
            _placement_touches_creees='barreau après devis')

    def test_constat_le_placement_ne_filtre_pas_le_statut(self):
        self._poser('barreau à faire', _a(2), 2, 1)
        self._poser('barreau déjà fait', _a(1), 1, 2,
                    statut=RelanceEtape.Statut.FAIT, traite_le=GEL,
                    traite_par=self.acteur)
        self._assert_tetes(
            'barreau à faire',
            _placement_touches_creees='barreau déjà fait')


class AnnoterProchaineToucheTests(_Base):
    """L5S-026 — le sélecteur que lit ``LeadViewSet``, en UNE requête."""

    CHAMPS = ('pk', 'prochaine_touche_at', 'prochaine_touche_canal',
              'plus_ancienne_touche_ouverte')

    def _jeu(self):
        sans_touche, close, sans_heure = (
            self._lead(), self._lead(), self._lead())
        # La plus ancienne échéance n'est PAS la prochaine touche (sans heure).
        self._etape(_a(3), canal='whatsapp')
        self._etape(_a(1, 15))
        RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact', ordre=1,
            canal='email', libelle='Sans heure', due_date=_a(-6).date())
        RelanceEtape.objects.create(
            company=self.company, lead=sans_heure, cadence='contact', ordre=1,
            canal='email', libelle='Sans heure', due_date=_a(-1).date())
        self._etape(_a(-2), lead=close, statut=RelanceEtape.Statut.FAIT,
                    traite_le=GEL, traite_par=self.acteur)
        return Lead.objects.filter(pk__in=[
            self.lead.pk, sans_touche.pk, close.pk, sans_heure.pk])

    def test_memes_valeurs_que_la_liste_des_leads_en_une_requete(self):
        fiches = self._jeu()
        # L5F-046 — la liste lit ce sélecteur : les valeurs sont écrites ici.
        attendu = [
            dict(zip(self.CHAMPS, (fiche.pk, *valeurs)))
            for fiche, valeurs in zip(fiches.order_by('pk'), (
                (_a(1, 15), 'appel', _a(-6).date()),
                (None, None, None),
                (None, None, None),
                (None, 'email', _a(-1).date())))]
        with self.assertNumQueries(1):
            rendu = list(cadence_selectors.annoter_prochaine_touche(
                fiches).order_by('pk').values(*self.CHAMPS))
        self.assertEqual(rendu, attendu)
        self.assertEqual(len(rendu), 4)
        tete = next(f for f in rendu if f['pk'] == self.lead.pk)
        self.assertEqual(
            (tete['prochaine_touche_at'], tete['prochaine_touche_canal'],
             tete['plus_ancienne_touche_ouverte']),
            (_a(1, 15), 'appel', _a(-6).date()))


class BlocFileTests(_Base):

    def setUp(self):
        super().setUp()
        self._etape(_a(-1))
        self._etape(_a(0, 16))
        self._devis(_a(4))
        self._etape(_a(1))
        self._etape(_a(3))
        # Traitée aujourd'hui, traitée hier, annulée par le moteur aujourd'hui.
        self._etape(_a(0, 9), statut=RelanceEtape.Statut.FAIT,
                    traite_le=GEL - datetime.timedelta(minutes=30),
                    traite_par=self.acteur)
        self._etape(_a(-1), statut=RelanceEtape.Statut.FAIT,
                    traite_le=GEL - datetime.timedelta(days=1),
                    traite_par=self.acteur)
        self._etape(_a(0, 9), statut=RelanceEtape.Statut.ANNULEE,
                    traite_le=GEL - datetime.timedelta(minutes=5))

    def _get(self, **params):
        resp = self.api.get(URL, params)
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def test_le_bloc_file_suit_les_segments_de_la_liste(self):
        data = self._get(scope='all')
        self.assertEqual(data['count'], 3)
        self.assertEqual(_compteurs(data['file']), {
            'maintenant': 3, 'demain': 1, 'semaine': 2,
            'traitees_aujourdhui': 1, 'faites_aujourdhui': 1,
            'restantes': 3, 'suite_demain': 1})
        self.assertEqual(self._get(scope='tomorrow')['count'],
                         data['file']['demain'])
        self.assertEqual(self._get(scope='week')['count'],
                         data['file']['semaine'])

    def test_sans_scope_pas_de_bloc_file(self):
        self.assertNotIn('file', self._get())
        self.assertNotIn('file', self._get(lead=self.lead.pk))

    def test_le_bloc_file_suit_le_filtre_owner(self):
        collegue = User.objects.create_user(
            username=f'cockpit-file-collegue-{self.n}', password='x',
            role_legacy='responsable', company=self.company)
        self._etape(_a(-1), lead=self._lead(owner=collegue))
        tout = self._get(scope='all')['file']
        self.assertEqual(tout['maintenant'], 4)
        seul = self._get(scope='all', owner=self.acteur.pk)
        self.assertEqual(seul['file']['maintenant'], 3)
        self.assertEqual(seul['count'], 3)
        chez_lui = self._get(scope='all', owner=collegue.pk)['file']
        self.assertEqual(_compteurs(chez_lui), {
            'maintenant': 1, 'demain': 0, 'semaine': 0,
            'traitees_aujourdhui': 0, 'faites_aujourdhui': 0,
            'restantes': 1, 'suite_demain': 0})

    def test_une_autre_societe_ne_compte_jamais(self):
        autre = Company.objects.create(
            nom=f'Cockpit file autre {self.n}',
            slug=f'cockpit-file-autre-{self.n}')
        autre_resp = User.objects.create_user(
            username=f'cockpit-file-autre-{self.n}', password='x',
            role_legacy='responsable', company=autre)
        autre_lead = Lead.objects.create(
            company=autre, nom='Ailleurs', owner=autre_resp,
            telephone=f'+2126619{self.n:05d}')
        RelanceEtape.objects.create(
            company=autre, lead=autre_lead, cadence='contact', ordre=1,
            canal='appel', due_at=GEL, due_date=GEL.date(),
            statut=RelanceEtape.Statut.FAIT, traite_le=GEL,
            traite_par=autre_resp)
        RelanceEtape.objects.create(
            company=autre, lead=autre_lead, cadence='contact', ordre=2,
            canal='appel', due_at=GEL, due_date=GEL.date())
        self.assertEqual(_compteurs(self._get(scope='all')['file']), {
            'maintenant': 3, 'demain': 1, 'semaine': 2,
            'traitees_aujourdhui': 1, 'faites_aujourdhui': 1,
            'restantes': 3, 'suite_demain': 1})


class BlocFileDUneFicheTests(_Base):
    """L5S-222 — ``?lead=<id>&scope=all`` porte le bloc ``file`` de la file."""

    def _get(self, **params):
        resp = self.api.get(URL, params)
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def test_derniere_etape_sautee_la_suivante_nait_demain(self):
        autre = self._lead()
        self._etape(_a(0, 9), lead=autre)
        etape = self._etape(_a(0, 16))
        avant = self._get(lead=self.lead.pk, scope='all')['file']
        self.assertEqual((avant['maintenant'], avant['demain']), (2, 0))
        resp = self.api.post(f'{URL}{etape.pk}/sauter/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        fiche = self._get(lead=self.lead.pk, scope='all')
        entiere = self._get(scope='all')
        self.assertEqual(fiche['file'], entiere['file'])
        self.assertEqual(
            (fiche['file']['maintenant'], fiche['file']['demain']), (1, 1))
        seule = self._get(lead=self.lead.pk)
        self.assertNotIn('file', seule)
        self.assertEqual(
            (fiche['count'], fiche['results']),
            (seule['count'], seule['results']))
        self.assertEqual(
            {ligne['lead'] for ligne in fiche['results']}, {self.lead.pk})

    def test_une_fiche_hors_portee_ne_rend_que_la_file_de_l_appelant(self):
        collegue = User.objects.create_user(
            username=f'cockpit-file-cache-{self.n}', password='x',
            role_legacy='normal', company=self.company)
        moi = User.objects.create_user(
            username=f'cockpit-file-moi-{self.n}', password='x',
            role=Role.objects.create(
                company=self.company, nom=f'Commercial {self.n}',
                permissions=['crm_voir', SCOPE_SELF]),
            company=self.company)
        cachee = self._lead(owner=collegue)
        self._etape(_a(0), lead=cachee)
        self._etape(_a(0), lead=self._lead(owner=moi))
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(moi)}')
        data = self._get(lead=cachee.pk, scope='all')
        self.assertEqual((data['count'], data['results']), (0, []))
        self.assertEqual(data['file'], self._get(scope='all')['file'])
        self.assertEqual(data['file']['maintenant'], 1)

    def test_la_fiche_d_exemple_ouverte_ne_se_compte_pas(self):
        ModuleToggle.objects.update_or_create(
            company=self.company, module='prise_en_main',
            defaults={'actif': True})
        self.acteur.phone_number = '+212600000001'
        self.acteur.save(update_fields=['phone_number'])
        PriseEnMainAccord.objects.create(
            company=self.company, user=self.acteur, accorde=True,
            accorde_le=GEL - datetime.timedelta(days=1))
        resp = self.api.post('/api/django/crm/fiche-exemple/')
        self.assertEqual(resp.status_code, 201, resp.data)
        exemple = resp.data['fiche']['lead']
        self._etape(_a(0))
        data = self._get(lead=exemple, scope='all')
        self.assertGreater(data['count'], 0)
        self.assertEqual(data['file'], self._get(scope='all')['file'])
        self.assertEqual(data['file']['maintenant'], 1)

    def test_autant_de_requetes_a_1_et_200_fiches_dans_la_file(self):
        self._etape(_a(0))
        params = {'lead': self.lead.pk, 'scope': 'all'}
        self._get(**params)  # échauffement
        with CaptureQueriesContext(connection) as une:
            self.assertEqual(self._get(**params)['file']['maintenant'], 1)
        for _ in range(199):
            self._etape(_a(0), lead=self._lead())
        with CaptureQueriesContext(connection) as deux_cents:
            self.assertEqual(self._get(**params)['file']['maintenant'], 200)
        self.assertEqual(len(deux_cents), len(une))


class GroupesTests(_Base):
    """L5S-061 — le groupe de chaque étape, faits lus en lot."""

    def _nee(self, etape, jours=-1):
        """L'étape posée AVANT ce qui lui arrive (l'horloge est figée)."""
        RelanceEtape.objects.filter(pk=etape.pk).update(
            created_at=_a(jours))
        return etape

    def _reponse(self, lead, outcome='joint'):
        return LeadActivity.objects.create(
            company=self.company, lead=lead, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, outcome=outcome,
            body='Essai : réponse notée')

    def _groupes(self, maintenant=GEL):
        etapes = list(fs.annoter_reponses(RelanceEtape.objects.filter(
            company=self.company, statut=RelanceEtape.Statut.A_FAIRE,
        ).select_related('lead')))
        faits = fs.lire_faits(etapes, self.company, maintenant)
        return {e.pk: fs.groupe_de(e, faits, maintenant) for e in etapes}

    def test_en_retard_aujourdhui_et_des_maintenant(self):
        retard = self._etape(_a(-1))
        aujourdhui = self._etape(_a(0, 16))
        tache = self._devis(_a(4))
        self.assertEqual(self._groupes(), {
            retard.pk: fs.EN_RETARD, aujourdhui.pk: fs.AUJOURDHUI,
            tache.pk: fs.DES_MAINTENANT})

    def test_un_rappel_promis_dont_l_heure_est_passee(self):
        etape = self._etape(_a(0, 11), rappel_convenu_le=GEL.date())
        self.assertEqual(
            self._groupes(_a(0, 10, 59))[etape.pk], fs.AUJOURDHUI)
        self.assertEqual(
            self._groupes(_a(0, 11, 1))[etape.pk], fs.CLIENT_ATTEND)

    def test_une_etape_reportee_avec_une_reponse_notee(self):
        etape = self._nee(self._etape(
            _a(0, 16), cadence='apres_devis', nb_reports=1))
        self.assertEqual(self._groupes()[etape.pk], fs.AUJOURDHUI)
        self._reponse(self.lead)
        self.assertEqual(self._groupes()[etape.pk], fs.CLIENT_ATTEND)
        # Une étape née de la réponse : la suite existe.
        self._etape(_a(1))
        self.assertEqual(self._groupes()[etape.pk], fs.AUJOURDHUI)

    def test_un_devis_relu_depuis_la_naissance_de_l_etape(self):
        from apps.ventes.models import ShareLink

        etape = self._nee(self._etape(_a(0, 16), cadence='apres_devis'))
        devis = self._devis_de(self.lead)
        RelanceEtape.objects.filter(pk=etape.pk).update(devis=devis)
        lien = ShareLink.objects.create(
            company=self.company, devis=devis, view_count=1,
            first_viewed_at=_a(0, 8), last_viewed_at=_a(0, 8))
        self.assertEqual(self._groupes()[etape.pk], fs.AUJOURDHUI)
        ShareLink.objects.filter(pk=lien.pk).update(view_count=2)
        self.assertEqual(self._groupes()[etape.pk], fs.CLIENT_ATTEND)

    def _devis_de(self, lead):
        from apps.crm.models import Client
        from apps.ventes.models import Devis

        client = Client.objects.create(company=self.company, nom='Essai')
        return Devis.objects.create(
            company=self.company, client=client, lead=lead,
            reference=f'DEV-SS22-{self.n}', taux_tva=20)

    def test_une_fiche_signee_perdue_ou_opposee_ne_nous_attend_jamais(self):
        for champs in ({'stage': stages.SIGNED}, {'perdu': True},
                       {'ne_plus_contacter': True}):
            lead = self._lead()
            Lead.objects.filter(pk=lead.pk).update(**champs)
            etape = self._nee(self._etape(
                _a(0, 9), lead=lead, cadence='apres_devis',
                rappel_convenu_le=GEL.date()))
            self._reponse(lead)
            self.assertEqual(
                self._groupes()[etape.pk], fs.AUJOURDHUI, champs)

    def test_les_arrivees_viennent_apres_le_client_qui_attend(self):
        etape = self._etape(_a(0, 9))
        faits = fs.Faits(
            aujourd_hui=GEL.date(), arrivees=frozenset({etape.pk}),
            en_retard=frozenset({etape.pk}))
        self.assertEqual(fs.groupe_de(etape, faits, GEL), fs.ARRIVEES)


class GroupesServisTests(_Base):
    """L5S-063 — les groupes, leurs comptes et la phrase viennent du serveur."""

    def _get(self, **params):
        resp = self.api.get(URL, {'scope': 'all', **params})
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def test_les_sommes_valent_count_et_chaque_ligne_a_son_groupe(self):
        self._etape(_a(-1))
        self._etape(_a(0, 16), canal='whatsapp')
        self._etape(_a(0, 16), canal='email')
        self._devis(_a(4))
        data = self._get()
        file = data['file']
        self.assertEqual(data['count'], 4)
        self.assertEqual(
            file['canaux'],
            {'appel': 1, 'message': 1, 'tache': 1, 'email': 1})
        self.assertEqual(sum(g['compte'] for g in file['groupes']), 4)
        self.assertEqual(
            [(g['cle'], g['titre'], g['compte']) for g in file['groupes']],
            [(fs.EN_RETARD, 'En retard', 1),
             (fs.AUJOURDHUI, "Aujourd'hui", 2),
             (fs.DES_MAINTENANT, 'Dès maintenant', 1)])
        self.assertEqual(
            [ligne['groupe'] for ligne in data['results']],
            [fs.EN_RETARD, fs.AUJOURDHUI, fs.AUJOURDHUI, fs.DES_MAINTENANT])
        self.assertEqual(
            file['ordre_phrase'],
            "D'abord le client qui nous attend, puis les retards, puis les "
            "étapes d'aujourd'hui, puis ce qui peut se faire dès maintenant.")

    def test_une_cloture_joint_puis_annulee_ne_nous_attend_pas(self):
        """L5S-061 — « Annuler » retire l'issue : le client ne nous attend
        plus, l'étape rouverte reprend son groupe et (L5S-275) son RANG, au
        milieu de trois étapes du même groupe."""
        posees = [self._etape(_a(0, heure), lead=lead) for heure, lead in (
            (14, self._lead()), (15, self.lead), (16, self._lead()))]
        RelanceEtape.objects.filter(pk__in=[e.pk for e in posees]).update(
            created_at=_a(-1))
        etape = posees[1]
        avant = self._rang_de(etape)
        self.assertEqual(avant, (fs.AUJOURDHUI, 1, [e.pk for e in posees]))
        base = f'/api/django/crm/relance-etapes/{etape.pk}'
        for geste, corps in (('fait', {'outcome': 'joint'}), ('annuler', {})):
            resp = self.api.post(f'{base}/{geste}/', corps, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._rang_de(etape), avant)

    def _rang_de(self, etape):
        """``(groupe, rang dans le groupe, étapes du groupe)`` de la file."""
        lignes = self._get()['results']
        [groupe] = [ligne['groupe'] for ligne in lignes
                    if ligne['id'] == etape.pk]
        ids = [ligne['id'] for ligne in lignes if ligne['groupe'] == groupe]
        return groupe, ids.index(etape.pk), ids

    def _apres_un_geste_sur_la_soeur(self, cadence, corps):
        """L5S-274 — deux étapes ouvertes d'une fiche, la réponse du client
        notée à 10 h, la première traitée à 10 h 05, tout par les routes. Rend
        les groupes de la seconde, avant puis après."""
        lead = self._lead()
        with frozen(_a(-1)):
            premiere = self._etape(_a(0, 9), lead=lead, cadence=cadence)
            seconde = self._etape(
                _a(0, 16), lead=lead, cadence='apres_devis', canal='whatsapp')
        resp = self.api.post(
            f'/api/django/crm/leads/{lead.pk}/log-interaction/',
            {'kind': 'appel', 'outcome': 'joint', 'body': 'Essai : réponse'},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        avant = self._groupe_servi(seconde)
        with frozen(_a(0, 10, 5)):
            resp = self.api.post(
                f'/api/django/crm/relance-etapes/{premiere.pk}/fait/', corps,
                format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            return avant, self._groupe_servi(seconde)

    def _groupe_servi(self, etape):
        [groupe] = [ligne['groupe'] for ligne in self._get()['results']
                    if ligne['id'] == etape.pk]
        return groupe

    def test_traiter_une_tache_ne_traite_pas_la_reponse_pour_la_soeur(self):
        self.assertEqual(
            self._apres_un_geste_sur_la_soeur('generique', {}),
            (fs.CLIENT_ATTEND, fs.CLIENT_ATTEND))

    def test_un_appel_sans_reponse_ne_traite_pas_la_reponse_pour_la_soeur(self):
        """La suite que ce geste fait naître n'est pas une suite à la
        réponse."""
        self.assertEqual(
            self._apres_un_geste_sur_la_soeur(
                'apres_devis', {'outcome': 'non_joint'}),
            (fs.CLIENT_ATTEND, fs.CLIENT_ATTEND))

    def test_joindre_le_client_par_une_etape_traite_la_reponse(self):
        """D-SUIVI-26 — « Joint » : la deuxième étape sort du groupe."""
        self.assertEqual(
            self._apres_un_geste_sur_la_soeur(
                'apres_devis', {'outcome': 'joint'}),
            (fs.CLIENT_ATTEND, fs.AUJOURDHUI))

    def test_la_frise_d_une_fiche_porte_les_memes_groupes(self):
        self._etape(_a(-1))
        entiere = self._get()
        fiche = self._get(lead=self.lead.pk)
        self.assertEqual(fiche['file'], entiere['file'])
        self.assertNotIn('groupe', fiche['results'][0])

    def test_ni_ferie_ni_fermeture_dans_les_jours_ouvres(self):
        from apps.crm.models import PeriodeAbsence
        from apps.notifications.models import Holiday

        Holiday.objects.create(
            company=self.company, date=datetime.date(2026, 10, 2),
            nom='Férié essai', recurrent_annuel=False)
        PeriodeAbsence.objects.create(
            company=self.company, date_debut=datetime.date(2026, 10, 5),
            date_fin=datetime.date(2026, 10, 6))
        jours = self._get()['file']['jours_ouvres']
        dates = [jour['date'] for jour in jours]
        self.assertEqual(len(dates), 10)
        self.assertEqual(dates[:4], [
            '2026-09-30', '2026-10-01', '2026-10-07', '2026-10-08'])
        self.assertEqual(jours[0]['appel']['debut'], '09:00')
        self.assertEqual(jours[0]['message']['debut'], '08:30')

    def test_le_nombre_de_requetes_ne_suit_pas_le_nombre_de_lignes(self):
        def mesurer(total):
            while RelanceEtape.objects.filter(
                    company=self.company).count() < total:
                self._etape(_a(-1), lead=self._lead())
            self._get()  # échauffement
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self._get()['count'], total)
            return len(ctx.captured_queries)

        # 15 puis 40 : la dernière touche du gabarit est déjà dans les 15
        # (ses lectures en lot sont payées une fois).
        peu = mesurer(15)
        self.assertEqual(mesurer(40), peu)
        # Budget SS01 (L5S-004 : 20 puis 21), tenu à 3 près.
        self.assertLessEqual(peu, 21 + 3)


#: Lundi 05/10/2026, 10 h — la semaine qui suit l'horloge figée.
LUNDI = datetime.datetime(2026, 10, 5, 10, 0, tzinfo=horaires.CASABLANCA)


class ArriveesDuWeekEndTests(_Base):
    """L5S-064 — le lundi montre les demandes arrivées depuis vendredi soir."""

    def _arrivee(self, quand):
        lead = self._lead()
        Lead.objects.filter(pk=lead.pk).update(date_creation=quand)
        return self._etape(_a(5), lead=lead).pk

    def _a_l_heure(self, instant):
        api = APIClient()
        with frozen(instant):
            api.credentials(HTTP_AUTHORIZATION=(
                f'Bearer {AccessToken.for_user(self.acteur)}'))
            resp = api.get(URL, {'scope': 'all'})
        self.assertEqual(resp.status_code, 200, resp.data)
        groupes = {g['cle']: g['compte'] for g in resp.data['file']['groupes']}
        return groupes.get(fs.ARRIVEES), [
            ligne['id'] for ligne in resp.data['results']
            if ligne['groupe'] == fs.ARRIVEES]

    def test_lundi_le_groupe_est_la_la_plus_ancienne_d_abord(self):
        dimanche = self._arrivee(_a(4, 11))        # dimanche 04/10
        vendredi_soir = self._arrivee(_a(2, 21))   # vendredi 02/10, 21 h
        self._arrivee(_a(2, 15))                   # vendredi, ouvert
        self._arrivee(_a(5, 9, 30))                # lundi, ouvert
        self.assertEqual(
            self._a_l_heure(LUNDI), (2, [vendredi_soir, dimanche]))

    def test_aucune_heure_de_rappel_n_est_annoncee(self):
        """L5S-276 (décision du 01/01/2027) — la demande du week-end ne
        promet aucune heure : ni champ servi, ni heure dans une phrase."""
        self._arrivee(_a(4, 11))
        gel = frozen(LUNDI)
        gel.start()
        self.addCleanup(gel.stop)
        api = APIClient()
        api.force_authenticate(self.acteur)
        data = api.get(URL, {'scope': 'all'}).data
        (ligne,) = data['results']
        self.assertEqual(ligne['groupe'], fs.ARRIVEES)
        self.assertEqual(
            [cle for cle in ligne if 'annonce' in cle], [])
        self.assertIsNone(ligne['rappel_convenu_le'])
        self.assertIsNone(data['file']['prochain_rappel_promis_a'])
        phrases = [json.dumps(ligne['phrase'], ensure_ascii=False), data['file']['ordre_phrase'],
                   *(g['titre'] for g in data['file']['groupes'])]
        for phrase in phrases:
            self.assertNotRegex(phrase, r'\d{1,2}\s?(h|:)\s?\d{0,2}')

    def test_mardi_le_groupe_est_absent(self):
        self._arrivee(_a(4, 11))
        self.assertEqual(
            self._a_l_heure(LUNDI + datetime.timedelta(days=1)), (None, []))

    def test_lundi_ferie_il_parait_le_mardi(self):
        from apps.notifications.models import Holiday

        Holiday.objects.create(
            company=self.company, date=LUNDI.date(), nom='Férié essai',
            recurrent_annuel=False)
        arrivee = self._arrivee(_a(5, 11))         # lundi férié
        self.assertEqual(self._a_l_heure(LUNDI), (None, []))
        self.assertEqual(
            self._a_l_heure(LUNDI + datetime.timedelta(days=1)),
            (1, [arrivee]))


class RappelPromisDuTests(_Base):
    """L5S-065 — le serveur dit quand un rappel promis devient dû."""

    def _lire(self, due_at, **champs):
        etape = self._etape(
            due_at, cadence='apres_devis', rappel_convenu_le=GEL.date(),
            **champs)
        resp = self.api.get(URL, {'scope': 'all'})
        self.assertEqual(resp.status_code, 200, resp.data)
        ligne = next(
            li for li in resp.data['results'] if li['id'] == etape.pk)
        return ligne, resp.data['file']['prochain_rappel_promis_a']

    def test_une_minute_avant_il_est_annonce(self):
        ligne, prochain = self._lire(_a(0, 10, 1))
        self.assertEqual(ligne['groupe'], fs.AUJOURDHUI)
        self.assertEqual(ligne['promis_le'], ligne['due_at'])
        self.assertEqual(prochain, ligne['due_at'])

    def test_une_minute_apres_le_client_nous_attend(self):
        ligne, prochain = self._lire(_a(0, 9, 59))
        self.assertEqual(ligne['groupe'], fs.CLIENT_ATTEND)
        self.assertEqual(ligne['promis_le'], ligne['due_at'])
        self.assertIsNone(prochain)

    def test_un_simple_report_ne_promet_rien_au_client(self):
        """Jugement du 02/01 — « Reporter », décidé par le commercial, n'est
        pas une promesse : ni « promis au client », ni « Le client nous
        attend » quand l'heure passe ; une promesse d'avant tombe avec."""
        etape = self._etape(_a(-1, 10), cadence='apres_devis',
                            rappel_convenu_le=_a(-1).date())
        resp = self.api.post(
            f'{URL}{etape.pk}/reporter/',
            {'rappel_le': GEL.date().isoformat(), 'rappel_heure': '09:30'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        etape.refresh_from_db()
        self.assertEqual(etape.nb_reports, 1)
        self.assertIsNone(etape.rappel_convenu_le)
        self.assertFalse(fs.est_un_rappel_promis(etape))
        lue = self.api.get(URL, {'scope': 'all'}).data
        ligne = next(li for li in lue['results'] if li['id'] == etape.pk)
        self.assertIsNone(ligne['promis_le'])
        self.assertNotEqual(ligne['groupe'], fs.CLIENT_ATTEND)
        self.assertNotIn('promis', (ligne.get('phrase') or {}).get('texte', ''))
        self.assertIsNone(lue['file']['prochain_rappel_promis_a'])

    def test_sans_rappel_convenu_rien_n_est_promis(self):
        etape = self._etape(_a(0, 10, 1), cadence='apres_devis')
        resp = self.api.get(URL, {'scope': 'all'})
        ligne = next(
            li for li in resp.data['results'] if li['id'] == etape.pk)
        self.assertIsNone(ligne['promis_le'])
        self.assertIsNone(resp.data['file']['prochain_rappel_promis_a'])


class FaitesEtRestantesTests(_Base):
    """L5S-069 — « 7 faites, 5 restantes », et le compte de demain."""

    def test_sept_faites_une_note_libre_cinq_dues(self):
        for _ in range(7):
            self._etape(_a(0, 9), statut=RelanceEtape.Statut.FAIT,
                        traite_le=GEL - datetime.timedelta(minutes=30),
                        traite_par=self.acteur)
        for jours in (-2, -1, 0, 0, 0):
            self._etape(_a(jours, 16))
        self._etape(_a(1))
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/noter/',
            {'body': 'Le client rappellera.'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        file = self.api.get(URL, {'scope': 'all'}).data['file']
        self.assertEqual(
            (file['faites_aujourdhui'], file['restantes'],
             file['suite_demain']), (7, 5, 1))


class PhraseDeLaLigneTests(_Base):
    """L5S-070 — une phrase par ligne, la première qui existe dans l'ordre :
    rappel promis, réponse notée, remarque, devis, note, raison ordinaire."""

    def _phrases(self):
        resp = self.api.get(URL, {'scope': 'all'})
        self.assertEqual(resp.status_code, 200, resp.data)
        return {ligne['id']: ligne['phrase'] for ligne in resp.data['results']}

    def _rang(self, *, note='Rappeler après la paie', **qui):
        etape = self._etape(_a(0, 11), note=note)
        etape.nb_reports = 1
        return fs._phrase_de(etape, GEL, **qui), etape

    def _tout(self):
        return {'reponse': (_a(-1), 'Note : ignorée Note : je réfléchis'),
                'remarque': 'Soyez précise sur le délai',
                'devis': 'A rouvert son devis.'}

    def test_rang_1_le_rappel_promis_passe_devant_tout(self):
        etape = self._etape(_a(0, 11), note='Après la paie',
                            rappel_convenu_le=GEL.date())
        self.assertEqual(fs._phrase_de(etape, GEL, **self._tout()), {
            'code': 'rappel',
            'texte': 'Rappel promis au client à 11 h : « Après la paie »'})

    def test_rang_2_la_reponse_notee(self):
        phrase, _etape = self._rang(**self._tout())
        self.assertEqual(phrase, {
            'code': 'reponse', 'texte': 'A répondu hier : « je réfléchis »'})

    def test_rang_3_la_remarque_du_responsable(self):
        qui = {**self._tout(), 'reponse': None}
        self.assertEqual(self._rang(**qui)[0], {
            'code': 'remarque',
            'texte': 'Remarque du responsable : « Soyez précise sur le délai »'})

    def test_rang_4_le_devis(self):
        self.assertEqual(self._rang(devis='A rouvert son devis.')[0], {
            'code': 'devis', 'texte': 'A rouvert son devis.'})

    def test_rang_5_la_note_du_report(self):
        self.assertEqual(self._rang()[0], {
            'code': 'note',
            'texte': 'Note du report : « Rappeler après la paie »'})

    def test_rang_6_la_raison_ordinaire(self):
        for note in ('', 'Posée automatiquement : aucune autre relance.'):
            self.assertEqual(self._rang(note=note)[0], {
                'code': 'ordinaire',
                'texte': 'Premier contact à établir : appelez le client.'})

    def test_la_note_du_report_est_relue_a_la_date_dite(self):
        etape = self._etape(_a(0, 11))
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/reporter/',
            {'due_at': _a(2, 11).isoformat(), 'note': 'Après la paie'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        with frozen(_a(2, 9)):
            api = APIClient()
            api.credentials(HTTP_AUTHORIZATION=(
                f'Bearer {AccessToken.for_user(self.acteur)}'))
            self.api = api
            # Un report décidé par le commercial : sa note, jamais une
            # promesse au client.
            self.assertEqual(self._phrases()[etape.pk], {
                'code': 'note',
                'texte': 'Note du report : « Après la paie »'})

    def test_la_reponse_notee_est_servie(self):
        etape = self._etape(_a(0, 16), cadence='apres_devis')
        RelanceEtape.objects.filter(pk=etape.pk).update(created_at=_a(-3))
        activite = LeadActivity.objects.create(
            company=self.company, lead=etape.lead, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, outcome='joint',
            body='Je réfléchis avec ma famille')
        LeadActivity.objects.filter(pk=activite.pk).update(created_at=_a(-1))
        self.assertEqual(self._phrases()[etape.pk], {
            'code': 'reponse',
            'texte': 'A répondu hier : « Je réfléchis avec ma famille »'})

    def test_quarante_etapes_de_tous_types_ont_une_phrase_courte(self):
        longue = 'Le client préfère être rappelé après la paie du mois ' * 4
        toutes = []
        for etape_table in TABLE['etapes']:
            for cadence, canal, libelle, cle in _formes(etape_table):
                toutes.append((cadence, canal, libelle, cle))
        self.assertGreaterEqual(len(toutes), 40)
        for rang, (cadence, canal, libelle, cle) in enumerate(toutes):
            champs = {}
            if rang % 3 == 1:
                champs = {'note': longue}
            elif rang % 3 == 2:
                champs = {'note': longue, 'rappel_convenu_le': GEL.date()}
            self._etape(_a(0, 11), lead=self._lead(), cadence=cadence,
                        canal=canal, libelle=libelle, cle=cle, **champs)
        phrases = self._phrases()
        self.assertEqual(len(phrases), len(toutes))
        for phrase in phrases.values():
            self.assertTrue(0 < len(phrase['texte']) <= 90, phrase)
            self.assertNotRegex(phrase['texte'].lower(), r'touche|cadence')


class ActiviteDuDevisTests(_Base):
    """L5S-071 — la phrase dit ce que le client fait de son devis."""

    def _devis_envoye(self, *, fin=None, vues=None, statut='envoye'):
        from apps.crm.models import Client
        from apps.ventes.models import Devis, ShareLink

        self.n_devis = getattr(self, 'n_devis', 0) + 1
        client = Client.objects.create(company=self.company, nom='Essai')
        devis = Devis.objects.create(
            company=self.company, client=client, lead=self.lead,
            reference=f'DEV-L5S071-{self.lead.pk}-{self.n_devis}',
            taux_tva=20, statut=statut, date_validite=fin)
        if vues is not None:
            ShareLink.objects.create(
                company=self.company, devis=devis, view_count=vues,
                first_viewed_at=_a(-1) if vues else None,
                last_viewed_at=_a(0, 9) if vues else None)
        etape = self._etape(
            _a(0, 16), cadence='apres_devis', devis=devis)
        RelanceEtape.objects.filter(pk=etape.pk).update(created_at=_a(-3))
        return etape

    def _phrase(self, etape):
        resp = self.api.get(URL, {'scope': 'all'})
        self.assertEqual(resp.status_code, 200, resp.data)
        return {ligne['id']: ligne['phrase']
                for ligne in resp.data['results']}[etape.pk]

    def _fin(self, jours):
        return GEL.date() + datetime.timedelta(days=jours)

    def test_a_quatre_jours_de_la_fin_rien(self):
        etape = self._devis_envoye(fin=self._fin(4))
        self.assertEqual(self._phrase(etape)['code'], 'ordinaire')

    def test_a_trois_jours_et_le_jour_meme_la_fin_est_dite(self):
        for jours, texte in ((3, 'Le devis expire dans 3 jours.'),
                             (0, "Le devis expire aujourd'hui.")):
            etape = self._devis_envoye(fin=self._fin(jours))
            self.assertEqual(
                self._phrase(etape), {'code': 'devis', 'texte': texte})

    def test_trois_ouvertures_donnent_une_ligne(self):
        etape = self._devis_envoye(fin=self._fin(10), vues=3)
        self.assertEqual(self._phrase(etape), {
            'code': 'devis',
            'texte': 'A rouvert son devis : 3 ouvertures depuis hier.'})
        self.assertEqual(self.api.get(URL, {'scope': 'all'}).data['count'], 1)

    def test_un_devis_perime_et_rouvert(self):
        etape = self._devis_envoye(fin=self._fin(-4), vues=2)
        self.assertEqual(
            self._phrase(etape)['texte'],
            'A rouvert son devis, périmé depuis 4 jours : proposez une mise '
            'à jour.')

    def test_jamais_ouvert_ne_cree_aucune_etape(self):
        etape = self._devis_envoye(fin=self._fin(10), vues=0)
        avant = RelanceEtape.objects.filter(company=self.company).count()
        self.assertEqual(self._phrase(etape), {
            'code': 'devis',
            'texte': 'Devis envoyé, jamais ouvert : renvoyez-lui le lien.'})
        self.assertEqual(
            RelanceEtape.objects.filter(company=self.company).count(), avant)

    def test_un_devis_jamais_partage_ne_se_dit_pas_jamais_ouvert(self):
        etape = self._devis_envoye(fin=self._fin(10))
        self.assertEqual(self._phrase(etape)['code'], 'ordinaire')

    def test_le_delai_de_la_societe_est_lu_une_fois(self):
        for _rang in range(2):
            self._devis_envoye()
        with CaptureQueriesContext(connection) as deux:
            self.api.get(URL, {'scope': 'all'})
        for _rang in range(4):
            self._devis_envoye()
        with CaptureQueriesContext(connection) as six:
            self.api.get(URL, {'scope': 'all'})
        self.assertEqual(len(six.captured_queries), len(deux.captured_queries))

    def test_les_phrases_du_devis_tiennent_en_90_signes(self):
        lu = {'nombre_vues': 999, 'premiere_consultation': _a(-60).isoformat()}
        for jours in (-400, -1, 0, 1, 3, 40, None):
            for rouvert, lecture in (
                    (True, lu), (False, {'nombre_vues': 0}), (False, None)):
                fin = None if jours is None else self._fin(jours)
                texte = fs._phrase_du_devis(lecture, fin, rouvert, GEL.date())
                self.assertLessEqual(len(texte), 90, texte)


class PagesDeLaFileTests(_Base):
    """L5S-074 — ``?limite=50&curseur=`` : la file par pages, à la demande."""

    def _get(self, **params):
        return self.api.get(URL, {'scope': 'all', **params})

    def _semer(self, total, fiches=8):
        """``total`` étapes sur ``fiches`` fiches, avec des égalités d'heure
        (le curseur départage jusqu'à l'identifiant)."""
        leads = [self.lead] + [self._lead() for _ in range(fiches - 1)]
        for rang, lead in enumerate(leads[1:], 1):
            Lead.objects.filter(pk=lead.pk).update(score=rang % 4 * 20)
        canaux = ('appel', 'whatsapp', 'email')
        for rang in range(total):
            quand = _a(-(rang % 3), 9 + rang % 2)
            self._etape(quand, lead=leads[rang % fiches],
                        canal=canaux[rang % 3])

    def _pages(self, entre_deux=None, **params):
        curseur, pages = '', []
        while curseur is not None:
            resp = self._get(limite=50, curseur=curseur, **params)
            self.assertEqual(resp.status_code, 200, resp.data)
            pages.append(resp.data)
            curseur = resp.data['curseur_suivant']
            if entre_deux and len(pages) == 1:
                entre_deux(resp.data)
        return pages

    def test_393_etapes_huit_pages_sans_doublon_ni_oubli(self):
        self._semer(393)
        entiere = self._get().data
        attendus = [ligne['id'] for ligne in entiere['results']]
        self.assertEqual(len(attendus), 393)

        def traiter(premiere):
            # La DERNIÈRE ligne servie (celle que le curseur désigne) et une
            # autre de la même page sont traitées avant la page suivante.
            RelanceEtape.objects.filter(pk__in=[
                premiere['results'][-1]['id'], premiere['results'][3]['id'],
            ]).update(statut=RelanceEtape.Statut.FAIT)

        pages = self._pages(traiter)
        self.assertEqual([len(p['results']) for p in pages], [50] * 7 + [43])
        servis = [ligne['id'] for p in pages for ligne in p['results']]
        self.assertEqual(servis, attendus)
        self.assertEqual(pages[0]['count'], 393)
        self.assertEqual(pages[1]['count'], 391)
        self.assertEqual(self._relues(pages[0]), entiere['results'][:50])
        self.assertEqual(pages[0]['file'], entiere['file'])

    @staticmethod
    def _relues(page):
        """Les lignes d'une page, ``suites`` remises à la place de leur
        référence : la forme de la file servie sans ``limite``."""
        return [{cle: valeur for cle, valeur in ligne.items()
                 if cle != 'suites_ref'}
                | {'suites': page['suites_par_type'].get(
                    ligne['suites_ref'], {})}
                for ligne in page['results']]

    def test_par_pages_les_suites_sont_servies_une_fois_par_type(self):
        """L5S-227 — ``suites`` pèse un quart de la ligne et se répète : par
        pages, la ligne ne porte que ``suites_ref`` et le bloc
        ``suites_par_type`` porte chaque jeu de suites une seule fois."""
        self._semer(120)
        entiere = self._get().data['results'][:50]
        page = self._get(limite=50).data
        for ligne in page['results']:
            self.assertNotIn('suites', ligne)
        self.assertEqual(self._relues(page), entiere)
        jeux = page['suites_par_type']
        self.assertLess(len(jeux), 10)
        self.assertEqual(len({json.dumps(j, sort_keys=True)
                              for j in jeux.values()}), len(jeux))
        for ligne in page['results']:
            self.assertTrue(
                (ligne['suites_ref'] or '').startswith(ligne['type_etape']))
        self.assertNotIn('suites_par_type', self._get().data)

    def test_la_premiere_page_de_400_etapes_pese_moins_de_150_ko(self):
        self._semer(400)
        entiere = len(self._get().content)
        page = len(self._get(limite=50).content)
        self.assertLess(page, 150_000)
        self.assertLess(page * 6, entiere)

    def test_les_requetes_sont_les_memes_pour_50_et_393(self):
        def mesurer():
            with CaptureQueriesContext(connection) as ctx:
                self._get(limite=50)
            return len(ctx.captured_queries)

        self._semer(50)
        pour_50 = mesurer()
        self._semer(343)
        self.assertEqual(mesurer(), pour_50)

    def test_le_canal_se_choisit_avant_la_coupe_et_les_comptes_restent(self):
        self._semer(160)
        entiere = self._get().data
        pages = self._pages(canal='message')
        servis = [ligne['id'] for p in pages for ligne in p['results']]
        self.assertEqual(servis, [
            ligne['id'] for ligne in entiere['results']
            if ligne['canal'] == 'whatsapp'])
        self.assertEqual(len(pages[0]['results']), 50)
        self.assertEqual(pages[0]['count'], 160)
        self.assertEqual(pages[0]['file'], entiere['file'])

    def test_sans_limite_la_reponse_est_celle_d_aujourd_hui(self):
        self._semer(5)
        nue = self._get()
        self.assertNotIn('curseur_suivant', nue.data)
        self.assertEqual(self._get(curseur='xx', canal='').content,
                         nue.content)

    def test_un_parametre_illisible_est_refuse_en_le_nommant(self):
        for nom, valeur in (('limite', 'beaucoup'), ('curseur', 'pas-un'),
                            ('canal', 'pigeon')):
            resp = self._get(**{'limite': 50, nom: valeur})
            self.assertEqual(resp.status_code, 400, nom)
            self.assertIn(nom, resp.data)

    def test_un_curseur_forge_est_refuse_en_400_jamais_500(self):
        self._semer(8)
        vrai = self._get(limite=5).data['curseur_suivant']
        self.assertEqual(
            self._get(limite=5, curseur=vrai).status_code, 200)
        for nom, curseur in _curseurs_forges(vrai):
            with self.subTest(curseur=nom):
                resp = self._get(limite=5, curseur=curseur)
                self.assertEqual(resp.status_code, 400, resp.content[:200])
                self.assertIn('curseur', resp.data)

    def test_tout_curseur_produit_se_relit(self):
        lead = SimpleNamespace(date_origine=GEL, score=None)
        noyau = {'due_date': GEL.date(), 'due_at': GEL, 'lead': lead,
                 'cad83_priorite_rang': 2, 'ordre': 3, 'pk': 2 ** 62}
        for ecarts in ({}, {'due_at': None, 'due_date': None}):
            etape = SimpleNamespace(**{**noyau, **ecarts})
            for groupe in fs.TITRES:
                with self.subTest(groupe=groupe, **ecarts):
                    curseur = fs._ecrire_curseur((groupe, etape))
                    self.assertEqual(
                        fs._lire_curseur(curseur),
                        fs._cle_de_rang(groupe, etape))


def _curseurs_forges(vrai):
    """Des curseurs que ``_ecrire_curseur`` n'aurait pas pu produire."""
    def code(texte):
        return base64.urlsafe_b64encode(texte.encode()).decode()

    profond = '[' * 900 + ']' * 900
    textes = (
        '[true]', '[NaN]', '[Infinity]', '[1e300]', '[]', '{}', '[3]',
        '[9, 1, 0, 1.0, 1]', '[2, 1, 0, 1.0, true]', '[2, 1, 0, NaN, 1]',
        '[2, 1, 0, 1e300, 1]', '[2,1,0,1.0,1]', '[1, 1.0, 1e3]')
    return [(t, code(t)) for t in textes] + [
        ('profondeur', code(profond)), ('trop long', 'A' * 4000),
        ('pas du base64', 'pas-un'), ('non ascii', 'é' * 8),
        ('suffixe en trop', vrai + '!')]


class DemandesDepuisLaDerniereLectureTests(_Base):
    """L5S-076 — ``?scope=all&depuis=&compte=1`` : deux nombres, aucune ligne."""

    def _get(self, **params):
        return self.api.get(URL, {'scope': 'all', 'compte': 1, **params})

    def _demande(self, creee, **champs):
        lead = self._lead()
        Lead.objects.filter(pk=lead.pk).update(date_creation=creee, **champs)
        self._etape(_a(0, 16), lead=lead)
        return lead

    def test_deux_demandes_arrivees_apres_l_instant(self):
        self._demande(_a(-3))
        neuve = self._demande(_a(0, 9))
        self._etape(_a(0, 17), lead=neuve)  # deux étapes, UNE demande
        self._demande(_a(0, 9, 30))
        # Un dossier repris d'un autre système date de sa naissance là-bas.
        self._demande(_a(0, 9), date_creation_origine=_a(-90))
        # Le refus ne lit rien : ses requêtes sont celles de l'enveloppe
        # (authentification, modules, réseau), communes à toute route.
        with CaptureQueriesContext(connection) as enveloppe:
            self._get(depuis='hier')
        with CaptureQueriesContext(connection) as ctx:
            resp = self._get(depuis=_a(0, 8).isoformat())
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data, {'nouvelles': 2, 'promis_dus': 0})
        self.assertLessEqual(
            len(ctx.captured_queries) - len(enveloppe.captured_queries), 3,
            [q['sql'][:90] for q in ctx.captured_queries])

    def test_les_rappels_promis_dont_l_heure_est_passee(self):
        jour = GEL.date()
        self._etape(_a(0, 9), rappel_convenu_le=jour)
        self._etape(_a(0, 16), rappel_convenu_le=jour)  # pas encore l'heure
        self._etape(_a(0, 9))                           # rien de promis
        signee = self._lead()
        Lead.objects.filter(pk=signee.pk).update(stage=stages.SIGNED)
        self._etape(_a(0, 9), lead=signee, rappel_convenu_le=jour)
        resp = self._get(depuis=_a(1).isoformat())
        self.assertEqual(resp.data, {'nouvelles': 0, 'promis_dus': 1})

    def test_un_instant_illisible_est_refuse_en_le_nommant(self):
        for params in ({'depuis': 'hier'}, {'depuis': '2026-13-40T10:00'}, {}):
            resp = self._get(**params)
            self.assertEqual(resp.status_code, 400, params)
            self.assertIn('depuis', resp.data)

    def test_sans_compte_la_reponse_est_celle_d_aujourd_hui(self):
        self._demande(_a(0, 9))
        nue = self.api.get(URL, {'scope': 'all'})
        avec = self.api.get(
            URL, {'scope': 'all', 'depuis': _a(0, 8).isoformat()})
        self.assertEqual(avec.content, nue.content)


class SchemaDeLaFileTests(_Base):
    """Le schéma servi dit ce que la file accepte, avec ou sans ``scope=all``,
    avec ou sans ``lead`` (api-fuzz)."""

    def _parametres(self):
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.crm import urls as crm_urls

        schema = SchemaGenerator(patterns=[
            path('api/django/crm/', include(crm_urls)),
        ]).get_schema(request=None, public=True)
        operation = schema['paths'][URL]['get']
        return {p['name']: p['schema'] for p in operation['parameters']}

    def _combinaisons(self):
        lead = {'lead': self.lead.pk}
        return ({}, {'scope': 'all'}, lead, {'scope': 'all', **lead})

    def _exiger(self, statut, nom, valeurs, **avec):
        for combinaison in self._combinaisons():
            for valeur in valeurs:
                params = {**combinaison, **avec, nom: valeur}
                with self.subTest(params=params):
                    resp = self.api.get(URL, params)
                    self.assertEqual(
                        resp.status_code, statut, resp.content[:200])
                    if statut == 400:
                        champs = resp.data.get('erreurs') or resp.data
                        self.assertIn(nom, str(champs))

    def test_les_six_parametres_publies_sont_ceux_de_la_vue(self):
        vide = {'type': 'string', 'maxLength': 0}
        drapeau = {'type': 'string', 'enum': [*fs.DRAPEAUX, '']}
        publies = self._parametres()
        self.assertEqual(
            {nom: publies[nom] for nom in _SIX},
            {'limite': {'anyOf': [
                {'type': 'integer', 'minimum': 1, 'maximum': fs.PAGE_MAXI},
                vide]},
             'curseur': {'type': 'string', 'pattern': fs.MOTIF_CURSEUR,
                         'maxLength': fs.CURSEUR_MAXI},
             'canal': {'type': 'string', 'enum': [*fs.CANAUX, '']},
             'depuis': {'anyOf': [
                 {'type': 'string', 'format': 'date-time'}, vide]},
             'compte': drapeau, 'ordre': drapeau})

    def _refuser_le_hors_schema(self):
        hors = {
            'limite': ('0', '-1', str(fs.PAGE_MAXI + 1), 'abc', '2.5'),
            'curseur': ('a b', '!!', 'é', 'A' * (fs.CURSEUR_MAXI + 1)),
            'canal': ('pigeon',),
            'depuis': ('abc', 'hier', '2026-09-23', '2026-09-23T10:00:00',
                       '2026-13-40T10:00:00Z'),
            'compte': ('abc', '2'), 'ordre': ('abc', '2')}
        for nom in _SIX:
            self._exiger(400, nom, hors[nom])

    def test_le_hors_schema_est_refuse_en_le_nommant(self):
        self._etape(_a(0, 9))
        self._refuser_le_hors_schema()

    @override_settings(API_QUERY_PARAMS_STRICT=False)
    def test_la_vue_refuse_seule_sans_le_controle_de_plateforme(self):
        self._refuser_le_hors_schema()

    def test_les_valeurs_limites_sont_admises(self):
        self._etape(_a(0, 9))
        self._etape(_a(0, 10))
        vrai = self.api.get(
            URL, {'scope': 'all', 'limite': 1}).data['curseur_suivant']
        instants = ('2026-09-23T10:00:00Z', '2026-09-23T10:00:00.5+01:00',
                    '0001-01-01T00:00:00+23:59', '9999-12-31T23:59:59-23:59')
        self._exiger(200, 'limite', ('', '1', str(fs.PAGE_MAXI)))
        self._exiger(200, 'curseur', ('', vrai), limite=1)
        self._exiger(200, 'canal', ('', *fs.CANAUX))
        self._exiger(200, 'depuis', ('', *instants))
        self._exiger(200, 'depuis', instants, compte=1)
        self._exiger(200, 'compte', ('', *fs.DRAPEAUX), depuis=instants[0])
        self._exiger(200, 'ordre', ('', *fs.DRAPEAUX))


class OrdreDeLaFileTests(_Base):
    """L5S-203 — ``?scope=all&ordre=1`` : la file entière, fiche et étape."""

    def _get(self, **params):
        resp = self.api.get(URL, {'scope': 'all', **params})
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp

    def _attendu(self, **params):
        data = self._get(**params).data
        return {'count': data['count'], 'ordre': [
            {'lead': li['lead'], 'etape': li['id']} for li in data['results']]}

    def test_l_ordre_et_le_nombre_sont_ceux_de_la_file(self):
        collegue = User.objects.create_user(
            username=f'cockpit-file-col-{self.n}', password='x',
            role_legacy='responsable', company=self.company)
        for rang, quand in enumerate((_a(0, 16), _a(-2), _a(0, 9), _a(-1))):
            self._etape(quand, lead=self._lead(
                owner=collegue if rang % 2 else None))
        self._devis(_a(4))
        ailleurs = Company.objects.create(
            nom=f'Ailleurs {self.n}', slug=f'ailleurs-{self.n}')
        RelanceEtape.objects.create(
            company=ailleurs, cadence='contact', ordre=1, canal='appel',
            due_date=GEL.date(), lead=Lead.objects.create(
                company=ailleurs, nom='Prospect ailleurs'))
        for params in ({}, {'owner': collegue.pk}):
            ordre = self._get(ordre=1, **params).data
            self.assertEqual(ordre, self._attendu(**params), params)
        self.assertEqual(ordre['count'], 2)
        # La page et le canal ne coupent jamais l'ordre : la file entière.
        self.assertEqual(
            self._get(ordre=1, limite=1, canal='email').data,
            self._attendu())

    def test_meme_nombre_de_requetes_pour_2_et_393_etapes(self):
        def mesurer():
            with CaptureQueriesContext(connection) as ctx:
                self._get(ordre=1)
            return len(ctx.captured_queries)

        for _rang in range(2):
            self._etape(_a(-1))
        pour_2 = mesurer()
        for rang in range(391):
            self._etape(_a(-(rang % 3), 9))
        self.assertEqual(self._get(ordre=1).data['count'], 393)
        self.assertEqual(mesurer(), pour_2)

    def test_sans_ordre_la_reponse_est_celle_d_aujourd_hui(self):
        self._etape(_a(-1))
        self.assertEqual(self._get(ordre=0).content, self._get().content)


class FaitesAujourdhuiTests(_Base):
    """L5S-286 — ``?scope=faites`` : la LISTE des étapes faites aujourd'hui,
    celle que compte ``file.traitees_aujourdhui``."""

    def _faite(self, traite_le, **champs):
        return self._etape(
            _a(0, 9), statut=RelanceEtape.Statut.FAIT, traite_le=traite_le,
            traite_par=self.acteur, **champs)

    def _get(self, **params):
        resp = self.api.get(URL, {'scope': 'faites', **params})
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def _ids_servis(self, **params):
        return [ligne['id'] for ligne in self._get(**params)['results']]

    def test_scope_faites_sert_la_liste_que_compte_le_bloc(self):
        minuit = datetime.datetime.combine(
            GEL.date(), datetime.time(0, 0), tzinfo=horaires.CASABLANCA)
        tot = self._faite(minuit)
        recente = self._faite(GEL - datetime.timedelta(minutes=5))
        milieu = self._faite(GEL - datetime.timedelta(hours=1))
        # Hors de la liste : la veille à une seconde près, le lendemain,
        # une étape sautée, une annulée par le moteur, une encore à faire.
        self._faite(minuit - datetime.timedelta(seconds=1))
        self._faite(minuit + datetime.timedelta(days=1))
        self._etape(_a(0, 9), statut=RelanceEtape.Statut.SAUTEE,
                    traite_le=GEL, traite_par=self.acteur)
        self._etape(_a(0, 9), statut=RelanceEtape.Statut.ANNULEE,
                    traite_le=GEL)
        self._etape(_a(0, 16))
        data = self._get()
        self.assertEqual(
            [ligne['id'] for ligne in data['results']],
            [recente.pk, milieu.pk, tot.pk])
        self.assertEqual(data['count'], 3)
        self.assertEqual(data['file']['traitees_aujourdhui'], 3)
        self.assertEqual(
            {ligne['statut'] for ligne in data['results']}, {'fait'})

    def test_la_ligne_a_la_forme_du_contrat(self):
        self._faite(GEL - datetime.timedelta(minutes=5))
        contrat = json.loads(
            (Path(__file__).resolve().parent / 'contract_samples'
             / 'relance_etape_v2.json').read_text(encoding='utf-8'))
        self.assertIn('scope_faites', contrat['notes'])
        self.assertEqual(
            set(self._get()['results'][0]),
            set(contrat['exemple']['results'][0]))

    def test_la_liste_suit_la_societe_la_portee_et_owner(self):
        collegue = User.objects.create_user(
            username=f'cockpit-faites-collegue-{self.n}', password='x',
            role_legacy='responsable', company=self.company)
        moi = User.objects.create_user(
            username=f'cockpit-faites-moi-{self.n}', password='x',
            role=Role.objects.create(
                company=self.company, nom=f'Commercial faites {self.n}',
                permissions=['crm_voir', SCOPE_SELF]),
            company=self.company)
        chez_moi = self._faite(GEL, lead=self._lead(owner=moi))
        chez_lui = self._faite(GEL, lead=self._lead(owner=collegue))
        archivee = self._lead()
        self._faite(GEL, lead=archivee)
        Lead.objects.filter(pk=archivee.pk).update(is_archived=True)
        autre = Company.objects.create(
            nom=f'Cockpit faites autre {self.n}',
            slug=f'cockpit-faites-autre-{self.n}')
        autre_resp = User.objects.create_user(
            username=f'cockpit-faites-autre-{self.n}', password='x',
            role_legacy='responsable', company=autre)
        RelanceEtape.objects.create(
            company=autre, cadence='contact', ordre=1, canal='appel',
            lead=Lead.objects.create(
                company=autre, nom='Ailleurs', owner=autre_resp,
                telephone=f'+2126617{self.n:05d}'),
            due_at=GEL, due_date=GEL.date(),
            statut=RelanceEtape.Statut.FAIT, traite_le=GEL,
            traite_par=autre_resp)
        self.assertCountEqual(
            self._ids_servis(), [chez_moi.pk, chez_lui.pk])
        self.assertEqual(self._ids_servis(owner=collegue.pk), [chez_lui.pk])
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(moi)}')
        data = self._get()
        self.assertEqual(
            [ligne['id'] for ligne in data['results']], [chez_moi.pk])
        self.assertEqual(data['file']['traitees_aujourdhui'], 1)

    def test_limite_et_curseur_parcourent_la_liste_entiere(self):
        # Deux gestes au même instant : départagés, ni perdus ni doublés.
        attendus = [self._faite(GEL - datetime.timedelta(minutes=m)).pk
                    for m in (9, 7, 7, 3, 1)]
        attendus = [attendus[i] for i in (4, 3, 2, 1, 0)]
        lus, curseur, pages = [], '', 0
        while curseur is not None:
            data = self._get(limite=2, curseur=curseur)
            self.assertEqual(data['count'], 5)
            lus.append([ligne['id'] for ligne in data['results']])
            curseur, pages = data['curseur_suivant'], pages + 1
            self.assertLess(pages, 5)
        self.assertEqual(lus, [attendus[:2], attendus[2:4], attendus[4:]])
        self.assertNotIn('curseur_suivant', self._get())
        self.assertIsNone(self._get(limite=5)['curseur_suivant'])

    def test_canal_ne_sert_qu_un_type_de_geste(self):
        appel = self._faite(GEL, canal='appel')
        message = self._faite(GEL, canal='whatsapp')
        self.assertEqual(self._ids_servis(canal='appel'), [appel.pk])
        self.assertEqual(self._ids_servis(canal='message'), [message.pk])
        self.assertEqual(self._get(canal='message')['count'], 2)
        page = self._get(canal='message', limite=1)
        self.assertIsNone(page['curseur_suivant'])

    def test_le_curseur_d_une_autre_liste_est_refuse(self):
        for _rang in range(2):
            self._faite(GEL)
            self._etape(_a(0, 9))
        suivant = {
            scope: self.api.get(URL, {'scope': scope, 'limite': 1})
            .data['curseur_suivant'] for scope in ('all', 'faites')}
        for scope, autre in (('all', 'faites'), ('faites', 'all')):
            with self.subTest(scope=scope):
                resp = self.api.get(URL, {
                    'scope': scope, 'limite': 1, 'curseur': suivant[autre]})
                self.assertEqual(resp.status_code, 400)
                self.assertIn('curseur', resp.data)

    def test_le_schema_publie_la_valeur(self):
        from apps.crm.file_suivi import PARAMETRES
        scope = next(p for p in PARAMETRES if p.name == 'scope')
        self.assertIn('week, faites (', scope.description)

    def test_un_geste_annule_quitte_la_liste(self):
        etape = self._etape(_a(0, 9))
        resp = self.api.post(
            f'{URL}{etape.pk}/fait/', {'outcome': 'non_joint'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._ids_servis(), [etape.pk])
        resp = self.api.post(f'{URL}{etape.pk}/annuler/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._ids_servis(), [])

    def test_meme_nombre_de_requetes_pour_1_et_30_faites(self):
        def mesurer():
            with CaptureQueriesContext(connection) as ctx:
                self._get()
            return len(ctx.captured_queries)

        self._faite(GEL)
        pour_1 = mesurer()
        for _rang in range(29):
            self._faite(GEL, lead=self._lead())
        self.assertEqual(self._get()['count'], 30)
        self.assertEqual(mesurer(), pour_1)


class EtapeDeLaFicheServieTests(_Base):
    """L5S-293 — chaque ligne sert ``lead_stage``, une clé de ``STAGES.py``."""

    def test_chaque_ligne_sert_la_cle_du_parcours_de_vente(self):
        cles = list(stages.STAGES)
        etapes = {}
        for cle in cles:
            lead = self._lead()
            Lead.objects.filter(pk=lead.pk).update(stage=cle)
            etapes[self._etape(_a(0, 9), lead=lead).pk] = cle
        for params in ({'scope': 'all'}, {'scope': 'today'}, {}):
            resp = self.api.get(URL, params)
            self.assertEqual(resp.status_code, 200, resp.data)
            servies = {ligne['id']: ligne['lead_stage']
                       for ligne in resp.data['results']}
            self.assertEqual(servies, etapes, params)
        frise = self.api.get(
            URL, {'lead': RelanceEtape.objects.get(
                pk=next(iter(etapes))).lead_id}).data['results']
        self.assertEqual(frise[0]['lead_stage'], cles[0])

    def test_le_contrat_publie_une_cle_de_stages_sur_chaque_ligne(self):
        contrat = json.loads(
            (Path(__file__).resolve().parent / 'contract_samples'
             / 'relance_etape_v2.json').read_text(encoding='utf-8'))
        self.assertIn('lead_stage', contrat['notes'])
        lignes = [ligne for nom, bloc in contrat.items()
                  if nom.startswith('exemple') and isinstance(bloc, dict)
                  for ligne in bloc.get('results', [])]
        self.assertTrue(lignes)
        for ligne in lignes:
            self.assertIn(ligne['lead_stage'], stages.STAGES)


# ── L5S-084 / L5S-085 — la liste froide, vue puis prise dans le même ordre ───

CONTRAT_FROIDE = json.loads(
    (Path(__file__).parent / 'contract_samples' / 'liste_froide.json')
    .read_text(encoding='utf-8'))


class ListeFroideMontreeTests(_Base):
    """La liste derrière la carte : lire ne prend rien, prendre suit l'ordre
    montré, même quand une autre personne prend en même temps."""

    LISTE = '/api/django/crm/leads/liste-froide/'

    def setUp(self):
        super().setUp()
        self.collegue = User.objects.create_user(
            username=f'cockpit-file-col-{self.n}', password='x',
            role_legacy='responsable', company=self.company)

    def _fiche_froide(self, jours, **champs):
        """Un reste d'import sans responsable : le vivier commun à deux
        personnes, le plus récent d'abord."""
        valeurs = {'source': Lead.Source.ODOO_IMPORT_TEST, 'owner': None,
                   'stage': stages.CONTACTED, **champs}
        lead = Lead.objects.create(
            company=self.company, nom=f'Essai froid {jours}',
            telephone=f'+2126614{next(self._tel):05d}', ville='Casablanca',
            conso_mensuelle_kwh=450, **valeurs)
        Lead.objects.filter(pk=lead.pk).update(
            date_creation=GEL - datetime.timedelta(days=jours))
        return lead

    def _activite(self, lead, jours, **champs):
        # En lot : sans le signal qui poserait la suite d'un « joint ».
        ligne, = LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=lead, **champs)])
        LeadActivity.objects.filter(pk=ligne.pk).update(
            created_at=GEL - datetime.timedelta(days=jours))

    def _lire(self):
        reponse = self.api.get(self.LISTE)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_la_liste_egale_les_comptes_et_lire_ne_prend_rien(self):
        fiches = [self._fiche_froide(j) for j in (1, 2, 3)]
        avant = self._lire()
        self.assertEqual([d['lead'] for d in avant['dossiers']],
                         [f.pk for f in fiches])
        self.assertEqual(len(avant['dossiers']), sum(avant[cle] for cle in (
            'restes_odoo', 'dossiers_chiffres', 'demandes_sans_reponse')))
        self.assertEqual(self._lire(), avant)
        self.assertFalse(RelanceEtape.objects.exists())
        self.assertFalse(Lead.objects.filter(
            pk__in=[f.pk for f in fiches], owner__isnull=False).exists())

    def test_trente_lignes_au_plus_en_un_nombre_fixe_de_requetes(self):
        self._fiche_froide(1)
        with CaptureQueriesContext(connection) as une:
            self._lire()
        for jours in range(2, 33):
            self._fiche_froide(jours)
        with CaptureQueriesContext(connection) as toutes:
            data = self._lire()
        self.assertEqual((data['restes_odoo'], len(data['dossiers'])), (32, 30))
        self.assertLessEqual(len(toutes), len(une))

    def test_la_suite_de_la_liste_se_lit_page_par_page(self):
        """L5S-167 — au-delà de 30 dossiers : le total, et chaque page de la
        suite, sans trou ni doublon, dans l'ordre de prise."""
        from apps.crm.liste_froide import etat_liste_froide

        fiches = [self._fiche_froide(jours) for jours in range(1, 66)]
        premiere = self._lire()
        self.assertEqual(
            (premiere['dossiers_total'], premiere['page'],
             premiere['page_suivante'], len(premiere['dossiers'])),
            (65, 1, 2, 30))
        lues, page = [], 1
        while page:
            etat = etat_liste_froide(self.company, self.acteur, page=page)
            self.assertEqual((etat['page'], etat['dossiers_total']), (page, 65))
            lues += [d['lead'] for d in etat['dossiers']]
            page = etat['page_suivante']
        self.assertEqual(lues, [f.pk for f in fiches])
        # Une page au-delà de la dernière sert la dernière, jamais une erreur.
        loin = etat_liste_froide(self.company, self.acteur, page=99)
        self.assertEqual(
            (loin['page'], loin['page_suivante'], len(loin['dossiers'])),
            (3, None, 5))
        self.assertFalse(RelanceEtape.objects.exists())

    def test_une_liste_courte_tient_en_une_page(self):
        self._fiche_froide(1)
        etat = self._lire()
        self.assertEqual(
            (etat['dossiers_total'], etat['page'], etat['page_suivante']),
            (1, 1, None))

    def test_chaque_ligne_dit_les_appels_et_le_dernier_signe(self):
        appel, note = LeadActivity.Kind.APPEL, LeadActivity.Kind.NOTE
        muette = self._fiche_froide(1)
        jointe = self._fiche_froide(2)
        self._activite(jointe, 9, kind=appel, user=self.acteur, outcome='joint')
        self._activite(jointe, 4, kind=appel, user=self.acteur,
                       outcome='non_joint')
        # Une ligne du système n'est ni un appel passé ni un signe du client.
        self._activite(muette, 3, kind=appel, outcome='joint')
        self._activite(muette, 2, kind=note, user=self.acteur, body='Note.')
        lignes = {d['lead']: d for d in self._lire()['dossiers']}
        self.assertEqual(
            (lignes[muette.pk]['deja_appele'], lignes[muette.pk]['appels_passes'],
             lignes[muette.pk]['dernier_signe']), (False, 0, None))
        self.assertEqual(
            (lignes[jointe.pk]['deja_appele'], lignes[jointe.pk]['appels_passes'],
             lignes[jointe.pk]['dernier_signe']),
            (True, 2, {'code': 'joint', 'texte': 'a été joint le 21/09/2026',
                       'le': '2026-09-21'}))

    def test_la_demande_du_client_est_un_signe_pas_l_import(self):
        lead = self._fiche_froide(
            10, source=Lead.Source.META_LEAD_ADS, owner=self.acteur,
            stage=stages.COLD, facture_hiver=2500)
        ligne = self._lire()['dossiers'][0]
        self.assertEqual((ligne['lead'], ligne['groupe']), (lead.pk, 'B'))
        self.assertEqual(ligne['dernier_signe'], {
            'code': 'demande', 'texte': 'a fait sa demande le 20/09/2026',
            'le': '2026-09-20'})

    def test_la_forme_est_celle_du_contrat(self):
        self.assertEqual(self._lire(), CONTRAT_FROIDE['exemple_vide'])
        lead = self._fiche_froide(1)
        self._activite(lead, 1, kind=LeadActivity.Kind.APPEL, user=self.acteur,
                       outcome='joint')
        servi, exemple = self._lire(), CONTRAT_FROIDE['exemple']
        self.assertEqual(set(servi), set(CONTRAT_FROIDE['exemple_apercu']))
        ligne, modele = servi['dossiers'][0], exemple['dossiers'][0]
        self.assertEqual(set(ligne), set(modele))
        self.assertEqual(set(ligne['dernier_signe']),
                         set(modele['dernier_signe']))

    def test_une_prise_prend_les_premiers_de_la_liste_montree(self):
        for jours in (1, 2, 3, 4):
            self._fiche_froide(jours)
        montres = [d['lead'] for d in self._lire()['dossiers']]
        reponse = self.api.post(self.LISTE, {'nombre': 3}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual([p['lead'] for p in reponse.data['places']],
                         montres[:3])
        self.assertEqual([d['lead'] for d in reponse.data['dossiers']],
                         montres[3:])

    def test_deux_prises_en_meme_temps_aucun_doublon_et_l_ordre_tenu(self):
        """La collègue prend deux fiches APRÈS que la mienne a lu la liste et
        AVANT qu'elle n'écrive : les suivantes prennent leur place."""
        from unittest import mock

        from apps.crm import liste_froide as lf

        fiches = [self._fiche_froide(j).pk for j in range(1, 7)]
        vraie, prises = lf.vivier, []

        def lue_puis_devancee(company, user):
            lue = vraie(company, user)
            if user == self.acteur and not prises:
                prises.append(None)
                prises[:] = [p['lead'] for p in lf.prendre_dossiers(
                    company, self.collegue, 2)['places']]
            return lue

        with mock.patch.object(lf, 'vivier', lue_puis_devancee):
            miennes = [p['lead'] for p in lf.prendre_dossiers(
                self.company, self.acteur, 3)['places']]
        self.assertEqual(prises, fiches[:2])
        self.assertEqual(miennes, fiches[2:5])
        self.assertEqual(
            sorted(RelanceEtape.objects.values_list('lead_id', flat=True)),
            sorted(fiches[:5]))
