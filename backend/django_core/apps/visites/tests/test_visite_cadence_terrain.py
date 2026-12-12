"""VISITE-CADENCE — la moitié TERRAIN : ce que l'app visites publie.

Ordre fondateur du 15/09/2026 : la visite technique est une ÉTAPE DU SUIVI
COMMERCIAL, posée APRÈS l'envoi du devis. Cette app n'en sait rien — et c'est
le point : elle PUBLIE deux faits et expose deux lectures, le CRM décide.

Ce qui est prouvé ici :

* ``planifier_visite`` crée la visite (brouillon, société prise du LEAD),
  prévient l'assigné (primitive VTA7 existante) et publie
  ``visite_planifiee`` ; ses DEUX refus arrivent AVANT toute écriture et
  NOMMENT leur champ (date passée, commercial d'une autre société) ;
* ``terminer`` publie ``visite_terminee`` en emportant le RETOUR TERRAIN —
  le texte libre, précisément ce que le récap de ``visite_validee`` (mesures
  seules) n'a jamais transporté — et prévient ceux qui peuvent valider ;
* ``visites_pour_lead`` sert la forme du contrat CRM, bornée à la société du
  lead, et ``retour_disponible`` ne s'allume que s'il y a vraiment du texte
  à lire.

Isolation multi-société : deux VRAIS locataires, avec leurs données.
"""
import datetime

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from testkit.time import frozen

from apps.crm.models import Lead
from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from apps.visites import qualification, selectors, services
from apps.visites.models import VisiteMedia, VisiteTerrain
from apps.visites.tests import test_visite_terrain as _terrain
from authentication.models import Company

User = get_user_model()

#: Octets magiques PNG — suffisants pour la détection de ``records.storage``.
PNG = b'\x89PNG\r\n\x1a\n' + b'\x00' * 64

#: Mardi 15 septembre 2026, 10 h — horloge FIXE : « hier » et « demain » ne
#: doivent pas dépendre du jour où passe la CI.
MAINTENANT = datetime.datetime(2026, 9, 15, 10, 0,
                               tzinfo=datetime.timezone.utc)
AUJOURDHUI = datetime.date(2026, 9, 15)

TERRAIN = ['crm_voir', 'visites_voir', 'visites_creer', 'visites_modifier']
BUREAU = TERRAIN + ['visites_valider']

SLOTS_REQUIS = [
    ('toiture_vue_generale', 2),
    ('toiture_obstacles', 1),
    ('tableau_ouvert', 1),
    ('onduleur_mur', 1),
    ('general_facade', 1),
]

MESURES_COMPLETES = {
    'toiture': {
        'longueur_m': 12.5, 'largeur_m': 8, 'pente_deg': 15,
        'toit_plat': False, 'orientation': 'sud', 'type_couverture': 'tuile',
        'etat_couverture': 'bon',
    },
    'tableau': {
        'calibre_disjoncteur_a': 63, 'type_alimentation': 'mono',
        'emplacements_libres': 4,
    },
    'local_onduleur': {
        'largeur_mur_cm': 200, 'hauteur_mur_cm': 250,
        'profondeur_degagement_cm': 80, 'distance_tableau_m': 5,
        'local_abrite': True, 'local_ventile': True,
    },
}


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, username, permissions, role_legacy='normal'):
    return User.objects.create_user(
        username=username, password='x', company=company,
        role_legacy=role_legacy,
        role=Role.objects.create(company=company, nom=f'role-{username}',
                                 permissions=list(permissions)))


class VisiteCadenceBase(TestCase):
    """Deux locataires RÉELS, chacun avec son commercial et son lead."""

    def setUp(self):
        self.company = Company.objects.create(nom='VCAD Solaire',
                                              slug='vcad-a')
        self.autre = Company.objects.create(nom='VCAD Concurrent',
                                            slug='vcad-b')
        self.commercial = make_user(self.company, 'vcad-commercial', TERRAIN)
        self.bureau = make_user(self.company, 'vcad-bureau', BUREAU)
        self.etranger = make_user(self.autre, 'vcad-etranger', BUREAU)
        self.lead = Lead.objects.create(
            company=self.company, nom='Bennani', prenom='Karim',
            ville='Bouskoura')
        self.lead_autre = Lead.objects.create(
            company=self.autre, nom='Client concurrent', ville='Rabat')
        self.api = auth(self.commercial)


class PlanifierVisiteTests(VisiteCadenceBase):
    """Le service que le CRM appelle depuis la fiche lead."""

    def test_cree_la_visite_notifie_et_publie_levenement(self):
        recus = []
        from core.events import visite_planifiee

        def espion(sender, **kwargs):
            recus.append(kwargs)

        visite_planifiee.connect(espion, dispatch_uid='vcad-espion-planif')
        try:
            with frozen(MAINTENANT):
                visite, erreurs = services.planifier_visite(
                    self.lead, self.bureau,
                    AUJOURDHUI + datetime.timedelta(days=2),
                    commercial=self.commercial, notes='Portail bleu')
        finally:
            visite_planifiee.disconnect(dispatch_uid='vcad-espion-planif')

        self.assertEqual(erreurs, {})
        self.assertEqual(visite.statut, VisiteTerrain.Statut.BROUILLON)
        # La société vient du LEAD, jamais d'un corps de requête.
        self.assertEqual(visite.company_id, self.company.id)
        self.assertEqual(visite.commercial_id, self.commercial.id)
        self.assertEqual(visite.notes, 'Portail bleu')

        self.assertEqual(len(recus), 1, recus)
        charge = recus[0]
        self.assertEqual(charge['lead_id'], self.lead.id)
        self.assertEqual(charge['date_prevue'],
                         AUJOURDHUI + datetime.timedelta(days=2))
        self.assertEqual(charge['user'], self.bureau)
        self.assertIn('vcad-commercial', charge['commercial_nom'])

        # VTA7 — l'assigné apprend que sa journée a changé.
        notification = Notification.objects.get(
            recipient=self.commercial,
            event_type=EventType.VISITE_TERRAIN_ASSIGNEE)
        self.assertEqual(notification.link, f'/visites/{visite.pk}')

    def test_refuse_une_date_passee_en_nommant_le_champ(self):
        with frozen(MAINTENANT):
            visite, erreurs = services.planifier_visite(
                self.lead, self.bureau,
                AUJOURDHUI - datetime.timedelta(days=1))
        self.assertIsNone(visite)
        self.assertIn('date_prevue', erreurs)
        self.assertIn('passé', erreurs['date_prevue'][0])
        # Refus AVANT écriture : rien n'a été créé.
        self.assertEqual(VisiteTerrain.objects.count(), 0)

    def test_accepte_aujourdhui(self):
        """On planifie souvent le matin pour l'après-midi."""
        with frozen(MAINTENANT):
            visite, erreurs = services.planifier_visite(
                self.lead, self.bureau, AUJOURDHUI)
        self.assertEqual(erreurs, {})
        self.assertEqual(visite.date_prevue, AUJOURDHUI)

    def test_refuse_une_date_absente_en_nommant_le_champ(self):
        with frozen(MAINTENANT):
            visite, erreurs = services.planifier_visite(
                self.lead, self.bureau, None)
        self.assertIsNone(visite)
        self.assertIn('date_prevue', erreurs)

    def test_refuse_un_commercial_dune_autre_societe(self):
        with frozen(MAINTENANT):
            visite, erreurs = services.planifier_visite(
                self.lead, self.bureau,
                AUJOURDHUI + datetime.timedelta(days=1),
                commercial=self.etranger)
        self.assertIsNone(visite)
        self.assertIn('commercial', erreurs)
        self.assertEqual(VisiteTerrain.objects.count(), 0)

    def test_refuse_un_commercial_desactive(self):
        dormant = make_user(self.company, 'vcad-dormant', TERRAIN)
        dormant.is_active = False
        dormant.save(update_fields=['is_active'])
        with frozen(MAINTENANT):
            visite, erreurs = services.planifier_visite(
                self.lead, self.bureau,
                AUJOURDHUI + datetime.timedelta(days=1), commercial=dormant)
        self.assertIsNone(visite)
        self.assertIn('commercial', erreurs)


