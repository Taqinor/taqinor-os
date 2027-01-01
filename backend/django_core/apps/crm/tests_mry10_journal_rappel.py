"""MRY10 — Le journal d'appel intégré à la touche, et « rappelez-moi jeudi ».

Trois défauts fermés ici :
  * le WhatsApp — canal PRINCIPAL de Meryem — n'avait pas de type : il se
    noyait dans les notes libres, invisible au compteur de tentatives (MRY20)
    comme aux règles d'arrêt sur l'issue (MRY9) ;
  * une touche traitée écrivait une note libre EN PLUS d'une éventuelle
    activité : deux lignes pour un seul geste. Elle en écrit désormais UNE,
    TYPÉE selon le canal ;
  * « rappelez-moi jeudi » ne déplaçait qu'UNE touche : les suivantes se
    téléscopaient avec elle. Elles glissent maintenant du MÊME delta.

Et l'invariant qui les tient : UN SEUL système de rappel. Le rival historique
(`CallLogPopover`, qui PATCHe `relance_date` seul) reste fonctionnel — sur un
lead à cadence active, son PATCH DÉPLACE la touche au lieu d'ouvrir une
seconde date à côté.
"""
import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import transaction
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.cadence_plan import initialiser_plan_relance
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.report_touche import (
    ReportToucheRefuse, reporter_depuis_la_fiche)
from apps.parametres.models import CompanyProfile
from apps.parametres.models_relance import CadenceRelanceEtape

User = get_user_model()


def _materialiser_tout(lead, user, *, cadence='contact', depart=None):
    """CKP2 — matérialise la PARTITION ENTIÈRE d'une cadence, pour les tests.

    Depuis la CADENCE RÉACTIVE (fondateur 2026-09-10),
    ``initialiser_plan_relance`` ne crée que la première touche à faire : la
    suite naît des issues saisies. Les tests de CE fichier ne pincent pas
    cette mécanique-là — ils pincent le journal, le report, la fin de cadence,
    le filet — et ont besoin d'un plan complet sous la main. On le reconstruit
    depuis ``calculer_echeances_cadence`` (la partition, inchangée) en
    reproduisant exactement ce que ``initialiser_plan_relance`` créait avant
    CKP2, gabarits de réveil adaptés au rang compris. La mécanique réactive,
    elle, est verrouillée dans ``tests_relance_foundation``.
    """
    from apps.crm import horaires as _h
    from apps.crm.cadence_plan import (
        _adapter_gabarits_reveil,
        _normaliser_depart,
        calculer_echeances_cadence,
        initialiser_plan_relance as _initialiser,
    )

    etapes = _initialiser(
        lead, user, cadence=cadence, depart=depart)
    if not etapes:
        return etapes
    ancre = _normaliser_depart(depart)
    pris = set(lead.relance_etapes.filter(cadence=cadence)
               .values_list('ordre', flat=True))
    for rang, (gabarit, echeance) in enumerate(
            calculer_echeances_cadence(lead, cadence, ancre)):
        if gabarit.ordre in pris:
            continue
        etape = RelanceEtape(
            company=lead.company, lead=lead, cadence=cadence,
            ordre=gabarit.ordre, due_at=echeance,
            due_date=echeance.astimezone(_h.CASABLANCA).date(),
            canal=gabarit.canal, libelle=gabarit.libelle,
            template_cle=getattr(gabarit, 'template_cle', '') or '',
            cadence_depart=ancre)
        if cadence == 'reveil':
            _adapter_gabarits_reveil(lead, [etape], rang_initial=rang)
        etape.save()
    return list(lead.relance_etapes.filter(cadence=cadence)
                .order_by('ordre', 'due_date'))


CASA = horaires.CASABLANCA
LUNDI = datetime.datetime(2026, 9, 7, 9, 0, tzinfo=CASA)


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


class _Base(TestCase):
    slug = 'mry10'

    def setUp(self):
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Prospect', owner=self.acteur)
        self.etapes = _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='generique')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def _rafraichir(self):
        return list(self.lead.relance_etapes.order_by('ordre'))


class WhatsappTypeTests(_Base):
    slug = 'mry10-wa'

    def test_le_type_whatsapp_existe(self):
        self.assertEqual(LeadActivity.Kind.WHATSAPP, 'whatsapp')

    def test_log_interaction_accepte_whatsapp(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'whatsapp', 'body': 'Message envoyé'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.WHATSAPP).exists())

    def test_un_whatsapp_compte_comme_prise_de_contact(self):
        """`_CONTACT_KINDS` : un WhatsApp fait avancer NEW → CONTACTED, comme
        un e-mail. C'est le canal principal de Meryem."""
        from apps.crm.fiche_funnel import _CONTACT_KINDS
        self.assertIn(LeadActivity.Kind.WHATSAPP, _CONTACT_KINDS)
        self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'whatsapp', 'body': 'Message'}, format='json')
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)

    def test_un_kind_inconnu_reste_refuse(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'pigeon'}, format='json')
        self.assertEqual(resp.status_code, 400)


