"""RLC1 — Annuler une touche « Fait »/« Sautée » traitée par erreur (< 24 h).

Relevé fondateur du 08/09/2026 : « une touche "Fait" par erreur ne se défait
pas ». Ce fichier prouve les trois moitiés de la réponse :

  * ce qui SE DÉFAIT — la touche revient à faire à SON échéance d'origine, les
    touches retirées du plan par l'arrêt de cadence repartent, l'étape que
    l'issue avait programmée disparaît, l'avance NEW → Contacté est défaite ;
  * ce qui NE SE DÉFAIT PAS — refus MOTIVÉ nommant le champ fautif (passé
    24 h, touche jamais traitée, devis parti, lead signé) ;
  * l'ISOLATION société — une touche d'une autre société est introuvable,
    jamais annulable.
"""
import datetime
import json
import pathlib

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework import serializers
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.models import (
    EquipeCommerciale, Lead, LeadActivity, RelanceEtape)
from apps.crm.cadence_touche import (
    ANNULATION_TOUCHE_HEURES,
    CORPS_ANNULATION_AVANCE,
    AnnulationToucheInterdite,
    AnnulationToucheRefusee,
    annuler_touche_relance,
    marquer_etape_relance,
)
from apps.crm.cadence_filet import retirer_chaine_apres_acceptation
from apps.crm.cadence_plan import initialiser_plan_relance
from apps.crm.cadence_reperes import (
    FILET_JOINT_LIBELLE,
    LIBELLE_CONFIRMER_SIGNATURE,
    LIBELLE_RELANCE_ACOMPTE,
)
from apps.crm.serializers_cadence import RelanceEtapeSerializer
from apps.crm.tests_cockpit_controle import GEL, _jour
from apps.crm.tests_cockpit_controle import _Base as _BaseControle
from apps.parametres.models import CompanyProfile

User = get_user_model()

#: Cadence RÉTRODATÉE : la matérialisation réactive pose alors toutes les
#: touches échues du gabarit — l'état qu'il faut pour voir un ARRÊT de cadence
#: en retirer plusieurs d'un coup. Ancrée à midi, heure de Casablanca (jamais
#: un `now()` UTC, qui basculerait de jour une heure par nuit).
LUNDI_PASSE = datetime.datetime(2026, 9, 7, 12, 0, tzinfo=horaires.CASABLANCA)


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


class _Base(TestCase):
    slug = 'rlc1'
    depart = LUNDI_PASSE

    def setUp(self):
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Prospect', owner=self.acteur)
        self.etapes = initialiser_plan_relance(
            self.lead, self.acteur, depart=self.depart, cadence='contact')
        self.assertTrue(self.etapes, "le gabarit de contact doit poser des touches")

    def _api(self, user=None):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user or self.acteur)}'))
        return api

    def _ligne(self, etape):
        """L5S-058 — le champ servi pour cette touche, lu dans la liste de
        toutes les touches de sa fiche."""
        lignes = RelanceEtapeSerializer(
            RelanceEtape.objects.filter(lead_id=etape.lead_id)
            .select_related('lead'), many=True).data
        return next(x for x in lignes if x['id'] == etape.pk)['annulation']

    def _assert_ligne_refuse(self, etape, message):
        self.assertEqual(self._ligne(etape), {
            'possible': False, 'motif': message, 'jusqu_a': None})

    def _ouvertes(self):
        return self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).count()


class ToucheNeeDeLIssueTests(_Base):
    """Ce que la clôture a fait NAÎTRE repart avec elle."""

    slug = 'rlc1-nee'
    #: Départ à VENIR : une seule touche est matérialisée, et c'est l'issue
    #: saisie qui fait naître la suivante (cadence réactive CKP2) — l'état
    #: exact où « la touche née de cette issue » est identifiable.
    depart = datetime.datetime(2099, 1, 4, 12, 0, tzinfo=horaires.CASABLANCA)

    def test_la_touche_revient_a_faire_a_son_echeance_dorigine(self):
        etape = self.etapes[0]
        due_at, due_date = etape.due_at, etape.due_date
        total_avant = self.lead.relance_etapes.count()
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        self.assertGreater(
            self.lead.relance_etapes.count(), total_avant,
            "l'issue « pas de réponse » doit faire naître la touche suivante")

        annuler_touche_relance(etape, self.acteur)

        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(etape.due_at, due_at)
        self.assertEqual(etape.due_date, due_date)
        self.assertIsNone(etape.traite_par)
        self.assertIsNone(etape.traite_le)
        self.assertEqual(etape.note, '')
        # L'étape programmée par l'issue a été retirée : le plan retrouve
        # exactement le nombre de lignes qu'il portait avant la clôture.
        self.assertEqual(self.lead.relance_etapes.count(), total_avant)

    def test_lannulation_est_journalisee_en_note_systeme_nommant_lauteur(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        activites_avant = self.lead.activites.count()

        annuler_touche_relance(etape, self.acteur)

        self.assertEqual(
            self.lead.activites.count(), activites_avant + 1,
            "l'annulation ajoute UNE note, et n'efface aucune ligne existante")
        note = self.lead.activites.order_by('-created_at', '-pk').first()
        self.assertEqual(note.kind, LeadActivity.Kind.NOTE)
        # Geste du moteur tracé : l'auteur vit dans le TEXTE, jamais en acteur
        # de l'activité (sans quoi une annulation compterait comme un contact).
        self.assertIsNone(note.user)
        self.assertIn('Annulation par', note.body)
        self.assertIn(self.acteur.username, note.body)

    def test_lannulation_nomme_lauteur_par_son_nom_complet(self):
        User.objects.filter(pk=self.acteur.pk).update(
            first_name='Meryem', last_name='Alaoui')
        self.acteur.refresh_from_db()
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        annuler_touche_relance(etape, self.acteur)
        note = self.lead.activites.order_by('-created_at', '-pk').first()
        self.assertIn('Annulation par Meryem Alaoui :', note.body)
        self.assertNotIn(self.acteur.username, note.body)

    def test_une_touche_sautee_sannule_aussi(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.SAUTEE, note='doublon')

        annuler_touche_relance(etape, self.acteur)

        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(etape.note, '')

    def test_letape_nee_deja_traitee_bloque_lannulation(self):
        """L5S-009 — 409 sur ``statut``."""
        etape = self.etapes[0]
        avant = list(self.lead.relance_etapes.values_list('pk', flat=True))
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        nee = self.lead.relance_etapes.exclude(pk__in=avant).get()
        marquer_etape_relance(nee, self.acteur, RelanceEtape.Statut.SAUTEE)

        resp = self._api().post(
            f'/api/django/crm/relance-etapes/{etape.pk}/annuler/', {},
            format='json')

        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(list(resp.data['erreurs']), ['statut'])
        self.assertIn('a déjà été traitée', resp.data['erreurs']['statut'])
        self._assert_ligne_refuse(etape, resp.data['erreurs']['statut'])
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)


