"""CAD35 — une absence déclarée n'accuse personne.

Rien ne suspendait les cadences quand la personne qui les tient est absente.
En régime RÉACTIF les touches naissent quand même, elles échoient pendant le
congé, et `selectors._a_lheure` comptait un manquement pour chacune : le
cockpit d'adhérence (CKP3) reprochait à quelqu'un ses propres vacances.

ACRM64 (décision fondateur D-ACRM-6 (i)=(a), 09/10/2026) a retiré les
agrégats ``kpi_adherence`` / ``mes_stats_relance`` et leurs routes. La règle
d'absence SURVIT dans ``selectors._a_lheure_ou_excusee`` (lue par
``controle_suivi``, le survivant du « en retard ») : c'est elle que ce fichier
verrouille désormais.

Ce que ce fichier verrouille :
  * une touche échue PENDANT une absence déclarée de la personne responsable
    du lead est EXCUSÉE (jamais comptée en retard) ;
  * le GARDE-FOU : aucune touche n'est supprimée, aucune n'est avancée,
    aucune n'est décalée — l'absence neutralise une MESURE, pas le suivi ;
  * l'absence de QUELQU'UN D'AUTRE n'excuse personne, et une fermeture de
    société (sans utilisateur) couvre tout le monde ;
  * une société ne voit jamais les absences d'une autre.

Le temps est GELÉ : « échue pendant », « en retard » et « les 7 derniers
jours » sont exactement les questions qu'une horloge vivante rend instables.
"""
import datetime
import json
import pathlib

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm import cadence_absence
from apps.crm.cadence_absence import CouvertureAbsences
from apps.crm.controle_suivi import controle_suivi
from apps.crm.models import (
    Lead, LeadActivity, PeriodeAbsence, RelanceEtape)
from apps.crm.selectors import _a_lheure_ou_excusee
from apps.crm.tests_cockpit_controle import GEL
from apps.entites.models import Entite
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_RESP_PERMISSIONS, SCOPE_SUBTREE)
from apps.crm.tests_cockpit_controle import _Base as _BaseControle
from apps.crm.tests_cockpit_controle import _jour as _jour_gele
from apps.parametres.models import CompanyProfile

User = get_user_model()

#: Jeudi 10 septembre 2026, 12 h à Casablanca — jour ouvré, en pleine fenêtre.
MAINTENANT = datetime.datetime(2026, 9, 10, 12, 0, tzinfo=horaires.CASABLANCA)
AUJOURDHUI = MAINTENANT.date()


def _jour(jours_avant):
    return AUJOURDHUI - datetime.timedelta(days=jours_avant)


def _quand(jours_avant, heure=10):
    return datetime.datetime.combine(
        _jour(jours_avant), datetime.time(heure, 0),
        tzinfo=horaires.CASABLANCA)


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


class _PeriodeFictive:
    """Une période en mémoire — `CouvertureAbsences` ne lit que ces
    attributs, jamais la base."""

    def __init__(self, utilisateur_id, debut, fin):
        self.pk = 1
        self.utilisateur_id = utilisateur_id
        self.remplacant_id = None
        self.motif = 'conge'
        self.date_debut = debut
        self.date_fin = fin

    def couvre(self, jour):
        return self.date_debut <= jour <= self.date_fin