class RetourVisiteSelectorTests(VisiteCadenceBase):
    """``retour_visite`` — le TEXTE LIBRE, jamais des mesures."""

    def _visite(self):
        return VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            commercial=self.commercial, retour_terrain='  Tableau saturé.  ')

    def _photo(self, visite, slot_code, commentaire):
        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Attachment

        content_type = ContentType.objects.get(app_label='crm', model='lead')
        attachment = Attachment.objects.create(
            company=self.company, content_type=content_type,
            object_id=self.lead.id, uploaded_by=self.commercial,
            filename=f'{slot_code}.png', file_key=f'k/{slot_code}',
            mime='image/png', size=64)
        return VisiteMedia.objects.create(
            company=self.company, visite=visite, attachment=attachment,
            slot_code=slot_code, commentaire=commentaire)

    def test_porte_les_notes_et_les_commentaires_de_photos(self):
        visite = self._visite()
        self._photo(visite, 'toiture_vue_generale', 'Tuiles fragiles')
        self._photo(visite, 'tableau_ouvert', '   ')  # vide → ignoré
        retour = selectors.retour_visite(visite)
        self.assertEqual(retour['notes'], 'Tableau saturé.')
        self.assertEqual(retour['nb_photos'], 2)
        self.assertEqual(len(retour['commentaires_photos']), 1)
        ligne = retour['commentaires_photos'][0]
        self.assertEqual(ligne['commentaire'], 'Tuiles fragiles')
        # Le LIBELLÉ du slot, pas son code : la phrase part au chatter.
        self.assertNotEqual(ligne['slot'], 'toiture_vue_generale')
        self.assertTrue(ligne['slot'])

    def test_notes_de_planification_hors_retour(self):
        # ACVI55 — la note de planification ne sort plus en « Retour terrain » :
        # ni dans le signal, ni dans la ligne de la fiche lead.
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, commercial=self.commercial,
            notes='Sonner au portail')
        self.assertEqual(selectors.retour_visite(visite)['notes'], '')
        ligne = selectors.ligne_visite_pour_lead(visite)
        self.assertEqual(ligne['notes'], '')
        self.assertIs(ligne['retour_disponible'], False)

        reponse = self.api.patch(
            f'/api/django/visites/visites/{visite.id}/',
            {'retour_terrain': 'Tableau saturé'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        visite.refresh_from_db()
        self.assertEqual(visite.retour_terrain, 'Tableau saturé')
        self.assertEqual(visite.notes, 'Sonner au portail')
        self.assertEqual(selectors.retour_visite(visite)['notes'],
                         'Tableau saturé')

    def test_lead_ids_visite_close_ou_annulee(self):
        """CADV121 — la DERNIÈRE fiche décide ; une autre société n'est jamais lue."""
        S = VisiteTerrain.Statut

        def ids(lead=self.lead, company=self.company):
            return set(selectors.lead_ids_visite_close_ou_annulee(
                company.pk, [lead.pk]).values_list('lead_id', flat=True))

        self.assertEqual(ids(), set())
        VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, statut=S.TERMINEE)
        self.assertEqual(ids(), {self.lead.pk})
        VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, statut=S.BROUILLON)
        self.assertEqual(ids(), set())
        for statut in (S.ANNULEE, S.VALIDEE):
            VisiteTerrain.objects.create(
                company=self.company, lead=self.lead, statut=statut)
            self.assertEqual(ids(), {self.lead.pk})
        VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, statut=S.EN_COURS)
        self.assertEqual(ids(), set())
        VisiteTerrain.objects.create(
            company=self.autre, lead=self.lead_autre, statut=S.TERMINEE)
        self.assertEqual(ids(self.lead_autre, self.company), set())

    def test_retour_terrain_gele_apres_terminer(self):
        # ACVI55 — même gel ALEA7 que les notes : la correction passe par un
        # renvoi du bureau d'études.
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, commercial=self.commercial,
            statut=VisiteTerrain.Statut.TERMINEE, retour_terrain='RAS')
        reponse = self.api.patch(
            f'/api/django/visites/visites/{visite.id}/',
            {'retour_terrain': 'Autre'}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        visite.refresh_from_db()
        self.assertEqual(visite.retour_terrain, 'RAS')

    def test_un_retour_muet_sort_vide_sans_rien_inventer(self):
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead)
        retour = selectors.retour_visite(visite)
        self.assertEqual(retour, {'notes': '', 'commentaires_photos': [],
                                  'nb_photos': 0})

    def test_slot_inconnu_garde_son_code_plutot_que_de_disparaitre(self):
        visite = self._visite()
        self._photo(visite, 'slot_dune_autre_version', 'Vu de la rue')
        retour = selectors.retour_visite(visite)
        self.assertEqual(retour['commentaires_photos'],
                         [{'slot': 'slot_dune_autre_version',
                           'commentaire': 'Vu de la rue'}])


