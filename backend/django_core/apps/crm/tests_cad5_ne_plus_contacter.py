"""CAD5 — la réponse « Ne plus me contacter » sur toutes les cadences.

Avant : aucune réponse de touche ne disait « arrêtez ». La commerciale
cliquait « Refus » — qui posait une étape « Décider la suite » et laissait la
porte ouverte à une relance — puis devait quitter l'écran pour cocher « Ne
plus contacter » sur la fiche. Or c'est le SEUL risque pénal nommé de la
cadence (loi 09-08 art. 9 al. 2 et art. 59) : l'opposition doit agir au
moment où elle est dite.

Ce module verrouille le Done de la tâche :

  * ``ne_plus_contacter=True`` sur le lead ;
  * la cadence est arrêtée et AUCUNE étape ne reste ouverte (pas d'étape de
    décision « perdu ou relance ultérieure ») ;
  * un redémarrage ultérieur est refusé en 400 ;
  * la réponse vaut sur TOUTES les cadences ;
  * contrat partagé : la réponse du « Fait » porte exactement les clés de
    l'exemple committé ``contract_samples/relance_etape_v2.json`` (plus
    ``prochaine_touche``), et le texte d'accusé proposé
    (``?cle=stop_contact``) a la forme committée de
    ``contract_samples/relance_etape_message.json``.

Temps gelé : les échéances et les créneaux de la société sont exactement ce
qu'une horloge vivante rend instable.
"""
import datetime
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import cadence_config
from apps.crm import horaires, stages
from apps.crm.geste_touche import CLES_DU_GESTE
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.cadence_touche import annuler_touche_relance, AnnulationToucheRefusee
from apps.crm.cadence_reponses import MOTIF_NE_PLUS_CONTACTER
from apps.crm.cadence_reperes import QUESTION_PRIX_LIBELLE
from apps.crm.tests_fiche_exemple import SocleExemple
from apps.parametres.models import CompanyProfile

(LIB_REFUS,) = cadence_config.libelles_par_defaut(
    cadence_config.CLE_DECIDER_SUITE)

User = get_user_model()

#: Mercredi 23 septembre 2026, 10 h à Casablanca — jour ouvré, fenêtre ouverte.
MERCREDI = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)

CONTRATS = Path(__file__).resolve().parent / 'contract_samples'


def _contrat(nom):
    return json.loads((CONTRATS / f'{nom}.json').read_text(encoding='utf-8'))


class _Base(TestCase):
    slug = 'cad5'

    def setUp(self):
        gel = frozen(MERCREDI)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = Company.objects.create(
            nom='CAD5 Solaire', slug=self.slug)
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-resp', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Aziz', prenom='Benali',
            stage=stages.CONTACTED, owner=self.acteur,
            telephone='+212661000501', whatsapp='+212661000501')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def _touche(self, *, cadence='contact', canal=RelanceEtape.Canal.APPEL,
                ordre=4, libelle='Appel 3', jours=0):
        quand = MERCREDI + datetime.timedelta(days=jours, hours=1)
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence=cadence,
            ordre=ordre, canal=canal, libelle=libelle, due_at=quand,
            due_date=quand.astimezone(horaires.CASABLANCA).date(),
            cadence_depart=MERCREDI - datetime.timedelta(days=1))

    def _repondre(self, etape, **corps):
        return self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            {'reponse': 'ne_plus_contacter', **corps}, format='json')

    def _ouvertes(self):
        return list(self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE))


class NePlusContacterTests(_Base):
    slug = 'cad5-base'

    def test_le_lead_est_coche_et_la_cadence_arretee(self):
        etape = self._touche()
        # Une AUTRE touche encore ouverte (visite, filet…) : elle aussi part.
        autre = self._touche(cadence='generique', ordre=1,
                             libelle='Autre étape', jours=2)
        resp = self._repondre(etape)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertTrue(self.lead.ne_plus_contacter)
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)
        self.assertEqual(etape.outcome, 'refuse')
        autre.refresh_from_db()
        self.assertEqual(autre.statut, RelanceEtape.Statut.ANNULEE)
        self.assertEqual(autre.note, MOTIF_NE_PLUS_CONTACTER)
        self.assertEqual(self._ouvertes(), [])
        self.assertIsNone(self.lead.relance_date)

    def test_aucune_etape_de_decision_n_est_posee(self):
        self._repondre(self._touche())
        libelles = set(self.lead.relance_etapes.values_list(
            'libelle', flat=True))
        self.assertNotIn(LIB_REFUS, libelles)
        self.assertEqual(self._ouvertes(), [])

    def test_la_note_typee_est_sur_la_ligne_de_la_touche(self):
        self._repondre(self._touche(), note='Très ferme au téléphone')
        ligne = (LeadActivity.objects
                 .filter(lead=self.lead, kind=LeadActivity.Kind.APPEL)
                 .latest('created_at'))
        self.assertEqual(ligne.outcome, 'refuse')
        self.assertIn('Ne plus me contacter', ligne.body)
        self.assertIn('Très ferme au téléphone', ligne.body)

    def test_la_case_est_journalisee_comme_sur_la_fiche(self):
        self._repondre(self._touche())
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.MODIFICATION,
            field='ne_plus_contacter').exists())

    def test_un_redemarrage_ulterieur_est_refuse(self):
        self._repondre(self._touche())
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/relance/initialiser/',
            {'cadence': 'contact'}, format='json')
        # ERR-ENF11-FUZZ-CRM — état de la fiche (« ne plus contacter ») : 409.
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(self._ouvertes(), [])

    def test_l_annulation_de_la_touche_est_refusee(self):
        etape = self._touche()
        self._repondre(etape)
        etape.refresh_from_db()
        with self.assertRaises(AnnulationToucheRefusee) as ctx:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(ctx.exception.champ, 'lead')
        self.assertEqual(self._ouvertes(), [])


