"""SUIVI E19 — parquer au Froid ferme les étapes moteur restantes.

SUIVI-PARCOURS 30/09/2026 (table : « Après la dernière touche : le dossier part
au Froid et ses réveils sont programmés »). ``cloturer_cadence`` (MRY11)
parquait le lead au Froid puis démarrait les réveils — mais une étape de
FILET encore ouverte (cadence ``generique`` : « Appeler le client », « Rappeler
le client (il l'a demandé) »…) faisait lever ``CadenceActiveConflit`` à
``initialiser_plan_relance('reveil')`` (une seule cadence à la fois, CADX),
exception avalée : le lead restait au Froid SANS aucun réveil — et avec une
étape orpheline.

Décision : avant de poser les réveils, les étapes ``generique`` encore
ouvertes sont annulées (statut moteur, motif « dossier parqué au Froid »).

Horloge FIXE : mercredi 23/09/2026, 10 h à Casablanca.
"""
import ast
import datetime
import itertools
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import activity, horaires, stages, cadence_plan
from apps.crm.cadence_reperes import (
    CHAMP_MISE_AU_FROID, MOTIF_PARQUE_AU_FROID, MOTIF_PASSE_EN_FROID)
from apps.crm.controle_listes import mises_au_froid
from apps.crm.fiche_api_publique import update_lead_from_public_api
from apps.crm.liste_froide import (
    CLE_LISTE_FROIDE, TENTATIVES_MAX, noter_deux_appels_sans_reponse)
from apps.crm.cadence_config import (
    CLE_APPEL_APRES_REPONSE, CLE_DECIDER_SUITE, CLE_DEVIS, q_etape,
)
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.publicapi.bulk import _process_lead_row
from apps.publicapi.models import ApiKey
from apps.publicapi.portees import SCOPE_WRITE_LEADS
from apps.parametres.models import CompanyProfile
from apps.parametres.models_relance import CADENCES_DEFAUT, CadenceRelanceEtape

User = get_user_model()

GEL = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)
A_FAIRE = RelanceEtape.Statut.A_FAIRE
ANNULEE = RelanceEtape.Statut.ANNULEE

_seq = itertools.count(1)
CONTRAT_RECONTACT = json.loads(
    (Path(__file__).parent / 'contract_samples' / 'lead_recontact.json')
    .read_text(encoding='utf-8'))