class VisitesPourLeadTests(VisiteCadenceBase):
    """La porte de lecture du CRM (frontière M3)."""

    def test_forme_du_contrat_et_ordre_du_plus_recent(self):
        ancienne = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            commercial=self.commercial,
            date_prevue=AUJOURDHUI - datetime.timedelta(days=10),
            statut=VisiteTerrain.Statut.TERMINEE,
            date_realisee=timezone.now(), retour_terrain='Retour terrain')
        recente = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            date_prevue=AUJOURDHUI + datetime.timedelta(days=3))

        lignes = selectors.visites_pour_lead(self.lead)
        self.assertEqual([ligne['id'] for ligne in lignes],
                         [recente.id, ancienne.id])
        self.assertEqual(
            sorted(lignes[0]),
            # AVIS320 — heure_debut, duree_minutes, url ajoutées (journal K10).
            ['commercial_nom', 'date_prevue', 'date_realisee', 'duree_minutes',
             'heure_debut', 'id', 'notes', 'retour_disponible', 'statut',
             'statut_libelle', 'url'])
        # Visite non assignée → nom VIDE, jamais un « — » inventé.
        self.assertEqual(lignes[0]['commercial_nom'], '')
        self.assertIs(lignes[0]['retour_disponible'], False)
        self.assertIs(lignes[1]['retour_disponible'], True)
        self.assertEqual(lignes[1]['statut_libelle'], 'Terminée')

    def test_bornee_par_la_societe_du_lead(self):
        VisiteTerrain.objects.create(
            company=self.autre, lead=self.lead_autre,
            date_prevue=AUJOURDHUI)
        self.assertEqual(selectors.visites_pour_lead(self.lead), [])
        self.assertEqual(
            len(selectors.visites_pour_lead(self.lead_autre)), 1)

    def test_lead_absent_rend_une_liste_vide(self):
        self.assertEqual(selectors.visites_pour_lead(None), [])

    # CADV129 — l'état de visite vu du client (une lecture pure du CRM).
    def _etat(self):
        from apps.crm.cadence_selectors import etat_visite_client

        with frozen(MAINTENANT):
            return etat_visite_client(Lead.objects.get(pk=self.lead.pk))

    def _visite(self, statut=VisiteTerrain.Statut.BROUILLON, jours=3,
                **extra):
        return VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, statut=statut,
            date_prevue=AUJOURDHUI + datetime.timedelta(days=jours), **extra)

    def test_etat_visite_client_a_demander_sans_rien(self):
        self.assertEqual(self._etat(), {
            'etat': 'a_demander', 'date_prevue': None, 'heure_debut': None})

    def test_etat_visite_client_demandee_avec_etape_planifier_ouverte(self):
        from apps.crm import cadence_filet

        with frozen(MAINTENANT):
            cadence_filet.poser_filet_visite_a_planifier(
                self.lead, self.bureau)
        self.assertEqual(self._etat()['etat'], 'demandee')

    def test_etat_visite_client_planifiee_avec_date_et_heure(self):
        self._visite(heure_debut=datetime.time(9, 30))
        etat = self._etat()
        self.assertEqual(etat['etat'], 'planifiee')
        self.assertEqual(etat['date_prevue'], '2026-09-18')
        self.assertEqual(etat['heure_debut'], '09:30')

    def test_etat_visite_client_passee_non_terminee_reste_planifiee(self):
        self._visite(jours=-2)
        etat = self._etat()
        self.assertEqual(etat['etat'], 'planifiee')
        self.assertEqual(etat['date_prevue'], '2026-09-13')

    def test_etat_visite_client_faite_si_terminee_ou_validee(self):
        for statut in (VisiteTerrain.Statut.TERMINEE,
                       VisiteTerrain.Statut.VALIDEE):
            VisiteTerrain.objects.all().delete()
            self._visite(statut=statut, jours=-1)
            self.assertEqual(self._etat()['etat'], 'faite', statut)

    def test_etat_visite_client_faite_si_lead_visite_effectuee(self):
        Lead.objects.filter(pk=self.lead.pk).update(visite_effectuee=True)
        self.assertEqual(self._etat()['etat'], 'faite')

    def test_etat_visite_client_ignore_une_visite_annulee(self):
        self._visite(statut=VisiteTerrain.Statut.ANNULEE)
        self.assertEqual(self._etat()['etat'], 'a_demander')

    def _demande_client(self, quand):
        from apps.crm.cadence_signaux import noter_demande_visite_client

        with frozen(quand):
            noter_demande_visite_client(
                self.lead, creneaux=[{'jour': '2026-09-17', 'moment': 'matin'}],
                devis_reference='DEV-F4')

    def test_f4_demande_puis_etape_close_sans_visite_redevient_a_demander(self):
        from apps.crm.cadence_config import CLE_PLANIFIER, q_etape
        from apps.crm.models import RelanceEtape

        self._demande_client(MAINTENANT - datetime.timedelta(hours=2))
        self.assertEqual(self._etat()['etat'], 'demandee')
        etapes = RelanceEtape.objects.filter(q_etape(CLE_PLANIFIER), lead=self.lead)
        self.assertEqual(etapes.count(), 1)
        etapes.update(statut=RelanceEtape.Statut.ANNULEE,
                      traite_le=MAINTENANT - datetime.timedelta(hours=1))
        self.assertEqual(self._etat()['etat'], 'a_demander')

    def test_f4_demande_puis_visite_annulee_redevient_a_demander(self):
        from apps.crm.cadence_config import CLE_PLANIFIER, q_etape
        from apps.crm.models import RelanceEtape

        self._demande_client(MAINTENANT - datetime.timedelta(hours=2))
        # Comme en vrai : planifier la visite retire l'étape « Planifier la visite »
        # (sans date de traitement ici : seule la visite annulée doit décider).
        RelanceEtape.objects.filter(q_etape(CLE_PLANIFIER), lead=self.lead).update(
            statut=RelanceEtape.Statut.ANNULEE, traite_le=None)
        with frozen(MAINTENANT - datetime.timedelta(hours=1)):
            self._visite(statut=VisiteTerrain.Statut.ANNULEE)
        self.assertEqual(self._etat()['etat'], 'a_demander')

    def test_f4_lead_perdu_sans_etape_reste_demandee(self):
        from apps.crm.cadence_config import CLE_PLANIFIER, q_etape
        from apps.crm.models import RelanceEtape

        Lead.objects.filter(pk=self.lead.pk).update(perdu=True)
        self.lead.refresh_from_db()
        self._demande_client(MAINTENANT - datetime.timedelta(hours=2))
        self.assertFalse(RelanceEtape.objects.filter(
            q_etape(CLE_PLANIFIER), lead=self.lead).exists())
        self.assertEqual(self._etat()['etat'], 'demandee')