class CouvertureTests(SimpleTestCase):
    """La règle de couverture, isolée de toute base."""

    def setUp(self):
        self.couverture = CouvertureAbsences([
            _PeriodeFictive(7, _jour(5), _jour(2)),
            _PeriodeFictive(None, _jour(20), _jour(19)),
        ])

    def test_un_jour_dans_MON_absence_est_couvert(self):
        self.assertTrue(self.couverture.couvre(7, _jour(3)))

    def test_les_bornes_sont_COMPRISES(self):
        self.assertTrue(self.couverture.couvre(7, _jour(5)))
        self.assertTrue(self.couverture.couvre(7, _jour(2)))

    def test_un_jour_hors_periode_nest_pas_couvert(self):
        self.assertFalse(self.couverture.couvre(7, _jour(1)))

    def test_labsence_dun_AUTRE_nexcuse_personne(self):
        self.assertFalse(self.couverture.couvre(9, _jour(3)))

    def test_une_fermeture_de_societe_couvre_TOUT_LE_MONDE(self):
        self.assertTrue(self.couverture.couvre(9, _jour(20)))
        self.assertTrue(self.couverture.couvre(None, _jour(19)))

    def test_sans_periode_rien_nest_couvert(self):
        vide = CouvertureAbsences([])
        self.assertFalse(bool(vide))
        self.assertFalse(vide.couvre(7, _jour(3)))


class _Base(TestCase):
    slug = 'cad35'

    def setUp(self):
        gel = frozen(MAINTENANT)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-resp', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Aziz', prenom='Benali',
            ville='Bouskoura', stage=stages.CONTACTED, owner=self.acteur)

    def _touche(self, *, statut, due_jours, traite_jours=None, ordre=1,
                canal=RelanceEtape.Canal.APPEL):
        due = _quand(due_jours)
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact',
            ordre=ordre, due_at=due, due_date=due.date(), canal=canal,
            libelle='Appel d’ouverture', statut=statut,
            traite_le=(None if traite_jours is None
                       else _quand(traite_jours)),
            traite_par=(None if traite_jours is None else self.acteur))

    def _absence(self, *, debut_jours, fin_jours, utilisateur=-1,
                 remplacant=None):
        return PeriodeAbsence.objects.create(
            company=self.company,
            utilisateur=(self.acteur if utilisateur == -1 else utilisateur),
            date_debut=_jour(debut_jours), date_fin=_jour(fin_jours),
            remplacant=remplacant)


class ToucheEchuePendantUneAbsenceTests(_Base):
    """LE Done de CAD35, sur la règle survivante ``_a_lheure_ou_excusee``."""

    slug = 'cad35-echue'

    def setUp(self):
        super().setUp()
        # Une touche due il y a 5 jours et faite il y a 2 : en retard.
        self.retard = self._touche(
            statut='fait', due_jours=5, traite_jours=2, ordre=1)
        # Une touche due et faite le même jour : à l'heure, témoin.
        self.temoin = self._touche(
            statut='fait', due_jours=1, traite_jours=1, ordre=2)

    def _excusee(self, etape, company=None):
        company = company or self.company
        absences = cadence_absence.couverture(company, _jour(30), AUJOURDHUI)
        return _a_lheure_ou_excusee(
            etape, absences, {etape.lead_id: etape.lead.owner_id})

    def test_sans_absence_la_touche_en_retard_est_un_manquement(self):
        """Le décor : sans période déclarée, le retard reste un retard ; le
        témoin à l'heure reste à l'heure."""
        self.assertFalse(self._excusee(self.retard))
        self.assertTrue(self._excusee(self.temoin))

    def test_une_touche_echue_pendant_une_absence_nest_pas_en_retard(self):
        self._absence(debut_jours=6, fin_jours=3)
        self.assertTrue(self._excusee(self.retard))

    def test_labsence_dun_COLLEGUE_ne_neutralise_rien(self):
        collegue = User.objects.create_user(
            username=f'{self.slug}-autre', password='x',
            role_legacy='normal', company=self.company)
        self._absence(debut_jours=6, fin_jours=3, utilisateur=collegue)
        self.assertFalse(self._excusee(self.retard))

    def test_une_fermeture_de_societe_neutralise_pour_tous(self):
        self._absence(debut_jours=6, fin_jours=3, utilisateur=None)
        self.assertTrue(self._excusee(self.retard))

    def test_AUCUNE_touche_nest_supprimee_avancee_ni_decalee(self):
        """Le garde-fou de la tâche, vérifié sur la ligne elle-même."""
        avant = (self.retard.due_at, self.retard.due_date,
                 self.retard.statut)
        self._absence(debut_jours=6, fin_jours=3)
        self._excusee(self.retard)
        self.retard.refresh_from_db()
        self.assertEqual(
            (self.retard.due_at, self.retard.due_date, self.retard.statut),
            avant)
        self.assertEqual(
            RelanceEtape.objects.filter(lead=self.lead).count(), 2)

    def test_une_societe_ne_voit_pas_labsence_de_lautre(self):
        autre = _company(f'{self.slug}-bis')
        autre_user = User.objects.create_user(
            username=f'{self.slug}-bis-u', password='x',
            role_legacy='responsable', company=autre)
        autre_lead = Lead.objects.create(
            company=autre, nom='Karim', ville='Casablanca',
            stage=stages.CONTACTED, owner=autre_user)
        due = _quand(5)
        etape = RelanceEtape.objects.create(
            company=autre, lead=autre_lead, cadence='contact', ordre=1,
            due_at=due, due_date=due.date(),
            canal=RelanceEtape.Canal.APPEL, libelle='Appel d’ouverture',
            statut='fait', traite_le=_quand(2), traite_par=autre_user)
        # Absence déclarée dans MA société (fermeture : couvre tout le monde
        # chez moi) : elle n'excuse rien chez l'autre.
        self._absence(debut_jours=6, fin_jours=3, utilisateur=None)
        self.assertFalse(self._excusee(etape, company=autre))