class ParquerAuFroidTests(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        n = next(_seq)
        self.company = Company.objects.create(
            nom=f'Suivi E19 {n}', slug=f'suivi-e19-{n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        for cadence in CADENCES_DEFAUT:
            CadenceRelanceEtape.cadence_pour(self.company, cadence)
        self.acteur = User.objects.create_user(
            username=f'suivi-e19-resp-{n}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self.lead = Lead.objects.create(
            company=self.company, nom=f'Injoignable E19 {n}',
            stage=stages.CONTACTED, owner=self.acteur,
            telephone=f'+21266219{n:04d}')
        self._appels(self.lead)
        # CADV25 — ces réveils-là sont ceux d'un client déjà joint une fois.
        LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=self.lead, kind=LeadActivity.Kind.NOTE,
            outcome='joint', body='Joint autrefois.')])

    def _appels(self, lead, nombre=5):
        """CADV22 — les appels signés sans lesquels « injoignable » est refusé."""
        LeadActivity.objects.bulk_create([
            LeadActivity(company=self.company, lead=lead, user=self.acteur,
                         kind=LeadActivity.Kind.APPEL, body='Pas de réponse.')
            for _ in range(nombre)])

    def _filet_ouvert(self):
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='generique',
            ordre=1, canal=RelanceEtape.Canal.APPEL,
            libelle='Appeler le client — il a répondu au message',
            cle=CLE_APPEL_APRES_REPONSE,
            due_at=GEL + datetime.timedelta(days=3),
            due_date=(GEL + datetime.timedelta(days=3)).date())

    def _reveils(self):
        return self.lead.relance_etapes.filter(cadence='reveil',
                                               statut=A_FAIRE)

    def test_patch_froid_sans_raison_409_avec_raison_parque(self):
        # ACVI9 — raison exigée, puis parcage posé ; une seule ligne de raison.
        url = f'/api/django/crm/leads/{self.lead.pk}/'
        res = self.api.patch(url, {'stage': stages.COLD}, format='json')
        self.assertEqual(res.status_code, 409, res.content)
        self.assertEqual(res.data['parc_raison'],
                         ['Raison de mise au Froid obligatoire.'])
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.CONTACTED)
        res = self.api.patch(url, {'stage': stages.COLD, 'parc_raison': 'budget'},
                             format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertEqual(self.lead.parc_etat, 'nurture')
        self.assertEqual(self.lead.parc_raison, 'budget')
        self.assertEqual(self.lead.activites.filter(
            kind=LeadActivity.Kind.MODIFICATION, field='parc_raison').count(), 1)

    # ── L5F-274 — « Annuler » juste après un passage au Froid ──
    # Le corps exact de l'écran (``LeadsPage.jsx``, ``useLeadDraft.js``) :
    # ``{stage: <étape d'avant>, undo: true}``.

    def _patch(self, corps):
        return self.api.patch(f'/api/django/crm/leads/{self.lead.pk}/', corps,
                              format='json')

    def _parcage(self):
        self.lead.refresh_from_db()
        return (self.lead.stage, self.lead.parc_etat, self.lead.parc_raison,
                self.lead.parc_jusqu_au, self.lead.motif_perte, self.lead.tags)

    def _touches(self):
        self.lead.refresh_from_db()
        return (self.lead.relance_date, list(
            self.lead.relance_etapes.order_by('pk').values(
                'pk', 'cadence', 'ordre', 'cle', 'canal', 'statut', 'due_at',
                'due_date', 'note', 'outcome', 'traite_par', 'traite_le')))

    def _froid_puis_annuler(self, raison):
        etape = self.lead.stage
        res = self._patch({'stage': stages.COLD, 'parc_raison': raison})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data['stage'], stages.COLD)
        res = self._patch({'stage': etape, 'undo': True})
        self.assertEqual(res.status_code, 200, res.content)
        return res

    def test_annuler_le_froid_rend_le_parcage_vide_d_avant(self):
        from apps.crm.cadence_reveil_saison import motif_exclu_du_contact
        for raison in ('budget', 'concurrent'):  # nurture, puis archive
            with self.subTest(raison=raison):
                Lead.objects.filter(pk=self.lead.pk).update(
                    parc_etat=None, parc_raison=None, parc_jusqu_au=None)
                avant = self._parcage()
                res = self._froid_puis_annuler(raison)
                self.assertIsNone(
                    motif_exclu_du_contact(Lead.objects.get(pk=self.lead.pk)))
                self.assertEqual(self._parcage(), avant)
                # L'écran ne relit pas la liste : la réponse porte déjà tout.
                self.assertEqual(
                    (res.data['stage'], res.data['parc_etat'],
                     res.data['parc_raison'], res.data['parc_jusqu_au']),
                    avant[:4])

    def test_annuler_le_froid_rend_le_standby_date_d_avant(self):
        from apps.crm.fiche_funnel import parquer_lead
        parquer_lead(self.lead, 'plus_tard_date', datetime.date(2026, 11, 2),
                     self.acteur)
        avant = self._parcage()
        self.assertEqual(avant[1:4], ('standby', 'plus_tard_date',
                                      datetime.date(2026, 11, 2)))
        self._froid_puis_annuler('budget')
        self.assertEqual(self._parcage(), avant)

    def test_annuler_le_froid_garde_la_raison_que_le_froid_n_a_pas_changee(self):
        """Raison gardée d'un parcage passé (sortie ordinaire) : la remise au
        Froid sous la même raison n'écrit aucune ligne, rien n'est à défaire."""
        Lead.objects.filter(pk=self.lead.pk).update(
            parc_etat='nurture', parc_raison='budget')
        avant = self._parcage()
        self._froid_puis_annuler('budget')
        self.assertEqual(self._parcage(), avant)

    def test_une_sortie_ordinaire_du_froid_garde_les_colonnes_de_parcage(self):
        """Sans marqueur vérifié, rien ne change : sortie nue, recul confirmé,
        ou « Annuler » passé la fenêtre du serveur."""
        from apps.crm.serializers_lead import LeadSerializer
        tard = datetime.timedelta(seconds=LeadSerializer.UNDO_WINDOW_SECONDS + 1)
        for corps, delai in (({}, datetime.timedelta()),
                             ({'confirme_recul': True}, datetime.timedelta()),
                             ({'undo': True}, tard)):
            with self.subTest(corps=corps):
                res = self._patch({'stage': stages.COLD, 'parc_raison': 'budget'})
                self.assertEqual(res.status_code, 200, res.content)
                with frozen(GEL + delai):
                    res = self._patch({'stage': stages.CONTACTED, **corps})
                    self.assertEqual(res.status_code, 200, res.content)
                self.assertEqual(self._parcage()[:4],
                                 (stages.CONTACTED, 'nurture', 'budget', None))

    # L5F-274 — « Annuler » après un passage au Froid rend les touches fermées
    # par ce passage et la date de relance, par ``rouvrir_touches_arretees``
    # de la cadence (L5S-229) : l'état des touches est celui d'avant le Froid.
    def test_annuler_le_froid_remet_les_touches_prevues(self):
        filet = self._filet_ouvert()
        Lead.objects.filter(pk=self.lead.pk).update(relance_date=filet.due_date)
        avant = self._touches()
        self._froid_puis_annuler('budget')
        self.assertEqual(self._touches(), avant)

    # ── Demande 6 du suivi (L5S-089) — ``annuler_passage_au_froid`` ──
    def _au_froid_par(self, chemin, raison='budget'):
        if chemin == 'fiche':
            res = self._patch({'stage': stages.COLD, 'parc_raison': raison})
        elif chemin == 'lot':
            res = self.api.post('/api/django/crm/leads/bulk/', {
                'action': 'set_stage', 'ids': [self.lead.pk],
                'stage': stages.COLD, 'parc_raison': raison}, format='json')
        else:
            from apps.crm.fiche_funnel import parquer_lead
            self.lead.refresh_from_db()
            parquer_lead(self.lead, raison, None, self.acteur)
            self.lead.refresh_from_db()
            return
        self.assertEqual(res.status_code, 200, res.content)
        self.lead.refresh_from_db()

    def test_annuler_le_passage_au_froid_des_trois_chemins(self):
        from apps.crm.fiche_ecritures import annuler_passage_au_froid
        filet = self._filet_ouvert()
        for parc in ((None, None), ('nurture', 'trop_cher')):
            for chemin in ('fiche', 'lot', 'suivi'):
                with self.subTest(parc=parc, chemin=chemin):
                    Lead.objects.filter(pk=self.lead.pk).update(
                        relance_date=filet.due_date, parc_etat=parc[0],
                        parc_raison=parc[1], parc_jusqu_au=None)
                    avant = self._parcage(), self._touches()
                    self._au_froid_par(chemin)
                    self.assertEqual(self.lead.stage, stages.COLD)
                    self.assertNotEqual(self._touches(), avant[1])
                    self.assertTrue(
                        annuler_passage_au_froid(self.lead, self.acteur))
                    self.assertEqual((self._parcage(), self._touches()), avant)
                    derniere = self.lead.activites.filter(
                        field='stage').order_by('-pk').first()
                    self.assertEqual(
                        (derniere.old_value, derniere.new_value),
                        (stages.STAGE_LABELS[stages.COLD],
                         stages.STAGE_LABELS[stages.CONTACTED]))

    def test_annuler_le_passage_au_froid_refuse_sans_rien_ecrire(self):
        from apps.crm.fiche_ecritures import annuler_passage_au_froid

        def refuse():
            self.lead.refresh_from_db()
            avant = Lead.objects.values().get(pk=self.lead.pk)
            lignes = self.lead.activites.count()
            self.assertFalse(annuler_passage_au_froid(self.lead, self.acteur))
            self.assertEqual(Lead.objects.values().get(pk=self.lead.pk), avant)
            self.assertEqual(self.lead.activites.count(), lignes)

        refuse()  # jamais au Froid
        self._au_froid_par('suivi')
        Lead.objects.filter(pk=self.lead.pk).update(perdu=True)
        refuse()
        Lead.objects.filter(pk=self.lead.pk).update(
            perdu=False, stage=stages.FOLLOW_UP)
        refuse()  # déjà ressortie
        # Une ligne « Signé → Froid » d'avant le refus du 02/01/2027.
        Lead.objects.filter(pk=self.lead.pk).update(stage=stages.COLD)
        activity.log_bulk_change(
            self.lead, self.acteur, 'stage', stages.SIGNED, stages.COLD)
        refuse()  # venait de « Signé »
        self.lead.activites.filter(field='stage').delete()
        refuse()  # née au Froid : aucune ligne à défaire

    def test_une_veille_d_avant_n_est_pas_devinee(self):
        """Lot et suivi n'écrivent pas la date de la veille : parcage vidé."""
        from apps.crm.fiche_ecritures import annuler_passage_au_froid
        from apps.crm.fiche_funnel import parquer_lead
        parquer_lead(self.lead, 'plus_tard_date', datetime.date(2026, 11, 2),
                     self.acteur)
        self._au_froid_par('suivi')
        self.assertTrue(annuler_passage_au_froid(self.lead, self.acteur))
        self.assertEqual(self._parcage()[:4],
                         (stages.CONTACTED, None, None, None))

    def test_les_anciens_libelles_de_l_historique_restent_lisibles(self):
        """Demande 7 — quatre libellés changent ; une ligne d'hier se défait."""
        from apps.crm.fiche_ecritures import _valeur_de_parcage
        for ancien, neuf, code in (
                ('Injoignable', 'Injoignable après plusieurs essais', 'injoignable'),
                ('Pas maintenant (sans date)', 'Projet repoussé',
                 'pas_maintenant_sans_date'),
                ('Trop cher', 'Trop cher pour lui', 'trop_cher'),
                ('Acheté ailleurs', 'Déjà équipé', 'achete_ailleurs')):
            self.assertEqual(Lead.ParcRaison(code).label, neuf)
            for texte in (ancien, neuf):
                self.assertEqual(_valeur_de_parcage('parc_raison', texte), code)

    def test_une_etape_de_filet_ne_bloque_plus_les_reveils(self):
        filet = self._filet_ouvert()

        cadence_plan.cloturer_cadence(self.lead, self.acteur, 'contact')

        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        filet.refresh_from_db()
        self.assertEqual(filet.statut, ANNULEE)
        # ACVI38 — c'est l'arrêt du passage à COLD qui l'annule, filet compris.
        self.assertEqual(filet.note, 'lead passé en froid')
        self.assertTrue(self._reveils().exists())

    def test_sans_filet_les_reveils_sont_poses_comme_avant(self):
        cadence_plan.cloturer_cadence(self.lead, self.acteur, 'contact')

        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertTrue(self._reveils().exists())

    def test_la_derniere_touche_sans_reponse_parque_avec_ses_reveils(self):
        filet = self._filet_ouvert()
        derniere = max(CADENCES_DEFAUT['contact'], key=lambda e: e['ordre'])
        touche = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact',
            ordre=derniere['ordre'], canal=derniere['canal'],
            libelle=derniere['libelle'], due_at=GEL, due_date=GEL.date(),
            cadence_depart=GEL - datetime.timedelta(days=14))

        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{touche.pk}/fait/',
            {'outcome': 'non_joint'}, format='json')

        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        filet.refresh_from_db()
        self.assertEqual(filet.statut, ANNULEE)
        self.assertTrue(self._reveils().exists())
        self.assertFalse(self.lead.relance_etapes.filter(
            cadence='generique', statut=A_FAIRE).exists())

    def test_la_fin_de_gabarit_ecrit_la_raison(self):
        """CADV72 — contact : injoignable ; après-devis : sans date ; étiquette
        gardée, rejouer n'écrit aucune seconde ligne. Mutant : ne plus appeler
        ``parquer_lead`` ⇒ ``parc_raison`` vide."""
        cadence_plan.cloturer_cadence(self.lead, self.acteur, 'contact')
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertEqual((self.lead.parc_etat, self.lead.parc_raison),
                         ('nurture', 'injoignable'))
        self.assertIn('Injoignable', self.lead.tags)
        cadence_plan.cloturer_cadence(self.lead, self.acteur, 'contact')
        self.assertEqual(self.lead.activites.filter(
            field='parc_raison').count(), 1)
        autre = Lead.objects.create(
            company=self.company, nom='Apres devis', stage=stages.FOLLOW_UP,
            owner=self.acteur, telephone='+212662190001')
        self._appels(autre, 1)
        cadence_plan.cloturer_cadence(autre, self.acteur, 'apres_devis')
        autre.refresh_from_db()
        self.assertEqual((autre.parc_etat, autre.parc_raison, autre.stage),
                         ('nurture', 'pas_maintenant_sans_date', stages.COLD))

    # ── CADV21 — parquer_lead : le point d'écriture unique ──

    def test_parquer_lead_pose_l_etat_la_raison_et_le_froid(self):
        from apps.crm.fiche_funnel import parquer_lead
        parquer_lead(self.lead, 'injoignable', None, self.acteur)
        self.lead.refresh_from_db()
        self.assertEqual(
            (self.lead.parc_etat, self.lead.parc_raison,
             self.lead.parc_jusqu_au), ('nurture', 'injoignable', None))
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertEqual(self.lead.activites.filter(
            field='parc_raison').count(), 1)

    def test_un_lead_sorti_du_froid_se_range_a_nouveau(self):
        """CADV72 — le no-op de rejeu ne vaut que pour un lead DÉJÀ au Froid :
        sorti depuis (colonnes gardées), le même parcage le range encore.
        Mutant : retirer la condition sur l'étape ⇒ échec."""
        from apps.crm.fiche_funnel import parquer_lead
        parquer_lead(self.lead, 'injoignable', None, self.acteur)
        parquer_lead(self.lead, 'injoignable', None, self.acteur)
        self.assertEqual(self.lead.activites.filter(
            field='parc_raison').count(), 1)
        Lead.objects.filter(pk=self.lead.pk).update(stage=stages.CONTACTED)
        self.lead.refresh_from_db()
        parquer_lead(self.lead, 'injoignable', None, self.acteur)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)

    def _lead_neuf(self, **kw):
        return Lead.objects.create(
            company=self.company, nom='Neuf', stage=stages.CONTACTED,
            owner=self.acteur, telephone='+212662190002', **kw)

    def _instantane(self, lead):
        lead.refresh_from_db()
        return (lead.stage, lead.parc_etat, lead.parc_raison, lead.tags,
                lead.activites.count())

    def test_injoignable_sous_cinq_appels_est_refuse(self):
        """CADV22 — un refus n'écrit rien. Mutant : seuil 5 → 3 ⇒ échec."""
        from apps.crm.fiche_funnel import ParcRefuse, parquer_lead
        lead = self._lead_neuf()
        self._appels(lead, 3)
        avant = self._instantane(lead)
        with self.assertRaisesMessage(
                ParcRefuse, 'injoignable exige 5 appels tracés (3 trouvés)'):
            parquer_lead(lead, 'injoignable', None, self.acteur)
        self.assertEqual(self._instantane(lead), avant)
        self._appels(lead, 2)
        parquer_lead(lead, 'injoignable', None, self.acteur)
        self.assertEqual(lead.parc_raison, 'injoignable')

    def test_un_gabarit_court_parque_apres_ses_propres_appels(self):
        """D-CADV22-GABARIT-COURT — min(5, appels du gabarit). Mutant : min → 5 fixe,
        ou comptage de tous les canaux ⇒ échec."""
        from apps.crm.fiche_funnel import ParcRefuse, appels_exiges_injoignable, parquer_lead
        gabarit = CadenceRelanceEtape.objects.filter(
            company=self.company, cadence='contact', actif=True)
        # CADV23 — le gabarit livré compte cinq appels pile : une société à six
        # (un barreau de plus) dépasse le plafond, comme le gabarit d'avant.
        CadenceRelanceEtape.objects.create(
            company=self.company, cadence='contact', ordre=9, canal='appel',
            delai_jours=10, libelle='Appel 6', template_cle='appel_dernier')
        appels = list(gabarit.filter(canal='appel').order_by('ordre'))
        self.assertGreater(len(appels), 5, 'cette société dépasse le plafond')
        self.assertEqual(appels_exiges_injoignable(self.lead), 5)
        gabarit.filter(pk__in=[e.pk for e in appels[3:]]).update(actif=False)
        self.assertEqual(appels_exiges_injoignable(self.lead), 3)

        lead = self._lead_neuf()
        self._appels(lead, 2)
        avant = self._instantane(lead)
        with self.assertRaisesMessage(
                ParcRefuse, 'injoignable exige 3 appels tracés (2 trouvés)'):
            parquer_lead(lead, 'injoignable', None, self.acteur)
        self.assertEqual(self._instantane(lead), avant)
        self._appels(lead, 1)
        parquer_lead(lead, 'injoignable', None, self.acteur)
        self.assertEqual(lead.parc_raison, 'injoignable')

    def test_un_gabarit_sans_appel_reste_soumis_a_la_regle_des_zero_touches(self):
        from apps.crm.fiche_funnel import ParcRefuse, parquer_lead
        CadenceRelanceEtape.objects.filter(
            company=self.company, cadence='contact', canal='appel').update(actif=False)
        with self.assertRaisesMessage(ParcRefuse, 'aucun parcage à 0 touche'):
            parquer_lead(self._lead_neuf(), 'injoignable', None, self.acteur)

    def test_le_compte_des_appels_ne_seede_rien(self):
        # L'écran le lit : une lecture n'écrit jamais (société sans gabarit).
        from apps.crm.fiche_funnel import APPELS_MIN_INJOIGNABLE, appels_exiges_injoignable
        vierge = Company.objects.create(nom='E19 vierge', slug='suivi-e19-vierge')
        lead = Lead(company=vierge, nom='Sans gabarit')
        self.assertEqual(appels_exiges_injoignable(lead), APPELS_MIN_INJOIGNABLE)
        self.assertFalse(CadenceRelanceEtape.objects.filter(company=vierge).exists())

    def _lead_pro_devis_envoye(self):
        lead = self._lead_neuf(type_installation='industriel')
        self._appels(lead, 1)
        return lead

    def test_un_lead_pro_en_fin_de_cadence_part_en_standby_trimestriel(self):
        """CADV102 (D-CADV-10). Mutant : retirer le test de segment ⇒ un résidentiel
        passe en Standby et ``test_sans_filet_les_reveils_sont_poses_comme_avant``
        échoue."""
        lead = self._lead_pro_devis_envoye()
        with frozen(datetime.datetime(2026, 11, 30, 10, 0, tzinfo=horaires.CASABLANCA)):
            cadence_plan.cloturer_cadence(lead, self.acteur, 'apres_devis')
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.CONTACTED)
        self.assertEqual((lead.parc_etat, lead.parc_raison, lead.parc_jusqu_au),
                         ('standby', 'plus_tard_date', datetime.date(2027, 3, 1)))
        [appel] = lead.relance_etapes.filter(statut=A_FAIRE)
        self.assertEqual((appel.libelle, appel.due_date, appel.cadence),
                         ('Appel trimestriel', datetime.date(2027, 3, 1), 'apres_devis'))
        self.assertFalse(lead.relance_etapes.filter(cadence='reveil').exists())

    def test_aucun_reveil_individuel_sur_un_lead_pro(self):
        """CADV103 (D-CADV-10) — une liste vide, une seule note ; le résidentiel
        identique reçoit ses réveils. Mutant : retirer le refus ⇒ échec."""
        pro = self._lead_neuf(type_installation='commercial')
        LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=pro, kind=LeadActivity.Kind.NOTE,
            outcome='joint', body='Joint autrefois.')])
        for _rejeu in range(2):
            self.assertEqual(cadence_plan.initialiser_plan_relance(
                pro, self.acteur, cadence='reveil'), [])
        self.assertFalse(pro.relance_etapes.filter(cadence='reveil').exists())
        self.assertEqual(pro.activites.filter(
            body__contains='réveil non posé : lead pro (appel trimestriel)').count(), 1)
        self.assertEqual(len(cadence_plan.initialiser_plan_relance(
            self.lead, self.acteur, cadence='reveil')), 2)

    def test_ni_la_reprise_ni_le_placement_ne_posent_de_reveil_au_pro(self):
        from apps.crm import cadence_placement, cadence_touche
        repris = self._lead_neuf(type_installation='industriel')
        etapes = cadence_touche.reprendre_cadence_apres_reouverture(repris, self.acteur)
        self.assertNotIn('reveil', {e.cadence for e in etapes})
        ancien = self._lead_neuf(type_installation='commercial')
        Lead.objects.filter(pk=ancien.pk).update(
            date_creation=GEL - datetime.timedelta(days=60))
        cadence_placement.placer_anciens_leads(self.company, self.acteur, apply=True)
        ancien.refresh_from_db()
        self.assertEqual(ancien.stage, stages.COLD)
        self.assertFalse(ancien.relance_etapes.filter(cadence='reveil').exists())

    def test_le_reveil_manuel_d_un_pro_est_refuse_en_le_nommant(self):
        pro = self._lead_neuf(type_installation='commercial')
        resp = self.api.post(
            f'/api/django/crm/leads/{pro.pk}/relance/initialiser/',
            {'cadence': 'reveil'}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('lead pro (appel trimestriel)', resp.data['erreurs']['cadence'][0])

    def test_l_appel_trimestriel_sans_reponse_consomme_un_cycle_le_quatrieme_part_au_froid(self):
        from apps.crm.cadence_touche import marquer_etape_relance
        lead = self._lead_pro_devis_envoye()
        cadence_plan.cloturer_cadence(lead, self.acteur, 'apres_devis')
        # L'appel trimestriel n'a pas de script validé : jamais celui du dernier appel.
        self.assertEqual(lead.relance_etapes.get(statut=A_FAIRE).template_cle, '')
        for cycle in (1, 2, 3):
            lead.refresh_from_db()
            self.assertEqual((lead.parc_etat, lead.stage),
                             ('standby', stages.CONTACTED), f'cycle {cycle}')
            ouverte = lead.relance_etapes.get(statut=A_FAIRE)
            # Le trimestre suivant : une AUTRE date, donc un cycle de plus.
            with frozen(GEL + datetime.timedelta(days=100 * cycle)):
                marquer_etape_relance(ouverte, self.acteur, RelanceEtape.Statut.FAIT,
                                      outcome='non_joint')
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        self.assertEqual((lead.parc_etat, lead.parc_raison),
                         ('nurture', 'pas_maintenant_sans_date'))

    def test_un_pro_sans_aucune_touche_ne_se_parque_pas(self):
        lead = self._lead_neuf(type_installation='commercial')
        cadence_plan.cloturer_cadence(lead, self.acteur, 'contact')
        lead.refresh_from_db()
        self.assertIsNone(lead.parc_etat)
        touche = lead.relance_etapes.get(statut=A_FAIRE)
        self.assertEqual(touche.libelle,
                         cadence_plan.LIBELLE_TOUCHE_AVANT_FROID)
        # 17/11/2026 — un appel : il lit le script du dernier appel.
        self.assertEqual((touche.canal, touche.template_cle),
                         ('appel', 'appel_dernier'))

    def test_les_appels_systeme_ne_comptent_pas(self):
        from apps.crm.fiche_funnel import nb_contacts_humains
        lead = self._lead_neuf()
        LeadActivity.objects.create(
            company=self.company, lead=lead, user=None,
            kind=LeadActivity.Kind.APPEL, body='Système.')
        self.assertEqual(nb_contacts_humains(lead), 0)

    def test_aucun_parcage_a_zero_touche_sauf_les_trois_raisons(self):
        from apps.crm.fiche_funnel import ParcRefuse, parquer_lead
        lead = self._lead_neuf()
        avant = self._instantane(lead)
        with self.assertRaisesMessage(ParcRefuse, 'aucun parcage à 0 touche'):
            parquer_lead(lead, 'budget', None, self.acteur)
        self.assertEqual(self._instantane(lead), avant)
        for raison in ('faux_numero', 'doublon', 'test'):
            with self.subTest(raison):
                sans_touche = self._lead_neuf()
                parquer_lead(sans_touche, raison, None, self.acteur)
                self.assertEqual(sans_touche.parc_etat, 'archive')

    def test_exiger_touche_faux_laisse_passer_la_seule_regle_des_zero_touches(self):
        from apps.crm.fiche_funnel import ParcRefuse, parquer_lead
        lead = self._lead_neuf()
        parquer_lead(lead, 'pas_maintenant_sans_date', None, None,
                     exiger_touche=False)
        self.assertEqual(lead.parc_raison, 'pas_maintenant_sans_date')
        with self.assertRaises(ParcRefuse):
            parquer_lead(self._lead_neuf(), 'injoignable', None, None,
                         exiger_touche=False)

    def test_whatsapp_only_compte_ses_whatsapp(self):
        from apps.crm.fiche_funnel import parquer_lead
        lead = self._lead_neuf(
            contact_preference=Lead.ContactPreference.WHATSAPP_ONLY)
        LeadActivity.objects.bulk_create([
            LeadActivity(company=self.company, lead=lead, user=self.acteur,
                         kind=LeadActivity.Kind.WHATSAPP, body='Message.')
            for _ in range(5)])
        parquer_lead(lead, 'injoignable', None, self.acteur)
        self.assertEqual(lead.parc_etat, 'nurture')

    def test_la_fin_de_gabarit_note_le_refus_sans_parquer(self):
        lead = self._lead_neuf()
        self._appels(lead, 3)
        cadence_plan.cloturer_cadence(lead, self.acteur, 'contact')
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.CONTACTED)
        self.assertIsNone(lead.parc_raison)
        self.assertFalse(lead.relance_etapes.filter(cadence='reveil').exists())
        self.assertTrue(lead.activites.filter(
            body__startswith='Mise au Froid refusée : injoignable exige').exists())
        # D-CADV22-PROMESSE — la suite est un autre appel de la même cadence,
        # jamais l'étape devis, et le filet n'a plus rien à poser.
        [appel] = lead.relance_etapes.filter(statut=A_FAIRE)
        self.assertEqual((appel.cadence, appel.canal), ('contact', 'appel'))
        self.assertEqual(appel.libelle, cadence_plan.LIBELLE_TOUCHE_AVANT_FROID)
        self.assertEqual(appel.template_cle, 'appel_dernier')
        self.assertGreater(appel.ordre, max(e['ordre'] for e in CADENCES_DEFAUT['contact']))
        self.assertFalse(lead.relance_etapes.filter(q_etape(CLE_DEVIS)).exists())

    def test_whatsapp_uniquement_la_touche_de_plus_reste_un_whatsapp(self):
        lead = self._lead_neuf(
            contact_preference=Lead.ContactPreference.WHATSAPP_ONLY)
        cadence_plan.cloturer_cadence(lead, self.acteur, 'contact')
        touche = lead.relance_etapes.get(statut=A_FAIRE)
        self.assertEqual(touche.canal, 'whatsapp')
        # Audit des cadences (17/11/2026) — un WhatsApp ne lit jamais un script
        # d'appel : il dit qu'il écrit et porte le message « je classe ? ».
        self.assertEqual((touche.libelle, touche.template_cle),
                         (cadence_plan.LIBELLE_MESSAGE_AVANT_FROID, 'je_classe_j7'))

    def test_parquer_en_standby_garde_l_etape_et_la_date(self):
        from apps.crm.fiche_funnel import parquer_lead
        jour = datetime.date(2026, 12, 15)
        parquer_lead(self.lead, 'plus_tard_date', jour, self.acteur)
        self.lead.refresh_from_db()
        self.assertEqual(
            (self.lead.parc_etat, self.lead.parc_raison,
             self.lead.parc_jusqu_au), ('standby', 'plus_tard_date', jour))
        self.assertEqual(self.lead.stage, stages.CONTACTED)

    def test_parquer_refuse_raison_inconnue_et_standby_sans_date(self):
        from apps.crm.fiche_funnel import parquer_lead
        with self.assertRaises(ValueError):
            parquer_lead(self.lead, 'pas_envie', None, self.acteur)
        with self.assertRaises(ValueError):
            parquer_lead(self.lead, 'plus_tard_date', None, self.acteur)
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.parc_etat)
        self.assertEqual(self.lead.stage, stages.CONTACTED)

    def test_la_table_des_raisons_est_celle_du_contrat(self):
        import json
        from pathlib import Path
        from apps.crm.fiche_funnel import ETAT_PAR_RAISON
        contrat = json.loads(
            (Path(__file__).resolve().parent / 'contract_samples'
             / 'lead.json').read_text(encoding='utf-8'))
        self.assertEqual(ETAT_PAR_RAISON, contrat['notes']['codes_raison'])
        self.assertEqual({r.value for r in Lead.ParcRaison},
                         set(ETAT_PAR_RAISON))

    def test_un_patch_portant_parc_etat_est_ignore_et_la_fiche_le_sert(self):
        reponse = self.api.patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'parc_etat': 'archive', 'parc_raison': 'doublon',
             'parc_jusqu_au': '2026-12-31'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.parc_etat)
        self.assertIsNone(self.lead.parc_raison)
        lu = self.api.get(f'/api/django/crm/leads/{self.lead.pk}/').data
        for cle in ('parc_etat', 'parc_raison', 'parc_jusqu_au'):
            self.assertIn(cle, lu)
            self.assertIsNone(lu[cle])

    def test_le_froid_sans_raison_est_liste(self):
        """CADV75 — trois COLD (un avec parc_raison, un sans, un perdu), un
        CONTACTED sans raison, un COLD d'une autre société : seul le COLD natif,
        vivant et sans raison est listé, sans donnée personnelle."""
        from apps.crm.fiche_funnel import parquer_lead
        from apps.crm.selectors import leads_froid_sans_raison

        def froid(nom, **champs):
            return Lead.objects.create(
                company=self.company, nom=nom, stage=stages.COLD,
                owner=self.acteur, **champs)

        avec = froid('Avec raison')
        self._appels(avec, 1)
        parquer_lead(avec, 'budget', None, self.acteur)
        sans = froid('Sans raison')
        froid('Perdu', perdu=True, motif_perte='Prix')
        froid('Opposé', ne_plus_contacter=True)
        froid('Archivé', is_archived=True)
        autre = Company.objects.create(nom='Autre froid', slug='autre-froid')
        Lead.objects.create(company=autre, nom='Froid ailleurs',
                            stage=stages.COLD)
        self.assertEqual(leads_froid_sans_raison(self.company), [
            {'id': sans.pk, 'stage': stages.COLD, 'source': sans.source}])
        self.assertEqual(self.lead.stage, stages.CONTACTED)


