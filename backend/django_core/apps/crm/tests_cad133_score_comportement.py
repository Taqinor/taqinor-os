"""CAD133 — le score regarde enfin ce que le client FAIT.

Audit L3 du 21/09/2026, section CAD-K. ``compute_score`` n'additionnait que
des DÉCLARATIONS de capture ; pire, la composante fraîcheur comptait l'âge du
LEAD, si bien qu'un prospect qui répond aujourd'hui après quatre mois de
silence recevait 1 point sur 12, comme un dossier mort.

Ce fichier verrouille les deux moitiés du Done :

  * un lead qui ROUVRE sa proposition voit son score monter — et à
    l'INSTANT, pas au passage nocturne ;
  * la fraîcheur repart de la DERNIÈRE interaction, pas de la création.

Plus trois garde-fous : aucun signal n'est capté en plus (tout vient de la
base), `ventes` est lu par son selector (jamais ses modèles), et un signal
illisible vaut « absent » — un badge de score ne fait jamais tomber une fiche.
"""
import datetime
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, scoring, services, signaux, stages
from apps.crm import devis_chatter
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.parametres.models import CompanyProfile

User = get_user_model()

#: Mardi 15 septembre 2026, 10 h à Casablanca.
MAINTENANT = datetime.datetime(2026, 9, 15, 10, 0, tzinfo=horaires.CASABLANCA)

#: Ce que le selector de `ventes` renvoie quand rien n'a été ouvert.
RIEN_OUVERT = {'ouverte': False, 'vues': 0, 'lue_en_detail': False,
               'derniere_vue': None}


def _engagement(**extra):
    base = dict(RIEN_OUVERT)
    base.update(extra)
    return base