class ArretDeCadenceDefaitTests(_Base):
    """Les touches retirées par l'ARRÊT de cadence repartent, et l'avance
    NEW → Contacté qu'aucune autre réponse ne confirme est défaite."""

    slug = 'rlc1-arret'

    def test_les_touches_annulees_par_larret_repartent_et_letape_recule(self):
        etape = self.etapes[0]
        ouvertes_avant = self._ouvertes()
        self.assertGreater(
            ouvertes_avant, 1,
            'la cadence rétrodatée doit porter plusieurs touches ouvertes')
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.NEW)

        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='joint')
        self.assertEqual(
            self.lead.relance_etapes.filter(
                statut=RelanceEtape.Statut.ANNULEE).count(),
            ouvertes_avant - 1,
            "« joint » arrête la cadence : les autres touches sont annulées")
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.CONTACTED)
        filets = self.lead.relance_etapes.filter(
            cadence='generique', statut=RelanceEtape.Statut.A_FAIRE)
        self.assertTrue(filets.exists(), 'le filet « client joint » est posé')

        annuler_touche_relance(etape, self.acteur)

        self.assertEqual(
            self.lead.relance_etapes.filter(
                statut=RelanceEtape.Statut.ANNULEE).count(), 0)
        self.assertEqual(self._ouvertes(), ouvertes_avant)
        self.assertFalse(
            filets.exists(),
            "l'étape de filet posée par cette issue est retirée")
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.NEW)

    def test_la_ligne_du_retour_d_etape_porte_le_texte_fige(self):
        """La fiche reconnaît ce texte sur des lignes déjà en base : le
        changer ferait compter un retour annulé comme un vrai passage."""
        self.assertEqual(
            CORPS_ANNULATION_AVANCE,
            'annulation d’un geste — avance automatique défaite')
        marquer_etape_relance(
            self.etapes[0], self.acteur, RelanceEtape.Statut.FAIT,
            outcome='joint')
        annuler_touche_relance(self.etapes[0], self.acteur)
        ligne = self.lead.activites.filter(field='stage').latest('pk')
        self.assertEqual(
            (ligne.body, ligne.new_value),
            (CORPS_ANNULATION_AVANCE, stages.STAGE_LABELS[stages.NEW]))

    def test_lavance_detape_tient_si_une_autre_reponse_la_confirme(self):
        """« annulée si aucune AUTRE réponse ne l'a confirmée » : un « joint »
        journalisé ailleurs, hier, garde le lead à Contacté — l'annulation de la
        touche ne va pas effacer un fait vrai."""
        lead = Lead.objects.create(
            company=self.company, nom='Déjà joint', owner=self.acteur)
        autre = LeadActivity.objects.create(
            company=self.company, lead=lead, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, outcome='joint',
            body='Appel journalisé à la main — client joint.')
        # Fixture : cette réponse date d'HIER (hors de toute fenêtre de clôture)
        # et l'état du plan repart de zéro — le filet posé par le récepteur
        # MRY9 n'est pas le sujet de ce test, et l'étape est remise à NEW pour
        # que la touche ci-dessous produise bien l'avance qu'on veut voir TENIR.
        LeadActivity.objects.filter(pk=autre.pk).update(
            created_at=timezone.now() - datetime.timedelta(days=1))
        lead.relance_etapes.all().delete()
        Lead.objects.filter(pk=lead.pk).update(stage=stages.NEW)
        lead.refresh_from_db()
        etapes = initialiser_plan_relance(
            lead, self.acteur, depart=self.depart, cadence='contact')
        etape = etapes[0]

        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='joint')
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.CONTACTED)

        annuler_touche_relance(etape, self.acteur)

        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.A_FAIRE)
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.CONTACTED)