class ToutesCadencesTests(_Base):
    """« sur toutes les cadences » : prise de contact, suivi de proposition,
    réveil et étape générique (filet)."""

    slug = 'cad5-cadences'

    def test_chaque_cadence_accepte_la_reponse(self):
        for cadence, canal in (
                ('contact', RelanceEtape.Canal.APPEL),
                ('apres_devis', RelanceEtape.Canal.WHATSAPP),
                ('reveil', RelanceEtape.Canal.APPEL),
                ('generique', RelanceEtape.Canal.APPEL)):
            with self.subTest(cadence=cadence):
                Lead.objects.filter(pk=self.lead.pk).update(
                    ne_plus_contacter=False)
                self.lead.refresh_from_db()
                etape = self._touche(cadence=cadence, canal=canal)
                resp = self._repondre(etape)
                self.assertEqual(resp.status_code, 200, resp.data)
                self.lead.refresh_from_db()
                self.assertTrue(self.lead.ne_plus_contacter)
                self.assertEqual(self._ouvertes(), [])


#: L5S-011/L5S-038 — ce que CHAQUE pose d'étape fait sur une fiche « ne plus
#: contacter » : toutes refusent, sauf le rappel que le client demande.
POSES_SUR_UN_OPPOSE = {
    '_poser_etape_de_filet': 'refuse',
    '_poser_etape_visite': 'refuse',
    'initialiser_plan_relance': 'refuse',
    'poser_touche_signal': 'refuse',
    '_poser_touche_rappel_demande': 'pose',  # D-APUB-1 : le client le demande
    '_poser_etape_passation': 'refuse',
    'assurer_prochaine_etape_apres_succes': 'refuse',
}


def _appels_de_pose(user):
    """Les sept poses, chacune appelée avec un minimum d'arguments valides."""
    from apps.crm import cadence_filet, cadence_plan, cadence_signaux
    from apps.crm.cadence_reponses import _poser_etape_passation

    return {
        '_poser_etape_de_filet': lambda lead: (
            cadence_filet._poser_etape_de_filet(
                lead, note='Essai', libelle='Étape d\'essai',
                canal=RelanceEtape.Canal.APPEL, vise=MERCREDI)),
        '_poser_etape_visite': lambda lead: (
            cadence_filet._poser_etape_visite(
                lead, cle=cadence_filet.CLE_PLANIFIER,
                ordre=cadence_filet.VISITE_ORDRE_FILET,
                quand=MERCREDI.date() + datetime.timedelta(days=1))),
        'initialiser_plan_relance': lambda lead: (
            cadence_plan.initialiser_plan_relance(
                lead, user, cadence='contact')),
        'poser_touche_signal': lambda lead: (
            cadence_signaux.poser_touche_signal(
                lead, cadence_signaux.SIGNAL_QUESTIONNAIRE)),
        '_poser_touche_rappel_demande': lambda lead: (
            cadence_signaux._poser_touche_rappel_demande(lead)),
        '_poser_etape_passation': _poser_etape_passation,
        'assurer_prochaine_etape_apres_succes': lambda lead: (
            cadence_filet.assurer_prochaine_etape_apres_succes(lead, user)),
    }