class ToucheTypeeTests(_Base):
    slug = 'mry10-touche'

    def test_une_touche_faite_ecrit_UNE_ligne_typee(self):
        etape = self.etapes[0]  # canal `appel` (échelle neutre)
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            {'outcome': 'non_joint', 'body': 'Répondeur'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        # UNE seule ligne parle de cette touche — pas une note libre EN PLUS
        # d'une activité typée, comme c'était le cas avant MRY10.
        lignes = [a for a in LeadActivity.objects.filter(lead=self.lead)
                  if 'Premier rappel' in (a.body or '')]
        self.assertEqual(len(lignes), 1)
        self.assertEqual(lignes[0].kind, LeadActivity.Kind.APPEL)
        self.assertEqual(lignes[0].outcome, 'non_joint')
        self.assertIn('Répondeur', lignes[0].body)

    def test_le_canal_whatsapp_donne_une_activite_whatsapp(self):
        etape = self.etapes[1]  # canal `whatsapp` (échelle neutre)
        self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            {}, format='json')
        lignes = [a for a in LeadActivity.objects.filter(lead=self.lead)
                  if 'Relance WhatsApp' in (a.body or '')]
        self.assertEqual(len(lignes), 1)
        self.assertEqual(lignes[0].kind, LeadActivity.Kind.WHATSAPP)

    def test_clic_puis_fait_ecrit_une_seule_ligne_whatsapp(self):
        """CADV9 — le clic est LA ligne ``whatsapp`` ; la réponse est une note
        d'issue, la suite reste celle d'un message répondu. Mutant : ignorer
        la ligne de clic ⇒ deux lignes, ``nb_tentatives`` = 2."""
        from apps.crm.cadence_reperes import prefixe_activite_touche

        lead = Lead.objects.create(
            company=self.company, nom='Prospect WA', owner=self.acteur,
            telephone='+212661112233')
        etape = next(
            e for e in _materialiser_tout(
                lead, self.acteur, depart=LUNDI, cadence='contact')
            if e.canal == RelanceEtape.Canal.WHATSAPP)
        base = f'/api/django/crm/relance-etapes/{etape.pk}'
        clic = self.api.post(f'{base}/whatsapp/', {}, format='json')
        self.assertEqual(clic.status_code, 200, clic.data)
        resp = self.api.post(
            f'{base}/fait/', {'outcome': 'joint'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        whatsapp = LeadActivity.objects.filter(
            lead=lead, kind=LeadActivity.Kind.WHATSAPP)
        self.assertEqual(whatsapp.count(), 1)
        self.assertIn('WhatsApp ouvert', whatsapp.get().body)
        self.assertTrue(LeadActivity.objects.filter(
            lead=lead, kind=LeadActivity.Kind.NOTE, outcome='joint',
            body__startswith=prefixe_activite_touche(etape)).exists())
        fiche = self.api.get(f'/api/django/crm/leads/{lead.pk}/')
        self.assertEqual(fiche.data['nb_tentatives'], 1)
        lead.refresh_from_db()
        self.assertIsNotNone(lead.first_contacted_at)
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)
        self.assertFalse(lead.relance_etapes.filter(
            cadence='contact', statut=RelanceEtape.Statut.A_FAIRE).exists())
        self.assertEqual(
            lead.relance_etapes.get(statut=RelanceEtape.Statut.A_FAIRE).cle,
            'appel_apres_reponse')

    def test_une_touche_sautee_reste_une_note(self):
        """Sauter n'est PAS un contact : la ligne ne doit pas gonfler le
        compteur de tentatives."""
        self.api.post(
            f'/api/django/crm/relance-etapes/{self.etapes[0].pk}/sauter/',
            {'note': 'Client en congé'}, format='json')
        lignes = [a for a in LeadActivity.objects.filter(lead=self.lead)
                  if 'Client en congé' in (a.body or '')]
        self.assertEqual(len(lignes), 1)
        self.assertEqual(lignes[0].kind, LeadActivity.Kind.NOTE)

    def test_outcome_joint_arrete_la_cadence(self):
        """Chaînage MRY9 : l'issue saisie DEPUIS la touche déclenche l'arrêt.
        La cadence neutre est arrêtée comme les autres via l'activité typée."""
        etape = self.etapes[0]
        self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            {'outcome': 'joint'}, format='json')
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, outcome='joint',
            kind=LeadActivity.Kind.APPEL).exists())

    def test_outcome_inconnu_refuse(self):
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{self.etapes[0].pk}/fait/',
            {'outcome': 'peut-etre'}, format='json')
        self.assertEqual(resp.status_code, 400)