class RefusMotiveTests(_Base):
    """Ce qui ne se défait plus le dit, en nommant le champ fautif."""

    slug = 'rlc1-refus'

    def _assert_409(self, etape, champ, message):
        """L5S-009 — la route rend ce refus en 409, sur le même champ."""
        resp = self._api().post(
            f'/api/django/crm/relance-etapes/{etape.pk}/annuler/', {},
            format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['erreurs'], {champ: message})
        self._assert_ligne_refuse(etape, message)

    def _faite(self, outcome='non_joint'):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome=outcome)
        return etape

    def _assert_refus(self, etape, champ, fragment):
        statut = RelanceEtape.objects.get(pk=etape.pk).statut
        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(capture.exception.champ, champ)
        self.assertIn(fragment, capture.exception.message)
        self._assert_409(etape, champ, capture.exception.message)
        self.assertEqual(
            RelanceEtape.objects.get(pk=etape.pk).statut, statut)

    def test_sans_horodatage_la_touche_ne_sannule_pas(self):
        """L5S-009 — 409 sur ``traite_le``."""
        etape = self._faite()
        RelanceEtape.objects.filter(pk=etape.pk).update(traite_le=None)
        etape.refresh_from_db()
        self._assert_refus(etape, 'traite_le', "pas d'horodatage")

    def test_un_lead_ne_plus_contacter_ne_rouvre_plus_ses_touches(self):
        """L5S-009 — 409 sur ``lead``."""
        etape = self._faite()
        Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)
        self._assert_refus(etape, 'lead', 'Ne plus contacter')

    def test_un_dossier_parti_au_froid_ne_se_rouvre_pas(self):
        """L5S-009 — 409 sur ``statut`` : la dernière touche clôt la cadence."""
        derniere = None
        while True:
            suivante = self.lead.relance_etapes.filter(
                cadence='contact',
                statut=RelanceEtape.Statut.A_FAIRE).order_by('ordre').first()
            if suivante is None:
                break
            derniere = suivante
            marquer_etape_relance(
                suivante, self.acteur, RelanceEtape.Statut.FAIT,
                outcome='non_joint')
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        self._assert_refus(derniere, 'statut', 'parti au froid')

    def test_un_lead_dont_letape_a_change_depuis_refuse(self):
        """L5S-009 — 409 sur ``lead`` : « joint » a avancé la fiche, puis elle
        a bougé ailleurs."""
        etape = self._faite('joint')
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.CONTACTED)
        Lead.objects.filter(pk=self.lead.pk).update(stage=stages.QUOTE_SENT)
        self._assert_refus(etape, 'lead', "L'étape du lead a changé depuis")

    def test_constat_douzieme_refus_statut_relu_sous_verrou(self):
        """L5S-009 — constat : un DOUZIÈME point de refus existe dans le code.
        Le statut est relu sous verrou (deux annulations simultanées) : même
        champ ``statut`` et même phrase que « jamais traitée »."""
        etape = self._faite()
        RelanceEtape.objects.filter(pk=etape.pk).update(
            statut=RelanceEtape.Statut.A_FAIRE)
        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(capture.exception.champ, 'statut')
        self.assertIn("n'a pas été traitée", capture.exception.message)

    def test_lead_archive_refuse(self):
        """ACVI40 — un lead archivé garde sa touche faite."""
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        Lead.objects.filter(pk=etape.lead_id).update(is_archived=True)
        etape = RelanceEtape.objects.select_related('lead').get(pk=etape.pk)

        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(capture.exception.champ, 'lead')
        self.assertIn('archivé', capture.exception.message)
        self._assert_409(etape, 'lead', capture.exception.message)
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)

    def test_une_touche_jamais_traitee_na_rien_a_annuler(self):
        etape = self.etapes[0]
        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(capture.exception.champ, 'statut')
        self.assertIn("n'a pas été traitée", capture.exception.message)
        self._assert_409(etape, 'statut', capture.exception.message)

    def test_passe_24h_la_touche_ne_sannule_plus(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        RelanceEtape.objects.filter(pk=etape.pk).update(
            traite_le=timezone.now() - datetime.timedelta(
                hours=ANNULATION_TOUCHE_HEURES, minutes=1))
        etape.refresh_from_db()

        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(capture.exception.champ, 'traite_le')
        self.assertIn(str(ANNULATION_TOUCHE_HEURES), capture.exception.message)
        self.assertIn("ne s'annule plus", capture.exception.message)
        self._assert_409(etape, 'traite_le', capture.exception.message)
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)

    def test_un_lead_signe_ne_rouvre_plus_ses_touches(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        Lead.objects.filter(pk=self.lead.pk).update(stage=stages.SIGNED)

        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(capture.exception.champ, 'lead')
        self.assertIn('Ce lead est signé', capture.exception.message)
        self._assert_409(etape, 'lead', capture.exception.message)

    def test_un_lead_perdu_ne_rouvre_plus_ses_touches(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        Lead.objects.filter(pk=self.lead.pk).update(perdu=True)

        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(etape, self.acteur)
        self.assertEqual(capture.exception.champ, 'lead')
        self.assertIn('marqué perdu', capture.exception.message)
        self._assert_409(etape, 'lead', capture.exception.message)

    def test_lenvoi_du_devis_ne_se_defait_pas(self):
        """La touche « préparer et envoyer le devis » cochée place le lead à
        « Devis envoyé » (QJ-FUNNEL) : cet effet-là est irréversible ici."""
        envoi = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='generique',
            ordre=1, canal=RelanceEtape.Canal.APPEL,
            libelle=FILET_JOINT_LIBELLE,
            due_at=self.depart,
            due_date=self.depart.astimezone(horaires.CASABLANCA).date())
        marquer_etape_relance(envoi, self.acteur, RelanceEtape.Statut.FAIT)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.QUOTE_SENT)

        with self.assertRaises(AnnulationToucheRefusee) as capture:
            annuler_touche_relance(envoi, self.acteur)
        self.assertEqual(capture.exception.champ, 'statut')
        self.assertIn("acté l'envoi du devis", capture.exception.message)
        self._assert_409(envoi, 'statut', capture.exception.message)
        envoi.refresh_from_db()
        self.assertEqual(envoi.statut, RelanceEtape.Statut.FAIT)


