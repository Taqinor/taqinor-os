"""MRY9 — Les six déclencheurs d'arrêt, et l'unique fonction qui les sert.

La faute la plus visible qu'un CRM puisse commettre est de relancer un client
qui vient de signer. Six chemins mènent à « on arrête » ; deux implémentations
auraient dérivé, donc il n'y en a qu'UNE (`services.arreter_cadence`), et ce
fichier prouve que chacun des six l'emprunte :

  (a) devis accepté           (d) « ne plus contacter »
  (b) passage SIGNED / COLD   (e) issue d'appel joint / intéressé / refus
  (c) lead perdu — les TROIS chemins (fiche, masse, refus de devis)

Il verrouille aussi les deux nuances qui font la différence :
  * « joint » n'arrête PAS la cadence après devis (un client joint reste à
    relancer sur sa proposition) ;
  * « refus » au téléphone n'écrit PAS `perdu` — c'est une décision humaine
    qui exige un motif (MRY22), pas un effet de bord d'un appel.
"""
import datetime

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm import horaires, stages
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.cadence_plan import arreter_cadence, initialiser_plan_relance
from apps.crm.fiche_funnel import avancer_stage_lead_vers
from apps.parametres.models import CompanyProfile

User = get_user_model()

LUNDI = datetime.datetime(2026, 9, 7, 9, 0, tzinfo=horaires.CASABLANCA)


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


def _poser_plan_direct(lead, cadence, depart):
    """Pose les touches d'une cadence en DIRECT (mêmes échéances que l'ancien
    ``initialiser_plan_relance`` pré-CADX : échues + première à venir ;
    partition entière pour ``reveil``).

    CADX (15/09/2026) interdit désormais le DOUBLE-INIT (une seule cadence
    active par lead) — mais ces tests pincent ``arreter_cadence`` sur un lead
    MULTI-cadences, un état que les DONNÉES héritées peuvent porter : on le
    fabrique donc sans passer par la porte gardée."""
    from django.utils import timezone as _tz

    from apps.crm import horaires as _h
    from apps.crm.cadence_plan import _normaliser_depart, calculer_echeances_cadence

    ancre = _normaliser_depart(depart)
    maintenant = _tz.now()
    reactive = cadence != 'reveil'
    etapes = []
    for gabarit, echeance in calculer_echeances_cadence(
            lead, cadence, ancre):
        etapes.append(RelanceEtape.objects.create(
            company=lead.company, lead=lead, cadence=cadence,
            ordre=gabarit.ordre, canal=gabarit.canal,
            libelle=gabarit.libelle,
            template_cle=getattr(gabarit, 'template_cle', '') or '',
            due_at=echeance,
            due_date=echeance.astimezone(_h.CASABLANCA).date(),
            cadence_depart=ancre))
        if reactive and echeance >= maintenant:
            break
    return etapes


class _Base(TestCase):
    slug = 'mry9'

    def setUp(self):
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Prospect', owner=self.acteur)
        self.contact = initialiser_plan_relance(
            self.lead, self.acteur, depart=LUNDI, cadence='contact')
        # CADX — un second init REMPLACERAIT le contact : l'état parallèle du
        # test se pose en direct (voir _poser_plan_direct).
        self.apres = _poser_plan_direct(self.lead, 'apres_devis', LUNDI)

    def _ouvertes(self, cadence=None):
        qs = self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE)
        if cadence:
            qs = qs.filter(cadence=cadence)
        return qs.count()


