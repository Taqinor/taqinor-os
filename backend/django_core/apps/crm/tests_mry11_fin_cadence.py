"""MRY11 — Ce que devient un lead dont la cadence s'est épuisée sans réponse.

Il ne doit pas rester au milieu du pipeline à encombrer la vue de Meryem, et
il ne doit pas non plus disparaître : il part au PARKING (COLD) avec une
étiquette qui dit POURQUOI, et deux réveils J30/J60 qui le rendront un jour.
C'est ce qui distingue « mis de côté » de « oublié ».

La distinction que ce fichier verrouille avant tout : une cadence ARRÊTÉE
(MRY9 — on a joint le client) n'est PAS une cadence terminée. Clôturer un lead
qu'on vient de joindre serait exactement l'inverse du bon geste ; la clôture
n'est donc déclenchée que depuis `marquer_etape_relance`, jamais depuis
`arreter_cadence`.

Et COLD reste un PARKING, pas une perte : aucun motif de perte n'est posé ici.
"""
import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.cadence_touche import marquer_etape_relance
from apps.crm.cadence_plan import (
    arreter_cadence,
    calculer_echeances_cadence,
    cloturer_cadence,
    initialiser_plan_relance,
    nombre_reveils_permis,
)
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


LUNDI = datetime.datetime(2026, 9, 7, 9, 0, tzinfo=horaires.CASABLANCA)


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


class _Base(TestCase):
    slug = 'mry11'

    def setUp(self):
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Prospect', owner=self.acteur,
            telephone='+212661112233')

    def _epuiser(self, cadence):
        """Traite TOUTES les touches d'une cadence, sans issue « joint »."""
        etapes = _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence=cadence)
        for etape in etapes:
            marquer_etape_relance(
                etape, self.acteur, RelanceEtape.Statut.FAIT)
        self.lead.refresh_from_db()
        return etapes

    def _reveils(self):
        return self.lead.relance_etapes.filter(cadence='reveil')

    def _deja_joint(self):
        """CADV25 — un client joint autrefois, sans signal : les réveils lui restent."""
        LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=self.lead, kind=LeadActivity.Kind.NOTE,
            outcome='joint', body='Joint autrefois.')])


class ClotureContactTests(_Base):
    slug = 'mry11-contact'

    def test_la_derniere_touche_traitee_met_le_lead_au_froid(self):
        self._epuiser('contact')
        self.assertEqual(self.lead.stage, stages.COLD)

    def test_letiquette_dit_pourquoi(self):
        self._epuiser('contact')
        self.assertIn('Injoignable 5 appels', self.lead.tags or '')
        # Le Protocole v3 compte SIX appels : l'ancien « 7 tentatives » ne
        # correspondait à rien dans la cadence réelle (migration crm.0093).
        self.assertNotIn('7 tentatives', self.lead.tags or '')

    def test_l_etiquette_dit_le_vrai_nombre_d_appels(self):
        """CADV80 — une société à 4 appels (un de moins que le gabarit v4)
        étiquette « 4 » ; rejouer ne double rien. Mutant : renvoyer 5 en dur ⇒
        échec."""
        gabarits = CadenceRelanceEtape.cadence_pour(self.company, 'contact')
        appels = [g for g in gabarits if g.canal == 'appel']
        self.assertEqual(len(appels), 5)
        CadenceRelanceEtape.objects.filter(pk=appels[-1].pk).update(actif=False)
        LeadActivity.objects.bulk_create([
            LeadActivity(company=self.company, lead=self.lead, user=self.acteur,
                         kind=LeadActivity.Kind.APPEL, body='Pas de réponse.')
            for _ in range(5)])
        cloturer_cadence(self.lead, self.acteur, 'contact')
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.tags, 'Injoignable 4 appels')
        cloturer_cadence(self.lead, self.acteur, 'contact')
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.tags, 'Injoignable 4 appels')

    def test_deux_reveils_sont_poses(self):
        self._deja_joint()
        self._epuiser('contact')
        reveils = self._reveils()
        self.assertEqual(reveils.count(), 2)
        self.assertEqual(
            {e.statut for e in reveils}, {RelanceEtape.Statut.A_FAIRE})

    def test_cold_est_un_parking_pas_une_perte(self):
        """Aucun motif de perte n'est posé : `perdu` est une décision humaine
        (MRY22), jamais la conséquence mécanique d'un silence."""
        self._epuiser('contact')
        self.assertFalse(self.lead.perdu)
        self.assertFalse(self.lead.motif_perte)