class LigneAnnulationTests(_Base):
    """L5S-058 — la ligne dit d'avance ce que fera « Annuler »."""

    slug = 'rlc1-ligne'

    def test_la_ligne_annonce_lannulation_possible_et_son_terme(self):
        etape = self.etapes[0]
        resp = self._api().post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            {'outcome': 'joint'}, format='json')

        self.assertEqual(resp.status_code, 200, resp.data)
        etape.refresh_from_db()
        attendu = {
            'possible': True, 'motif': '',
            'jusqu_a': serializers.DateTimeField().to_representation(
                etape.traite_le + datetime.timedelta(
                    hours=ANNULATION_TOUCHE_HEURES))}
        self.assertEqual(resp.data['annulation'], attendu)
        self.assertEqual(self._ligne(etape), attendu)

    def _fiches_traitees(self, nombre):
        for i in range(nombre):
            lead = Lead.objects.create(
                company=self.company, nom=f'Essai suivi {i:03d}',
                owner=self.acteur)
            etape = initialiser_plan_relance(
                lead, self.acteur, depart=self.depart, cadence='contact')[0]
            marquer_etape_relance(
                etape, self.acteur, RelanceEtape.Statut.FAIT,
                outcome='non_joint')

    def _requetes(self):
        etapes = list(RelanceEtape.objects.filter(
            company=self.company, statut=RelanceEtape.Statut.FAIT,
        ).select_related('lead', 'lead__owner', 'devis', 'traite_par'))
        with CaptureQueriesContext(connection) as capture:
            lignes = RelanceEtapeSerializer(etapes, many=True).data
        self.assertTrue(all(x['annulation']['possible'] for x in lignes))
        return len(lignes), len(capture)

    def test_vingt_lignes_traitees_ne_coutent_pas_une_requete_de_plus(self):
        self._fiches_traitees(1)
        une, requetes = self._requetes()
        self._fiches_traitees(19)
        self.assertEqual((une, *self._requetes()), (1, 20, requetes))


class CinqAnnulationsTests(_Base):
    """L5S-059 — cinq gestes de suite, cinq « Annuler » en sens inverse, puis
    deux gestes sur la même fiche."""

    slug = 'rlc1-cinq'
    GESTES = (
        (RelanceEtape.Statut.FAIT, 'non_joint'),
        (RelanceEtape.Statut.FAIT, 'joint'),
        (RelanceEtape.Statut.FAIT, 'interesse'),
        (RelanceEtape.Statut.SAUTEE, ''),
        (RelanceEtape.Statut.FAIT, 'visite_acceptee'),
    )

    def _fiche(self, rang):
        lead = Lead.objects.create(
            company=self.company, nom=f'Essai suivi {rang:03d}',
            owner=self.acteur)
        initialiser_plan_relance(
            lead, self.acteur, depart=self.depart, cadence='contact')
        return lead

    def _photo(self, lead):
        """Ce qu'une annulation doit rendre : la fiche et toutes ses étapes.
        Constat : la note n'est pas comparée — le geste écrase la note de pose
        d'une étape, et « Annuler » la laisse vide."""
        lead.refresh_from_db()
        return (lead.stage, lead.relance_date, {
            e.pk: (e.statut, e.due_at, e.due_date, e.traite_le)
            for e in lead.relance_etapes.all()})

    def _geste(self, lead, statut, outcome):
        etape = lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).order_by('due_at', 'ordre')[0]
        marquer_etape_relance(etape, self.acteur, statut, outcome=outcome)
        return etape.pk

    def _annuler(self, pk):
        annuler_touche_relance(
            RelanceEtape.objects.select_related('lead').get(pk=pk),
            self.acteur)

    def test_cinq_gestes_sur_cinq_fiches_se_defont_en_sens_inverse(self):
        fiches = [self._fiche(i) for i in range(len(self.GESTES))]
        avant = [self._photo(f) for f in fiches]
        faites = [self._geste(f, *g) for f, g in zip(fiches, self.GESTES)]
        apres = [self._photo(f) for f in fiches]

        for rang in reversed(range(len(fiches))):
            self._annuler(faites[rang])
            self.assertEqual(self._photo(fiches[rang]), avant[rang], rang)
            # Les fiches pas encore annulées ne bougent pas.
            self.assertEqual(
                [self._photo(f) for f in fiches[:rang]], apres[:rang])
        self.assertEqual([self._photo(f) for f in fiches], avant)

    def _deux_gestes(self, rang, premier, second):
        lead = self._fiche(rang)
        photos = [self._photo(lead)]
        un = self._geste(lead, *premier)
        photos.append(self._photo(lead))
        deux = self._geste(lead, *second)
        self._annuler(deux)
        self.assertEqual(self._photo(lead), photos[1], (premier, second))
        self._annuler(un)
        self.assertEqual(self._photo(lead), photos[0], (premier, second))

    def test_deux_gestes_sur_la_meme_fiche(self):
        seconds = self.GESTES[:4]
        for rang, second in enumerate(seconds):
            self._deux_gestes(rang, self.GESTES[0], second)
        self._deux_gestes(len(seconds), self.GESTES[1], self.GESTES[3])