class PeriodeAbsenceModeleTests(_Base):
    """Le modèle dit non proprement, en désignant LE champ fautif."""

    slug = 'cad35-modele'

    def test_une_fin_avant_le_debut_est_refusee_sur_le_champ_date_fin(self):
        periode = PeriodeAbsence(
            company=self.company, utilisateur=self.acteur,
            date_debut=_jour(2), date_fin=_jour(5))
        with self.assertRaises(ValidationError) as leve:
            periode.clean()
        self.assertIn('date_fin', leve.exception.error_dict)

    def test_une_periode_dun_seul_jour_est_valide(self):
        periode = PeriodeAbsence(
            company=self.company, utilisateur=self.acteur,
            date_debut=_jour(2), date_fin=_jour(2))
        periode.clean()
        self.assertTrue(periode.couvre(_jour(2)))
        self.assertFalse(periode.couvre(_jour(1)))


# ── L5S-082, L5S-083, L5S-172 — déclarer une absence depuis l'écran ──────────
# Ce qui tombe pendant, le report au retour, la liste, le retrait.
# Horloge : mercredi 30/09/2026, 10 h.
URL_ABSENCES = '/api/django/crm/relance-etapes/absences/'
CONTRAT_ABSENCES = json.loads(
    (pathlib.Path(__file__).parent / 'contract_samples' / 'absences.json')
    .read_text(encoding='utf-8'))
#: Du lundi 05/10 au vendredi 09/10 ; retour le lundi 12/10.
DEBUT, FIN, RETOUR = _jour_gele(5), _jour_gele(9), _jour_gele(12)