class LigneDuControleAuFroidTests(TestCase):
    """L5F-296 — une mise au Froid faite à la main écrit la ligne que lit
    « Fiches passées au Froid » ; un import en masse n'en écrit pas."""

    setUp = ParquerAuFroidTests.setUp
    _appels = ParquerAuFroidTests._appels

    def _lignes(self):
        return list(self.lead.activites.filter(field=CHAMP_MISE_AU_FROID)
                    .values_list('new_value', flat=True))

    def _verifier(self, raison):
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertEqual(self._lignes(), [raison])
        # L'historique montre le LIBELLÉ de la raison, jamais son code.
        libelle = Lead.ParcRaison(raison).label
        self.assertEqual(
            list(self.lead.activites.filter(field=CHAMP_MISE_AU_FROID)
                 .values_list('body', flat=True)),
            [f'Mise au Froid : {libelle}.'])
        # L5S-270 — la liste du contrôle sert ce même libellé, jamais le code.
        lues = mises_au_froid(self.company, [self.lead.pk], GEL.date())
        self.assertEqual([(li['lead'], li['raison']) for _, li in lues],
                         [(self.lead.pk, libelle)])

    def _patch(self):
        res = self.api.patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'stage': stages.COLD, 'parc_raison': 'budget'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)

    def _lot(self):
        res = self.api.post('/api/django/crm/leads/bulk/', {
            'ids': [self.lead.pk], 'action': 'set_stage',
            'stage': stages.COLD, 'parc_raison': 'trop_cher',
        }, format='json')
        self.assertEqual(res.status_code, 200, res.content)

    def test_patch_de_la_fiche(self):
        self._patch()
        self._verifier('budget')
        self._patch()
        self._verifier('budget')

    def test_la_ligne_du_geste_entre_dans_la_mine_d_objections(self):
        """Fait figé (changement connu de L5F-296) : la note d'une mise au
        Froid à la main est rendue par ``objection_mining_rows``, comme
        celles du moteur du suivi l'étaient déjà."""
        from apps.crm.selectors import objection_mining_rows

        self._lot()
        notes = next(ligne['notes']
                     for ligne in objection_mining_rows(self.company)
                     if ligne['id'] == self.lead.pk)
        self.assertIn('Mise au Froid : Trop cher pour lui.', notes)

    def test_patch_sur_une_fiche_dont_le_parcage_d_avant_est_reste(self):
        Lead.objects.filter(pk=self.lead.pk).update(
            parc_etat='nurture', parc_raison='budget')
        self.lead.refresh_from_db()
        self._patch()
        self._verifier('budget')

    def test_action_en_lot(self):
        self._lot()
        self._verifier('trop_cher')
        self._lot()
        self._verifier('trop_cher')

    def test_api_publique_unitaire(self):
        champs = {'stage': stages.COLD, 'parc_raison': 'concurrent'}
        for _ in range(2):
            update_lead_from_public_api(
                company=self.company, lead_id=self.lead.pk, fields=champs)
            self._verifier('concurrent')

    def test_import_en_masse_aucune_ligne(self):
        _process_lead_row(self.company, 'upsert', 'telephone', {
            'nom': self.lead.nom, 'telephone': self.lead.telephone,
            'stage': stages.COLD, 'parc_raison': 'budget'})
        self.lead.refresh_from_db()
        self.assertEqual((self.lead.stage, self.lead.parc_raison),
                         (stages.COLD, 'budget'))
        self.assertEqual(self._lignes(), [])

    def test_fiche_creee_directement_au_froid_aucune_ligne(self):
        # Gel du comportement actuel : la création ne passe pas par
        # ``parquer_lead``.
        res = self.api.post('/api/django/crm/leads/', {
            'nom': 'Créée au Froid E19', 'stage': stages.COLD}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.lead = Lead.objects.get(company=self.company, pk=res.data['id'])
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertEqual(self._lignes(), [])


#: L5F-296 — liste FERMÉE des appelants de ``parquer_lead`` (chemins sous
#: ``apps/``). Seuls les « geste » passent ``ligne_controle=True``.
APPELANTS_PARQUER_LEAD = {
    'crm/serializers_lead.py': 'geste',
    'crm/fiche_bulk.py': 'geste',
    'crm/liste_froide.py': 'geste',
    # écriture unitaire de l'API publique ; l'import en masse y passe aussi.
    'crm/fiche_api_publique.py': 'geste',
    'ventes/domain/recouvrement.py': 'automatique',
    'crm/cadence_filet.py': 'moteur du suivi',
    'crm/cadence_plan.py': 'moteur du suivi',
    'crm/cadence_reponses.py': 'moteur du suivi',
}
#: Les deux entrées de l'API publique dans ``fiche_api_publique``.
APPELANTS_MAJ_API_PUBLIQUE = {
    'publicapi/public_write_views.py': 'geste',
    'publicapi/bulk.py': 'masse',
}


def _fichiers_appelant(nom):
    """Fichiers produit sous ``apps/`` qui appellent ``nom`` (arbre de syntaxe,
    alias d'import compris)."""
    racine = Path(__file__).resolve().parents[1]
    trouves = set()
    for chemin in racine.rglob('*.py'):
        relatif = chemin.relative_to(racine)
        if ('migrations' in relatif.parts or 'tests' in relatif.parts
                or relatif.name.startswith('test')):
            continue
        texte = chemin.read_text(encoding='utf-8')
        if nom not in texte:
            continue
        noeuds = list(ast.walk(ast.parse(texte)))
        noms = {nom} | {
            alias.asname for n in noeuds if isinstance(n, ast.ImportFrom)
            for alias in n.names if alias.name == nom and alias.asname}
        for n in noeuds:
            if not isinstance(n, ast.Call):
                continue
            if (getattr(n.func, 'id', None) in noms
                    or getattr(n.func, 'attr', None) == nom):
                trouves.add(relatif.as_posix())
    return trouves


class AppelantsDeParquerLeadTests(TestCase):
    """L5F-296 — chaque geste d'une personne écrit la ligne du contrôle, une
    fois ; tout appelant de ``parquer_lead`` est classé."""

    setUp = ParquerAuFroidTests.setUp
    _appels = ParquerAuFroidTests._appels
    _lignes = LigneDuControleAuFroidTests._lignes
    _verifier = LigneDuControleAuFroidTests._verifier
    _patch = LigneDuControleAuFroidTests._patch
    _lot = LigneDuControleAuFroidTests._lot

    def _deux_appels_de_liste_froide(self):
        Lead.objects.filter(pk=self.lead.pk).update(stage=stages.COLD)
        for ordre in range(1, TENTATIVES_MAX + 1):
            etape = RelanceEtape.objects.create(
                company=self.company, lead=self.lead, cadence='generique',
                ordre=ordre, canal=RelanceEtape.Canal.APPEL,
                libelle='Liste froide', cle=CLE_LISTE_FROIDE, due_at=GEL,
                due_date=GEL.date(), statut=RelanceEtape.Statut.FAIT,
                outcome='non_joint')
        self.assertTrue(noter_deux_appels_sans_reponse(etape, self.acteur))

    def _api_publique(self):
        _, brute = ApiKey.issue(
            company=self.company, label='e19', scopes=[SCOPE_WRITE_LEADS])
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Api-Key {brute}')
        res = api.patch(
            f'/api/public/v1/leads-write/{self.lead.pk}/',
            {'stage': stages.COLD, 'parc_raison': 'concurrent'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)

    def test_chaque_geste_ecrit_la_ligne_une_fois(self):
        gestes = {
            'crm/serializers_lead.py': (self._patch, 'budget'),
            'crm/fiche_bulk.py': (self._lot, 'trop_cher'),
            'crm/liste_froide.py': (self._deux_appels_de_liste_froide,
                                    'liste_froide_sans_reponse'),
            'crm/fiche_api_publique.py': (self._api_publique, 'concurrent'),
        }
        self.assertEqual(set(gestes), {
            f for f, nature in APPELANTS_PARQUER_LEAD.items()
            if nature == 'geste'})
        modele = self.lead
        for fichier, (geste, raison) in gestes.items():
            with self.subTest(appelant=fichier):
                self.lead = Lead.objects.create(
                    company=self.company, nom=f'Geste E19 {next(_seq)}',
                    stage=modele.stage, owner=self.acteur,
                    telephone=f'+21266319{next(_seq):04d}')
                self._appels(self.lead)
                geste()
                self._verifier(raison)

    def test_aucun_appelant_non_classe(self):
        for nom, classes in (
                ('parquer_lead', APPELANTS_PARQUER_LEAD),
                ('update_lead_from_public_api', APPELANTS_MAJ_API_PUBLIQUE)):
            with self.subTest(fonction=nom):
                self.assertEqual(
                    _fichiers_appelant(nom), set(classes),
                    f'Appelants de {nom} différents de la liste classée : '
                    'classer le nouvel appelant : geste ou masse (un geste '
                    'd\'une personne passe ligne_controle=True et s\'ajoute '
                    'au test des gestes ; retirer une entrée disparue).')


class LibelleRaisonFroidTests(TestCase):
    """L5F-296 — ``selectors.libelle_raison_froid`` : le libellé français
    d'une raison de mise au Froid, lu par le contrôle du suivi."""

    def test_chaque_code_rend_son_libelle(self):
        from apps.crm.selectors import libelle_raison_froid
        for code, libelle in Lead.ParcRaison.choices:
            with self.subTest(code=code):
                self.assertEqual(libelle_raison_froid(code), libelle)
                self.assertTrue(libelle.strip())

    def test_code_inconnu_ou_vide_rend_none(self):
        from apps.crm.selectors import libelle_raison_froid
        for code in ('raison_inventee', '', None, 0, ['budget']):
            with self.subTest(code=code):
                self.assertIsNone(libelle_raison_froid(code))


class AnnulerLeFroidTests(TestCase):
    """L5S-229 — « Annuler » un passage en Froid rend les relances prévues."""

    setUp = ParquerAuFroidTests.setUp
    _appels = ParquerAuFroidTests._appels

    def _touche(self, ordre, lead=None, **kw):
        lead = lead or self.lead
        quand = GEL + datetime.timedelta(days=ordre)
        return RelanceEtape.objects.create(**{
            'company': lead.company, 'lead': lead, 'cadence': 'contact',
            'ordre': ordre, 'canal': RelanceEtape.Canal.APPEL,
            'libelle': f'Appel {ordre}', 'due_at': quand,
            'due_date': quand.date(), **kw})

    def _parquer(self):
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'stage': stages.COLD, 'parc_raison': 'budget'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)

    def _rouvrir(self, depuis=GEL):
        return cadence_plan.rouvrir_touches_arretees(
            self.lead, self.acteur, motif=MOTIF_PASSE_EN_FROID, depuis=depuis)

    def _plan(self):
        self.lead.refresh_from_db()
        return (self.lead.relance_date, list(self.lead.relance_etapes.order_by(
            'ordre').values_list('pk', 'statut', 'note', 'traite_le',
                                 'due_at', 'due_date')))

    def _notes(self):
        return self.lead.activites.filter(body__startswith='Arrêt annulé').count()

    def test_le_passage_en_froid_puis_la_reouverture_rend_le_plan(self):
        touches = [self._touche(1), self._touche(2)]
        cadence_plan._recaler_file(self.lead, self.acteur)
        avant = self._plan()
        self.assertEqual(avant[0], touches[0].due_date)
        self._parquer()
        self.assertEqual(
            {(e.statut, e.note, e.traite_par_id)
             for e in self.lead.relance_etapes.all()},
            {(ANNULEE, MOTIF_PASSE_EN_FROID, None)})
        self.assertIsNone(self._plan()[0])

        rouvertes = self._rouvrir()

        self.assertEqual([e.pk for e in rouvertes], [e.pk for e in touches])
        self.assertEqual(self._plan(), avant)
        self.assertEqual(self._rouvrir(), [])
        self.assertEqual(self._plan(), avant)
        self.assertEqual(self._notes(), 1)

    def test_une_touche_traitee_entre_temps_reste_traitee(self):
        faite, signee, libre = [self._touche(n) for n in (1, 2, 3)]
        self._parquer()
        # Deux traces d'un geste postérieur, chacune gardée par un seul filtre.
        RelanceEtape.objects.filter(pk=faite.pk).update(
            statut=RelanceEtape.Statut.FAIT)
        RelanceEtape.objects.filter(pk=signee.pk).update(traite_par=self.acteur)

        self.assertEqual([e.pk for e in self._rouvrir()], [libre.pk])
        faite.refresh_from_db()
        signee.refresh_from_db()
        self.assertEqual((faite.statut, signee.statut),
                         (RelanceEtape.Statut.FAIT, ANNULEE))

    def test_un_barreau_deja_ouvert_n_est_pas_double(self):
        ancienne, autre = self._touche(1), self._touche(2)
        self._parquer()
        neuve = self._touche(1)

        self.assertEqual([e.pk for e in self._rouvrir()], [autre.pk])
        ancienne.refresh_from_db()
        neuve.refresh_from_db()
        self.assertEqual((ancienne.statut, neuve.statut), (ANNULEE, A_FAIRE))

    def test_depuis_tolere_l_horloge_mais_pas_un_arret_d_hier(self):
        recente, hier = self._touche(1), self._touche(2)
        self._parquer()
        RelanceEtape.objects.filter(pk=hier.pk).update(
            traite_le=GEL - datetime.timedelta(days=1))

        rouvertes = self._rouvrir(depuis=GEL + datetime.timedelta(milliseconds=300))

        self.assertEqual([e.pk for e in rouvertes], [recente.pk])

    def test_l_arret_de_cloture_n_est_pas_rouvert_par_le_motif_du_geste(self):
        touche = self._touche(1, statut=ANNULEE, traite_le=GEL,
                              note=MOTIF_PARQUE_AU_FROID)
        self.assertEqual(self._rouvrir(), [])
        touche.refresh_from_db()
        self.assertEqual(touche.statut, ANNULEE)

    def test_la_societe_borne_la_reouverture(self):
        autre = Company.objects.create(nom='E19 autre', slug='suivi-e19-autre')
        voisin = Lead.objects.create(
            company=autre, nom='Essai suivi voisin', stage=stages.COLD)
        arret = {'statut': ANNULEE, 'note': MOTIF_PASSE_EN_FROID, 'traite_le': GEL}
        chez_lui = self._touche(1, voisin, **arret)
        egaree = self._touche(2, company=autre, **arret)

        self.assertEqual(self._rouvrir(), [])
        for etape in (chez_lui, egaree):
            etape.refresh_from_db()
            self.assertEqual(etape.statut, ANNULEE)

    def test_opposition_archive_et_suppression_refusent(self):
        touche = self._touche(1)
        self._parquer()
        fiche = Lead._base_manager.filter(pk=self.lead.pk)
        for champ in ('ne_plus_contacter', 'is_archived', 'is_deleted', 'perdu'):
            with self.subTest(champ):
                fiche.update(**{champ: True})
                self.assertEqual(self._rouvrir(), [])
                fiche.update(**{champ: False})
        touche.refresh_from_db()
        self.assertEqual((touche.statut, self._notes()), (ANNULEE, 0))

    def test_le_nombre_de_requetes_ne_depend_pas_du_nombre_de_touches(self):
        mesures = []
        for nombre in (1, 2, 10):  # le premier chauffe les caches
            self.lead = Lead.objects.create(
                company=self.company, nom=f'Essai suivi {nombre}',
                stage=stages.COLD, owner=self.acteur)
            for ordre in range(1, nombre + 1):
                self._touche(ordre, statut=ANNULEE, traite_le=GEL,
                             note=MOTIF_PASSE_EN_FROID)
            with CaptureQueriesContext(connection) as requetes:
                self.assertEqual(len(self._rouvrir()), nombre)
            mesures.append(len(requetes))
        self.assertEqual(mesures[1], mesures[2])


class RemiseEnSuiviTests(TestCase):
    """L5S-057 — ``POST leads/<id>/recontact/`` avec ``canal: reprise``."""

    setUp = ParquerAuFroidTests.setUp
    _appels = ParquerAuFroidTests._appels

    def _recontact(self, **corps):
        return self.api.post(f'/api/django/crm/leads/{self.lead.pk}/recontact/',
                             {'canal': 'reprise', **corps}, format='json')

    def _au_froid(self):
        cadence_plan.cloturer_cadence(self.lead, self.acteur, 'contact')

    def test_froid_vers_contacte_avec_une_seule_etape(self):
        self._au_froid()
        res = self._recontact(note='À revoir avec lui.')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data, CONTRAT_RECONTACT['exemple_reprise'])
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.CONTACTED)
        [etape] = self.lead.relance_etapes.filter(statut=A_FAIRE)
        self.assertEqual(etape.cle, CLE_DECIDER_SUITE)
        [ligne] = self.lead.activites.filter(body__startswith='Remise en suivi')
        self.assertEqual(ligne.user, self.acteur)
        self.assertIn('Note : À revoir avec lui.', ligne.body)
        self.assertFalse(self.lead.activites.filter(
            body__icontains='recontacté').exists())

    def test_les_refus_restent_des_409(self):
        self.assertEqual(self._recontact().status_code, 409)  # hors Froid
        self._au_froid()
        for champs in ({'perdu': True}, {'is_archived': True},
                       {'ne_plus_contacter': True}, {'stage': stages.SIGNED}):
            with self.subTest(champs=champs):
                Lead.objects.filter(pk=self.lead.pk).update(
                    **{'perdu': False, 'is_archived': False,
                       'ne_plus_contacter': False, 'stage': stages.COLD,
                       **champs})
                res = self._recontact()
                self.assertEqual(res.status_code, 409, res.content)