class CinqAnnulationsAVenirTests(CinqAnnulationsTests):
    """Même scénario, départ à venir : chaque geste fait NAÎTRE sa suite."""

    slug = 'rlc1-cinq-nee'
    depart = ToucheNeeDeLIssueTests.depart

    def test_le_premier_geste_attend_le_second(self):
        """Le seul refus attendu : « déjà traitée » (un des onze)."""
        lead = self._fiche(0)
        un = self._geste(lead, *self.GESTES[0])
        self._geste(lead, *self.GESTES[0])
        with self.assertRaises(AnnulationToucheRefusee) as capture:
            self._annuler(un)
        self.assertIn('a déjà été traitée', capture.exception.message)


class ResteApresAnnulationTests(_Base):
    """L5S-060 — ni issue sur l'étape rouverte, ni étape retirée sans date."""

    slug = 'rlc1-reste'

    def _chaine(self):
        return [RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='generique',
            ordre=rang, canal='appel', libelle=libelle,
            due_date=LUNDI_PASSE.date(), due_at=LUNDI_PASSE)
            for rang, libelle in enumerate(
                (LIBELLE_CONFIRMER_SIGNATURE, LIBELLE_RELANCE_ACOMPTE), 1)]

    def test_letape_rouverte_ne_garde_pas_son_issue(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')

        annuler_touche_relance(etape, self.acteur)

        etape.refresh_from_db()
        self.assertEqual(etape.outcome, '')

    def test_le_controle_ne_compte_plus_le_client_joint(self):
        """« Joint » puis « Annuler » : la cohorte du contrôle revient à 0."""
        from apps.crm.controle_suivi import controle_suivi

        def joints():
            return sum(ligne['joints_14j'] for ligne in controle_suivi(
                self.company, self.acteur)['cohorte_hebdo'])

        etape = self.etapes[0]
        avant = joints()
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='joint')
        self.assertEqual(joints(), avant + 1)

        annuler_touche_relance(etape, self.acteur)

        self.assertEqual(joints(), avant)
        # La ligne d'historique reste, sans son issue.
        self.assertEqual(self.lead.activites.filter(outcome='joint').count(), 0)

    def test_les_etapes_retirees_sont_datees_et_restent_retirees(self):
        chaine = self._chaine()
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        avant = timezone.now()

        self.assertEqual(
            retirer_chaine_apres_acceptation(self.lead.pk, self.company), 2)
        # Annuler un AUTRE geste de la même minute ne les rouvre pas.
        annuler_touche_relance(etape, self.acteur)

        for retiree in chaine:
            retiree.refresh_from_db()
            self.assertEqual(retiree.statut, RelanceEtape.Statut.ANNULEE)
            self.assertGreaterEqual(retiree.traite_le, avant)