class _BaseAbsence(_BaseControle):

    def setUp(self):
        super().setUp()
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.chef = self._utilisateur('chef', role_legacy='admin')
        self.chef_api = self._client(self.chef)
        self.moi_api = self._client(self.acteur)

    def _client(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _corps(self, **champs):
        return {'utilisateur': self.acteur.pk, 'date_debut': DEBUT.isoformat(),
                'date_fin': FIN.isoformat(), **champs}

    def _declarer(self, api=None, **champs):
        return (api or self.chef_api).post(
            URL_ABSENCES, self._corps(**champs), format='json')

    def _apercu(self, api=None, **champs):
        return (api or self.chef_api).get(URL_ABSENCES + 'apercu/', self._corps(**champs))

    def _promis(self, lead, jour):
        etape = self._etape(lead, jour)
        RelanceEtape.objects.filter(pk=etape.pk).update(rappel_convenu_le=jour)
        return etape

    def _dates(self, lead):
        return list(lead.relance_etapes.order_by('ordre')
                    .values_list('due_date', flat=True))


class ApercuTests(_BaseAbsence):

    def test_trois_rappels_promis_et_douze_etapes_comptes_a_part(self):
        for _ in range(3):
            self._promis(self._lead(), _jour_gele(6))
        for rang in range(12):
            self._etape(self._lead(), _jour_gele(5 + rang % 5))
        lead = self._lead()
        self._etape(lead, _jour_gele(4))                       # avant
        self._etape(lead, _jour_gele(10))                      # après
        avant = RelanceEtape.objects.count()
        resp = self._apercu()
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(set(resp.data), set(CONTRAT_ABSENCES['exemple_apercu']))
        self.assertEqual(
            (resp.data['rappels_promis'], resp.data['autres_etapes'],
             resp.data['etapes_deplacables'], resp.data['retour_le']),
            (3, 12, 12, RETOUR.isoformat()))
        self.assertEqual(len(resp.data['a_traiter']), 3)
        for ligne in resp.data['a_traiter']:
            self.assertEqual(
                set(ligne), set(CONTRAT_ABSENCES['exemple_apercu']['a_traiter'][0]))
            self.assertEqual(ligne['raison'], 'rappel_promis')
        self.assertEqual(RelanceEtape.objects.count(), avant)
        self.assertFalse(PeriodeAbsence.objects.exists())

    def test_une_visite_se_traite_a_la_main(self):
        self._etape(self._lead(), _jour_gele(6), cadence='visite')
        donnees = self._apercu().data
        self.assertEqual(
            (donnees['rappels_promis'], donnees['autres_etapes'],
             donnees['etapes_deplacables'],
             [x['raison'] for x in donnees['a_traiter']]), (0, 1, 0, ['visite']))

    def test_un_commercial_ne_lit_que_ses_propres_dates(self):
        self.assertEqual(self._apercu(self.moi_api).status_code, 200)
        resp = self._apercu(self.moi_api, utilisateur=self.chef.pk)
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(list(resp.data['erreurs']), ['utilisateur'])

    def test_un_parametre_manquant_ou_mal_ecrit_est_nomme(self):
        for champ, valeur in (('utilisateur', 'abc'), ('date_debut', ''),
                              ('date_fin', '31/12')):
            with self.subTest(champ=champ):
                resp = self._apercu(**{champ: valeur})
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertEqual(list(resp.data['erreurs']), [champ])


class EntitesTests(_BaseAbsence):
    """Un encadrant borné à des entités ne voit ni ne déplace les étapes des
    fiches qu'il ne peut pas ouvrir."""

    def setUp(self):
        super().setUp()
        ouverte, fermee = (
            Entite.objects.create(company=self.company, nom=nom, code=nom)
            for nom in ('Nord', 'Sud'))
        role = Role.objects.create(
            company=self.company, nom='Chef Nord', permissions=list(
                COMMERCIAL_RESP_PERMISSIONS) + [SCOPE_SUBTREE])
        role.entites_visibles.set([ouverte])
        borne = self._utilisateur('chef-nord', role=role)
        type(self.acteur).objects.filter(pk=self.acteur.pk).update(
            supervisor=borne)
        self.borne_api = self._client(borne)
        self.visible, self.cachee = (
            self._lead(entite=entite) for entite in (ouverte, fermee))
        for lead in (self.visible, self.cachee):
            self._etape(lead, _jour_gele(6))

    def test_l_apercu_ne_compte_que_les_fiches_ouvrables(self):
        self.assertEqual(
            self._apercu(self.borne_api).data['autres_etapes'], 1)
        self.assertEqual(self._apercu().data['autres_etapes'], 2)

    def test_le_report_ne_bouge_que_les_fiches_ouvrables(self):
        resp = self._declarer(self.borne_api, reporter_au_retour=True)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['etapes_reportees'], 1)
        self.assertEqual(self._dates(self.visible), [RETOUR])
        self.assertEqual(self._dates(self.cachee), [_jour_gele(6)])