class ReporterTests(_Base):
    slug = 'mry10-report'

    def setUp(self):
        # CAD27 — un report dans le PASSÉ est désormais refusé (400 nommant
        # le champ). Ces tests reportent à des dates fixes de septembre 2026 :
        # on se place le jour du départ du plan pour qu'elles tombent dans le
        # FUTUR, comme lorsqu'une commerciale reporte une touche en vrai.
        gel = frozen(LUNDI)
        gel.start()
        self.addCleanup(gel.stop)
        super().setUp()

    def test_reporter_decale_la_touche_ET_les_suivantes(self):
        etapes = self._rafraichir()
        cible, suivante = etapes[0], etapes[1]
        nouvelle = (cible.due_at + datetime.timedelta(days=7)).isoformat()
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{cible.pk}/reporter/',
            {'due_at': nouvelle}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        cible.refresh_from_db()
        suivante.refresh_from_db()
        # La suivante reste après la cible, un jour ouvré, à l'ouverture des
        # messages : +7 jours tombait à 7 h 30 (le Maroc repasse en GMT le
        # 20/09), avant l'heure de travail.
        quand = suivante.due_at.astimezone(CASA)
        self.assertEqual(quand, _casa(21, 8, 30))
        self.assertGreater(quand, cible.due_at)
        self.assertLess(quand.weekday(), 5)

    def test_une_touche_deja_traitee_ne_bouge_pas(self):
        etapes = self._rafraichir()
        faite = etapes[1]
        self.api.post(
            f'/api/django/crm/relance-etapes/{faite.pk}/fait/', {},
            format='json')
        faite.refresh_from_db()
        avant = faite.due_at
        nouvelle = (etapes[0].due_at + datetime.timedelta(days=9)).isoformat()
        self.api.post(
            f'/api/django/crm/relance-etapes/{etapes[0].pk}/reporter/',
            {'due_at': nouvelle}, format='json')
        faite.refresh_from_db()
        self.assertEqual(faite.due_at, avant)

    def test_echeance_invalide_refusee(self):
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{self.etapes[0].pk}/reporter/',
            {'due_at': 'jeudi prochain'}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_un_report_au_samedi_est_refuse_sous_le_champ(self):
        """Un rappel demandé « samedi » ne peut pas tomber un samedi : refusé
        (il glissait au lundi sans le dire)."""
        avant = RelanceEtape.objects.get(pk=self.etapes[0].pk).due_at
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{self.etapes[0].pk}/reporter/',
            {'rappel_le': '2026-09-12', 'rappel_heure': '10:00'},
            format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('12/09/2026', resp.data['erreurs']['rappel_le'])
        etape = RelanceEtape.objects.get(pk=self.etapes[0].pk)
        self.assertEqual(etape.due_at, avant)

    def _reporter(self, **corps):
        return self.api.post(
            f'/api/django/crm/relance-etapes/{self.etapes[0].pk}/reporter/',
            {'rappel_le': '2026-09-17', **corps}, format='json')

    def _notes_du_journal(self, texte):
        return [a.body for a in LeadActivity.objects.filter(lead=self.lead)
                if texte in (a.body or '')]

    def test_la_note_du_report_est_rendue_par_la_file_a_la_date_dite(self):
        from apps.crm.cadence_reperes import est_note_de_report

        resp = self._reporter(note='Essai suivi : après le marché')
        self.assertEqual(resp.status_code, 200, resp.data)
        with frozen(_casa(17, 9)):
            # Dix jours plus tard : le jeton du départ a expiré.
            self.api.force_authenticate(self.acteur)
            file = self.api.get('/api/django/crm/relance-etapes/')
        self.assertEqual(
            [e['note'] for e in file.data['results']
             if e['id'] == self.etapes[0].pk],
            ['Essai suivi : après le marché'])
        lignes = self._notes_du_journal('après le marché')
        self.assertEqual(len(lignes), 1)
        ligne = LeadActivity.objects.get(lead=self.lead, body=lignes[0])
        self.assertTrue(est_note_de_report(ligne))

    def test_la_note_est_gardee_aussi_en_mise_en_veille(self):
        resp = self._reporter(mode='veille', note='Essai suivi : en voyage')

        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['note'], 'Essai suivi : en voyage')
        self.assertEqual(len(self._notes_du_journal('en voyage')), 1)

    def test_la_note_dune_veille_longue_va_sur_le_premier_reveil(self):
        self._reporter(
            mode='veille', rappel_le='2026-11-20', note='Essai suivi : au loin')

        reveils = RelanceEtape.objects.filter(
            lead=self.lead, cadence='reveil',
            statut=RelanceEtape.Statut.A_FAIRE).order_by('due_at')
        self.assertEqual(reveils[0].note, 'Essai suivi : au loin')

    def test_la_note_dune_veille_longue_est_au_journal(self):
        self._reporter(
            mode='veille', rappel_le='2026-11-20', note='Essai suivi : au loin')

        self.assertEqual(len(self._notes_du_journal('au loin')), 1)

    def test_un_report_sans_note_garde_la_note_de_letape(self):
        RelanceEtape.objects.filter(pk=self.etapes[0].pk).update(
            note='Essai suivi : ancienne')

        resp = self._reporter()

        self.assertEqual(resp.status_code, 200, resp.data)
        self.etapes[0].refresh_from_db()
        self.assertEqual(self.etapes[0].note, 'Essai suivi : ancienne')

    def test_note_trop_longue_refusee_en_nommant_le_champ(self):
        avant = self.etapes[0].due_at

        resp = self._reporter(note='a' * 501)

        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('note', resp.data['erreurs'])
        self.etapes[0].refresh_from_db()
        self.assertEqual(self.etapes[0].due_at, avant)
        self.assertEqual(self._reporter(note='a' * 500).status_code, 200)

    def test_touche_dune_autre_societe_404(self):
        autre = _company('mry10-autre')
        owner = User.objects.create_user(
            username='mry10-autre-u', password='x', company=autre)
        lead_autre = Lead.objects.create(
            company=autre, nom='Voisin', owner=owner)
        etapes = _materialiser_tout(lead_autre, owner, depart=LUNDI)
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etapes[0].pk}/reporter/',
            {'due_at': LUNDI.isoformat()}, format='json')
        self.assertEqual(resp.status_code, 404)


def _barreau(company, ordre, **drapeaux):
    """Règle ce que le protocole « contact » dit de l'étape ``ordre``."""
    CadenceRelanceEtape.cadence_pour(company, 'contact')
    CadenceRelanceEtape.objects.filter(
        company=company, cadence='contact', ordre=ordre).update(**drapeaux)


def _casa(jour, heure, minute=0):
    """Un instant de septembre 2026 à Casablanca."""
    return datetime.datetime(2026, 9, jour, heure, minute, tzinfo=CASA)


#: Jeudi 10/09/2026, 17 h : une heure avant l'appel de 18 h.
JEUDI_17H = _casa(10, 17)

#: L5S-010 / L5S-045 — (ordre, canal, libellé, échéance AVANT, échéance APRÈS).
#: Le report de l'appel jeudi 18 h → vendredi 9 h vaut +15 h, puis recalage.
PLAN_REPORTE = (
    (1, 'appel', 'Appel de 18 h', _casa(10, 18), _casa(11, 9)),
    # +15 h tombait à 1 h un samedi : lundi, à l'ouverture des appels.
    (2, 'appel', 'Appel suivant', _casa(11, 10), _casa(14, 9)),
    # Le message ouvrirait à 8 h 30 : il ne passe pas avant l'appel de 9 h.
    (3, 'whatsapp', 'Message suivant', _casa(11, 18), _casa(14, 9)),
    # Reste un dimanche : le 13 précéderait le message, donc le 20.
    (4, 'appel', 'Appel du dimanche', _casa(13, 16, 30), _casa(20, 16, 30)),
)

#: L'ancre du plan et la même, glissée du même écart (+15 h).
ANCRE_AVANT = _casa(9, 9)
ANCRE_APRES = _casa(10, 0)