class ClotureApresDevisTests(_Base):
    slug = 'mry11-apres'

    def test_etiquette_dediee(self):
        # La cadence après devis parque un lead jusqu'à FOLLOW_UP inclus.
        self.lead.stage = stages.QUOTE_SENT
        self.lead.save(update_fields=['stage'])
        self._epuiser('apres_devis')
        self.assertIn('Devis sans suite', self.lead.tags or '')
        self.assertEqual(self.lead.stage, stages.COLD)


class NonRegressionTests(_Base):
    slug = 'mry11-non-regression'

    def test_un_lead_plus_avance_ne_recule_pas_vers_COLD(self):
        """`_bulk_stage_allowed` autorise « vers COLD » depuis N'IMPORTE OÙ
        (voulu pour un parking MANUEL) : sans le plafond de MRY11, épuiser une
        cadence `contact` sur un lead qui a depuis SIGNÉ le ferait retomber au
        froid — un devis signé effacé par un rappel resté ouvert."""
        etapes = _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='contact')
        self.lead.stage = stages.SIGNED
        self.lead.save(update_fields=['stage'])
        for etape in etapes:
            etape.refresh_from_db()
            if etape.statut == RelanceEtape.Statut.A_FAIRE:
                marquer_etape_relance(
                    etape, self.acteur, RelanceEtape.Statut.FAIT)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.SIGNED)

    def test_un_arret_MRY9_ne_declenche_PAS_la_cloture(self):
        """LE point du lot : on vient de JOINDRE le client — le mettre au
        froid et l'étiqueter « injoignable » serait l'inverse du bon geste."""
        _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='contact')
        arreter_cadence(self.lead, user=self.acteur, motif='joint',
                        cadences=['contact'])
        self.lead.refresh_from_db()
        self.assertNotEqual(self.lead.stage, stages.COLD)
        self.assertNotIn('Injoignable', self.lead.tags or '')
        self.assertEqual(self._reveils().count(), 0)

    def test_une_cadence_reveil_epuisee_ne_se_reclot_pas(self):
        """Sinon un lead réveillé sans réponse entrerait dans une boucle de
        réveils infinie."""
        self._deja_joint()
        etapes = _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='reveil')
        self.assertEqual(len(etapes), 2)
        for etape in etapes:
            marquer_etape_relance(
                etape, self.acteur, RelanceEtape.Statut.FAIT)
        self.assertEqual(self._reveils().count(), len(etapes))

    def test_une_touche_restante_ne_declenche_rien(self):
        etapes = _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='contact')
        marquer_etape_relance(
            etapes[0], self.acteur, RelanceEtape.Statut.FAIT)
        self.lead.refresh_from_db()
        self.assertNotEqual(self.lead.stage, stages.COLD)
        self.assertEqual(self._reveils().count(), 0)