class QuiPeutAnnulerTests(_Base):
    """L5S-289 (D-SUIVI-19) — « Annuler » un geste : son auteur ou son
    responsable, personne d'autre. Remplace l'état figé par L5S-268 (un
    collègue de la même société annulait le geste d'un autre)."""

    slug = 'rlc1-qui'
    PHRASE = ("Ce geste a été fait par quelqu'un d'autre : seuls son auteur "
              "et son responsable peuvent l'annuler.")

    def _compte(self, nom, role='responsable', company=None, **champs):
        return User.objects.create_user(
            username=f'{self.slug}-{nom}', password='x', role_legacy=role,
            company=company or self.company, **champs)

    def _url(self, etape):
        return f'/api/django/crm/relance-etapes/{etape.pk}/annuler/'

    def _geste(self, auteur=None):
        etape = RelanceEtape.objects.select_related('lead').get(
            pk=self.etapes[0].pk)
        marquer_etape_relance(
            etape, auteur or self.acteur, RelanceEtape.Statut.FAIT,
            outcome='non_joint')
        return etape

    def _annule(self, compte, etape):
        return self._api(compte).post(self._url(etape), {}, format='json')

    def _ligne_servie(self, compte, etape):
        """Le champ ``annulation`` de la ligne, lu par la route, pour ce compte."""
        jour = timezone.localdate()
        resp = self._api(compte).get(
            '/api/django/crm/relance-etapes/suivi/', {
                'date_debut': (LUNDI_PASSE.date()).isoformat(),
                'date_fin': (LUNDI_PASSE.date()
                             + datetime.timedelta(days=30)).isoformat()})
        self.assertEqual(resp.status_code, 200, (jour, resp.data))
        lignes = resp.data['results'] if isinstance(resp.data, dict) else resp.data
        return next(x for x in lignes if x['id'] == etape.pk)['annulation']

    def test_annuler_auteur_responsable_collegue_autre_societe(self):
        chef = self._compte('chef')
        chef_equipe = self._compte('chef-equipe')
        direction = self._compte('direction', role='admin')
        collegue = self._compte('collegue', supervisor=chef)
        type(self.acteur).objects.filter(pk=self.acteur.pk).update(
            supervisor=chef)
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Équipe essai', responsable=chef_equipe)
        equipe.membres.add(self.acteur, collegue)
        intruse = self._compte(
            'intruse', company=_company(f'{self.slug}-autre'))

        # Le collègue de la même équipe : refusé, et le refus dit pourquoi.
        etape = self._geste()
        resp = self._annule(collegue, etape)
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(resp.data, {'erreurs': {'traite_par': self.PHRASE}})
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)
        self.assertFalse(self.lead.activites.filter(
            body__startswith='Annulation par').exists())
        # La ligne l'annonce d'avance, à lui seul.
        self.assertEqual(self._ligne_servie(collegue, etape), {
            'possible': False, 'motif': self.PHRASE, 'jusqu_a': None})
        self.assertTrue(self._ligne_servie(self.acteur, etape)['possible'])
        self.assertTrue(self._ligne_servie(chef, etape)['possible'])

        # Une autre société : introuvable.
        self.assertEqual(self._annule(intruse, etape).status_code, 404)

        # Son responsable (hiérarchie, équipe, Direction) puis l'auteur.
        for compte in (chef, chef_equipe, direction, self.acteur):
            with self.subTest(compte=compte.username):
                resp = self._annule(compte, etape)
                self.assertEqual(resp.status_code, 200, resp.data)
                self.assertEqual(
                    resp.data['statut'], RelanceEtape.Statut.A_FAIRE)
                note = self.lead.activites.order_by(
                    '-created_at', '-pk').first()
                self.assertIn(
                    f'Annulation par {compte.username} :', note.body)
                etape = self._geste()

    def test_avec_les_roles_livres(self):
        """Les rôles livrés : la « Commercial responsable » (toute la société)
        annule le geste d'une commerciale ; une autre « Commercial », même
        avec la portée d'équipe, non ; sans cette portée la fiche lui est
        introuvable."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS, SCOPE_SELF,
            SCOPE_TEAM)

        def role(nom, permissions):
            return Role.objects.create(
                company=self.company, nom=nom, est_systeme=True,
                permissions=list(permissions))

        chef = self._compte('chef')
        seule = role('Commercial', COMMERCIAL_PERMISSIONS)
        en_equipe = role('Commercial en équipe', [
            p for p in COMMERCIAL_PERMISSIONS if p != SCOPE_SELF]
            + [SCOPE_TEAM])
        type(self.acteur).objects.filter(pk=self.acteur.pk).update(
            role=seule, supervisor=chef)
        self.acteur.refresh_from_db()
        etape = self._geste()

        def compte(nom, son_role, **champs):
            return User.objects.create_user(
                username=f'{self.slug}-{nom}', password='x',
                company=self.company, role=son_role, **champs)

        attendus = (
            (compte('seule', seule, supervisor=chef), 404),
            (compte('pair', en_equipe, supervisor=chef), 403),
            (compte('resp', role(
                'Commercial responsable', COMMERCIAL_RESP_PERMISSIONS)), 200),
        )
        for compte, statut in attendus:
            with self.subTest(compte=compte.username):
                self.assertEqual(
                    self._annule(compte, etape).status_code, statut)

    def test_un_role_sans_marqueur_de_portee_n_encadre_personne(self):
        self._sur_mesure_n_annule_que_les_siens()

    def test_crm_reassign_sur_un_role_sur_mesure_n_encadre_personne(self):
        """D-SUIVI-23 — le droit de confier les fiches n'en fait pas le
        responsable de toute la société."""
        self._sur_mesure_n_annule_que_les_siens('crm_reassign')

    def _sur_mesure_n_annule_que_les_siens(self, *droits):
        """Un rôle commercial sur mesure, sans marqueur ``records_scope_*``,
        voit toute la société mais n'annule que ses propres gestes."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, SCOPE_SELF)

        collegue = User.objects.create_user(
            username=f'{self.slug}-sur-mesure', password='x',
            company=self.company, role=Role.objects.create(
                company=self.company, nom='Commercial sur mesure',
                permissions=[
                    *(p for p in COMMERCIAL_PERMISSIONS if p != SCOPE_SELF),
                    *droits]))
        etape = self._geste()
        resp = self._annule(collegue, etape)
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(resp.data, {'erreurs': {'traite_par': self.PHRASE}})
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)
        RelanceEtape.objects.filter(pk=etape.pk).update(traite_par=collegue)
        self.assertEqual(self._annule(collegue, etape).status_code, 200)

    def test_le_service_refuse_le_collegue_sans_rien_ecrire(self):
        collegue = self._compte('collegue')
        etape = self._geste()
        avant = self.lead.activites.count()
        with self.assertRaises(AnnulationToucheInterdite) as refus:
            annuler_touche_relance(etape, collegue)
        self.assertEqual(
            (refus.exception.champ, refus.exception.message),
            ('traite_par', self.PHRASE))
        self.assertEqual(self.lead.activites.count(), avant)

    def test_un_refus_detat_passe_avant_le_refus_de_personne(self):
        """Une étape jamais traitée n'a pas d'auteur : « rien à annuler »."""
        resp = self._annule(self._compte('collegue'), self.etapes[0])
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(list(resp.data['erreurs']), ['statut'])

    def test_un_geste_sans_auteur_revient_au_responsable_de_la_fiche(self):
        etape = self._geste()
        RelanceEtape.objects.filter(pk=etape.pk).update(traite_par=None)
        self.assertEqual(
            self._annule(self._compte('collegue'), etape).status_code, 403)
        self.assertEqual(self._annule(self.acteur, etape).status_code, 200)