class TerminerPublieLeRetourTests(VisiteCadenceBase):
    """``terminer`` — l'événement ET la notification qui manquaient."""

    def _visite_complete(self):
        reponse = self.api.post('/api/django/visites/visites/',
                                {'lead': self.lead.id}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        visite_id = reponse.data['id']
        for slot, combien in SLOTS_REQUIS:
            for index in range(combien):
                upload = SimpleUploadedFile(f'{slot}-{index}.png', PNG,
                                            content_type='image/png')
                corps = {'slot_code': slot, 'fichier': upload}
                if (slot, index) == ('tableau_ouvert', 0):
                    corps['commentaire'] = 'Disjoncteur au plafond'
                reponse = self.api.post(
                    f'/api/django/visites/visites/{visite_id}/photos/',
                    corps, format='multipart')
                self.assertEqual(reponse.status_code, 200, reponse.data)
        for categorie, valeurs in MESURES_COMPLETES.items():
            reponse = self.api.patch(
                f'/api/django/visites/visites/{visite_id}/mesures/',
                {'categorie': categorie, 'valeurs': valeurs}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.data)
        visite = VisiteTerrain.objects.get(pk=visite_id)
        visite.retour_terrain = 'Le client veut aussi une borne de recharge.'
        visite.save(update_fields=['retour_terrain'])
        return visite_id

    def test_terminer_publie_visite_terminee_avec_le_retour(self):
        visite_id = self._visite_complete()
        recus = []
        from core.events import visite_terminee

        def espion(sender, **kwargs):
            recus.append(kwargs)

        visite_terminee.connect(espion, dispatch_uid='vcad-espion-fin')
        try:
            reponse = self.api.post(
                f'/api/django/visites/visites/{visite_id}/terminer/', {},
                format='json')
        finally:
            visite_terminee.disconnect(dispatch_uid='vcad-espion-fin')

        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(len(recus), 1, recus)
        retour = recus[0]['retour']
        self.assertEqual(retour['notes'],
                         'Le client veut aussi une borne de recharge.')
        self.assertEqual(recus[0]['lead_id'], self.lead.id)
        commentaires = [ligne['commentaire']
                        for ligne in retour['commentaires_photos']]
        self.assertEqual(commentaires, ['Disjoncteur au plafond'])
        # Sans qualification saisie, la clé voyage à ``None`` — jamais un
        # dict de défauts qui ferait croire à une qualification faite.
        self.assertIn('qualification', recus[0])
        self.assertIsNone(recus[0]['qualification'])

    def test_terminer_est_idempotent_jamais_une_seconde_emission(self):
        # Revue Fable (15/09) — un double clic ou un retry réseau re-POSTait
        # terminer/ : deuxième note chatter, deuxième salve de notifications,
        # débrief ré-avancé. Désormais : une visite DÉJÀ terminée renvoie
        # l'agrégat tel quel, sans rien ré-émettre ni ré-horodater.
        visite_id = self._visite_complete()
        premiere = self.api.post(
            f'/api/django/visites/visites/{visite_id}/terminer/', {},
            format='json')
        self.assertEqual(premiere.status_code, 200, premiere.data)
        date_realisee = VisiteTerrain.objects.get(pk=visite_id).date_realisee

        recus = []
        from core.events import visite_terminee

        def espion(sender, **kwargs):
            recus.append(kwargs)

        visite_terminee.connect(espion, dispatch_uid='vcad-espion-idem')
        try:
            seconde = self.api.post(
                f'/api/django/visites/visites/{visite_id}/terminer/', {},
                format='json')
        finally:
            visite_terminee.disconnect(dispatch_uid='vcad-espion-idem')

        self.assertEqual(seconde.status_code, 200, seconde.data)
        self.assertEqual(recus, [])
        visite = VisiteTerrain.objects.get(pk=visite_id)
        self.assertEqual(visite.statut, VisiteTerrain.Statut.TERMINEE)
        self.assertEqual(visite.date_realisee, date_realisee)

    def test_avis42_instance_perimee_relue_sous_verrou(self):
        """AVIS42 — « Terminer » sur une instance lue AVANT qu'une requête
        concurrente termine la visite : statut relu sous verrou, rien de
        ré-émis (ni note au chatter, ni ``visite_terminee``)."""
        from apps.crm.models import LeadActivity
        from core.events import visite_terminee

        visite_id = self._visite_complete()
        perimee = VisiteTerrain.objects.get(pk=visite_id)
        premiere, manquants = services.terminer_visite(
            VisiteTerrain.objects.get(pk=visite_id), self.commercial)
        self.assertEqual(manquants, [])
        self.assertEqual(premiere.statut, VisiteTerrain.Statut.TERMINEE)
        date_realisee = VisiteTerrain.objects.get(pk=visite_id).date_realisee
        notes = LeadActivity.objects.filter(lead=self.lead).count()

        recus = []

        def espion(sender, **kwargs):
            recus.append(kwargs)

        visite_terminee.connect(espion, dispatch_uid='vcad-espion-avis42')
        try:
            rendue, manquants = services.terminer_visite(
                perimee, self.commercial)
        finally:
            visite_terminee.disconnect(dispatch_uid='vcad-espion-avis42')
        self.assertEqual(manquants, [])
        self.assertEqual(rendue.statut, VisiteTerrain.Statut.TERMINEE)
        self.assertEqual(recus, [])
        self.assertEqual(LeadActivity.objects.filter(lead=self.lead).count(),
                         notes)
        self.assertEqual(VisiteTerrain.objects.get(pk=visite_id).date_realisee,
                         date_realisee)

    def test_terminer_emporte_la_qualification_quand_elle_existe(self):
        visite_id = self._visite_complete()
        reponse = self.api.post(
            f'/api/django/visites/visites/{visite_id}/qualification/',
            dict(QUALIFICATION_VALIDE, rappel='cette_semaine'),
            format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)

        recus = []
        from core.events import visite_terminee

        def espion(sender, **kwargs):
            recus.append(kwargs)

        visite_terminee.connect(espion, dispatch_uid='vcad-espion-qualif')
        try:
            reponse = self.api.post(
                f'/api/django/visites/visites/{visite_id}/terminer/', {},
                format='json')
        finally:
            visite_terminee.disconnect(dispatch_uid='vcad-espion-qualif')

        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(recus[0]['qualification']['rappel'],
                         'cette_semaine')

    def test_terminer_nest_pas_bloque_par_labsence_de_qualification(self):
        visite_id = self._visite_complete()
        reponse = self.api.post(
            f'/api/django/visites/visites/{visite_id}/terminer/', {},
            format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['statut'], 'terminee')

    def test_terminer_previent_ceux_qui_peuvent_valider(self):
        visite_id = self._visite_complete()
        reponse = self.api.post(
            f'/api/django/visites/visites/{visite_id}/terminer/', {},
            format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        notification = Notification.objects.get(
            recipient=self.bureau,
            event_type=EventType.VISITE_TERRAIN_A_VALIDER)
        self.assertEqual(notification.link, f'/visites/{visite_id}')
        self.assertEqual(notification.company_id, self.company.id)
        # Ni l'acteur (il vient de la terminer), ni l'autre société.
        self.assertFalse(Notification.objects.filter(
            recipient=self.commercial,
            event_type=EventType.VISITE_TERRAIN_A_VALIDER).exists())
        self.assertFalse(Notification.objects.filter(
            recipient=self.etranger,
            event_type=EventType.VISITE_TERRAIN_A_VALIDER).exists())

    def test_un_role_sans_le_code_nest_pas_notifie(self):
        sans_droit = make_user(self.company, 'vcad-sansdroit', TERRAIN)
        visite_id = self._visite_complete()
        self.api.post(f'/api/django/visites/visites/{visite_id}/terminer/',
                      {}, format='json')
        self.assertFalse(Notification.objects.filter(
            recipient=sans_droit,
            event_type=EventType.VISITE_TERRAIN_A_VALIDER).exists())

    # ── CADV133 — « Visite faite » constatée en un geste, sans relevé ─────────

    def _constater(self, jours_avant, statut=VisiteTerrain.Statut.BROUILLON, owner=None,
                   **champs):
        """Visite VIDE (aucune photo, aucune mesure) datée de ``jours_avant``
        jours avant AUJOURDHUI ; ``terminer {constat}`` sous horloge fixe.
        Renvoie ``(réponse, visite relue, événements visite_terminee)``."""
        from core.events import visite_terminee

        # Le responsable du lead (≠ l'acteur) : prévenu du retour, jamais
        # comme valideur.
        self.lead.owner = owner or self.bureau
        self.lead.save(update_fields=['owner'])
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, commercial=self.commercial,
            statut=statut,
            date_prevue=AUJOURDHUI - datetime.timedelta(days=jours_avant), **champs)
        recus = []
        self.etapes_avant = self._etapes_ouvertes().count()

        def espion(sender, **kwargs):
            recus.append(kwargs)

        visite_terminee.connect(espion, dispatch_uid='vcad-espion-constat')
        try:
            with frozen(MAINTENANT):
                # Jeton émis SOUS l'horloge gelée : celui du setUp (heure
                # réelle) serait daté après MAINTENANT, donc refusé (401).
                reponse = auth(self.commercial).post(
                    f'/api/django/visites/visites/{visite.pk}/terminer/',
                    {'constat': True}, format='json')
        finally:
            visite_terminee.disconnect(dispatch_uid='vcad-espion-constat')
        visite.refresh_from_db()
        return reponse, visite, recus

    def _etapes_ouvertes(self):
        from apps.crm.models import RelanceEtape

        return RelanceEtape.objects.filter(
            lead=self.lead, statut=RelanceEtape.Statut.A_FAIRE)

    def test_constat_hier_debrief_pour_demain_sans_valideurs(self):
        reponse, visite, recus = self._constater(1)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['statut'], 'terminee')
        self.assertEqual(visite.statut, VisiteTerrain.Statut.TERMINEE)
        self.assertIsNotNone(visite.date_realisee)
        self.lead.refresh_from_db()
        self.assertTrue(self.lead.visite_effectuee)
        # R2-14 — UNE note pour le geste, honnête : prévue hier = après coup.
        notes = self._notes_visite()
        self.assertEqual(len(notes), 1, notes)
        self.assertIn('Visite technique du 14/09/2026 notée faite après coup', notes[0])
        self.assertIn('aucun relevé saisi sur place', notes[0])
        self.assertEqual([r['reprise'] for r in recus], [False])
        self.assertEqual([r['constat'] for r in recus], [True])
        self.assertGreater(self._etapes_ouvertes().count(), self.etapes_avant)
        self.assertTrue(Notification.objects.filter(
            recipient=self.bureau, event_type=EventType.VISITE_RETOUR_TERRAIN).exists())
        self.assertFalse(Notification.objects.filter(
            event_type=EventType.VISITE_TERRAIN_A_VALIDER).exists())

    def test_constat_d_une_visite_ancienne_rattrapage_sans_debrief(self):
        reponse, visite, recus = self._constater(5)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(visite.statut, VisiteTerrain.Statut.TERMINEE)
        self.assertEqual([r['reprise'] for r in recus], ['constat'])
        self.assertEqual(self._etapes_ouvertes().count(), self.etapes_avant)
        # R2-14 (cas e) — une seule note, plus « terminée par le commercial » en double.
        notes = self._notes_visite()
        self.assertEqual(len(notes), 1, notes)
        self.assertIn('Visite technique du 10/09/2026 notée faite après coup', notes[0])
        self.assertFalse(Notification.objects.filter(event_type__in=[
            EventType.VISITE_RETOUR_TERRAIN,
            EventType.VISITE_TERRAIN_A_VALIDER]).exists())

    def _notes_visite(self):
        from apps.crm.models import LeadActivity

        return list(LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__contains='Visite technique').values_list('body', flat=True))

    def _devis_envoye(self):
        client = _terrain.Client.objects.create(
            company=self.company, nom='Bennani Karim', email='vcad@example.com',
            telephone='+212600000009')
        return _terrain.Devis.objects.create(
            company=self.company, reference='DEV-VCAD-0001', client=client,
            lead=self.lead, statut=_terrain.Devis.Statut.ENVOYE,
            taux_tva=_terrain.Decimal('20.00'))

    def _responsable_qui_coche(self):
        return User.objects.create_user(
            username='vcad-resp-admin', password='x', company=self.company,
            is_superuser=True, is_staff=True)

    def test_t2_02_le_responsable_apprend_que_le_devis_final_l_attend(self):
        self._devis_envoye()
        resp = self._responsable_qui_coche()
        reponse, _, _ = self._constater(0, owner=resp)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        notifs = Notification.objects.filter(
            recipient=resp, event_type=EventType.VISITE_RETOUR_TERRAIN)
        self.assertEqual(notifs.count(), 1, list(notifs.values_list('body', flat=True)))
        self.assertEqual(
            notifs.get().body,
            'Visite faite chez Karim : le devis DEV-VCAD-0001 attend votre coche « Devis final ».')
        self.assertIn('onglet=visite', notifs.get().link)
        notes = self._notes_visite()
        self.assertEqual(len(notes), 1, notes)
        self.assertIn('Visite technique faite aujourd’hui', notes[0])

    def test_t2_02_rattrapage_prevenu_apres_coup_et_jamais_a_soi_meme(self):
        devis = self._devis_envoye()
        resp = self._responsable_qui_coche()
        self._constater(5, owner=resp)
        self.assertEqual(Notification.objects.get(
            recipient=resp, event_type=EventType.VISITE_RETOUR_TERRAIN).body, (
            'Visite notée faite après coup chez Karim : le devis DEV-VCAD-0001 '
            'attend votre coche « Devis final ».'))
        # Devis déjà final : aucune notification « Devis final ».
        _terrain.Devis.objects.filter(pk=devis.pk).update(etude_params={'devis_final': True})
        Notification.objects.all().delete()
        self._constater(5, owner=resp)
        self.assertFalse(Notification.objects.filter(
            event_type=EventType.VISITE_RETOUR_TERRAIN).exists())
        # Le responsable qui note lui-même : rien.
        _terrain.Devis.objects.filter(pk=devis.pk).update(etude_params={})
        self._constater(5, owner=self.commercial)
        self.assertFalse(Notification.objects.filter(
            recipient=self.commercial, event_type=EventType.VISITE_RETOUR_TERRAIN).exists())

    def test_f3_constat_garde_le_retour_et_la_qualification_du_terrain(self):
        # F3 (revue r4) — « Visite faite » sur une visite en cours qui porte
        # déjà un retour : UNE note = la phrase du constat PUIS le retour composé.
        reponse, _, _ = self._constater(
            0, statut=VisiteTerrain.Statut.EN_COURS,
            retour_terrain='Tableau saturé, accès par le garage.',
            qualification=dict(QUALIFICATION_VALIDE))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        notes = self._notes_visite()
        self.assertEqual(len(notes), 1, notes)
        self.assertTrue(notes[0].startswith('Visite technique faite aujourd’hui'), notes[0])
        self.assertIn('Tableau saturé, accès par le garage.', notes[0])
        self.assertIn(selectors.phrase(QUALIFICATION_VALIDE), notes[0])

    def test_f6_cloche_et_onglet_nomment_le_meme_devis_avec_une_v2_brouillon(self):
        # F6 (revue r4) — un brouillon plus récent que le devis envoyé : la
        # cloche « Devis final à cocher » nomme le devis de l'encadré de l'onglet.
        envoye = self._devis_envoye()
        _terrain.Devis.objects.create(
            company=self.company, reference='DEV-VCAD-0002', client=envoye.client,
            lead=self.lead, statut=_terrain.Devis.Statut.BROUILLON,
            taux_tva=_terrain.Decimal('20.00'))
        resp = self._responsable_qui_coche()
        _, visite, _ = self._constater(0, owner=resp)
        propose = selectors._devis_final_propose(visite, resp)
        self.assertEqual(propose['reference'], 'DEV-VCAD-0002')
        self.assertIn('le devis DEV-VCAD-0002 attend', Notification.objects.get(
            recipient=resp, event_type=EventType.VISITE_RETOUR_TERRAIN).body)

    def test_constat_avant_la_date_refuse_en_clair(self):
        reponse, visite, recus = self._constater(-1)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('16/09/2026', reponse.data['detail'])
        self.assertNotIn('409', reponse.data['detail'])
        self.assertEqual(visite.statut, VisiteTerrain.Statut.BROUILLON)
        self.assertIsNone(visite.date_realisee)
        self.assertEqual(recus, [])

    def test_constat_idempotent_et_valider_refuse_toujours_l_incomplet(self):
        _, visite, _ = self._constater(0, statut=VisiteTerrain.Statut.EN_COURS)
        date_realisee = visite.date_realisee
        rendue, refus = services.constater_visite_faite(visite, self.commercial)
        self.assertIsNone(refus)
        self.assertEqual(rendue.date_realisee, date_realisee)
        valider = auth(self.bureau).post(
            f'/api/django/visites/visites/{visite.pk}/valider/', {},
            format='json')
        self.assertGreaterEqual(valider.status_code, 400, valider.data)
        visite.refresh_from_db()
        self.assertEqual(visite.statut, VisiteTerrain.Statut.TERMINEE)

    def test_terminer_sans_constat_garde_la_completude(self):
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, commercial=self.commercial,
            date_prevue=AUJOURDHUI)
        reponse = self.api.post(
            f'/api/django/visites/visites/{visite.pk}/terminer/',
            {'constat': 'oui'}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('manquants', reponse.data)


QUALIFICATION_VALIDE = {
    'temperature': 'chaud',
    'devis': 'convient',
    'decideur': 'seul',
    'frein': 'aucun',
    'declencheur': 'economies',
    'rappel': 'demain_matin',
}


class QualificationVocabulaireTests(TestCase):
    """Le vocabulaire FERMÉ, isolé — aucune base n'est nécessaire."""

    def test_accepte_une_saisie_complete(self):
        propre, erreurs = qualification.valider(dict(QUALIFICATION_VALIDE))
        self.assertEqual(erreurs, {})
        self.assertEqual(propre['temperature'], 'chaud')
        # Les champs libres absents sortent VIDES, jamais ``None``.
        self.assertEqual(propre['devis_details'], '')
        self.assertEqual(propre['conseil_closing'], '')

    def test_refuse_une_valeur_inconnue_en_nommant_le_champ(self):
        saisie = dict(QUALIFICATION_VALIDE, temperature='bouillant')
        propre, erreurs = qualification.valider(saisie)
        self.assertIsNone(propre)
        self.assertEqual(list(erreurs), ['temperature'])
        self.assertIn('bouillant', erreurs['temperature'][0])

    def test_refuse_un_champ_obligatoire_manquant(self):
        saisie = dict(QUALIFICATION_VALIDE)
        del saisie['decideur']
        propre, erreurs = qualification.valider(saisie)
        self.assertIsNone(propre)
        self.assertIn('decideur', erreurs)

    def test_refuse_un_champ_inconnu_plutot_que_de_lignorer(self):
        saisie = dict(QUALIFICATION_VALIDE, budget='50000')
        propre, erreurs = qualification.valider(saisie)
        self.assertIsNone(propre)
        self.assertIn('budget', erreurs)

    def test_exige_le_detail_quand_le_devis_est_a_reprendre(self):
        for valeur in ('a_modifier', 'nouveau'):
            saisie = dict(QUALIFICATION_VALIDE, devis=valeur)
            propre, erreurs = qualification.valider(saisie)
            self.assertIsNone(propre, valeur)
            self.assertIn('devis_details', erreurs)

    def test_accepte_le_detail_quand_il_est_fourni(self):
        saisie = dict(QUALIFICATION_VALIDE, devis='a_modifier',
                      devis_details='Ajouter une batterie 5 kWh.')
        propre, erreurs = qualification.valider(saisie)
        self.assertEqual(erreurs, {})
        self.assertEqual(propre['devis_details'],
                         'Ajouter une batterie 5 kWh.')

    def test_borne_les_champs_libres(self):
        saisie = dict(QUALIFICATION_VALIDE,
                      conseil_closing='x' * (qualification.MAX_CONSEIL + 1))
        propre, erreurs = qualification.valider(saisie)
        self.assertIsNone(propre)
        self.assertIn('conseil_closing', erreurs)

    def test_refuse_autre_chose_quun_objet(self):
        propre, erreurs = qualification.valider('chaud')
        self.assertIsNone(propre)
        self.assertIn('qualification', erreurs)

    def test_la_phrase_suit_lordre_du_vocabulaire(self):
        phrase = qualification.phrase(dict(QUALIFICATION_VALIDE))
        self.assertEqual(
            phrase,
            'Qualification : Client chaud — prêt à signer · Le devis convient '
            '· Décide seul · Frein : aucun · L\'a accroché : les économies · '
            'Rappeler demain matin.')

    def test_la_phrase_insere_le_detail_du_devis(self):
        phrase = qualification.phrase(dict(
            QUALIFICATION_VALIDE, devis='a_modifier',
            devis_details='Ajouter une batterie'))
        self.assertIn('Devis à modifier : Ajouter une batterie', phrase)

    def test_une_qualification_absente_ne_rend_aucune_phrase(self):
        self.assertEqual(qualification.phrase(None), '')
        self.assertEqual(qualification.phrase({}), '')
        self.assertEqual(qualification.conseil(None), '')

    def test_le_moment_de_rappel_dicte_le_delai(self):
        self.assertEqual(qualification.jours_avant_rappel(
            dict(QUALIFICATION_VALIDE, rappel='demain_matin')), 1)
        self.assertEqual(qualification.jours_avant_rappel(
            dict(QUALIFICATION_VALIDE, rappel='demain_soir')), 1)
        self.assertEqual(qualification.jours_avant_rappel(
            dict(QUALIFICATION_VALIDE, rappel='cette_semaine')), 3)
        self.assertEqual(qualification.jours_avant_rappel(None), 1)

    def test_devis_a_reprendre(self):
        self.assertFalse(qualification.devis_a_reprendre(
            dict(QUALIFICATION_VALIDE)))
        self.assertTrue(qualification.devis_a_reprendre(
            dict(QUALIFICATION_VALIDE, devis='nouveau')))


class QualificationApiTests(VisiteCadenceBase):
    """L'action ``POST <pk>/qualification/`` — réservée à l'ASSIGNÉ."""

    def setUp(self):
        super().setUp()
        self.visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            commercial=self.commercial, date_prevue=AUJOURDHUI)
        self.url = (f'/api/django/visites/visites/{self.visite.pk}'
                    '/qualification/')

    def test_caractere_nul_refuse_avant_le_jsonb(self):
        # Vérification 41799309706 : DataError (500) sur devis_details.
        corps = dict(QUALIFICATION_VALIDE, conseil_closing='a\x00b')
        reponse = self.api.post(self.url, corps, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)

    def test_enregistre_et_rend_lagregat(self):
        reponse = self.api.post(self.url, dict(QUALIFICATION_VALIDE),
                                format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['qualification']['temperature'],
                         'chaud')
        self.visite.refresh_from_db()
        self.assertEqual(self.visite.qualification['declencheur'],
                         'economies')

    def test_lagregat_porte_null_tant_que_rien_nest_saisi(self):
        reponse = self.api.get(
            f'/api/django/visites/visites/{self.visite.pk}/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIn('qualification', reponse.data)
        self.assertIsNone(reponse.data['qualification'])

    def test_refus_par_champ(self):
        reponse = self.api.post(
            self.url, dict(QUALIFICATION_VALIDE, frein='cher'),
            format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('frein', reponse.data['erreurs'])
        self.visite.refresh_from_db()
        self.assertIsNone(self.visite.qualification)

    def test_reservee_a_lassigne(self):
        reponse = auth(self.bureau).post(
            self.url, dict(QUALIFICATION_VALIDE), format='json')
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.visite.refresh_from_db()
        self.assertIsNone(self.visite.qualification)

    def test_refusee_sur_une_visite_validee(self):
        self.visite.statut = VisiteTerrain.Statut.VALIDEE
        self.visite.save(update_fields=['statut'])
        reponse = self.api.post(self.url, dict(QUALIFICATION_VALIDE),
                                format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('statut', reponse.data['erreurs'])

    def test_isolation_societe(self):
        etrangere = VisiteTerrain.objects.create(
            company=self.autre, lead=self.lead_autre,
            commercial=self.etranger)
        reponse = self.api.post(
            f'/api/django/visites/visites/{etrangere.pk}/qualification/',
            dict(QUALIFICATION_VALIDE), format='json')
        self.assertEqual(reponse.status_code, 404)


class EvenementsEtEventTypesTests(TestCase):
    """Gardes YEVNT7/NTPLT12 — aucun orphelin silencieux sur le bus."""

    def test_les_deux_evenements_sont_catalogues(self):
        from core import event_coverage

        orphelins = event_coverage.uncatalogued_events()
        self.assertNotIn('visite_planifiee', orphelins)
        self.assertNotIn('visite_terminee', orphelins)

    def test_les_deux_evenements_ont_un_abonne(self):
        from core import event_coverage

        orphelins = event_coverage.orphan_signals()
        self.assertNotIn('visite_planifiee', orphelins)
        self.assertNotIn('visite_terminee', orphelins)

    def test_les_deux_eventtypes_ont_un_producteur(self):
        from core import event_coverage

        sans_producteur = event_coverage.unproduced_eventtypes()
        self.assertNotIn('VISITE_RETOUR_TERRAIN', sans_producteur)
        self.assertNotIn('VISITE_TERRAIN_A_VALIDER', sans_producteur)

    def test_les_cles_sont_distinctes(self):
        self.assertEqual(EventType.VISITE_RETOUR_TERRAIN,
                         'visite_retour_terrain')
        self.assertEqual(EventType.VISITE_TERRAIN_A_VALIDER,
                         'visite_terrain_a_valider')
        self.assertNotEqual(EventType.VISITE_TERRAIN_A_VALIDER,
                            EventType.VISITE_TERRAIN_VALIDEE)


class RetourTerrainHorsLigneVersionTests(VisiteCadenceBase):
    """AVIS39 — le retour terrain ne rafraîchit pas ``updated_at`` (version des
    MESURES, garde AANA40/42) : la première op ``visite.mesures`` mise en file
    après lui ne part plus en faux conflit."""

    BATCH = '/api/django/offlinesync/operations/batch/'

    def setUp(self):
        super().setUp()
        self.visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, commercial=self.commercial)

    def test_poser_retour_terrain_ne_touche_pas_updated_at(self):
        VisiteTerrain.objects.filter(pk=self.visite.pk).update(
            updated_at=datetime.datetime(2020, 1, 1,
                                         tzinfo=datetime.timezone.utc))
        self.visite.refresh_from_db()
        avant = self.visite.updated_at
        services.poser_retour_terrain(self.visite, 'Tableau saturé.')
        self.visite.refresh_from_db()
        self.assertEqual(self.visite.retour_terrain, 'Tableau saturé.')
        self.assertEqual(self.visite.updated_at, avant)

    def test_retour_terrain_puis_mesures_en_file_sans_faux_conflit(self):
        base = self.visite.updated_at.isoformat()
        ops = [
            {'client_op_id': 'avis39-retour', 'op_type': 'visite.retour_terrain',
             'payload': {'visite': self.visite.id,
                         'retour_terrain': 'Tableau saturé.'}},
            {'client_op_id': 'avis39-mesures', 'op_type': 'visite.mesures',
             'payload': {'visite': self.visite.id, 'categorie': 'toiture',
                         'valeurs': {'longueur_m': 12.5},
                         'base_updated_at': base}},
        ]
        reponse = self.api.post(self.BATCH, {'ops': ops}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual([r['status'] for r in reponse.data['results']],
                         ['applied', 'applied'], reponse.data)
        self.assertEqual(reponse.data['conflicts'], 0)
        self.visite.refresh_from_db()
        self.assertEqual(self.visite.retour_terrain, 'Tableau saturé.')
        self.assertEqual(self.visite.mesures['toiture']['longueur_m'], 12.5)


class DevisFinalProposeTests(_terrain.VisiteTerrainBase):
    """CADV123 — ``devis_final_propose`` (ici : ``test_visite_terrain.py`` ne grossit plus)."""

    _devis = _terrain.PanneauClientDevisTests._devis

    def _propose(self, visite_id, statut):
        """CADV123 — ``devis_final_propose`` servi pour la visite à ``statut``."""
        VisiteTerrain.objects.filter(pk=visite_id).update(statut=statut)
        return self.api.get(
            f'/api/django/visites/visites/{visite_id}/').data['devis_final_propose']

    def test_devis_final_propose_apres_la_cloture(self):
        devis, visite_id = self._devis(), self.creer_visite()
        for statut in (VisiteTerrain.Statut.TERMINEE, VisiteTerrain.Statut.VALIDEE):
            self.assertEqual(self._propose(visite_id, statut), {
                'devis_id': devis.id, 'reference': 'DEV-VT4-0001', 'deja_final': False,
                'peut_cocher': False})
        _terrain.Devis.objects.filter(pk=devis.pk).update(etude_params={'devis_final': True})
        self.assertIs(self._propose(visite_id, 'terminee')['deja_final'], True)
        self.assertEqual(_terrain.Devis.objects.get(pk=devis.pk).statut, _terrain.Devis.Statut.ENVOYE)

    def test_devis_final_propose_nul_visite_ouverte(self):
        devis, visite_id = self._devis(), self.creer_visite()
        for statut in ('brouillon', 'en_cours', 'a_refaire', 'annulee'):
            self.assertIsNone(self._propose(visite_id, statut), statut)
        _terrain.Devis.objects.filter(pk=devis.pk).update(statut=_terrain.Devis.Statut.REFUSE)
        self.assertIsNone(self._propose(visite_id, 'terminee'))

    def test_r2_02_peut_cocher_suit_la_garde_et_la_portee_d_etude_params(self):
        """R2-02 — un rôle terrain sans écriture Ventes : « Devis final » proposé mais
        ``peut_cocher`` faux, comme la route ``etude-params`` qui le refuse ; un
        administrateur de la société : vrai."""
        devis, visite_id = self._devis(), self.creer_visite()
        self.assertIs(self._propose(visite_id, 'terminee')['peut_cocher'], False)
        refus = self.api.patch(f'/api/django/ventes/devis/{devis.id}/etude-params/',
                               {'devis_final': True}, format='json')
        self.assertIn(refus.status_code, (403, 404), refus.data)
        admin = User.objects.create_user(username='vt4-admin-r202', password='x',
                                         company=self.company, is_superuser=True,
                                         is_staff=True)
        servi = selectors._devis_final_propose(VisiteTerrain.objects.get(pk=visite_id), admin)
        self.assertEqual(servi, {'devis_id': devis.id, 'reference': 'DEV-VT4-0001',
                                 'deja_final': False, 'peut_cocher': True})

    def test_r2_03_sans_panneau_devis_jamais_nomme_mais_reste_a_cocher(self):
        """R2-03 — un technicien (sans le panneau devis) : le devis n'est pas
        nommé, ``peut_cocher`` faux — l'écran dit que le responsable le coche."""
        self._devis()
        visite_id = self.creer_visite()
        VisiteTerrain.objects.filter(pk=visite_id).update(statut='terminee')
        tech = _terrain.make_user(self.company, 'vt4-tech-r203',
                                  ['crm_voir', 'visites_voir', 'visites_modifier'])
        self.assertEqual(
            selectors._devis_final_propose(VisiteTerrain.objects.get(pk=visite_id), tech),
            {'devis_id': None, 'reference': None, 'deja_final': False, 'peut_cocher': False})

    def test_forme_du_contrat_cadv122(self):
        contrat = _terrain.echantillon('visite_terrain')
        forme = contrat['ajout_cadv122_devis_final_propose']['forme']
        self.assertEqual(contrat['exemple_devis_final_propose'], forme)
        self._devis()
        servi = self._propose(self.creer_visite(), 'terminee')
        self.assertEqual(sorted(servi), sorted(forme))
        self.assertTrue(all('devis_final_propose' in contrat[k] for k in (
            'exemple', 'exemple_point_eau', 'exemple_ci', 'exemple_ci_mt',
            'exemple_ci_commerce')))