class FinDesReveilsTests(_Base):
    """Décision fondateur du 16/11/2026 — « un DERNIER réveil sans réponse
    envoie le lead au Froid et ne pose rien ». Avant : un lead HORS Froid
    recevait « Préparer et envoyer le devis » pour le lendemain (64 leads jamais
    joints en production). Mutant : rendre ``cloturer_cadence('reveil')`` à son
    ``return`` d'origine ⇒ l'étape devis réapparaît et le lead reste au funnel."""
    slug = 'mry11-fin-reveils'

    def _reveils_ouverts(self):
        self._deja_joint()
        return _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='reveil')

    def _clore(self, statut=RelanceEtape.Statut.FAIT, outcome='non_joint'):
        premier, dernier = self._reveils_ouverts()
        marquer_etape_relance(premier, self.acteur, RelanceEtape.Statut.FAIT,
                              outcome='non_joint')
        dernier.refresh_from_db()
        self.assertEqual(dernier.statut, RelanceEtape.Statut.A_FAIRE)
        marquer_etape_relance(dernier, self.acteur, statut, outcome=outcome)
        self.lead.refresh_from_db()

    def _ouvertes(self):
        return self.lead.relance_etapes.filter(statut=RelanceEtape.Statut.A_FAIRE)

    def test_sans_reponse_hors_froid_le_lead_part_au_froid_sans_rien_poser(self):
        from apps.crm.cadence_filet import NOTE_FIN_DES_REVEILS
        self.assertNotEqual(self.lead.stage, stages.COLD)
        self._clore()
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertEqual(self.lead.parc_raison, 'pas_maintenant_sans_date')
        self.assertFalse(self._ouvertes().exists())
        # Ni « Préparer et envoyer le devis », ni appel à tracer, ni réveil.
        self.assertFalse(self.lead.relance_etapes.filter(cadence='generique').exists())
        self.assertEqual(self._reveils().count(), 2)
        self.assertTrue(self.lead.activites.filter(body=NOTE_FIN_DES_REVEILS).exists())
        self.assertFalse(self.lead.perdu)

    def test_sauter_le_dernier_reveil_vaut_sans_reponse(self):
        self._clore(statut=RelanceEtape.Statut.SAUTEE, outcome='')
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertFalse(self._ouvertes().exists())

    def test_un_suivi_de_proposition_pas_alle_au_bout_reprend(self):
        # Un suivi déjà servi (devis parti hors ERP, SUIVI E6) : barreau 2 fait.
        premier, dernier = self._reveils_ouverts()
        gabarit = next(g for g in CadenceRelanceEtape.cadence_pour(
            self.company, 'apres_devis') if g.ordre == 2)
        passe = LUNDI - datetime.timedelta(days=5)
        RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='apres_devis', ordre=2,
            canal=gabarit.canal, libelle=gabarit.libelle,
            statut=RelanceEtape.Statut.FAIT, traite_par=self.acteur, traite_le=passe,
            due_at=passe, due_date=passe.astimezone(horaires.CASABLANCA).date(),
            cadence_depart=LUNDI - datetime.timedelta(days=7))
        for etape in (premier, dernier):
            etape.refresh_from_db()
            marquer_etape_relance(etape, self.acteur, RelanceEtape.Statut.FAIT,
                                  outcome='non_joint')
        self.lead.refresh_from_db()
        self.assertNotEqual(self.lead.stage, stages.COLD)
        self.assertFalse(self.lead.parc_raison)
        [suite] = self._ouvertes()
        self.assertEqual((suite.cadence, suite.ordre > 2), ('apres_devis', True))

    def test_au_froid_rien_ne_change(self):
        self.lead.stage = stages.COLD
        self.lead.save(update_fields=['stage'])
        self._clore()
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertFalse(self.lead.parc_raison)
        self.assertFalse(self._ouvertes().exists())

    def test_joint_sur_le_dernier_reveil_garde_sa_suite(self):
        self._clore(outcome='joint')
        self.assertNotEqual(self.lead.stage, stages.COLD)
        self.assertFalse(self.lead.parc_raison)
        self.assertTrue(self._ouvertes().filter(cadence='generique').exists())