class ApiAnnulerTests(_Base):
    """La route POST /relance-etapes/<pk>/annuler/."""

    slug = 'rlc1-api'

    def _url(self, etape):
        return f'/api/django/crm/relance-etapes/{etape.pk}/annuler/'

    def test_200_et_touche_a_faire(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')

        resp = self._api().post(self._url(etape), {}, format='json')

        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['statut'], RelanceEtape.Statut.A_FAIRE)

    def test_409_nomme_le_champ_fautif(self):
        # ENF11 (nocturne 15/10) — corps vide (aucun corps n'est publié) sur une
        # touche jamais traitée : c'est l'ÉTAT de la touche qui s'oppose → 409,
        # même forme ``{"erreurs": {champ: message}}`` nommant le champ.
        resp = self._api().post(self._url(self.etapes[0]), {}, format='json')
        self.assertEqual(resp.status_code, 409)
        self.assertIn('statut', resp.data['erreurs'])
        self.assertTrue(resp.data['erreurs']['statut'].strip())

    def test_isolation_societe(self):
        etape = self.etapes[0]
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='non_joint')
        autre_company = _company(f'{self.slug}-autre')
        intruse = User.objects.create_user(
            username=f'{self.slug}-intruse', password='x',
            role_legacy='responsable', company=autre_company)

        resp = self._api(intruse).post(self._url(etape), {}, format='json')

        self.assertEqual(resp.status_code, 404)
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.FAIT)


# ── « Annuler » un report : tout revient où c'était, ou rien ne bouge ────────
# Horloge : mercredi 30/09/2026, 10 h.
URL_ETAPES = '/api/django/crm/relance-etapes/'
CONTRAT_REPORT = json.loads(
    (pathlib.Path(__file__).parent / 'contract_samples'
     / 'relance_annuler_report.json').read_text(encoding='utf-8'))