class ArreterCadenceTests(_Base):
    slug = 'mry9-fn'

    def test_arrete_tout_par_defaut(self):
        n = arreter_cadence(self.lead, user=self.acteur, motif='signé')
        self.assertEqual(n, len(self.contact) + len(self.apres))
        self.assertEqual(self._ouvertes(), 0)

    def test_arrete_seulement_les_cadences_demandees(self):
        arreter_cadence(self.lead, user=self.acteur, motif='joint',
                        cadences=['contact'])
        self.assertEqual(self._ouvertes('contact'), 0)
        self.assertEqual(self._ouvertes('apres_devis'), len(self.apres))

    def test_le_motif_est_ecrit_sur_chaque_touche(self):
        """CKP1 — les touches arrêtées sont ANNULÉES (moteur), jamais
        « sautées » : le motif reste écrit, mais AUCUN nom d'humain n'y est
        estampillé. Avant, l'utilisateur qui déclenchait l'événement se
        retrouvait crédité de neuf sauts qu'il n'avait pas décidés."""
        arreter_cadence(self.lead, user=self.acteur, motif='ne plus contacter')
        annulees = self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.ANNULEE)
        self.assertGreater(annulees.count(), 0)
        for etape in annulees:
            self.assertEqual(etape.note, 'ne plus contacter')
            self.assertIsNone(etape.traite_par)
            self.assertIsNotNone(etape.traite_le)
        # …et RIEN n'est compté comme un saut humain.
        self.assertEqual(
            self.lead.relance_etapes.filter(
                statut=RelanceEtape.Statut.SAUTEE).count(), 0)

    def test_une_seule_note_chatter(self):
        avant = LeadActivity.objects.filter(lead=self.lead).count()
        arreter_cadence(self.lead, user=self.acteur, motif='signé')
        self.assertEqual(
            LeadActivity.objects.filter(lead=self.lead).count(), avant + 1)

    def test_idempotente_sans_touche_ouverte(self):
        arreter_cadence(self.lead, user=self.acteur, motif='signé')
        avant = LeadActivity.objects.filter(lead=self.lead).count()
        n = arreter_cadence(self.lead, user=self.acteur, motif='signé')
        self.assertEqual(n, 0)
        # Pas même une note : sinon chaque passage d'étape empilerait des
        # lignes vides dans l'historique du lead.
        self.assertEqual(
            LeadActivity.objects.filter(lead=self.lead).count(), avant)

    def test_relance_date_est_recalculee_puis_videe(self):
        arreter_cadence(self.lead, user=self.acteur, motif='joint',
                        cadences=['contact'])
        self.lead.refresh_from_db()
        restante = self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).order_by('due_date').first()
        self.assertEqual(self.lead.relance_date, restante.due_date)
        arreter_cadence(self.lead, user=self.acteur, motif='signé')
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.relance_date)

    def test_ne_touche_pas_le_lead_dune_autre_societe(self):
        autre = _company('mry9-autre')
        owner = User.objects.create_user(
            username='mry9-autre-u', password='x', company=autre)
        lead_autre = Lead.objects.create(
            company=autre, nom='Voisin', owner=owner)
        etapes = initialiser_plan_relance(lead_autre, owner, depart=LUNDI)
        arreter_cadence(self.lead, user=self.acteur, motif='signé')
        self.assertEqual(
            lead_autre.relance_etapes.filter(
                statut=RelanceEtape.Statut.A_FAIRE).count(), len(etapes))


class DeclencheurEtapeTests(_Base):
    """(b) — SIGNED arrête tout ; COLD ne touche pas les réveils."""

    slug = 'mry9-stage'

    def test_signed_arrete_tout(self):
        avancer_stage_lead_vers(self.lead, self.acteur, stages.SIGNED)
        self.assertEqual(self._ouvertes(), 0)

    def test_cold_arrete_contact_et_apres_devis(self):
        avancer_stage_lead_vers(self.lead, self.acteur, stages.COLD)
        self.assertEqual(self._ouvertes('contact'), 0)
        self.assertEqual(self._ouvertes('apres_devis'), 0)

    def test_froid_manuel_arrete_le_filet_generique(self):
        """ACVI38 — parqué au Froid : plus d'étape de filet à faire."""
        filet = _poser_plan_direct(self.lead, 'generique', LUNDI)
        self.assertTrue(filet)
        avancer_stage_lead_vers(self.lead, self.acteur, stages.COLD)
        self.assertEqual(self._ouvertes('generique'), 0)

    def test_cold_ne_touche_pas_les_reveils(self):
        """COLD est un PARKING : arrêter les réveils J30/J60 condamnerait le
        lead à ne plus jamais être réveillé (MRY11)."""
        # CADX — l'init réveil serait refusé sous contact/après-devis actifs
        # (dans le vrai flux, ils sont annulés AVANT) : pose directe.
        reveils = _poser_plan_direct(self.lead, 'reveil', LUNDI)
        avancer_stage_lead_vers(self.lead, self.acteur, stages.COLD)
        self.assertEqual(self._ouvertes('reveil'), len(reveils))

    def test_erreur_base_arret_cadence_n_annule_pas_la_transition(self):
        """ASOC6 (C-ASOC-003) — une erreur base dans l'arrêt de cadence reste
        dans le point de sauvegarde de l'abonné : la transaction de
        l'émetteur reste utilisable (relecture SIGNED), la cadence non
        arrêtée est seulement journalisée."""
        from unittest import mock

        from django.db import connection

        def _panne(*args, **kwargs):
            with connection.cursor() as curseur:
                curseur.execute('SELECT 1/0')

        with mock.patch('apps.crm.receivers_cadence.arreter_cadence',
                        side_effect=_panne), \
                self.assertLogs('apps.crm', level='WARNING'):
            avancer_stage_lead_vers(self.lead, self.acteur, stages.SIGNED)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.SIGNED)