class ToucheJointeEnMilieuDeCadenceTests(_Base):
    """LE défaut BLOQUANT de MRY11 × MRY9, reproduit par le VRAI chemin de
    l'écran : le Cockpit poste « Fait » avec l'issue « joint ».

    L'enchaînement qui inversait le résultat : la vue appelle
    `marquer_etape_relance`, qui crée l'activité de chatter portant l'issue ;
    le récepteur `_arreter_cadence_on_outcome` (MRY9) tourne SYNCHRONEMENT sur
    ce post_save et passe toutes les touches restantes à SAUTEE ; de retour
    dans `marquer_etape_relance`, la question « reste-t-il une touche à
    faire ? » répondait « non » — et le lead qu'on venait de JOINDRE au 3ᵉ
    appel partait au froid, étiqueté injoignable, avec deux réveils.
    """

    slug = 'mry11-joint'

    def setUp(self):
        super().setUp()
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self.etapes = _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='contact')

    def _fait(self, etape, **corps):
        return self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            corps, format='json')

    def test_la_cadence_de_contact_porte_bien_huit_touches(self):
        """Garde de lecture : le protocole v4 = 5 appels + 3 WhatsApp."""
        self.assertEqual(len(self.etapes), 8)

    def test_joint_au_troisieme_appel_ne_refroidit_pas_le_lead(self):
        resp = self._fait(self.etapes[2], outcome='joint')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.lead.refresh_from_db()
        self.assertNotEqual(self.lead.stage, stages.COLD)
        # Le seul mouvement d'étape légitime ici est QJ7 (NEW → CONTACTED sur
        # un contact humain) — jamais un parking au froid.
        self.assertIn(self.lead.stage, (stages.NEW, stages.CONTACTED))

    def test_joint_au_troisieme_appel_ne_pose_aucune_etiquette_injoignable(self):
        self._fait(self.etapes[2], outcome='joint')
        self.lead.refresh_from_db()
        self.assertNotIn('Injoignable', self.lead.tags or '')

    def test_joint_au_troisieme_appel_ne_programme_aucun_reveil(self):
        self._fait(self.etapes[2], outcome='joint')
        self.assertEqual(self._reveils().count(), 0)

    def test_les_touches_restantes_sont_bien_ARRETEES_par_MRY9(self):
        """L'arrêt de la cadence, lui, reste le bon geste : on a joint la
        personne, les sept autres rappels n'ont plus lieu d'être."""
        self._fait(self.etapes[2], outcome='joint')
        restantes = self.lead.relance_etapes.filter(
            cadence='contact').exclude(pk=self.etapes[2].pk)
        self.assertEqual(restantes.count(), 7)
        # CKP1 — ANNULÉES par le moteur, pas « sautées » par un humain.
        self.assertEqual(
            {e.statut for e in restantes}, {RelanceEtape.Statut.ANNULEE})
        self.assertEqual({e.traite_par_id for e in restantes}, {None})
        self.etapes[2].refresh_from_db()
        self.assertEqual(self.etapes[2].statut, RelanceEtape.Statut.FAIT)

    def test_la_DERNIERE_touche_sautee_sans_issue_cloture_toujours(self):
        """Non-régression du comportement voulu de MRY11 : quand la cadence
        s'épuise VRAIMENT, le lead part au parking avec son étiquette et ses
        deux réveils."""
        self._deja_joint()
        for etape in self.etapes[:-1]:
            marquer_etape_relance(
                etape, self.acteur, RelanceEtape.Statut.FAIT)
        derniere = self.etapes[-1]
        derniere.refresh_from_db()
        self.assertEqual(derniere.statut, RelanceEtape.Statut.A_FAIRE)
        marquer_etape_relance(
            derniere, self.acteur, RelanceEtape.Statut.SAUTEE)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertIn('Injoignable 5 appels', self.lead.tags or '')
        self.assertEqual(self._reveils().count(), 2)