class AnnulerReportTests(_BaseControle):

    def setUp(self):
        super().setUp()
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.lead = self._lead()
        self.etape = self._etape(self.lead, _jour(0), heure=15)
        self.suite = self._etape(self.lead, _jour(2))
        RelanceEtape.objects.filter(lead=self.lead).update(cadence_depart=GEL)

    def _etat(self):
        self.lead.refresh_from_db()
        return (self.lead.relance_date, self.lead.saisies_humaines, list(
            RelanceEtape.objects.filter(lead=self.lead).order_by('pk').values()))

    def _reporter(self, **corps):
        resp = self.api.post(
            f'{URL_ETAPES}{self.etape.pk}/reporter/',
            {'rappel_le': _jour(5).isoformat(), 'note': 'Essai', **corps},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data['annulation_report']

    def _annuler(self, jeton, api=None, etape=None):
        return (api or self.api).post(
            f'{URL_ETAPES}{(etape or self.etape).pk}/annuler-report/',
            {'jeton': jeton}, format='json')

    def _refuse(self, resp, statut=409):
        self.assertEqual(resp.status_code, statut, resp.data)

    def test_tout_revient_ou_c_etait(self):
        for mode in ('decaler', 'veille'):
            with self.subTest(mode=mode):
                avant = self._etat()
                jeton = self._reporter(mode=mode)
                self.assertNotEqual(self._etat(), avant)
                resp = self._annuler(jeton)
                self.assertEqual(resp.status_code, 200, resp.data)
                self.assertEqual(self._etat(), avant)
                self.assertEqual(resp.data['due_date'], _jour(0).isoformat())
                self.assertLessEqual(set(CONTRAT_REPORT['exemple']), set(resp.data))
                note = LeadActivity.objects.filter(
                    lead=self.lead).latest('pk')
                self.assertIsNone(note.user_id)
                self.assertIn('Report annulé par', note.body)

    def test_une_fiche_qui_a_bouge_n_est_pas_touchee(self):
        jeton = self._reporter()
        RelanceEtape.objects.filter(pk=self.suite.pk).update(note='autre')
        etat = self._etat()
        resp = self._annuler(jeton)
        self._refuse(resp)
        self.assertEqual(resp.data['erreurs'],
                         CONTRAT_REPORT['exemple_refus']['erreurs'])
        self.assertEqual(self._etat(), etat)

    def test_un_second_clic_ne_defait_rien_de_plus(self):
        jeton = self._reporter()
        self.assertEqual(self._annuler(jeton).status_code, 200)
        self._refuse(self._annuler(jeton))

    def test_le_jeton_est_celui_de_cette_etape_et_de_ce_jour(self):
        jeton = self._reporter()
        self._refuse(self._annuler(jeton, etape=self.suite))
        self._refuse(self._annuler(jeton[:-2] + 'xx'))
        self._refuse(self._annuler(''), 400)
        api = APIClient()
        api.force_authenticate(self.acteur)
        with frozen(GEL + datetime.timedelta(hours=25)):
            self._refuse(self._annuler(jeton, api))

    def test_seuls_l_auteur_et_son_responsable_annulent(self):
        for role, statut in (('responsable', 403), ('admin', 200)):
            with self.subTest(role=role):
                jeton = self._reporter()
                api = APIClient()
                api.force_authenticate(
                    self._utilisateur(f'autre-{role}', role_legacy=role))
                self._refuse(self._annuler(jeton, api), statut)
                if statut == 403:
                    self.assertEqual(self._annuler(jeton).status_code, 200)

    # ── L5S-266 : « Annuler » un geste rend la note du report d'avant ──

    def _geste_annule(self, outcome='non_joint'):
        """« Fait » (avec sa propre note) puis « Annuler » ; rend la note."""
        for action, corps in (('fait', {'outcome': outcome, 'note': 'Du geste'}),
                              ('annuler', {})):
            resp = self.api.post(f'{URL_ETAPES}{self.etape.pk}/{action}/',
                                 corps, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.statut, RelanceEtape.Statut.A_FAIRE)
        return self.etape.note

    def test_la_note_du_report_revient_avec_l_etape(self):
        note = 'Rappeler après « la fête » (note : 15 h) reportée.'
        for mode in ('decaler', 'veille'):
            with self.subTest(mode=mode):
                self._reporter(mode=mode, note=note)
                self.assertEqual(self._geste_annule(), note)

    def test_un_report_sans_note_garde_celle_d_avant(self):
        self._reporter(note='Première')
        self._reporter(note='', rappel_le=_jour(6).isoformat())
        self.assertEqual(self._geste_annule(), 'Première')

    def test_un_report_annule_ne_rend_pas_sa_note(self):
        self._annuler(self._reporter(note='Annulée'))
        self.assertEqual(self._geste_annule(), '')

    def test_sans_report_la_note_du_geste_ne_reste_pas(self):
        self.assertEqual(self._geste_annule(), '')

    def test_le_report_d_une_ancienne_etape_du_meme_nom_ne_compte_pas(self):
        self._reporter(note='Ancienne')
        RelanceEtape.objects.filter(pk=self.etape.pk).update(
            created_at=GEL + datetime.timedelta(minutes=1), note='')
        self.assertEqual(self._geste_annule(), '')

    def test_l_etape_retiree_par_le_geste_retrouve_aussi_la_sienne(self):
        premiere, self.etape = self.etape, self.suite
        RelanceEtape.objects.filter(pk=self.suite.pk).update(
            libelle='Deuxième appel')
        # Nées avant le geste : il ne les a pas fait naître.
        RelanceEtape.objects.filter(lead=self.lead).update(
            created_at=GEL - datetime.timedelta(hours=1))
        self._reporter(note='De la suite')
        self.etape = premiere
        self._geste_annule('joint')
        self.suite.refresh_from_db()
        self.assertEqual((self.suite.statut, self.suite.note),
                         (RelanceEtape.Statut.A_FAIRE, 'De la suite'))

    def test_une_fiche_anonymisee_rend_une_note_caviardee(self):
        """Rien n'est recopié ailleurs que dans l'historique, que
        l'anonymisation caviarde : le numéro ne revient pas par « Annuler »."""
        from apps.crm.cadence_touche import _notes_de_report
        from apps.crm.dsr_provider import anonymiser_lead

        numero = '+212600000266'
        Lead.objects.filter(pk=self.lead.pk).update(telephone=numero)
        self.lead.refresh_from_db()
        self._reporter(note=f'Essayer {numero} demain')
        self.etape.refresh_from_db()
        self.assertEqual(_notes_de_report(self.lead, GEL)(self.etape),
                         f'Essayer {numero} demain')
        anonymiser_lead(self.company, self.lead, motif='essai')
        rendue = _notes_de_report(self.lead, GEL)(self.etape)
        self.assertNotIn(numero, rendue)
        self.assertIn('demain', rendue)

    def test_une_veille_longue_ne_s_annule_pas(self):
        self.assertIsNone(self._reporter(
            mode='veille', rappel_le=_jour(61).isoformat()))