class DeclencheurIssueAppelTests(_Base):
    """(e) — l'issue de l'appel arrête la BONNE cadence, et elle seule."""

    slug = 'mry9-outcome'

    #: Sentinelle : `None` est une VALEUR valide (activité système), on ne
    #: peut donc pas s'en servir comme « paramètre absent ».
    _DEFAUT = object()

    def _appel(self, outcome, user=_DEFAUT):
        return LeadActivity.objects.create(
            company=self.company, lead=self.lead,
            user=self.acteur if user is self._DEFAUT else user,
            kind=LeadActivity.Kind.APPEL, outcome=outcome, body='Appel')

    def test_joint_arrete_contact_seulement(self):
        self._appel('joint')
        self.assertEqual(self._ouvertes('contact'), 0)
        self.assertEqual(self._ouvertes('apres_devis'), len(self.apres))

    def test_interesse_arrete_contact_seulement(self):
        self._appel('interesse')
        self.assertEqual(self._ouvertes('contact'), 0)
        self.assertEqual(self._ouvertes('apres_devis'), len(self.apres))

    def test_refus_arrete_les_deux_sans_marquer_perdu(self):
        self._appel('refuse')
        # QJ-INVARIANT (07/09/2026) : les DEUX cadences sont arrêtées, mais le
        # dossier ne disparaît pas — une étape « décider la suite » reste (la
        # liste ne se termine que par Froid ou Signé ; « perdu » ci-dessous la
        # retire).
        self.assertEqual(self._ouvertes('contact'), 0)
        self.assertEqual(self._ouvertes('apres_devis'), 0)
        self.assertEqual(self._ouvertes('generique'), 1)
        self.lead.refresh_from_db()
        self.assertFalse(
            self.lead.perdu,
            "« perdu » est une décision humaine avec motif (MRY22), jamais "
            "un effet de bord d'un appel.")

    def test_une_issue_neutre_ne_change_rien(self):
        self._appel('non_joint')
        self.assertEqual(self._ouvertes('contact'), len(self.contact))

    def test_une_activite_systeme_ne_decide_pas(self):
        self._appel('joint', user=None)
        self.assertEqual(self._ouvertes('contact'), len(self.contact))


class DeclencheurPerduTests(_Base):
    """(c) — les TROIS chemins vers « perdu » arrêtent les relances."""

    slug = 'mry9-perdu'

    def _api(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        return api

    def test_patch_de_la_fiche(self):
        resp = self._api().patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'perdu': True, 'motif_perte': 'Prix'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._ouvertes(), 0)

    def test_toutes_les_portes_annulent_le_rendez_vous(self):
        """ACVI24 — lot perdu et archivage vident ``visite_prevue_le``."""
        from django.utils import timezone

        from apps.crm.fiche_bulk import apply_bulk_action
        from apps.visites.services import planifier_visite

        for op, params in (('set_perdu', {'motif': 'Prix'}), ('archive', {})):
            lead = Lead.objects.create(
                company=self.company, nom=op, owner=self.acteur,
                telephone='+2126610000' + ('41' if op == 'archive' else '42'))
            jour = timezone.localdate() + datetime.timedelta(days=5)
            _, erreurs = planifier_visite(lead, self.acteur, jour)
            self.assertEqual(erreurs, {})
            lead.refresh_from_db()
            self.assertEqual(lead.visite_prevue_le, jour)
            apply_bulk_action(company=self.company, user=self.acteur,
                              lead_ids=[lead.pk], op=op, params=params)
            lead.refresh_from_db()
            self.assertIsNone(lead.visite_prevue_le, op)

    def test_action_en_masse(self):
        from apps.crm.fiche_bulk import apply_bulk_action
        apply_bulk_action(
            company=self.company, user=self.acteur, lead_ids=[self.lead.pk],
            op='set_perdu', params={'motif': 'Concurrent'})
        self.assertEqual(self._ouvertes(), 0)

    def test_refus_de_devis_avec_marquage_perdu(self):
        from core.events import devis_refused

        class _Devis:
            pk = 1
            lead_id = self.lead.pk
            company = self.company
        devis_refused.send(
            sender='test', devis=_Devis, user=self.acteur,
            motif_refus='Trop cher', marquer_lead_perdu=True)
        self.assertEqual(self._ouvertes(), 0)
        self.lead.refresh_from_db()
        self.assertTrue(self.lead.perdu)