class GabaritsReveilTests(_Base):
    """MRY11 × MRY12 — le réveil parle du BON dossier : un lead jamais chiffré
    ne doit jamais lire « vous aviez reçu un devis chez nous » (A1), réservé
    aux dormants AVEC devis ; à J60, tous reçoivent la dernière chance (A3)."""
    slug = 'mry11-reveil'

    def _cles_reveil(self):
        return list(self._reveils().order_by('ordre')
                    .values_list('template_cle', flat=True))

    def _devis(self, statut):
        from decimal import Decimal
        from apps.crm.models import Client
        from apps.ventes.models import Devis
        client = Client.objects.create(
            company=self.company, nom='Client',
            email=f'{self.slug}-{statut}@example.com')
        return Devis.objects.create(
            company=self.company, reference=f'DV-{self.slug}-{statut}',
            client=client, lead=self.lead, statut=statut,
            taux_tva=Decimal('20.00'),
            date_envoi=LUNDI if statut != 'brouillon' else None)

    def test_un_lead_jamais_joint_ni_chiffre_n_a_pas_de_reveil(self):
        """CADV25 (D-CADV-2) — 157 messages, 0 conversation. Mutant : retirer le
        filtre ⇒ J30 + J60 posés."""
        self.lead.stage = stages.COLD
        self.lead.save(update_fields=['stage'])
        self.assertEqual(initialiser_plan_relance(
            self.lead, self.acteur, cadence='reveil', depart=LUNDI), [])
        self.assertEqual(self._reveils().count(), 0)
        self.assertEqual(calculer_echeances_cadence(self.lead, 'reveil', LUNDI), [])

    def _facture(self, **factures):
        Lead.objects.filter(pk=self.lead.pk).update(stage=stages.COLD, **factures)
        self.lead.refresh_from_db()

    def test_le_pilote_facture_declaree_garde_le_j30(self):
        """CADV86 (D-CADV-2) — UNE touche, l'appel J30, jamais le J60 ; rejouer n'en
        pose pas une seconde. Mutant : seuil 2 000 → 2 001 ⇒ échec."""
        self._facture(facture_hiver=2000)
        for _rejeu in range(2):
            initialiser_plan_relance(
                self.lead, self.acteur, cadence='reveil', depart=LUNDI)
            [touche] = self._reveils()
            self.assertEqual((touche.ordre, touche.canal), (1, 'appel'))

    def test_le_pilote_lit_aussi_la_facture_d_ete(self):
        self._facture(facture_hiver=800, facture_ete=2300)
        self.assertEqual(len(calculer_echeances_cadence(self.lead, 'reveil', LUNDI)), 1)

    def test_le_j30_du_pilote_est_le_dernier_reveil(self):
        """Audit des cadences (17/11/2026) — le J30 du pilote n'a pas de J60 :
        l'écran le lit comme le DERNIER réveil, comme le moteur. Mutant :
        ``ordres_reveil_du_lead`` rendant ``ordres`` ⇒ « touche suivante »."""
        from apps.crm import suite_touche
        from apps.crm.cadence_reponses import est_dernier_reveil
        self._facture(facture_hiver=2500)
        [touche] = initialiser_plan_relance(
            self.lead, self.acteur, cadence='reveil', depart=LUNDI)
        self.assertTrue(est_dernier_reveil(touche))
        self.assertEqual(suite_touche.promesses_touche(touche)['non_joint'],
                         [suite_touche.DERNIER_REVEIL])

    def test_un_lead_a_deux_reveils_garde_son_j60(self):
        from apps.crm import suite_touche
        from apps.crm.cadence_reponses import est_dernier_reveil
        self._deja_joint()
        self._facture()
        premier, second = initialiser_plan_relance(
            self.lead, self.acteur, cadence='reveil', depart=LUNDI)
        attendu = [suite_touche.TOUCHE_SUIVANTE, suite_touche.RESTE_AU_FROID]
        self.assertEqual(suite_touche.promesses_touche(premier)['non_joint'], attendu)
        # Le J60 pas encore posé naîtra : le lead y a droit.
        second.delete()
        self.assertFalse(est_dernier_reveil(premier))
        self.assertEqual(suite_touche.promesses_touche(premier)['non_joint'], attendu)

    def test_sous_le_seuil_le_lead_n_a_aucun_reveil(self):
        self._facture(facture_hiver=800)
        self.assertEqual(initialiser_plan_relance(
            self.lead, self.acteur, cadence='reveil', depart=LUNDI), [])

    def test_un_lead_joint_garde_le_j30_appel_et_le_j60_whatsapp(self):
        self._deja_joint()
        initialiser_plan_relance(
            self.lead, self.acteur, cadence='reveil', depart=LUNDI)
        self.assertEqual(
            list(self._reveils().order_by('ordre').values_list('canal', flat=True)),
            ['appel', 'whatsapp'])

    def test_un_lead_chiffre_garde_ses_deux_reveils(self):
        self._devis('refuse')
        initialiser_plan_relance(
            self.lead, self.acteur, cadence='reveil', depart=LUNDI)
        self.assertEqual(self._reveils().count(), 2)

    def test_la_prise_de_contact_epuisee_finit_au_froid_sans_reveil(self):
        self._epuiser('contact')
        self.assertEqual(self.lead.stage, stages.COLD)
        self.assertEqual(self._reveils().count(), 0)

    def test_un_lead_jamais_chiffre_recoit_M6_puis_la_derniere_chance(self):
        self._deja_joint()
        self._epuiser('contact')
        self.assertEqual(self._reveils().count(), 2)
        # 17/11/2026 — le J30 est un APPEL : il lit le script d'appel (avant :
        # `reveil_a2`, un WhatsApp). Le J60 reste un WhatsApp : `reveil_a3`.
        self.assertEqual(self._cles_reveil(),
                         ['appel_reveil_sans_devis', 'reveil_a3'])

    def test_un_dormant_avec_devis_recoit_A1_puis_la_derniere_chance(self):
        self._devis('envoye')
        _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='reveil')
        self.assertEqual(self._cles_reveil(),
                         ['appel_reveil_devis', 'reveil_a3'])

    def test_un_j30_passe_en_whatsapp_garde_les_textes_whatsapp(self):
        """17/11/2026 — une société qui a fait de son J30 un WhatsApp garde
        `reveil_a1`/`reveil_a2` : seul un J30 en APPEL lit le script d'appel."""
        CadenceRelanceEtape.cadence_pour(self.company, 'reveil')
        CadenceRelanceEtape.objects.filter(
            company=self.company, cadence='reveil', ordre=1,
        ).update(canal='whatsapp')
        self._devis('envoye')
        _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='reveil')
        self.assertEqual(self._cles_reveil(), ['reveil_a1', 'reveil_a3'])

    def test_un_brouillon_jamais_envoye_ne_compte_pas(self):
        self._devis('brouillon')
        # Un brouillon ne vaut pas « chiffré » : ni réveil (CADV25)…
        self.assertEqual(_materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='reveil'), [])
        # … ni, une fois le client joint, le message réservé au devis (MRY11).
        self._deja_joint()
        _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='reveil')
        self.assertEqual(self._cles_reveil(),
                         ['appel_reveil_sans_devis', 'reveil_a3'])