class ReportSurLesSuivantesTests(TestCase):
    """L5S-010 / L5S-045 — ce que « Reporter » fait aux étapes suivantes,
    écrit date et heure : ni nuit ni week-end, l'ordre gardé."""

    def setUp(self):
        gel = frozen(JEUDI_17H)
        gel.start()
        self.addCleanup(gel.stop)
        company = _company('mry10-suivantes')
        _barreau(company, 4, dimanche_ok=True)
        acteur = User.objects.create_user(
            username='mry10-suivantes-u', password='x',
            role_legacy='responsable', company=company)
        lead = Lead.objects.create(
            company=company, nom='Essai suivi 001', owner=acteur)
        self.etapes = [
            RelanceEtape.objects.create(
                company=company, lead=lead, cadence='contact', ordre=ordre,
                canal=canal, libelle=libelle, due_at=avant,
                due_date=avant.date(), cadence_depart=ANCRE_AVANT)
            for ordre, canal, libelle, avant, _apres in PLAN_REPORTE]
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(acteur)}')
        resp = api.post(
            f'/api/django/crm/relance-etapes/{self.etapes[0].pk}/reporter/',
            {'due_at': _casa(11, 9).isoformat()}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        for etape in self.etapes:
            etape.refresh_from_db()

    def _lire(self, champ):
        return [getattr(etape, champ).astimezone(CASA)
                for etape in self.etapes]

    def test_dates_et_heures_exactes_apres_le_report(self):
        self.assertEqual(self._lire('due_at'), [p[4] for p in PLAN_REPORTE])
        self.assertEqual(
            [e.due_date for e in self.etapes],
            [datetime.date(2026, 9, jour) for jour in (11, 14, 14, 20)])

    def test_aucune_suivante_la_nuit_ni_le_week_end_hors_protocole(self):
        for etape, quand in zip(self.etapes[1:], self._lire('due_at')[1:]):
            self.assertTrue(
                datetime.time(8, 30) <= quand.time() < datetime.time(20, 0),
                (etape.libelle, quand))
            attendus = {6} if etape.libelle == 'Appel du dimanche' else set(
                range(5))
            self.assertIn(quand.weekday(), attendus, (etape.libelle, quand))

    def test_aucune_etape_ne_passe_avant_la_precedente(self):
        echeances = self._lire('due_at')
        self.assertEqual(echeances, sorted(echeances))

    def test_nb_reports_compte_la_seule_etape_reportee(self):
        self.assertEqual([e.nb_reports for e in self.etapes], [1, 0, 0, 0])

    def test_due_initial_at_reste_pour_la_cible_et_glisse_pour_la_suite(self):
        self.assertEqual(
            self._lire('due_initial_at'),
            [PLAN_REPORTE[0][3]] + [p[4] for p in PLAN_REPORTE[1:]])

    def test_cadence_depart_glisse_du_meme_ecart_partout(self):
        self.assertEqual(self._lire('cadence_depart'), [ANCRE_APRES] * 4)


class ReportEtJoursDuProtocoleTests(TestCase):
    """L5S-045 — le dimanche reste le plus proche ; un geste par jour."""

    def setUp(self):
        gel = frozen(_casa(9, 8))
        gel.start()
        self.addCleanup(gel.stop)
        self.company = _company('mry10-protocole')
        self.acteur = User.objects.create_user(
            username='mry10-protocole-u', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Essai suivi 002', owner=self.acteur)

    def _reporter(self, *plan, jours):
        """Pose ``plan`` (canal, échéance), reporte la première de ``jours``
        jours et rend les échéances locales des SUIVANTES. Le protocole
        ouvre le dimanche (samedi) à l'étape posée un dimanche (samedi)."""
        for ordre, (_canal, quand) in enumerate(plan, start=1):
            _barreau(self.company, ordre,
                     dimanche_ok=quand.weekday() == 6,
                     samedi_ok=quand.weekday() == 5)
        return self._reporter_sans_regler(*plan, jours=jours)

    def _reporter_sans_regler(self, *plan, jours):
        etapes = [
            RelanceEtape.objects.create(
                company=self.company, lead=self.lead, cadence='contact',
                ordre=ordre, canal=canal, libelle=f'Touche {ordre}',
                due_at=quand, due_date=quand.date(),
                cadence_depart=ANCRE_AVANT)
            for ordre, (canal, quand) in enumerate(plan, start=1)]
        api = APIClient()
        api.force_authenticate(self.acteur)
        nouvelle = plan[0][1] + datetime.timedelta(days=jours)
        resp = api.post(
            f'/api/django/crm/relance-etapes/{etapes[0].pk}/reporter/',
            {'due_at': nouvelle.isoformat()}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        for etape in etapes:
            etape.refresh_from_db()
        return [etape.due_at.astimezone(CASA) for etape in etapes[1:]]

    def test_le_dimanche_reste_au_13(self):
        suite = self._reporter(
            ('appel', _casa(10, 9)), ('appel', _casa(13, 16, 30)), jours=1)

        self.assertEqual(suite, [_casa(13, 16, 30)])

    def test_le_dimanche_glisse_au_20_parce_que_lordre_lexige(self):
        suite = self._reporter(
            ('appel', _casa(10, 9)), ('whatsapp', _casa(11, 10)),
            ('appel', _casa(13, 16, 30)), jours=1)

        self.assertEqual(suite, [_casa(14, 8, 30), _casa(20, 16, 30)])

    def test_une_etape_ordinaire_laissee_un_samedi_revient_en_semaine(self):
        suite = self._reporter_sans_regler(
            ('appel', _casa(11, 9)), ('appel', _casa(12, 1)), jours=3)

        self.assertEqual(suite, [_casa(15, 9)])

    def test_dimanche_de_ramadan_lappel_ne_passe_pas_avant_le_message(self):
        CompanyProfile.objects.filter(company=self.company).update(
            ramadan_debut=datetime.date(2026, 9, 12),
            ramadan_fin=datetime.date(2026, 9, 30))

        suite = self._reporter(
            ('appel', _casa(10, 9)), ('whatsapp', _casa(13, 12)),
            ('appel', _casa(13, 16, 30)), jours=1)

        self.assertEqual(suite, [_casa(13, 12), _casa(13, 12)])

    def test_le_dimanche_ne_passe_pas_avant_la_touche_reportee(self):
        suite = self._reporter(
            ('appel', _casa(11, 9)), ('appel', _casa(13, 16, 30)), jours=3)

        self.assertEqual(suite, [_casa(20, 16, 30)])

    def test_letape_que_le_protocole_met_le_samedi_y_reste(self):
        suite = self._reporter(
            ('appel', _casa(10, 9)), ('appel', _casa(12, 10)), jours=1)

        self.assertEqual(suite, [_casa(12, 10)])

    def test_le_recalage_n_empile_pas_deux_appels_le_meme_jour(self):
        """L5S-221 — deux appels que le recalage sort du week-end tombaient
        tous deux le lundi 14 : le second passe au jour ouvré suivant."""
        suite = self._reporter(
            ('appel', _casa(9, 9)), ('appel', _casa(10, 10)),
            ('appel', _casa(11, 10)), jours=2)

        self.assertEqual(
            [quand.date() for quand in suite],
            [datetime.date(2026, 9, 14), datetime.date(2026, 9, 15)])

    def test_un_appel_et_un_message_recales_partagent_leur_jour(self):
        suite = self._reporter(
            ('appel', _casa(9, 9)), ('appel', _casa(10, 10)),
            ('whatsapp', _casa(11, 10)), jours=2)

        self.assertEqual(
            [quand.date() for quand in suite], [datetime.date(2026, 9, 14)] * 2)

    def test_deux_appels_voulus_le_meme_jour_y_restent(self):
        suite = self._reporter(
            ('appel', _casa(9, 9)), ('appel', _casa(10, 10)),
            ('appel', _casa(10, 17)), jours=1)

        self.assertEqual(suite, [_casa(11, 10), _casa(11, 17)])

    def test_l_appel_rattrape_ne_tombe_pas_sur_la_touche_reportee(self):
        """L'appel qui précédait la touche reportée est poussé derrière elle :
        jamais le même jour qu'elle."""
        suite = self._reporter(
            ('appel', _casa(10, 9)), ('appel', _casa(9, 10)), jours=4)

        self.assertEqual(
            [quand.date() for quand in suite], [datetime.date(2026, 9, 15)])


def _le(annee, mois, jour, heure, minute=0):
    return datetime.datetime(annee, mois, jour, heure, minute, tzinfo=CASA)


class ReportOrdreDesDatesTests(TestCase):
    """L5S-045 — l'ordre se lit sur les DATES d'avant le report, et un geste du
    moteur lit son droit au week-end dans sa propre cadence."""

    def setUp(self):
        self.company = _company('mry10-dates')
        self.acteur = User.objects.create_user(
            username='mry10-dates-u', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Essai suivi 003', owner=self.acteur)

    def _reporter(self, maintenant, cadence, plan, nouvelle):
        """Pose ``plan`` (ordre, canal, échéance[, clé]), reporte la première
        à ``nouvelle`` et rend les échéances locales des SUIVANTES."""
        gel = frozen(maintenant)
        gel.start()
        self.addCleanup(gel.stop)
        etapes = [
            RelanceEtape.objects.create(
                company=self.company, lead=self.lead, cadence=cadence,
                ordre=ordre, canal=canal, libelle=f'Touche {ordre}',
                due_at=quand, due_date=quand.date(), cle=(cle or [''])[0],
                cadence_depart=maintenant - datetime.timedelta(days=7))
            for ordre, canal, quand, *cle in plan]
        api = APIClient()
        api.force_authenticate(self.acteur)
        resp = api.post(
            f'/api/django/crm/relance-etapes/{etapes[0].pk}/reporter/',
            {'due_at': nouvelle.isoformat()}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        for etape in etapes:
            etape.refresh_from_db()
        return [etape.due_at.astimezone(CASA) for etape in etapes[1:]]

    def test_lappel_nattend_pas_le_message_qui_etait_deja_avant(self):
        suite = self._reporter(
            _le(2026, 10, 9, 9), 'apres_devis',
            [(1, 'whatsapp', _le(2026, 10, 5, 9, 30)),
             (2, 'appel', _le(2026, 10, 5, 18)),
             (3, 'whatsapp', _le(2026, 10, 4, 16)),
             (6, 'appel', _le(2026, 10, 9, 18))],
            # Lundi, à l'ouverture des messages.
            _le(2026, 10, 12, 8, 30))

        self.assertEqual(suite, [
            _le(2026, 10, 12, 17), _le(2026, 10, 18, 16),
            _le(2026, 10, 16, 17)])

    def test_avancer_de_20_minutes_ne_pousse_pas_la_suite_dune_semaine(self):
        for ordre, drapeau in ((6, 'samedi_ok'), (7, 'dimanche_ok')):
            _barreau(self.company, ordre, **{drapeau: True})

        suite = self._reporter(
            _le(2027, 9, 20, 8), 'contact',
            [(5, 'appel', _le(2027, 9, 20, 16)),
             (6, 'whatsapp', _le(2027, 9, 18, 17, 45)),
             (7, 'appel', _le(2027, 9, 19, 16, 30)),
             (8, 'whatsapp', _le(2027, 9, 23, 12))],
            _le(2027, 9, 20, 15, 40))

        self.assertEqual(suite, [
            _le(2027, 9, 25, 17, 45), _le(2027, 9, 26, 16, 30),
            _le(2027, 9, 23, 11, 40)])

    def test_le_geste_de_visite_garde_son_dimanche(self):
        CadenceRelanceEtape.cadence_pour(self.company, 'visite')
        CadenceRelanceEtape.objects.filter(
            company=self.company, cadence='visite',
            cle='confirmation').update(dimanche_ok=True)

        suite = self._reporter(
            _casa(9, 8), 'apres_devis',
            [(2, 'appel', _casa(10, 9)),
             (90, 'whatsapp', _casa(13, 16), 'confirmation')],
            _casa(11, 9))

        self.assertEqual(suite, [_casa(13, 16)])


class RappelDepuisLeJournalTests(_Base):
    slug = 'mry10-journal'

    def test_rappel_le_depuis_log_interaction_deplace_la_touche(self):
        cible = self._rafraichir()[0]
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'appel', 'outcome': 'rappel',
             'rappel_le': '2026-09-17', 'rappel_heure': '11:00'},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        cible.refresh_from_db()
        self.assertEqual(
            cible.due_at.astimezone(CASA).date(), datetime.date(2026, 9, 17))

    def test_date_de_rappel_invalide_refusee(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'appel', 'outcome': 'rappel', 'rappel_le': '17/09/2026'},
            format='json')
        self.assertEqual(resp.status_code, 400)

    def test_forme_du_rappel_publiee_et_appliquee_toujours(self):
        """api-fuzz-full 28/10 (ENF11) : ``rappel_le: "NaN"`` était publié
        texte libre puis refusé 400 ; date AAAA-MM-JJ et heure HH:MM sont
        publiées et appliquées dès qu'elles sont saisies, rappel ou non."""
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.crm import urls as crm_urls
        schema = SchemaGenerator(patterns=[
            path('api/django/crm/', include(crm_urls)),
        ]).get_schema(request=None, public=True)
        props = schema['components']['schemas'][
            'CrmLogInteractionRequestRequest']['properties']
        self.assertIn({'type': 'string', 'format': 'date'},
                      props['rappel_le']['anyOf'])
        self.assertIn('pattern', props['rappel_heure'])
        url = f'/api/django/crm/leads/{self.lead.pk}/log-interaction/'
        for corps in ({'outcome': 'rappel', 'rappel_le': 'NaN'},
                      {'rappel_le': 'NaN'},
                      {'outcome': 'rappel', 'rappel_le': '2026-09-17',
                       'rappel_heure': '25:00'},
                      {'rappel_heure': 'midi'}):
            resp = self.api.post(url, {'kind': 'appel', **corps},
                                 format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.data))
        resp = self.api.post(url, {'kind': 'appel', 'rappel_le': '',
                                   'rappel_heure': ''}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)


class UnSeulSystemeDeRappelTests(_Base):
    """Le rival `CallLogPopover` PATCHe `relance_date` seul — il doit rester
    fonctionnel SANS ouvrir une seconde date à côté de la cadence."""

    slug = 'mry10-invariant'

    def test_patch_relance_date_deplace_la_touche(self):
        cible = self._rafraichir()[0]
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'relance_date': '2026-09-17'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        cible.refresh_from_db()
        self.assertEqual(
            cible.due_at.astimezone(CASA).date(), datetime.date(2026, 9, 17))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.relance_date, datetime.date(2026, 9, 17))

    def test_patch_sur_un_lead_sans_cadence_reste_inchange(self):
        seul = Lead.objects.create(
            company=self.company, nom='Sans plan', owner=self.acteur)
        resp = self.api.patch(
            f'/api/django/crm/leads/{seul.pk}/',
            {'relance_date': '2026-09-17'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        seul.refresh_from_db()
        self.assertEqual(seul.relance_date, datetime.date(2026, 9, 17))


class ReporterDepuisLaFicheTests(_Base):
    """L5S-027 — le service de report que la fiche partage."""

    slug = 'mry10-fiche'

    def setUp(self):
        gel = frozen(LUNDI)
        gel.start()
        self.addCleanup(gel.stop)
        super().setUp()

    def _ecrire_puis_reporter(self, **kwargs):
        """La transaction de l'appelant : une écriture, puis le report."""
        with transaction.atomic():
            LeadActivity.objects.create(
                company=self.company, lead=self.lead, user=self.acteur,
                kind=LeadActivity.Kind.APPEL, body='Essai suivi 001')
            return reporter_depuis_la_fiche(
                self.lead, self.acteur, datetime.date(2026, 9, 17), **kwargs)

    def _empreinte(self):
        return (LeadActivity.objects.filter(lead=self.lead).count(),
                [(e.pk, e.due_at, e.nb_reports) for e in self._rafraichir()])

    def test_panne_releve_et_la_transaction_de_lappelant_necrit_rien(self):
        avant = self._empreinte()
        panne = RuntimeError('panne simulée')
        with mock.patch(
                'apps.crm.cadence_plan.reporter_prochaine_touche',
                side_effect=panne):
            with self.assertLogs('apps.crm.report_touche', 'WARNING') as log:
                with self.assertRaises(ReportToucheRefuse) as refus:
                    self._ecrire_puis_reporter(annule='PATCH annulé')
        self.assertIs(refus.exception.__cause__, panne)
        self.assertEqual(log.records[0].getMessage(), (
            f'ALEA30: report de touche échoué sur le lead #{self.lead.pk} — '
            'PATCH annulé'))
        self.assertIs(log.records[0].exc_info[1], panne)
        self.assertEqual(self._empreinte(), avant)

    def test_succes_rend_letape_deplacee(self):
        cible = self._rafraichir()[0]
        lignes = LeadActivity.objects.filter(lead=self.lead).count()
        deplacee = self._ecrire_puis_reporter()
        self.assertEqual(deplacee.pk, cible.pk)
        cible.refresh_from_db()
        self.assertEqual(
            cible.due_at.astimezone(CASA).date(), datetime.date(2026, 9, 17))
        self.assertGreater(
            LeadActivity.objects.filter(lead=self.lead).count(), lignes)

    def test_sans_touche_a_faire_rend_none(self):
        seul = Lead.objects.create(
            company=self.company, nom='Essai suivi 002', owner=self.acteur)
        self.assertIsNone(reporter_depuis_la_fiche(
            seul, self.acteur, datetime.date(2026, 9, 17)))


class InteractionEtapeEtRelanceTests(TestCase):
    """L5F-068 — résultat, note, étape et prochaine relance en UN envoi.

    Les trois conditions du suivi (accord de la campagne) ont chacune leurs
    tests : le chemin de la fiche, la relance refusée quand une étape est
    ouverte, rien de changé sans les deux champs."""

    #: Propres à chaque fiche ou à l'instant : jamais comparés.
    PROPRES = {'id', 'token', 'telephone', 'phone_normalise', 'date_creation',
               'date_modification', 'lock_version', 'first_contacted_at'}

    def setUp(self):
        gel = frozen(LUNDI)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = _company('l5f068')
        self.acteur = User.objects.create_user(
            username='l5f068-u', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.acteur)}'))
        self.rang = 0

    def _lead(self, *, plan=False, **champs):
        self.rang += 1
        lead = Lead.objects.create(**{
            'company': self.company, 'nom': 'Prospect', 'owner': self.acteur,
            'telephone': f'06123456{self.rang:02d}',
            'stage': stages.CONTACTED, **champs})
        if plan:
            initialiser_plan_relance(lead, user=self.acteur)
        return lead

    def _envoyer(self, lead, **corps):
        return self.api.post(
            f'/api/django/crm/leads/{lead.pk}/log-interaction/',
            {'kind': 'appel', 'body': 'Échange', 'outcome': 'non_joint', **corps},
            format='json')

    def _fiche(self, lead, **corps):
        return self.api.patch(
            f'/api/django/crm/leads/{lead.pk}/', corps, format='json')

    def _etat(self, lead):
        """Tout ce qu'un envoi peut changer : fiche, plan, historique."""
        lead.refresh_from_db()
        return (
            {f.attname: getattr(lead, f.attname)
             for f in lead._meta.concrete_fields
             if f.attname not in self.PROPRES},
            list(lead.relance_etapes.order_by('pk').values_list(
                'cadence', 'cle', 'ordre', 'statut', 'due_at')),
            list(lead.activites.order_by('pk').values_list(
                'kind', 'field', 'old_value', 'new_value', 'body', 'outcome')))

    def _rien_ecrit(self, lead, corps, statut, champ=None):
        avant = self._etat(lead)
        r = self._envoyer(lead, **corps)
        self.assertEqual(r.status_code, statut, r.data)
        if champ:
            self.assertIn(champ, r.data)
        self.assertEqual(self._etat(lead), avant)
        lead.refresh_from_db()
        self.assertIsNone(lead.first_contacted_at)
        return r

    def _comme_la_fiche(self, corps, outcome='non_joint', **champs):
        """L'envoi unique laisse EXACTEMENT ce que laissent l'interaction
        seule puis le PATCH de la fiche."""
        temoin, lead = self._lead(**champs), self._lead(**champs)
        r = self._envoyer(temoin, outcome=outcome)
        self.assertEqual(r.status_code, 201, r.data)
        r = self._fiche(temoin, **corps)
        self.assertEqual(r.status_code, 200, r.data)
        r = self._envoyer(lead, outcome=outcome, **corps)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['kind'], 'appel')
        self.assertEqual(self._etat(lead), self._etat(temoin))
        self.assertEqual(lead.activites.filter(kind='appel').count(), 1)
        return lead

    # ── Condition 1 : l'étape passe par le chemin de la fiche ─────────────

    def test_etape_par_le_chemin_de_la_fiche_plan_et_historique(self):
        for cible in (stages.QUOTE_SENT, stages.FOLLOW_UP):
            for plan in (False, True):
                with self.subTest(cible=cible, plan=plan):
                    lead = self._comme_la_fiche({'stage': cible}, plan=plan)
                    self.assertEqual(lead.stage, cible)
                    self.assertEqual(lead.activites.filter(
                        kind='modification', field='stage').count(), 1)

    def test_froid_avec_sa_raison_comme_la_fiche(self):
        lead = self._comme_la_fiche(
            {'stage': stages.COLD, 'parc_raison': 'concurrent'}, plan=True)
        self.assertEqual((lead.stage, lead.parc_raison, lead.parc_etat),
                         (stages.COLD, 'concurrent', 'archive'))

    def test_froid_sans_raison_400_et_rien_d_ecrit(self):
        lead = self._lead(plan=True)
        for raison in ({}, {'parc_raison': ''}, {'parc_raison': 'inconnue'},
                       {'parc_raison': 'plus_tard_date'}):
            with self.subTest(raison):
                self._rien_ecrit(lead, {'stage': stages.COLD, **raison},
                                 400, 'parc_raison')

    def test_froid_raison_valable_mais_lead_pas_pret_409(self):
        """Le corps est conforme au schéma ; c'est l'état du lead qui refuse
        (« injoignable » exige plusieurs appels) : 409, jamais 400."""
        r = self._rien_ecrit(
            self._lead(), {'stage': stages.COLD, 'parc_raison': 'injoignable'},
            409, 'parc_raison')
        self.assertIn('injoignable exige', str(r.data['parc_raison'][0]))

    def test_schema_du_froid_suit_la_regle_du_serveur(self):
        """api-fuzz-pr : toute raison que le schéma publie est une raison que
        le serveur reconnaît, et aucune autre."""
        from apps.crm.fiche_funnel import ETAT_PAR_RAISON
        from apps.crm.schema_docs import interaction_vers_le_froid
        (regle,) = interaction_vers_le_froid().values()
        sans_froid, froid = regle['anyOf']
        self.assertEqual(
            set(sans_froid['properties']['stage']['enum']) | {stages.COLD},
            set(stages.STAGES))
        self.assertEqual(set(froid['required']), {'stage', 'parc_raison'})
        self.assertEqual(
            set(froid['properties']['parc_raison']['enum']),
            {r for r, etat in ETAT_PAR_RAISON.items()
             if etat in ('nurture', 'archive')})

    def test_perdu_n_est_pas_une_etape(self):
        lead = self._lead(plan=True)
        for valeur in ('', None, {}, 3, 'INCONNUE'):
            with self.subTest(valeur=valeur):
                self._rien_ecrit(lead, {'stage': valeur}, 400, 'stage')
        for corps, champ in (
                ({'stage': 'PERDU'}, 'stage'), ({'stage': 'perdu'}, 'stage'),
                ({'perdu': True, 'motif_perte': 'Trop cher'}, 'perdu'),
                ({'perdu': True, 'stage': stages.QUOTE_SENT}, 'perdu')):
            with self.subTest(corps):
                r = self._rien_ecrit(lead, corps, 400, champ)
                self.assertIn('geste « Perdu » de la fiche', str(r.data[champ][0]))

    def test_recul_et_lead_perdu_refuses_comme_la_fiche(self):
        for champs, cible in (
                ({'stage': stages.QUOTE_SENT}, stages.CONTACTED),
                ({'perdu': True, 'motif_perte': 'Trop cher'},
                 stages.QUOTE_SENT)):
            with self.subTest(champs):
                lead = self._lead(**champs)
                attendu = self._fiche(lead, stage=cible)
                self.assertEqual(attendu.status_code, 409)
                r = self._rien_ecrit(lead, {'stage': cible}, 409, 'stage')
                self.assertEqual(r.data['stage'], attendu.data['stage'])

    def test_fiche_signee_garde_ses_protections(self):
        """Sortir de « Signé » : recul refusé ; vers le Froid, le blocage de
        la dés-acceptation répond 409 et annule aussi l'interaction."""
        from apps.crm.fiche_funnel import SortieSigneBloquee
        lead = self._lead(stage=stages.SIGNED)
        self._rien_ecrit(lead, {'stage': stages.QUOTE_SENT}, 409, 'stage')
        with mock.patch('apps.crm.fiche_funnel.desaccepter_devis_du_lead',
                        side_effect=SortieSigneBloquee('Facture émise.')) as garde:
            self._rien_ecrit(
                lead, {'stage': stages.COLD, 'parc_raison': 'concurrent'}, 409)
        self.assertEqual(garde.call_count, 1)

    # ── Condition 2 : la date de relance ──────────────────────────────────

    def test_relance_refusee_quand_une_etape_est_ouverte(self):
        lead = self._lead(plan=True)
        lead.refresh_from_db()
        for valeur in ('2026-09-21', None,
                       lead.relance_date and lead.relance_date.isoformat()):
            with self.subTest(valeur=valeur):
                r = self._rien_ecrit(
                    lead, {'relance_date': valeur}, 409, 'relance_date')
                self.assertIn('« Reporter »', str(r.data['relance_date'][0]))
        # Avec une étape valable aussi : tout ou rien.
        self._rien_ecrit(lead, {'stage': stages.QUOTE_SENT,
                                'relance_date': '2026-09-21'},
                         409, 'relance_date')

    def test_relance_libre_sans_suivi_actif(self):
        lead = self._comme_la_fiche({'relance_date': '2026-09-21'})
        self.assertEqual(lead.relance_date, datetime.date(2026, 9, 21))
        self.assertFalse(lead.relance_etapes.exists())
        r = self._envoyer(lead, relance_date=None)
        self.assertEqual(r.status_code, 201, r.data)
        lead.refresh_from_db()
        self.assertIsNone(lead.relance_date)

    def test_relance_illisible_400(self):
        self._rien_ecrit(self._lead(), {'relance_date': '21/09/2026'},
                         400, 'relance_date')

    def test_un_seul_envoi_resultat_note_etape_et_relance(self):
        for cible in (stages.QUOTE_SENT, stages.FOLLOW_UP):
            with self.subTest(cible):
                lead = self._comme_la_fiche(
                    {'stage': cible, 'relance_date': '2026-09-21'})
                self.assertEqual((lead.stage, lead.relance_date),
                                 (cible, datetime.date(2026, 9, 21)))

    # ── Condition 3 : sans les deux champs, rien ne change ────────────────

    def test_sans_les_deux_champs_aucun_effet_nouveau(self):
        lead = self._lead(plan=True)
        fiche, relances, _ = self._etat(lead)
        cible = 'rest_framework.viewsets.ModelViewSet.get_serializer'
        with mock.patch(cible) as chemin_de_la_fiche:
            # ``parc_raison`` seule est ignorée, comme toute clé inconnue.
            r = self._envoyer(lead, parc_raison='concurrent')
        self.assertEqual(r.status_code, 201, r.data)
        chemin_de_la_fiche.assert_not_called()
        apres, relances_apres, journal = self._etat(lead)
        self.assertEqual((apres, relances_apres), (fiche, relances))
        self.assertEqual(journal[-1],
                         ('appel', None, None, None, 'Échange', 'non_joint'))
        self.assertEqual(len(journal), 2)

    #: Les effets de ``log-interaction`` AVANT L5F-068, mesurés sur un lead
    #: Contacté dont deux étapes sont ouvertes : type, résultat → l'étape qui
    #: les remplace (``None`` : le plan ne bouge pas). Ils viennent des
    #: récepteurs et du moteur du suivi ; 068 n'en ajoute ni n'en retire.
    EFFETS_DU_RESULTAT = {
        ('appel', 'joint'): ('generique', 'infos_devis'),
        ('appel', 'interesse'): ('generique', 'infos_devis'),
        ('email', 'joint'): ('generique', 'appel_apres_reponse'),
        ('email', 'interesse'): ('generique', 'appel_apres_reponse'),
        ('whatsapp', 'joint'): ('generique', 'appel_apres_reponse'),
        ('whatsapp', 'interesse'): ('generique', 'appel_apres_reponse'),
        **{(t, 'refuse'): ('generique', 'decider_suite')
           for t in ('appel', 'email', 'whatsapp')},
        **{(t, 'visite_acceptee'): ('apres_devis', 'planifier')
           for t in ('appel', 'email', 'whatsapp')},
        **{(t, r): None for t in ('appel', 'email', 'whatsapp')
           for r in ('', 'non_joint', 'rappel')},
    }

    def _deux_etapes(self):
        lead = self._lead()
        _materialiser_tout(lead, self.acteur, depart=LUNDI)
        garder = lead.relance_etapes.order_by('ordre').values_list('pk', flat=True)[:2]
        lead.relance_etapes.exclude(pk__in=list(garder)).delete()
        return lead

    def test_effets_du_resultat_inchanges_et_068_n_en_ajoute_aucun(self):
        self.assertEqual({r for _, r in self.EFFETS_DU_RESULTAT},
                         {k for k, _ in LeadActivity.OUTCOMES})
        for (kind, outcome), neuve in self.EFFETS_DU_RESULTAT.items():
            with self.subTest(kind=kind, outcome=outcome):
                seul, avec = self._deux_etapes(), self._deux_etapes()
                avant = self._etat(seul)[1]
                for lead, corps in ((seul, {}),
                                    (avec, {'stage': stages.CONTACTED})):
                    r = self._envoyer(
                        lead, kind=kind, outcome=outcome, **corps)
                    self.assertEqual(r.status_code, 201, r.data)
                etat = self._etat(seul)
                if neuve is None:
                    self.assertEqual(etat[1], avant)
                else:
                    self.assertEqual(
                        [(c, k, s) for c, k, _, s, _ in etat[1]],
                        [('contact', '', 'annulee')] * 2
                        + [(*neuve, 'a_faire')])
                # L'étape renvoyée à l'identique n'ajoute aucun effet.
                self.assertEqual(self._etat(avec), etat)

    def test_joint_avec_etape_et_relance_comme_la_fiche(self):
        """« Joint » pose lui-même une étape : la suite du même envoi a alors
        les effets du PATCH de la fiche, rien de plus."""
        self._comme_la_fiche({'relance_date': '2026-09-21'}, outcome='joint')
        self._comme_la_fiche({'stage': stages.QUOTE_SENT}, outcome='joint',
                             plan=True)

    def test_l_interaction_ne_ferme_aucune_etape(self):
        lead = self._lead(plan=True)
        ouvertes = lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE)
        avant = list(ouvertes.values_list('pk', 'due_at'))
        self.assertTrue(avant)
        # Même étape renvoyée : ni changement, ni relance touchée.
        for corps in ({}, {'stage': stages.CONTACTED}):
            with self.subTest(corps):
                r = self._envoyer(lead, **corps)
                self.assertEqual(r.status_code, 201, r.data)
                self.assertEqual(list(ouvertes.values_list('pk', 'due_at')), avant)