class DeclencheurNePlusContacterTests(_Base):
    """(d) — « ne plus contacter » coupe tout, sans marquer perdu."""

    slug = 'mry9-npc'

    def test_patch_arrete_tout_sans_marquer_perdu(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        resp = api.patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'ne_plus_contacter': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._ouvertes(), 0)
        self.lead.refresh_from_db()
        self.assertTrue(self.lead.ne_plus_contacter)
        self.assertFalse(self.lead.perdu)


class ActionArreterRelanceTests(_Base):
    slug = 'mry9-action'

    def _api(self, user=None):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user or self.acteur)}'))
        return api

    def test_motif_obligatoire(self):
        resp = self._api().post(
            f'/api/django/crm/leads/{self.lead.pk}/relance/arreter/',
            {}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('motif', resp.data)

    def test_arrete_et_renvoie_le_compte(self):
        resp = self._api().post(
            f'/api/django/crm/leads/{self.lead.pk}/relance/arreter/',
            {'motif': 'Client injoignable'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(
            resp.data['arretees'], len(self.contact) + len(self.apres))
        # L5S-050 — les suivis arrêtés laissent « Décider la suite ».
        ouverte = self.lead.relance_etapes.get(
            statut=RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(ouverte.cle, 'decider_suite')

    def test_cadences_ciblees(self):
        resp = self._api().post(
            f'/api/django/crm/leads/{self.lead.pk}/relance/arreter/',
            {'motif': 'joint', 'cadences': ['contact']}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._ouvertes('apres_devis'), len(self.apres))

    def test_lead_dune_autre_societe_404(self):
        autre = _company('mry9-action-autre')
        owner = User.objects.create_user(
            username='mry9-action-autre-u', password='x', company=autre)
        lead_autre = Lead.objects.create(
            company=autre, nom='Voisin', owner=owner)
        resp = self._api().post(
            f'/api/django/crm/leads/{lead_autre.pk}/relance/arreter/',
            {'motif': 'test'}, format='json')
        self.assertEqual(resp.status_code, 404)


class BackfillAnnuleeTests(_Base):
    """CKP1 — la data migration 0097 rétrodate l'historique.

    Sans elle, la vue d'adhérence (CKP3) lirait des milliers de cadences que
    le MOTEUR a arrêtées (client joint, lead signé…) comme autant de
    manquements de Meryem. La fonction de migration ne reçoit qu'un ``apps``
    dont elle appelle ``get_model`` : on lui passe le registre RÉEL.
    """
    slug = 'mry9-backfill'

    def _migration(self):
        import importlib
        return importlib.import_module(
            'apps.crm.migrations.0097_ckp1_relanceetape_annulee')

    def _touche(self, note, statut, **kw):
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact',
            ordre=90, due_date=LUNDI.date(), canal='appel',
            libelle='Appel', statut=statut, note=note, **kw)

    def test_un_motif_moteur_connu_bascule_en_annulee(self):
        from django.apps import apps as registre
        migration = self._migration()
        cibles = [self._touche(motif, RelanceEtape.Statut.SAUTEE,
                               traite_par=self.acteur)
                  for motif in migration.MOTIFS_MOTEUR]
        migration.basculer_vers_annulee(registre, None)
        for etape in cibles:
            etape.refresh_from_db()
            self.assertEqual(etape.statut, RelanceEtape.Statut.ANNULEE,
                             etape.note)
            # Le nom estampillé à tort par l'ancien code est retiré.
            self.assertIsNone(etape.traite_par)

    def test_un_saut_humain_sans_motif_moteur_reste_sautee(self):
        """Dans le doute, la décision reste au compte de l'HUMAIN — jamais
        l'inverse : une note libre ne devient pas une annulation moteur."""
        from django.apps import apps as registre
        libre = self._touche('pas joint, je réessaie demain',
                             RelanceEtape.Statut.SAUTEE,
                             traite_par=self.acteur)
        self._migration().basculer_vers_annulee(registre, None)
        libre.refresh_from_db()
        self.assertEqual(libre.statut, RelanceEtape.Statut.SAUTEE)
        self.assertEqual(libre.traite_par, self.acteur)

    def test_le_reverse_ramene_tout_a_sautee(self):
        from django.apps import apps as registre
        migration = self._migration()
        etape = self._touche('lead signé', RelanceEtape.Statut.SAUTEE)
        migration.basculer_vers_annulee(registre, None)
        migration.revenir_a_sautee(registre, None)
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.SAUTEE)
        self.assertEqual(etape.note, 'lead signé')


class GelDesArretsTests(TestCase):
    """L5S-012 — gel des chemins qui ARRÊTENT un suivi : étape ouverte
    restante, étape de la fiche, raison écrite à l'historique."""
    slug = 'mry9-gel'

    def setUp(self):
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Essai suivi 001', owner=self.acteur,
            telephone='+212600000001')

    def _etat(self):
        self.lead.refresh_from_db()
        ouvertes = self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).count()
        return ouvertes, self.lead.stage

    def _ecrit(self, texte):
        return self.lead.activites.filter(body__contains=texte).exists()

    def _contact(self):
        initialiser_plan_relance(
            self.lead, self.acteur, depart=LUNDI, cadence='contact')

    def _devis(self):
        from decimal import Decimal

        from apps.crm.models import Client
        from apps.ventes.models import Devis
        client = Client.objects.create(
            company=self.company, nom='Essai suivi 002',
            email=f'{self.slug}@example.com')
        return Devis.objects.create(
            company=self.company, reference=f'DV-{self.slug}', client=client,
            lead=self.lead, statut='envoye', taux_tva=Decimal('20.00'),
            date_envoi=LUNDI)

    def _envoyer(self, devis):
        from core.events import devis_sent
        devis_sent.send(sender='test', devis=devis, user=self.acteur,
                        ancien_statut='brouillon')

    def _arreter(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        resp = api.post(
            f'/api/django/crm/leads/{self.lead.pk}/relance/arreter/',
            {'motif': 'Essai motif main'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def _cles_ouvertes(self):
        return [e.cle for e in self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE)]

    def test_arret_a_la_main(self):
        """L5S-050 — « Décider la suite » posée, étape de fiche inchangée, motif
        saisi écrit."""
        self._contact()
        self._arreter()
        self.assertEqual(self._etat(), (1, stages.NEW))
        self.assertEqual(self._cles_ouvertes(), ['decider_suite'])
        self.assertTrue(self._ecrit('Essai motif main'))

    def test_arret_a_la_main_d_une_fiche_close_ne_pose_rien(self):
        for champs in ({'stage': stages.SIGNED}, {'stage': stages.COLD},
                       {'perdu': True, 'motif_perte': 'Essai motif'}):
            with self.subTest(champs=champs):
                Lead.objects.filter(pk=self.lead.pk).update(
                    stage=stages.NEW, perdu=False, motif_perte=None)
                self.lead.refresh_from_db()
                self._contact()
                Lead.objects.filter(pk=self.lead.pk).update(**champs)
                self._arreter()
                self.assertEqual(self._cles_ouvertes(), [])

    def test_arret_a_la_main_ne_relance_pas_le_suivi_du_devis(self):
        self._envoyer(self._devis())
        self._arreter()
        self.assertEqual(self._etat(), (1, stages.QUOTE_SENT))
        self.assertEqual(self._cles_ouvertes(), ['decider_suite'])
        self.assertFalse(self.lead.relance_etapes.filter(
            cadence='apres_devis',
            statut=RelanceEtape.Statut.A_FAIRE).exists())

    def test_arreter_deux_fois_ne_pose_qu_une_etape(self):
        self._contact()
        self._arreter()
        self._arreter()
        ouvertes = self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(ouvertes.count(), 1)

    def test_devis_refuse(self):
        """Refus sans « marquer perdu » : une étape de décision, motif écrit."""
        from core.events import devis_refused
        devis = self._devis()
        self._envoyer(devis)
        devis_refused.send(sender='test', devis=devis, user=self.acteur,
                           motif_refus='Essai motif refus')
        self.assertEqual(self._etat(), (1, stages.QUOTE_SENT))
        self.assertTrue(self._ecrit('Essai motif refus'))

    def test_archive_puis_restauree(self):
        """Archivée : 0 étape, raison écrite. Restaurée : la prise de contact
        ne reprend pas, une étape « décider la suite » est posée."""
        from apps.crm.fiche_bulk import archiver_lead
        from apps.crm.fiche_ecritures import restaurer_lead
        self._contact()
        archiver_lead(self.lead, self.acteur)
        self.assertEqual(self._etat(), (0, stages.NEW))
        self.assertTrue(self._ecrit('lead archivé'))
        restaurer_lead(self.lead, self.acteur)
        self.assertEqual(self._etat(), (1, stages.NEW))
        etape = self.lead.relance_etapes.get(
            statut=RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(etape.cadence, 'generique')

    def test_constat_devis_envoye_panne_du_recepteur_entier(self):
        """Constat : le récepteur entier en panne, les 8 touches de prise de
        contact restent À FAIRE sur une fiche « devis envoyé », sans aucun suivi
        de proposition ni ligne d'historique sur la panne (journal seul)."""
        from unittest import mock
        self._contact()
        avant = self.lead.relance_etapes.count()
        with mock.patch(
                'apps.crm.receivers_cadence._planifier_apres_devis_on_devis_sent',
                side_effect=RuntimeError('panne')), \
                self.assertLogs('apps.crm', level='WARNING'):
            self._envoyer(self._devis())
        self.assertEqual(self._etat(), (avant, stages.QUOTE_SENT))
        self.assertFalse(
            self.lead.relance_etapes.filter(cadence='apres_devis').exists())
        self.assertFalse(self._ecrit('panne'))

    def test_devis_envoye_panne_pendant_la_planification(self):
        """L5S-051 — la panne survient après l'arrêt de la prise de contact :
        « Décider la suite » est posée ; la panne ne s'écrit qu'au journal."""
        from unittest import mock
        self._contact()
        with mock.patch(
                'apps.crm.receivers_cadence.initialiser_plan_relance',
                side_effect=RuntimeError('panne')), \
                self.assertLogs('apps.crm', level='WARNING'):
            self._envoyer(self._devis())
        self.assertEqual(self._etat(), (1, stages.QUOTE_SENT))
        self.assertEqual(self._cles_ouvertes(), ['decider_suite'])
        self.assertTrue(self._ecrit('devis envoyé'))
        self.assertFalse(self._ecrit('panne'))

    def _archiver_puis_restaurer(self):
        from apps.crm.fiche_bulk import archiver_lead
        from apps.crm.fiche_ecritures import restaurer_lead
        self.lead.refresh_from_db()
        archiver_lead(self.lead, self.acteur)
        self.assertEqual(self._cles_ouvertes(), [])
        restaurer_lead(self.lead, self.acteur)
        return self._cles_ouvertes()

    def test_archive_puis_restauree_garde_une_etape_dans_les_trois_cas(self):
        """L5S-052 — prise de contact, suivi de devis, fiche sans plan."""
        for cas, preparer in (
                ('sans plan', lambda: None),
                ('prise de contact', self._contact),
                ('suivi de devis', lambda: self._envoyer(self._devis()))):
            with self.subTest(cas=cas):
                preparer()
                self.assertEqual(len(self._archiver_puis_restaurer()), 1)

    def test_archive_puis_restauree_ne_rend_rien_a_une_fiche_hors_suivi(self):
        """L5S-052 — Froid, signée, « ne plus contacter »."""
        for champs in ({'stage': stages.COLD}, {'stage': stages.SIGNED},
                       {'ne_plus_contacter': True}):
            with self.subTest(champs=champs):
                Lead.objects.filter(pk=self.lead.pk).update(
                    stage=stages.NEW, ne_plus_contacter=False)
                self.lead.refresh_from_db()
                self._contact()
                Lead.objects.filter(pk=self.lead.pk).update(**champs)
                self.assertEqual(self._archiver_puis_restaurer(), [])