class GelDesFinsTests(_Base):
    """L5S-012 — gel des chemins qui FERMENT un suivi ou rangent au Froid :
    étape ouverte restante, étape de la fiche, raison écrite à l'historique."""
    slug = 'mry11-gel-fins'

    def _etat(self):
        self.lead.refresh_from_db()
        ouvertes = self.lead.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).count()
        return ouvertes, self.lead.stage

    def test_fin_de_plan(self):
        """Fiche jamais jointe : 0 étape, Froid, raison écrite (parcage)."""
        self._epuiser('contact')
        self.assertEqual(self._etat(), (0, stages.COLD))
        self.assertTrue(self.lead.activites.filter(
            field='parc_raison',
            new_value='Injoignable après plusieurs essais').exists())

    def test_reveils_sans_reponse(self):
        """0 étape, Froid, raison écrite (note de fin des réveils)."""
        from apps.crm.cadence_filet import NOTE_FIN_DES_REVEILS
        self._deja_joint()
        for etape in _materialiser_tout(
                self.lead, self.acteur, depart=LUNDI, cadence='reveil'):
            etape.refresh_from_db()
            marquer_etape_relance(etape, self.acteur, RelanceEtape.Statut.FAIT,
                                  outcome='non_joint')
        self.assertEqual(self._etat(), (0, stages.COLD))
        self.assertTrue(self.lead.activites.filter(
            body=NOTE_FIN_DES_REVEILS).exists())

    def test_ancien_dossier_place_en_dormant(self):
        """Jamais chiffré : 0 étape, Froid. La seule raison écrite est
        l'étiquette ; aucune raison de parcage (``parc_raison``) n'est posée.
        ``_placer_un`` est le chemin réel autour de ``_placer_dormant``."""
        from apps.crm.cadence_placement import _placer_un
        self.lead.stage = stages.CONTACTED
        self.lead.save(update_fields=['stage'])
        entree = {'lead': self.lead, 'code': 'dormant_jamais_chiffre',
                  'cadence': 'reveil', 'depart': LUNDI, 'devis': None,
                  'historique': False, 'prochaine_touche': ''}
        _placer_un(entree, user=self.acteur, maintenant=LUNDI)
        self.assertEqual(self._etat(), (0, stages.COLD))
        self.assertTrue(self.lead.activites.filter(
            field='tags', new_value='Jamais chiffré').exists())
        self.assertFalse(self.lead.parc_raison)
        self.assertTrue(self.lead.activites.filter(
            body__startswith='Placé au Froid, sans réveil').exists())