class DroitModifierTests(_BaseAbsence):
    """ADRG79 — sans « Modifier », les écritures neuves du suivi répondent 403."""

    def test_sans_le_code_modifier(self):
        lead = self._lead()
        etape = self._etape(lead, _jour_gele(6))
        racine = '/api/django/crm/'
        for codes, attendu in ((['crm_voir', 'crm_creer'], True),
                               (['crm_voir', 'crm_creer', 'crm_modifier'], False)):
            role = Role.objects.create(
                company=self.company, nom=f'R{len(codes)}', permissions=codes)
            api = self._client(self._utilisateur(f'r{len(codes)}', role=role))
            for methode, chemin in (
                    ('post', 'relance-etapes/absences/'),
                    ('delete', 'relance-etapes/absences/999999999/'),
                    ('post', f'relance-etapes/{etape.pk}/annuler-report/'),
                    ('post', f'leads/{lead.pk}/relance/poser-suite/')):
                with self.subTest(codes=codes, chemin=chemin):
                    resp = getattr(api, methode)(
                        racine + chemin, {}, format='json')
                    self.assertEqual(resp.status_code == 403, attendu,
                                     resp.status_code)


class DeclarerTests(_BaseAbsence):

    def test_le_report_garde_les_ecarts_et_ne_compte_rien(self):
        lead = self._lead()
        for jour in (_jour_gele(5), _jour_gele(7), _jour_gele(8)):
            self._etape(lead, jour)
        promis = self._lead()
        self._promis(promis, _jour_gele(6))
        self._etape(promis, _jour_gele(7))
        resp = self._declarer(reporter_au_retour=True, remplacant=self.chef.pk)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(set(resp.data), set(CONTRAT_ABSENCES['exemple_declaree']))
        self.assertEqual(set(resp.data['absence']),
                         set(CONTRAT_ABSENCES['exemple_declaree']['absence']))
        self.assertEqual(resp.data['etapes_reportees'], 3)
        self.assertEqual([x['lead'] for x in resp.data['a_traiter']],
                         [promis.pk] * 2)
        self.assertEqual(self._dates(lead), [_jour_gele(12), _jour_gele(14), _jour_gele(15)])
        self.assertEqual(self._dates(promis), [_jour_gele(6), _jour_gele(7)])
        for etape in lead.relance_etapes.all():
            self.assertEqual((etape.nb_reports, etape.rappel_convenu_le),
                             (0, None))
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.acteur.pk)
        note = LeadActivity.objects.filter(
            lead=lead, body__contains='absence de').get()
        self.assertIsNone(note.user_id)

    def test_sans_report_demande_rien_ne_bouge(self):
        lead = self._lead()
        self._etape(lead, _jour_gele(6))
        resp = self._declarer()
        self.assertEqual(resp.data['etapes_reportees'], 0)
        self.assertEqual(self._dates(lead), [_jour_gele(6)])

    def test_aucun_retard_compte_pendant_l_absence(self):
        """Lu avant, pendant et après : le retard ne commence qu'au retour."""
        lead = self._lead()
        self._etape(lead, _jour_gele(5))
        self.assertEqual(self._declarer().status_code, 201)
        for jours, attendu in ((0, 0), (8, 0), (14, 3)):
            maintenant = GEL + datetime.timedelta(days=jours)
            with self.subTest(jours=jours):
                controle = controle_suivi(
                    self.company, self.acteur, maintenant=maintenant)
                self.assertEqual(
                    sum(x['jours_de_retard'] for x in
                        controle['exceptions']['en_retard']['lignes']), attendu)

    def test_les_refus_nomment_leur_champ(self):
        voisine = Company.objects.create(nom='Voisine', slug='abs-voisine')
        etranger = self._utilisateur('etranger')
        type(etranger).objects.filter(pk=etranger.pk).update(company=voisine)
        for champ, statut, corps in (
                ('date_fin', 409, {'date_fin': _jour_gele(4).isoformat()}),
                ('date_fin', 409, {'date_fin': _jour_gele(900).isoformat()}),
                ('date_fin', 409, {'date_debut': '9999-12-30',
                                   'date_fin': '9999-12-31'}),
                ('utilisateur', 409, {'utilisateur': etranger.pk}),
                ('remplacant', 409, {'remplacant': etranger.pk}),
                ('remplacant', 409, {'remplacant': self.acteur.pk}),
                ('motif', 400, {'motif': 'plage'}),
                ('utilisateur', 400, {'utilisateur': True})):
            with self.subTest(corps=corps):
                resp = self._declarer(**corps)
                self.assertEqual(resp.status_code, statut, resp.data)
                self.assertEqual(list(resp.data['erreurs']), [champ])
        self.assertEqual(
            self._declarer(date_fin=_jour_gele(4).isoformat()).data['erreurs'],
            CONTRAT_ABSENCES['exemple_refus']['erreurs'])
        self.assertFalse(PeriodeAbsence.objects.exists())

    def test_deux_absences_ne_se_chevauchent_pas(self):
        self.assertEqual(self._declarer().status_code, 201)
        resp = self._declarer()
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(list(resp.data['erreurs']), ['date_debut'])
        self.assertEqual(PeriodeAbsence.objects.count(), 1)

    def test_un_commercial_declare_les_siennes_jamais_celles_d_un_autre(self):
        self.assertEqual(self._declarer(
            self.moi_api, utilisateur=self.chef.pk).status_code, 409)
        self.assertEqual(self._declarer(self.moi_api).status_code, 201)