class PosesSurUnOpposeTests(_Base):
    """L5S-011 — quelles poses d'étape vérifient « ne plus contacter »."""

    slug = 'cad5-poses'

    def _resultat(self, appel, *, oppose):
        lead = Lead.objects.create(
            company=self.company, nom='Essai suivi 001', owner=self.acteur,
            stage=stages.CONTACTED, ne_plus_contacter=oppose)
        appel(lead)
        posee = lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).exists()
        return 'pose' if posee else 'refuse'

    def test_temoin_chaque_appel_pose_sur_une_fiche_sans_opposition(self):
        """Sans quoi un « refuse » pourrait venir d'un appel mal formé."""
        appels = _appels_de_pose(self.acteur)
        self.assertEqual(set(appels), set(POSES_SUR_UN_OPPOSE))
        for nom, appel in appels.items():
            with self.subTest(pose=nom):
                self.assertEqual(self._resultat(appel, oppose=False), 'pose')

    def test_seul_le_rappel_demande_par_le_client_reste_pose(self):
        resultats = {
            nom: self._resultat(appel, oppose=True)
            for nom, appel in _appels_de_pose(self.acteur).items()}
        self.assertEqual(resultats, POSES_SUR_UN_OPPOSE)


class RefusNommeTests(_Base):
    slug = 'cad5-refus'

    def test_whatsapp_d_une_touche_annulee_est_refuse(self):
        # ACVI44 — une touche annulée par le STOP ne se rend plus ; l'accusé, si.
        from apps.crm.cadence_reponses import repondre_ne_plus_contacter
        from apps.crm.cadence_signaux import notifier_signal_lecture
        from apps.notifications.models import Notification

        t1, t2 = self._touche(ordre=1), self._touche(ordre=2)
        repondre_ne_plus_contacter(t1, self.acteur)
        t2.refresh_from_db()
        self.assertEqual(t2.statut, RelanceEtape.Statut.ANNULEE)
        avant = LeadActivity.objects.filter(lead=self.lead).count()

        url = f'/api/django/crm/relance-etapes/{t2.pk}'
        resp = self.api.post(f'{url}/whatsapp/', {}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('ne plus contacter', str(resp.data))
        self.assertEqual(self.api.get(f'{url}/message/').status_code, 409)
        self.assertEqual(
            self.api.get(f'{url}/message/?cle=stop_contact').status_code, 200)
        self.assertEqual(
            LeadActivity.objects.filter(lead=self.lead).count(), avant)
        t2.refresh_from_db()
        self.assertEqual(t2.statut, RelanceEtape.Statut.ANNULEE)

        self.lead.refresh_from_db()
        Notification.objects.all().delete()
        notifier_signal_lecture('DEV-1', self.lead)
        self.assertFalse(Notification.objects.filter(body__contains='wa.me').exists())

    def test_les_builders_ne_rendent_aucun_lien_a_un_oppose(self):
        """ACVI111 (D-ACVI-7) — les trois builders refusent eux-mêmes le lien
        wa.me d'un lead opposé (textes inchangés) ; l'accusé `stop_contact`
        garde le sien ; un lead normal garde ses liens."""
        from django.test import RequestFactory
        from django.utils import timezone

        from apps.crm.cadence_messages import message_pour_etape, message_visite_pour_lead
        from apps.crm.models import Appointment
        from apps.crm.visites_rdv import build_appointment_confirmation_whatsapp

        touche = self._touche(canal=RelanceEtape.Canal.WHATSAPP)
        rdv = Appointment.objects.create(
            company=self.company, lead=self.lead,
            scheduled_at=timezone.now() + datetime.timedelta(days=2))
        requete = RequestFactory().get('/')

        def rendus():
            self.lead.refresh_from_db()
            touche.refresh_from_db()
            rdv.refresh_from_db()
            return (message_pour_etape(touche, user=self.acteur),
                    message_visite_pour_lead(self.lead, 'visite_confirmation', user=self.acteur),
                    build_appointment_confirmation_whatsapp(requete, rdv))

        etape, visite, confirmation = rendus()
        self.assertIsNotNone(etape['wa_url'])
        self.assertIsNotNone(visite['wa_url_fr'])
        self.assertIsNotNone(confirmation[1])
        Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)
        etape_o, visite_o, confirmation_o = rendus()
        self.assertIsNone(etape_o['wa_url'])
        self.assertEqual(etape_o['message'], etape['message'])
        self.assertIsNone(visite_o['wa_url_fr'])
        self.assertIsNone(visite_o['wa_url_darija'])
        self.assertEqual(visite_o['corps_fr'], visite['corps_fr'])
        self.assertIsNone(confirmation_o[1])
        self.assertEqual(confirmation_o[0], confirmation[0])
        self.assertIsNotNone(message_pour_etape(touche, user=self.acteur, cle='stop_contact')['wa_url'])

    def test_une_reponse_inconnue_nomme_le_champ(self):
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{self._touche().pk}/fait/',
            {'reponse': 'arretez'}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('reponse', resp.data['erreurs'])
        self.assertIn('arretez', resp.data['erreurs']['reponse'])

    def test_une_touche_deja_traitee_est_refusee(self):
        etape = self._touche()
        RelanceEtape.objects.filter(pk=etape.pk).update(
            statut=RelanceEtape.Statut.FAIT)
        resp = self._repondre(etape)
        self.assertEqual(resp.status_code, 409)
        # SUIVI E8 (30/09/2026) — le refus NOMME la touche déjà traitée
        # (`etape`), même quand le corps porte une réponse : c'est la ligne
        # qu'il faut recharger, pas la réponse qu'il faut changer.
        self.assertIn('etape', resp.data['erreurs'])
        self.assertNotIn('reponse', resp.data['erreurs'])
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.ne_plus_contacter)