class RaisonDeMiseAuFroidTests(_Base):
    """L5S-055 — chaque chemin vers le Froid écrit UNE ligne système marquée,
    à raison non vide, à date fixée."""
    slug = 'mry11-raison-froid'

    def setUp(self):
        gel = frozen(LUNDI)
        gel.__enter__()
        self.addCleanup(gel.__exit__, None, None, None)
        super().setUp()

    def _verifier(self, raison):
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.COLD)
        lignes = list(self.lead.activites.filter(field='mise_au_froid'))
        self.assertEqual([ligne.new_value for ligne in lignes], [raison])
        self.assertIsNone(lignes[0].user)
        return lignes[0]

    def test_cloture_de_prise_de_contact(self):
        self._epuiser('contact')
        self._verifier('prise de contact sans réponse')
        cloturer_cadence(self.lead, self.acteur, 'contact')
        self._verifier('prise de contact sans réponse')

    def test_cloture_apres_devis(self):
        self.lead.stage = stages.QUOTE_SENT
        self.lead.save(update_fields=['stage'])
        self._epuiser('apres_devis')
        self._verifier('devis sans suite')

    def test_fin_des_reveils(self):
        from apps.crm.cadence_filet import (
            NOTE_FIN_DES_REVEILS, cloturer_reveils_sans_reponse,
        )
        self._deja_joint()
        for etape in _materialiser_tout(
                self.lead, self.acteur, depart=LUNDI, cadence='reveil'):
            RelanceEtape.objects.filter(pk=etape.pk).update(
                statut=RelanceEtape.Statut.FAIT)
        self.assertTrue(cloturer_reveils_sans_reponse(self.lead, self.acteur))
        self.assertEqual(
            self._verifier('réveils sans réponse').body, NOTE_FIN_DES_REVEILS)

    def test_placement_en_dormant(self):
        from apps.crm.cadence_placement import _placer_un
        self.lead.stage = stages.CONTACTED
        self.lead.save(update_fields=['stage'])
        _placer_un(
            {'lead': self.lead, 'code': 'dormant_jamais_chiffre',
             'cadence': 'reveil', 'depart': LUNDI, 'devis': None,
             'historique': False, 'prochaine_touche': ''},
            user=self.acteur, maintenant=LUNDI)
        ligne = self._verifier('ancien dossier placé en dormant')
        self.assertTrue(ligne.body.startswith('Placé au Froid, sans réveil'))
        self.assertEqual(
            self.lead.activites.filter(body__startswith='Placé').count(), 1)

    def test_troisieme_plus_tard_a_la_main(self):
        from apps.crm.cadence_reponses import repondre_plus_tard
        etape = _materialiser_tout(
            self.lead, self.acteur, depart=LUNDI, cadence='contact')[0]
        with mock.patch('apps.crm.cadence_reponses.cycles_standby',
                        return_value=2):
            repondre_plus_tard(
                etape, self.acteur, LUNDI + datetime.timedelta(days=150))
        self._verifier('troisième « plus tard » du client')

    def _geste_de_la_fiche(self, methode, chemin, corps):
        """Un geste d'une PERSONNE, par la route de l'écran."""
        LeadActivity.objects.create(
            company=self.company, lead=self.lead, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, body='Appel essai.')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.acteur)}'))
        resp = getattr(api, methode)(
            f'/api/django/crm/leads/{chemin}', corps, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        ligne = self._verifier(corps['parc_raison'])
        self.assertTrue(ligne.body.startswith('Mise au Froid : '))
        self.assertNotIn(corps['parc_raison'], ligne.body)

    def test_mise_au_froid_a_la_main_depuis_la_fiche(self):
        self._geste_de_la_fiche('patch', f'{self.lead.pk}/', {
            'stage': stages.COLD, 'parc_raison': 'trop_cher'})

    def test_mise_au_froid_a_la_main_depuis_la_liste(self):
        self._geste_de_la_fiche('post', 'bulk/', {
            'ids': [self.lead.pk], 'action': 'set_stage',
            'stage': stages.COLD, 'parc_raison': 'trop_cher'})


class NombreReveilsPermisTests(_Base):
    """L5S-012 — ``nombre_reveils_permis`` : ``None`` = tous, ``0`` = aucun."""
    slug = 'mry11-nombre-reveils'

    def test_fiche_jamais_jointe(self):
        self.assertEqual(nombre_reveils_permis(self.lead), 0)

    def test_fiche_jointe(self):
        self._deja_joint()
        self.assertIsNone(nombre_reveils_permis(self.lead))

    def test_fiche_chiffree(self):
        from decimal import Decimal

        from apps.crm.models import Client
        from apps.ventes.models import Devis
        client = Client.objects.create(
            company=self.company, nom='Essai suivi 003',
            email=f'{self.slug}@example.com')
        Devis.objects.create(
            company=self.company, reference=f'DV-{self.slug}', client=client,
            lead=self.lead, statut='envoye', taux_tva=Decimal('20.00'),
            date_envoi=LUNDI)
        self.assertIsNone(nombre_reveils_permis(self.lead))

    def test_grosse_facture_declaree(self):
        self.lead.facture_hiver = 2000
        self.assertEqual(nombre_reveils_permis(self.lead), 1)