class ListeEtRetraitTests(_BaseAbsence):

    def _liste(self, api):
        resp = api.get(URL_ABSENCES)
        self.assertEqual(resp.status_code, 200)
        return [x['id'] for x in resp.data['absences']]

    def _absence(self, qui, debut, fin, company=None):
        return PeriodeAbsence.objects.create(
            company=company or self.company, utilisateur=qui,
            date_debut=debut, date_fin=fin)

    def test_chacun_lit_les_siennes_et_celles_de_ses_equipes(self):
        mienne = self._absence(self.acteur, DEBUT, FIN)
        du_chef = self._absence(self.chef, _jour_gele(1), _jour_gele(2))
        fermeture = self._absence(None, _jour_gele(20), _jour_gele(21))
        self._absence(self.acteur, _jour_gele(-9), _jour_gele(-5))      # finie
        self._absence(None, DEBUT, FIN, company=Company.objects.create(
            nom='Ailleurs', slug='abs-ailleurs'))
        self.assertEqual(self._liste(self.chef_api),
                         [du_chef.pk, mienne.pk, fermeture.pk])
        self.assertEqual(self._liste(self.moi_api), [mienne.pk, fermeture.pk])
        [_chef, ligne, _f] = self.chef_api.get(URL_ABSENCES).data['absences']
        self.assertEqual(set(ligne), set(CONTRAT_ABSENCES['exemple']['absences'][0]))

    def test_le_retrait(self):
        mienne = self._absence(self.acteur, DEBUT, FIN)
        du_chef = self._absence(self.chef, DEBUT, FIN)
        finie = self._absence(self.acteur, _jour_gele(-9), _jour_gele(-5))
        fermeture = self._absence(None, _jour_gele(20), _jour_gele(21))
        for absence, statut in ((mienne, 204), (mienne, 404), (du_chef, 404),
                                (finie, 409), (fermeture, 404)):
            resp = self.moi_api.delete(f'{URL_ABSENCES}{absence.pk}/')
            self.assertEqual(resp.status_code, statut)
        self.assertEqual(
            set(PeriodeAbsence.objects.values_list('pk', flat=True)),
            {du_chef.pk, finie.pk, fermeture.pk})