class ContratPartageTests(_Base):
    slug = 'cad5-contrat'

    def test_la_reponse_du_fait_a_la_forme_du_contrat(self):
        resp = self._repondre(self._touche())
        self.assertEqual(resp.status_code, 200, resp.data)
        attendu = set(_contrat('relance_etape_v2')['exemple']['results'][0])
        self.assertEqual(set(resp.data) - CLES_DU_GESTE, attendu)
        self.assertIsNone(resp.data['prochaine_touche'])

    def test_l_accuse_stop_contact_est_propose_a_la_forme_du_contrat(self):
        etape = self._touche()
        self._repondre(etape)
        resp = self.api.get(
            f'/api/django/crm/relance-etapes/{etape.pk}/message/',
            {'cle': 'stop_contact'})
        self.assertEqual(resp.status_code, 200, resp.data)
        attendu = set(_contrat('relance_etape_message')['exemple'])
        self.assertEqual(set(resp.data), attendu)
        self.assertIn('je ne vous rappellerai plus', resp.data['message'])
        self.assertTrue(resp.data['wa_url'])

    def test_un_texte_de_reponse_inconnu_nomme_le_champ(self):
        resp = self.api.get(
            f'/api/django/crm/relance-etapes/{self._touche().pk}/message/',
            {'cle': 'offre_reda'})
        self.assertEqual(resp.status_code, 400)
        self.assertIn('cle', resp.data['erreurs'])


class VeilleSurLaFicheExempleTests(SocleExemple):
    """L5S-038 — la fiche d'exemple garde son plan de réveil.

    ``peut_contacter`` la refuse, mais la veille longue arrête la cadence
    PUIS pose le réveil : refuser là laisserait la fiche sans aucune étape."""

    def setUp(self):
        gel = frozen(MERCREDI)
        gel.start()
        self.addCleanup(gel.stop)
        super().setUp()

    def test_la_veille_a_quarante_jours_pose_les_touches_de_reveil(self):
        lead = self.creer()

        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{self.etape.pk}/reporter/',
            {'mode': 'veille', 'rappel_le': (
                MERCREDI.date() + datetime.timedelta(days=40)).isoformat()},
            format='json')

        self.assertEqual(resp.status_code, 200, resp.data)
        ouvertes = RelanceEtape.objects.filter(
            lead=lead, statut=RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(
            sorted(ouvertes.values_list('cadence', flat=True)),
            ['reveil', 'reveil'])


class GestesSurLaFicheExempleTests(SocleExemple):
    """L5S-237 — « Question de prix » et « Rappel convenu » montrent sur la
    fiche d'exemple le même parcours que sur une vraie fiche : l'étape
    suivante et la note, sans aucun envoi."""

    def setUp(self):
        gel = frozen(MERCREDI)
        gel.start()
        self.addCleanup(gel.stop)
        super().setUp()
        self.creer()

    def _fait(self, corps, **touche):
        RelanceEtape.objects.filter(pk=self.etape.pk).update(**touche)
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{self.etape.pk}/fait/',
            corps, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(mail.outbox, [])

    def _ouverte_et_note(self, debut_note):
        ouverte = RelanceEtape.objects.get(
            lead=self.lead, statut=RelanceEtape.Statut.A_FAIRE)
        note = LeadActivity.objects.get(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith=debut_note)
        self.assertIsNone(note.user)
        return ouverte

    def test_question_de_prix_pose_l_appel_et_la_note(self):
        self._fait({'reponse': 'question_prix'}, cadence='apres_devis')

        ouverte = self._ouverte_et_note('Suivi de proposition en pause')
        self.assertEqual(ouverte.libelle, QUESTION_PRIX_LIBELLE)

    def test_rappel_convenu_pose_l_appel_a_la_date_et_la_note(self):
        jour = MERCREDI.date() + datetime.timedelta(days=5)

        self._fait({'outcome': 'rappel', 'rappel_le': jour.isoformat()},
                   cadence='contact', ordre=99)

        ouverte = self._ouverte_et_note('Créneau convenu avec le client')
        self.assertEqual(
            (ouverte.cle, ouverte.due_date),
            (cadence_config.CLE_RAPPEL_CONVENU, jour))