class SignauxTests(TestCase):
    def setUp(self):
        gel = frozen(MAINTENANT)
        gel.start()
        self.addCleanup(gel.stop)
        self.company, _ = Company.objects.get_or_create(
            slug='cad133', defaults={'nom': 'cad133'})
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username='cad133-resp', password='x', role_legacy='responsable',
            company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Benali', stage=stages.CONTACTED,
            owner=self.acteur, telephone='0600000061')

    def test_aucun_signal_sur_un_lead_neuf(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            lus = signaux.signaux_comportement(self.lead)
        self.assertFalse(any(lus.values()), lus)

    def test_une_seule_vue_nest_pas_une_reouverture(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement(ouverte=True, vues=1)):
            lus = signaux.signaux_comportement(self.lead)
        self.assertTrue(lus['proposition_ouverte'])
        self.assertFalse(lus['proposition_rouverte'])

    def test_deux_vues_valent_une_reouverture(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement(ouverte=True, vues=2)):
            lus = signaux.signaux_comportement(self.lead)
        self.assertTrue(lus['proposition_rouverte'])

    def test_rappel_demande_est_lu_sur_le_lead(self):
        self.lead.contact_preference_set_at = MAINTENANT
        self.lead.save(update_fields=['contact_preference_set_at'])
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            self.assertTrue(
                signaux.signaux_comportement(self.lead)['rappel_demande'])

    def test_issue_jointe_est_lue_dans_le_chatter(self):
        LeadActivity.objects.create(
            company=self.company, lead=self.lead, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, body='Appel.', outcome='joint')
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            self.assertTrue(
                signaux.signaux_comportement(self.lead)['client_joint'])

    def test_joint_la_meme_definition_que_le_cockpit_et_le_controle(self):
        """L5F-267 — un lead par résultat d'appel : les signaux (fiche et
        liste), la cohorte du cockpit et celle du contrôle comptent les mêmes.
        Avant, « visite acceptée » manquait aux seuls signaux (2 au lieu de 3)."""
        from apps.crm.cadence_plan import ISSUES_CLIENT_JOINT
        from apps.crm.controle_suivi import _cohorte_hebdo
        from apps.crm.mesure_cadence import cohorte_hebdomadaire
        Lead.objects.all().delete()
        attendus = set()
        for issue, _ in LeadActivity.OUTCOMES:
            lead = Lead.objects.create(
                company=self.company, nom=f'Issue {issue}', stage=stages.NEW)
            LeadActivity.objects.create(
                company=self.company, lead=lead, user=self.acteur,
                kind=LeadActivity.Kind.APPEL, outcome=issue)
            if issue in ISSUES_CLIENT_JOINT:
                attendus.add(lead.pk)
        self.assertEqual(len(attendus), 3)
        leads = Lead.objects.filter(company=self.company)
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            for lus in (leads, leads.annotate(**signaux.annotations_signaux())):
                self.assertEqual(
                    {le.pk for le in lus
                     if signaux.signaux_comportement(le)['client_joint']},
                    attendus)
            # Le score, lui, ne change pas : la visite acceptée n'y vaut rien.
            for lus in (leads, leads.annotate(**signaux.annotations_signaux())):
                self.assertEqual(
                    {le.nom for le in lus if scoring._behaviour_score(le)},
                    {'Issue joint', 'Issue interesse'})
        controle = _cohorte_hebdo(
            self.company, leads, None, MAINTENANT.date())
        self.assertEqual(sum(s['joints_14j'] for s in controle), 3)
        # Le cockpit ne lit que les semaines mûres (28 jours après).
        Lead.objects.update(date_creation=MAINTENANT)
        cockpit = cohorte_hebdomadaire(
            self.company, MAINTENANT + datetime.timedelta(days=42))
        self.assertEqual(
            round(sum(s['n'] * s['joint_14j_pct'] / 100 for s in cockpit)), 3)

    def test_un_selector_en_echec_vaut_absent_jamais_une_exception(self):
        with patch('apps.ventes.selectors.engagement_proposition_du_lead',
                   side_effect=RuntimeError('ventes indisponible')):
            lus = signaux.signaux_comportement(self.lead)
        self.assertFalse(lus['proposition_ouverte'])


class ScoreComportementTests(TestCase):
    def setUp(self):
        gel = frozen(MAINTENANT)
        gel.start()
        self.addCleanup(gel.stop)
        self.company, _ = Company.objects.get_or_create(
            slug='cad133-score', defaults={'nom': 'cad133-score'})
        CompanyProfile.objects.get_or_create(company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Chraibi', stage=stages.QUOTE_SENT,
            telephone='0600000062')

    def test_rouvrir_sa_proposition_fait_monter_le_score(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            avant = scoring.compute_score(self.lead)
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement(ouverte=True, vues=3)):
            apres = scoring.compute_score(self.lead)
        self.assertGreater(apres, avant)

    def test_lire_en_detail_pese_plus_quouvrir(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement(ouverte=True, vues=1)):
            ouverte = scoring.compute_score(self.lead)
        with patch.object(
                signaux, '_engagement_proposition',
                return_value=_engagement(ouverte=True, vues=1,
                                         lue_en_detail=True)):
            lue = scoring.compute_score(self.lead)
        self.assertGreater(lue, ouverte)

    def test_les_poids_sont_nommes_et_ordonnes_par_force(self):
        """Revenir sur sa proposition dit plus que l'avoir ouverte une fois."""
        poids = scoring._W_COMPORTEMENT
        self.assertGreater(poids['proposition_rouverte'],
                           poids['proposition_ouverte'])
        self.assertTrue(all(p > 0 for p in poids.values()))

    def test_le_score_reste_borne_a_cent(self):
        with patch.object(
                signaux, '_engagement_proposition',
                return_value=_engagement(ouverte=True, vues=9,
                                         lue_en_detail=True)):
            self.lead.contact_preference_set_at = MAINTENANT
            self.assertLessEqual(scoring.compute_score(self.lead), 100)


class FraicheurTests(TestCase):
    def setUp(self):
        gel = frozen(MAINTENANT)
        gel.start()
        self.addCleanup(gel.stop)
        self.company, _ = Company.objects.get_or_create(
            slug='cad133-frais', defaults={'nom': 'cad133-frais'})
        CompanyProfile.objects.get_or_create(company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Tazi', stage=stages.CONTACTED,
            telephone='0600000063')
        # Un lead créé il y a quatre mois.
        Lead.objects.filter(pk=self.lead.pk).update(
            date_creation=MAINTENANT - datetime.timedelta(days=120))
        self.lead.refresh_from_db()

    def test_sans_interaction_la_fraicheur_part_de_la_creation(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            self.assertIsNone(signaux.derniere_interaction(self.lead))
            vieux = scoring._recency_score(self.lead)
        self.assertLessEqual(vieux, 3)

    def test_une_reponse_daujourdhui_rend_le_dossier_frais(self):
        """LE cas de l'audit : quatre mois de silence puis une réponse."""
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            vieux = scoring._recency_score(self.lead)
            LeadActivity.objects.create(
                company=self.company, lead=self.lead, user=None,
                kind=LeadActivity.Kind.NOTE, body='Le client a répondu.')
            frais = scoring._recency_score(self.lead)
        self.assertGreater(frais, vieux)

    def test_la_derniere_vue_de_la_proposition_compte_aussi(self):
        hier = MAINTENANT - datetime.timedelta(days=1)
        with patch.object(
                signaux, '_engagement_proposition',
                return_value=_engagement(ouverte=True, vues=1,
                                         derniere_vue=hier)):
            self.assertEqual(signaux.derniere_interaction(self.lead), hier)

    # ── L5F-300 — la raison servie dit l'âge réel, les points ne bougent pas ──
    #: (jours écoulés, points, fin de la phrase) : les cinq paliers.
    PALIERS = (
        (0, 12, "aujourd'hui"), (1, 12, 'hier'),
        (2, 10, 'il y a 2 jours'), (7, 10, 'il y a 7 jours'),
        (8, 7, 'il y a 8 jours'), (9, 7, 'il y a 9 jours'),
        (30, 7, 'il y a 30 jours'),
        (31, 3, 'il y a 31 jours'), (90, 3, 'il y a 90 jours'),
        (91, 1, 'il y a 91 jours'), (120, 1, 'il y a 120 jours'),
    )

    def _raison_fraicheur(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            raisons = scoring.score_reasons(self.lead)
        return next(r for r in raisons if r['facteur'] == 'recency')

    def test_paliers_et_texte_sans_aucun_echange(self):
        for jours, points, fin in self.PALIERS:
            with self.subTest(jours=jours):
                Lead.objects.filter(pk=self.lead.pk).update(
                    date_creation=MAINTENANT - datetime.timedelta(days=jours))
                self.lead.refresh_from_db()
                raison = self._raison_fraicheur()
                self.assertEqual(raison['points'], points)
                self.assertEqual(raison['label'],
                                 f'Créé {fin}, jamais contacté')

    def test_paliers_et_texte_depuis_le_dernier_echange(self):
        note = LeadActivity.objects.create(
            company=self.company, lead=self.lead, user=None,
            kind=LeadActivity.Kind.WHATSAPP, body='Le client a répondu.')
        for jours, points, fin in self.PALIERS:
            with self.subTest(jours=jours):
                LeadActivity.objects.filter(pk=note.pk).update(
                    created_at=MAINTENANT - datetime.timedelta(days=jours))
                raison = self._raison_fraicheur()
                self.assertEqual(raison['points'], points)
                self.assertEqual(raison['label'], f'Dernier échange {fin}')

    def test_fiche_creee_ce_matin_jamais_appelee(self):
        """La ligne de création du journal n'est pas un échange : une fiche
        créée ce matin dit « Créé aujourd'hui, jamais contacté »."""
        Lead.objects.filter(pk=self.lead.pk).update(date_creation=MAINTENANT)
        self.lead.refresh_from_db()
        LeadActivity.objects.create(
            company=self.company, lead=self.lead, user=None,
            kind=LeadActivity.Kind.CREATION, body='Lead créé.')
        raison = self._raison_fraicheur()
        self.assertEqual(raison['label'], "Créé aujourd'hui, jamais contacté")
        self.assertEqual(raison['points'], 12)

    def test_note_ou_modification_ne_sont_pas_un_echange(self):
        """Fiche de 40 jours, modifiée il y a 2 jours, jamais contactée : les
        points suivent la dernière activité (10), la phrase ne dit pas
        « échange »."""
        Lead.objects.filter(pk=self.lead.pk).update(
            date_creation=MAINTENANT - datetime.timedelta(days=40))
        self.lead.refresh_from_db()
        for genre in (LeadActivity.Kind.NOTE, LeadActivity.Kind.MODIFICATION):
            ligne = LeadActivity.objects.create(
                company=self.company, lead=self.lead, user=None, kind=genre,
                body='Fiche mise à jour.')
            LeadActivity.objects.filter(pk=ligne.pk).update(
                created_at=MAINTENANT - datetime.timedelta(days=2))
        raison = self._raison_fraicheur()
        self.assertEqual(
            raison['label'],
            'Dernière activité il y a 2 jours, jamais contacté')
        self.assertEqual(raison['points'], 10)

    def _ligne(self, jours, genre, **champs):
        ligne = LeadActivity.objects.create(
            company=self.company, lead=self.lead, user=None, kind=genre,
            body='Ligne.', **champs)
        LeadActivity.objects.filter(pk=ligne.pk).update(
            created_at=MAINTENANT - datetime.timedelta(days=jours))

    def test_appel_non_joint_n_est_pas_un_echange(self):
        """Fiche de 40 jours, un seul appel non joint il y a 3 jours : la
        colonne « Dernier contact » dit « Jamais », la raison aussi."""
        Lead.objects.filter(pk=self.lead.pk).update(
            date_creation=MAINTENANT - datetime.timedelta(days=40))
        self.lead.refresh_from_db()
        self._ligne(3, LeadActivity.Kind.APPEL, outcome='non_joint')
        raison = self._raison_fraicheur()
        self.assertEqual(
            raison['label'],
            'Dernière activité il y a 3 jours, jamais contacté')
        self.assertEqual(raison['points'], 10)

    def test_activite_apres_le_dernier_echange(self):
        """Joint il y a 20 jours, appel non joint il y a 3 jours : les points
        suivent les 3 jours, la phrase ne dit plus « échange »."""
        self._ligne(20, LeadActivity.Kind.APPEL, outcome='joint')
        self._ligne(3, LeadActivity.Kind.APPEL, outcome='non_joint')
        raison = self._raison_fraicheur()
        self.assertEqual(raison['label'], 'Dernière activité il y a 3 jours')
        self.assertEqual(raison['points'], 10)

    def test_le_mot_recent_n_est_plus_servi(self):
        self.assertNotIn('récent', self._raison_fraicheur()['label'].lower())


class RecalculImmediatTests(TestCase):
    """« Le badge ne ment plus jusqu'au passage nocturne. »"""

    def setUp(self):
        gel = frozen(MAINTENANT)
        gel.start()
        self.addCleanup(gel.stop)
        self.company, _ = Company.objects.get_or_create(
            slug='cad133-live', defaults={'nom': 'cad133-live'})
        CompanyProfile.objects.get_or_create(company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Sekkat', stage=stages.QUOTE_SENT,
            telephone='0600000064')

    def test_une_ouverture_recalcule_le_score_sur_le_champ(self):
        with patch.object(devis_chatter, 'recompute_lead_score') as recalcul:
            devis_chatter.noter_devis_ouvert('DV-1', self.lead)
        recalcul.assert_called_once_with(self.lead)

    def test_une_reouverture_recalcule_le_score_sur_le_champ(self):
        with patch.object(devis_chatter, 'recompute_lead_score') as recalcul:
            devis_chatter.noter_devis_reouvert('DV-1', self.lead, vues=3)
        recalcul.assert_called_once_with(self.lead)

    def _parque(self, *, il_y_a, **champs):
        """Un lead au Froid (Nurture, 5 appels tracés) dont la dernière ouverture de
        la proposition date de ``il_y_a`` jours."""
        lead = Lead.objects.create(
            company=self.company, nom='Parqué', telephone='0600000065',
            **{'stage': stages.COLD, 'parc_etat': 'nurture',
               'parc_raison': 'injoignable', **champs})
        note = LeadActivity.objects.create(
            company=self.company, lead=lead, user=None,
            kind=LeadActivity.Kind.NOTE, body='Le client a ouvert le devis DV-9')
        LeadActivity.objects.filter(pk=note.pk).update(
            created_at=MAINTENANT - datetime.timedelta(days=il_y_a))
        return lead

    def _ouvertes(self, lead):
        return list(lead.relance_etapes.filter(statut=RelanceEtape.Statut.A_FAIRE)
                    .values_list('libelle', flat=True))

    def test_la_reouverture_tardive_reveille_le_lead_parque(self):
        """CADV89. Mutant : seuil 30 → 3 jours ⇒ le cas à 10 jours échoue."""
        lead = self._parque(il_y_a=40)
        reveil = RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='reveil', ordre=1,
            canal=RelanceEtape.Canal.APPEL, libelle='Réveil J30',
            due_at=MAINTENANT, due_date=MAINTENANT.date())
        devis_chatter.noter_devis_reouvert('DV-9', lead)
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.FOLLOW_UP)
        self.assertIsNone(lead.parc_etat)
        self.assertIsNone(lead.parc_raison)
        self.assertEqual(self._ouvertes(lead), ['Proposition rouverte — appeler'])
        reveil.refresh_from_db()
        self.assertEqual(reveil.statut, RelanceEtape.Statut.ANNULEE)
        # Le Then veut une ligne de chatter pour la sortie : le code en écrit
        # deux (la raison de parcage levée, puis l'étape avancée), une par champ.
        self.assertEqual(
            sorted(lead.activites.exclude(field='').exclude(field__isnull=True)
                   .values_list('field', flat=True)),
            ['parc_raison', 'stage'])
        # Rejouer le même jour : aucune seconde touche.
        devis_chatter.noter_devis_reouvert('DV-9', lead)
        self.assertEqual(self._ouvertes(lead), ['Proposition rouverte — appeler'])

    def test_une_reouverture_sous_30_jours_laisse_le_lead_parque(self):
        lead = self._parque(il_y_a=10)
        devis_chatter.noter_devis_reouvert('DV-9', lead)
        lead.refresh_from_db()
        self.assertEqual((lead.stage, lead.parc_etat), (stages.COLD, 'nurture'))
        self.assertEqual(self._ouvertes(lead), [])
        self.assertTrue(lead.activites.filter(
            body='Le client a rouvert le devis DV-9').exists())

    def test_le_standby_se_reveille_aussi_pas_l_archive_ni_l_oppose(self):
        standby = self._parque(il_y_a=40, stage=stages.CONTACTED, parc_etat='standby',
                               parc_raison='plus_tard_date')
        devis_chatter.noter_devis_reouvert('DV-9', standby)
        standby.refresh_from_db()
        self.assertIsNone(standby.parc_etat)
        for champs in ({'parc_etat': 'archive', 'parc_raison': 'concurrent'},
                       {'ne_plus_contacter': True}):
            with self.subTest(champs=champs):
                lead = self._parque(il_y_a=40, **champs)
                devis_chatter.noter_devis_reouvert('DV-9', lead)
                lead.refresh_from_db()
                self.assertEqual(lead.stage, stages.COLD)
                self.assertIsNotNone(lead.parc_etat)
                self.assertEqual(self._ouvertes(lead), [])

    def test_le_score_persiste_monte_apres_une_reouverture(self):
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement()):
            services.recompute_lead_score(self.lead)
        self.lead.refresh_from_db()
        avant = self.lead.score
        with patch.object(signaux, '_engagement_proposition',
                          return_value=_engagement(ouverte=True, vues=3)):
            devis_chatter.noter_devis_reouvert('DV-1', self.lead, vues=3)
        self.lead.refresh_from_db()
        self.assertGreater(self.lead.score, avant)
