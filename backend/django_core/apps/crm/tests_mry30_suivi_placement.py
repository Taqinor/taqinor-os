"""MRY30 — Le SUIVI des relances par période, et le PLACEMENT des anciens leads.

Deux moitiés d'une même journée de travail, et deux pièges opposés.

Le SUIVI (`relance-etapes/suivi/`) regarde EN ARRIÈRE autant qu'en avant : ce
qui a été fait, ce qui a été sauté, ce qui reste, jour par jour. Son piège est
le RÉSUMÉ : compté après le filtre `statut`, l'onglet « fait » afficherait
« sauté : 0 » et Meryem croirait n'avoir rien laissé passer. Il est donc compté
sur la période AVANT ce filtre — et ces tests le verrouillent.

Le PLACEMENT (`placer_anciens_leads`) fait entrer le portefeuille EXISTANT dans
le moteur. Ses pièges sont plus graves, parce qu'ils s'appliquent à des
centaines de dossiers d'un coup :

  * un aperçu qui n'écrit rien mais annonce autre chose que ce que `--apply`
    fera (la reprise MRY23 avait payé la leçon) ;
  * une note chatter portant l'ACTEUR, qui déclarerait « contactés » (QJ7 :
    NEW → CONTACTED + `first_contacted_at`) les leads qu'on vient justement
    d'inscrire dans la cadence de PREMIER contact ;
  * une cadence positionnée dont toutes les touches sont déjà passées : elle
    ne relancerait personne, et laisserait un rappel fantôme derrière elle ;
  * 200 réveils le même matin, c'est-à-dire 200 messages en rafale depuis le
    même numéro ;
  * un aperçu qui CALCULE en écrivant : celui du 06/09 matérialisait les
    touches des 277 candidats dans une transaction annulée — plus de 20 s,
    donc deux 499 dans nginx le 07/09 (le navigateur abandonne à 20 s) et un
    écran qui n'affichait jamais rien. Aperçu comme application se traitent
    désormais par petits morceaux : calcul pur d'un côté, lots de `limite`
    leads de l'autre ;
  * des lots qui se marchent dessus : sans compter les réveils DÉJÀ posés,
    le lot 2 reposerait ses huit réveils sur les créneaux du lot 1.

Le temps est GELÉ dans tous ces tests : « aujourd'hui », « en retard » et les
créneaux étalés sont exactement les questions qu'une horloge vivante rend
instables (un passage à minuit décale toute la période).
"""
import datetime
import io
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.models import Client, Lead, LeadActivity, RelanceEtape
from apps.crm.selectors import relance_etapes_dues
from apps.crm.cadence_placement import (
    PLACEMENT_CRENEAUX,
    PLACEMENT_NOTE_PASSEE,
    PLACEMENT_REVEILS_PAR_JOUR,
    PLACEMENT_SANS_REVEIL,
    placer_anciens_leads,
)
from apps.crm.cadence_plan import calculer_echeances_cadence, initialiser_plan_relance
from apps.parametres.models import CompanyProfile
from apps.ventes.models import Devis

User = get_user_model()

#: Mercredi 9 septembre 2026, 9 h à Casablanca — jour ouvré, DANS la fenêtre
#: d'appel (8 h 30 - 20 h) et AVANT le premier créneau de réveil (10 h) : les
#: créneaux étalés tombent donc tous dans le futur, ce qui rend leurs dates
#: lisibles sans arithmétique de rattrapage.
MERCREDI = datetime.datetime(2026, 9, 9, 9, 0, tzinfo=horaires.CASABLANCA)
JEUDI = MERCREDI.date() + datetime.timedelta(days=1)

SUIVI_URL = '/api/django/crm/relance-etapes/suivi/'
PLACEMENT_URL = '/api/django/crm/leads/placement-cadences/'


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


def _jour(annee, mois, jour, heure=10, minute=0):
    return datetime.datetime(annee, mois, jour, heure, minute,
                             tzinfo=horaires.CASABLANCA)


class _Base(TestCase):
    """Société + responsable + horloge gelée sur MERCREDI."""

    slug = 'mry30'

    def setUp(self):
        gel = frozen(MERCREDI)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-resp', password='x',
            role_legacy='responsable', company=self.company)
        self._compteur = 0

    def _api(self, user=None):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user or self.acteur)}')
        return api

    def _lead(self, nom='Prospect', *, stage=stages.NEW, jours=0, owner=None,
              **kw):
        """Un lead de la société, éventuellement VIEILLI de ``jours``.

        ``date_creation`` est ``auto_now_add`` : on ne peut pas la poser à la
        création, d'où l'UPDATE (jamais un monkeypatch de l'horloge)."""
        self._compteur += 1
        lead = Lead.objects.create(
            # 15/12/2026 — fiche qui permet de chiffrer (sinon : appel d'information).
            conso_mensuelle_kwh=450, ville='Casablanca',
            company=self.company, nom=nom, stage=stage,
            owner=self.acteur if owner is None else owner,
            telephone=f'+21266111{self._compteur:04d}', **kw)
        if jours:
            Lead.objects.filter(pk=lead.pk).update(
                date_creation=MERCREDI - datetime.timedelta(days=jours))
            lead.refresh_from_db()
        return lead


# ═══════════════════════════════════════════════════════════════════════════
# 1. L'action « suivi » — la file PAR PÉRIODE, tous statuts
# ═══════════════════════════════════════════════════════════════════════════

class SuiviActionTests(_Base):
    slug = 'mry30-suivi'

    def setUp(self):
        super().setUp()
        self.lead = self._lead('Aziz')
        # Cinq touches : une en retard, une due aujourd'hui, une faite, une
        # sautée, une HORS période.
        self.en_retard = self._touche(_jour(2026, 9, 7))
        self.faite = self._touche(
            _jour(2026, 9, 8), statut=RelanceEtape.Statut.FAIT,
            traite_par=self.acteur, traite_le=_jour(2026, 9, 8, 11, 30))
        self.a_faire = self._touche(_jour(2026, 9, 9))
        self.sautee = self._touche(
            _jour(2026, 9, 10), statut=RelanceEtape.Statut.SAUTEE,
            traite_par=self.acteur, traite_le=_jour(2026, 9, 10, 10, 0))
        # CKP1 — la SIXIÈME colonne : une touche retirée du plan par le MOTEUR
        # (cadence arrêtée parce que le client a répondu). Elle ne doit JAMAIS
        # se confondre avec le saut humain ci-dessus : `traite_par` est NULL.
        self.annulee = self._touche(
            _jour(2026, 9, 11), statut=RelanceEtape.Statut.ANNULEE,
            note='joint', traite_le=_jour(2026, 9, 11, 10, 0))
        self.hors = self._touche(_jour(2026, 9, 20))

    def _touche(self, quand, *, statut=RelanceEtape.Statut.A_FAIRE, lead=None,
                **kw):
        # ACRM55 — une seule touche OUVERTE par barreau : chaque touche du
        # fixture porte son propre `ordre`.
        self._ordre = getattr(self, '_ordre', 0) + 1
        return RelanceEtape.objects.create(
            company=self.company, lead=lead or self.lead, cadence='contact',
            ordre=self._ordre, due_at=quand, due_date=quand.date(),
            canal=RelanceEtape.Canal.APPEL, libelle='Appel', statut=statut,
            **kw)

    def _get(self, user=None, **params):
        params.setdefault('date_debut', '2026-09-07')
        params.setdefault('date_fin', '2026-09-13')
        return self._api(user).get(SUIVI_URL, params)

    def test_la_forme_est_celle_du_contrat(self):
        resp = self._get()
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(
            set(resp.data),
            {'count', 'date_debut', 'date_fin', 'resume', 'jours_ouvres',
             'results'})
        self.assertEqual(resp.data['date_debut'], '2026-09-07')
        self.assertEqual(resp.data['date_fin'], '2026-09-13')

    def test_les_jours_ouvres_sont_ceux_de_la_file(self):
        """Même bloc que ``file.jours_ouvres``, quels que soient la période et
        les filtres ; ni férié ni fermeture de la société."""
        from apps.crm.models import PeriodeAbsence
        from apps.notifications.models import Holiday

        Holiday.objects.create(
            company=self.company, date=datetime.date(2026, 9, 10),
            nom='Férié essai', recurrent_annuel=False)
        PeriodeAbsence.objects.create(
            company=self.company, date_debut=datetime.date(2026, 9, 14),
            date_fin=datetime.date(2026, 9, 14))
        jours = self._get().data['jours_ouvres']
        self.assertEqual([j['date'] for j in jours[:4]], [
            '2026-09-09', '2026-09-11', '2026-09-15', '2026-09-16'])
        self.assertEqual(len(jours), 10)
        self.assertEqual(jours[0], {
            'date': '2026-09-09',
            'appel': {'debut': '09:00', 'fin': '20:00', 'pause': None},
            'message': {'debut': '08:30', 'fin': '20:00', 'pause': None}})
        self.assertEqual(
            self._get(date_debut='2026-01-01', date_fin='2026-01-02',
                      statut='fait').data['jours_ouvres'], jours)
        file = self._api().get('/api/django/crm/relance-etapes/', {'scope': 'all'})
        self.assertEqual(file.data['file']['jours_ouvres'], jours)

    def test_seules_les_touches_de_la_periode_sont_rendues(self):
        resp = self._get()
        self.assertEqual(resp.data['count'], 5)
        self.assertNotIn(self.hors.pk, [ligne['id'] for ligne in resp.data['results']])

    def test_le_resume_compte_les_colonnes(self):
        resume = self._get().data['resume']
        self.assertEqual(
            resume, {'a_faire': 2, 'en_retard': 1, 'fait': 1, 'sautee': 1,
                     'annulee': 1})

    def test_en_retard_est_un_sous_ensemble_de_a_faire(self):
        """Jamais une cinquième colonne qui s'ajouterait aux autres."""
        resume = self._get().data['resume']
        self.assertLessEqual(resume['en_retard'], resume['a_faire'])

    def test_le_resume_ignore_le_filtre_statut(self):
        """LE piège : compté après le filtre, l'onglet « fait » afficherait
        « sauté : 0 » et Meryem croirait n'avoir rien laissé passer."""
        resp = self._get(statut='fait')
        self.assertEqual(resp.data['count'], 1)
        self.assertEqual(
            resp.data['resume'],
            {'a_faire': 2, 'en_retard': 1, 'fait': 1, 'sautee': 1,
             'annulee': 1})

    def test_le_filtre_en_retard_ne_rend_que_le_retard(self):
        resp = self._get(statut='en_retard')
        self.assertEqual([ligne['id'] for ligne in resp.data['results']],
                         [self.en_retard.pk])

    def test_un_statut_inconnu_est_refuse(self):
        self.assertEqual(self._get(statut='inconnu').status_code, 400)

    def test_les_lignes_sont_triees_par_jour(self):
        resp = self._get()
        self.assertEqual(
            [ligne['id'] for ligne in resp.data['results']],
            [self.en_retard.pk, self.faite.pk, self.a_faire.pk,
             self.sautee.pk, self.annulee.pk])

    def test_traite_le_et_traite_par_nom_sont_servis(self):
        lignes = {ligne['id']: ligne for ligne in self._get().data['results']}
        self.assertEqual(lignes[self.faite.pk]['traite_par_nom'],
                         self.acteur.username)
        self.assertIsNotNone(lignes[self.faite.pk]['traite_le'])

    def test_une_annulation_moteur_ne_porte_aucun_nom_humain(self):
        """CKP1 — le badge doit pouvoir dire « Annulée (moteur) · motif » et
        JAMAIS « Sautée par Meryem » : le serveur sert le libellé du statut, et
        `traite_par_nom` reste vide sur une annulation."""
        lignes = {ligne['id']: ligne for ligne in self._get().data['results']}
        annulee = lignes[self.annulee.pk]
        self.assertEqual(annulee['statut'], 'annulee')
        self.assertEqual(annulee['statut_libelle'], 'Annulée (moteur)')
        self.assertEqual(annulee['traite_par_nom'], '')
        self.assertEqual(annulee['note'], 'joint')
        sautee = lignes[self.sautee.pk]
        self.assertEqual(sautee['statut'], 'sautee')
        self.assertEqual(sautee['traite_par_nom'], self.acteur.username)

    def test_le_filtre_annulee_ne_rend_que_les_annulations_moteur(self):
        resp = self._get(statut='annulee')
        self.assertEqual([ligne['id'] for ligne in resp.data['results']],
                         [self.annulee.pk])

    def test_le_nombre_de_chaque_onglet_est_celui_de_ses_lignes(self):
        """L5S-255 — pour chaque statut, avec et sans ``owner``, à un jour
        comme à la semaine : ``resume`` annonce ce que la liste montre."""
        from apps.crm.cadence_selectors import STATUTS_SUIVI

        autre = User.objects.create_user(
            username=f'{self.slug}-onglets', password='x',
            role_legacy='responsable', company=self.company)
        fiche = self._lead('Onglets', owner=autre)
        for rang, statut in enumerate((
                RelanceEtape.Statut.ANNULEE, RelanceEtape.Statut.ANNULEE,
                RelanceEtape.Statut.FAIT, RelanceEtape.Statut.SAUTEE,
                RelanceEtape.Statut.A_FAIRE)):
            self._touche(_jour(2026, 9, 7 + rang % 3), lead=fiche,
                         statut=statut)
        self._touche(_jour(2026, 9, 21), lead=fiche,
                     statut=RelanceEtape.Statut.ANNULEE)   # hors période
        archive = self._lead('Archivée')
        self._touche(_jour(2026, 9, 8), lead=archive,
                     statut=RelanceEtape.Statut.ANNULEE)
        Lead.objects.filter(pk=archive.pk).update(is_archived=True)
        vus = set()
        for filtres in ({}, {'owner': str(autre.pk)},
                        {'owner': str(self.acteur.pk)},
                        {'date_debut': '2026-09-09', 'date_fin': '2026-09-09'}):
            for statut in STATUTS_SUIVI:
                with self.subTest(statut=statut, **filtres):
                    data = self._get(statut=statut, **filtres).data
                    self.assertEqual(data['resume'][statut], data['count'])
                    self.assertEqual(data['count'], len(data['results']))
                    vus.add((statut, data['count'] > 0))
        # Chaque onglet a été vu non vide : l'égalité ne se prouve pas sur 0.
        self.assertTrue({(s, True) for s in STATUTS_SUIVI} <= vus, vus)

    def test_une_touche_a_faire_na_ni_acteur_ni_horodatage(self):
        lignes = {ligne['id']: ligne for ligne in self._get().data['results']}
        self.assertEqual(lignes[self.a_faire.pk]['traite_par_nom'], '')
        self.assertIsNone(lignes[self.a_faire.pk]['traite_le'])

    def test_le_filtre_owner_borne_le_resume_aussi(self):
        autre = User.objects.create_user(
            username=f'{self.slug}-autre', password='x',
            role_legacy='responsable', company=self.company)
        self._touche(_jour(2026, 9, 9), lead=self._lead('Autre', owner=autre))
        resp = self._get(owner=str(self.acteur.pk))
        # Les CINQ touches de la période appartiennent aux leads de `acteur`
        # (dont l'annulation moteur ajoutée par CKP1) — celle de `autre` est
        # bornée dehors, résumé compris.
        self.assertEqual(resp.data['count'], 5)
        self.assertEqual(resp.data['resume']['a_faire'], 2)

    def test_une_borne_manquante_est_refusee(self):
        resp = self._api().get(SUIVI_URL, {'date_fin': '2026-09-13'})
        self.assertEqual(resp.status_code, 400)
        self.assertIn('date_debut', resp.data)

    def test_une_borne_invalide_est_refusee(self):
        self.assertEqual(self._get(date_debut='07/09/2026').status_code, 400)

    def test_une_periode_inversee_est_refusee(self):
        # ERR-ENF11-FUZZ-CRM — deux dates conformes dont l'écart est refusé :
        # règle entre deux paramètres, 409 (même corps nommant ``date_fin``).
        resp = self._get(date_debut='2026-09-13', date_fin='2026-09-07')
        self.assertEqual(resp.status_code, 409)
        self.assertIn('date_fin', resp.data)

    def test_une_periode_trop_longue_est_refusee(self):
        resp = self._get(date_debut='2026-09-01', date_fin='2026-11-05')
        self.assertEqual(resp.status_code, 409)
        self.assertIn('date_fin', resp.data)

    def test_le_409_respecte_le_schema_declare(self):
        # api-fuzz : le schéma déclaré du 409 doit nommer les clés réelles.
        resp = self._get(date_debut='2026-09-13', date_fin='2026-09-07')
        self.assertEqual(resp.status_code, 409)
        # Clés du `CrmSuiviConflit` déclaré (cadence_views.suivi).
        self.assertEqual(set(resp.data), {'detail', 'date_fin', 'error'})

    def test_un_responsable_negatif_est_refuse_sans_erreur_serveur(self):
        resp = self._get(owner='-5')
        self.assertEqual(resp.status_code, 400)
        # CI #1001 fuzz : le schéma publie ``minimum: 1`` — ``0`` ou un texte
        # sont refusés (400), jamais lus comme « tous les responsables ».
        for refuse in ('0', 'abc', '2.5'):
            resp = self._get(owner=refuse)
            self.assertEqual(resp.status_code, 400, (refuse, resp.content))
        self.assertEqual(self._get(owner='1').status_code, 200)

    def test_soixante_deux_jours_passent(self):
        resp = self._get(date_debut='2026-09-01', date_fin='2026-11-02')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_une_periode_vide_rend_un_resume_a_zero(self):
        resp = self._get(date_debut='2026-12-01', date_fin='2026-12-10')
        self.assertEqual(resp.data['count'], 0)
        self.assertEqual(
            resp.data['resume'],
            {'a_faire': 0, 'en_retard': 0, 'fait': 0, 'sautee': 0,
             'annulee': 0})

    def test_la_lecture_est_sous_crm_voir(self):
        """ACVI3 (D-ACVI-2) — plus ouverte à tout rôle : `crm_voir` exigé."""
        from apps.roles.models import Role
        simple = User.objects.create_user(
            username=f'{self.slug}-simple', password='x',
            role_legacy='normal', company=self.company)
        self.assertEqual(self._get(user=simple).status_code, 403)
        simple.role = Role.objects.create(
            company=self.company, nom='MRY30 lecteur',
            permissions=['crm_voir'])
        simple.save(update_fields=['role'])
        self.assertEqual(self._get(user=simple).status_code, 200)


# ═══════════════════════════════════════════════════════════════════════════
# 2. Les scopes « demain » et « semaine » de la file du jour
# ═══════════════════════════════════════════════════════════════════════════

class ScopesDuesTests(_Base):
    slug = 'mry30-scopes'

    def setUp(self):
        super().setUp()
        self.lead = self._lead('Aziz')
        self.hier = self._touche(_jour(2026, 9, 8))
        self.aujourdhui = self._touche(_jour(2026, 9, 9))
        self.demain = self._touche(_jour(2026, 9, 10))
        self.dans_six_jours = self._touche(_jour(2026, 9, 15))
        self.dans_dix_jours = self._touche(_jour(2026, 9, 19))

    def _touche(self, quand):
        # ACRM55 — une seule touche OUVERTE par barreau : `ordre` distinct.
        self._ordre = getattr(self, '_ordre', 0) + 1
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact',
            ordre=self._ordre, due_at=quand, due_date=quand.date(),
            canal=RelanceEtape.Canal.APPEL, libelle='Appel')

    def _ids(self, scope):
        return set(relance_etapes_dues(
            self.company, self.acteur, scope=scope).values_list('pk',
                                                                flat=True))

    def test_demain_ne_rend_que_demain(self):
        self.assertEqual(self._ids('tomorrow'), {self.demain.pk})

    def test_la_semaine_ne_reprend_pas_maintenant(self):
        """COCKPIT-CONTRÔLE (30/09/2026) — réaligné : ``week`` était « retard
        + 7 jours » et DOUBLAIT le segment « maintenant » du cockpit (le
        retard et le jour y sont déjà, sous les yeux, en tête de file). Il
        rend désormais les 7 prochains jours HORS « maintenant » — demain
        compris, jamais au-delà de J+7."""
        self.assertEqual(
            self._ids('week'), {self.demain.pk, self.dans_six_jours.pk})
        self.assertFalse(self._ids('week') & self._ids('all'))

    def test_les_trois_scopes_historiques_sont_inchanges(self):
        self.assertEqual(self._ids('today'), {self.aujourdhui.pk})
        self.assertEqual(self._ids('overdue'), {self.hier.pk})
        self.assertEqual(self._ids('all'), {self.hier.pk, self.aujourdhui.pk})


# ═══════════════════════════════════════════════════════════════════════════
# 3. Le placement — une décision par code
# ═══════════════════════════════════════════════════════════════════════════

class _PlacementBase(_Base):

    def _client(self):
        return Client.objects.create(
            company=self.company, nom='Client',
            email=f'{self.slug}@example.com')

    def _devis(self, lead, *, statut='envoye', jours=3, reference=None):
        self._compteur += 1
        return Devis.objects.create(
            company=self.company,
            reference=reference or f'DEV-{self.slug}-{self._compteur:04d}',
            client=self._client(), lead=lead, statut=statut,
            taux_tva=Decimal('20.00'),
            date_envoi=MERCREDI - datetime.timedelta(days=jours))

    def _placer(self, *, apply=True, limite=None):
        return placer_anciens_leads(self.company, self.acteur, apply=apply,
                                    limite=limite)

    def _codes(self, rapport):
        return {bloc['code']: bloc['nombre'] for bloc in rapport['par_etape']}

    def _joint(self, lead):
        """CADV25 — un client joint autrefois (sans acteur : aucune ancre ne bouge)."""
        LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=lead, kind=LeadActivity.Kind.NOTE,
            outcome='joint', body='Joint autrefois.')])
        return lead

    def _reveils(self, lead):
        return list(lead.relance_etapes.filter(cadence='reveil')
                    .order_by('ordre'))


class DecisionContactTests(_PlacementBase):
    slug = 'mry30-contact'

    def test_un_lead_neuf_et_recent_recoit_la_cadence_complete(self):
        lead = self._lead('Neuf', stage=stages.NEW, jours=2)
        rapport = self._placer()
        self.assertEqual(self._codes(rapport), {'contact_complete': 1})
        touches = lead.relance_etapes.filter(cadence='contact')
        # CKP2 — cadence RÉACTIVE : le lead est placé sur la cadence COMPLÈTE
        # (8 touches annoncées, c'est ce que l'aperçu MRY30 promet), mais
        # seule la prochaine à faire est matérialisée ; la suite naît des
        # issues saisies.
        from apps.crm.cadence_plan import calculer_echeances_cadence
        depart = touches.first().cadence_depart
        self.assertIsNotNone(depart)
        self.assertEqual(
            len(calculer_echeances_cadence(lead, 'contact', depart)), 8)
        self.assertEqual(touches.count(), 1)
        self.assertEqual(
            set(touches.values_list('statut', flat=True)),
            {RelanceEtape.Statut.A_FAIRE})

    def test_le_placement_ne_declare_pas_le_lead_contacte(self):
        """QJ7 — une note chatter portant l'ACTEUR ferait avancer NEW →
        CONTACTED et stamperait `first_contacted_at` : 270 dossiers déclarés
        joints sans qu'un humain ait décroché. La note est SYSTÈME."""
        lead = self._lead('Neuf', stage=stages.NEW, jours=2)
        self._placer()
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.NEW)
        self.assertIsNone(lead.first_contacted_at)

    def test_la_note_chatter_nomme_la_cadence_et_la_touche(self):
        lead = self._lead('Neuf', stage=stages.NEW, jours=2)
        self._placer()
        note = lead.activites.filter(body__startswith='Placé dans').first()
        self.assertIsNotNone(note)
        self.assertIn('contact', note.body)
        self.assertIn('moteur', note.body)

    def test_un_lead_contacte_est_positionne_et_les_touches_passees_annulees(self):
        """CKP1 — les touches déjà échues d'une cadence rétrodatée sont
        ANNULÉES par le moteur : les compter comme des sauts de Meryem
        inventerait des manquements sur un plan qu'elle n'a jamais vu."""
        # CADV23 — le protocole tient en 7 jours : à J+5, il reste le J+7 à faire.
        lead = self._lead('Suivi', stage=stages.CONTACTED, jours=5)
        rapport = self._placer()
        self.assertEqual(self._codes(rapport), {'contact_positionne': 1})
        touches = lead.relance_etapes.filter(cadence='contact')
        annulees = touches.filter(statut=RelanceEtape.Statut.ANNULEE)
        self.assertGreater(annulees.count(), 0)
        self.assertEqual(set(annulees.values_list('note', flat=True)),
                         {PLACEMENT_NOTE_PASSEE})
        self.assertEqual(set(annulees.values_list('traite_par_id', flat=True)),
                         {None})
        self.assertEqual(
            touches.filter(statut=RelanceEtape.Statut.SAUTEE).count(), 0)
        self.assertGreater(
            touches.filter(statut=RelanceEtape.Statut.A_FAIRE).count(), 0)

    def test_le_positionnement_recale_la_date_de_relance(self):
        """`initialiser_plan_relance` pointe la PREMIÈRE touche — celle qu'on
        vient de sauter. Sans recalage, « Ma file » montrerait un rappel qui
        n'existe plus."""
        # CADV23 — le protocole tient en 7 jours : à J+5, il reste le J+7 à faire.
        lead = self._lead('Suivi', stage=stages.CONTACTED, jours=5)
        self._placer()
        lead.refresh_from_db()
        prochaine = (lead.relance_etapes
                     .filter(statut=RelanceEtape.Statut.A_FAIRE)
                     .order_by('due_at').first())
        self.assertEqual(lead.relance_date, prochaine.due_date)

    def test_le_positionnement_ne_touche_jamais_a_letape(self):
        # CADV23 — le protocole tient en 7 jours : à J+5, il reste le J+7 à faire.
        lead = self._lead('Suivi', stage=stages.CONTACTED, jours=5)
        self._placer()
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.CONTACTED)


class DecisionApresDevisTests(_PlacementBase):
    slug = 'mry30-devis'

    def test_un_devis_envoye_date_la_cadence_depuis_son_envoi(self):
        lead = self._lead('Chiffré', stage=stages.QUOTE_SENT, jours=20)
        devis = self._devis(lead, jours=3)
        rapport = self._placer()
        self.assertEqual(self._codes(rapport), {'apres_devis_positionne': 1})
        touches = lead.relance_etapes.filter(cadence='apres_devis')
        self.assertGreater(touches.count(), 0)
        self.assertEqual(set(touches.values_list('devis_id', flat=True)),
                         {devis.pk})
        self.assertGreater(
            touches.filter(statut=RelanceEtape.Statut.ANNULEE).count(), 0)
        self.assertGreater(
            touches.filter(statut=RelanceEtape.Statut.A_FAIRE).count(), 0)

    def test_une_relance_recente_sans_devis_erp_est_positionnee(self):
        lead = self._lead('Relancé', stage=stages.FOLLOW_UP, jours=5)
        rapport = self._placer()
        self.assertEqual(self._codes(rapport), {'apres_devis_positionne': 1})
        self.assertGreater(
            lead.relance_etapes.filter(cadence='apres_devis').count(), 0)

    def test_un_devis_trop_ancien_bascule_en_dormance(self):
        """Toutes les touches (J1…J90, CADV24) sont passées : cette cadence ne
        relancerait personne. Elle est DÉFAITE et le lead part en dormance."""
        lead = self._lead('Vieux devis', stage=stages.QUOTE_SENT, jours=110)
        self._devis(lead, jours=100)
        rapport = self._placer()
        self.assertEqual(self._codes(rapport), {'dormant_devis': 1})
        lead.refresh_from_db()
        self.assertEqual(
            lead.relance_etapes.filter(cadence='apres_devis').count(), 0)
        self.assertEqual(lead.stage, stages.COLD)
        self.assertIn('Devis sans suite', lead.tags or '')

    def test_la_bascule_ne_laisse_pas_de_rappel_fantome(self):
        lead = self._lead('Vieux devis', stage=stages.QUOTE_SENT, jours=110)
        self._devis(lead, jours=100)
        self._placer()
        lead.refresh_from_db()
        reveil = self._reveils(lead)[0]
        self.assertEqual(lead.relance_date, reveil.due_date)

    def test_un_devis_accepte_nest_jamais_relance(self):
        lead = self._lead('Signé bientôt', stage=stages.QUOTE_SENT, jours=5)
        self._devis(lead, statut='accepte', jours=5)
        rapport = self._placer()
        self.assertEqual(rapport['ignores']['devis_accepte_non_signe'], 1)
        self.assertEqual(rapport['a_placer'], 0)
        self.assertEqual(lead.relance_etapes.count(), 0)


class DecisionDormantTests(_PlacementBase):
    slug = 'mry30-dormant'

    def test_un_dossier_jamais_chiffre_part_au_froid_etiquete(self):
        lead = self._lead('Dormant', stage=stages.NEW, jours=60)
        rapport = self._placer()
        self.assertEqual(self._codes(rapport), {'dormant_jamais_chiffre': 1})
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        self.assertIn('Jamais chiffré', lead.tags or '')
        self.assertFalse(lead.perdu)          # Froid = parking, pas perte.

    def test_le_dormant_jamais_joint_ni_chiffre_n_a_pas_de_reveil(self):
        """CADV25 — plus de ``PlacementImpossible`` : le lead est placé au Froid,
        sans réveil ni créneau du quota, et l'aperçu l'annonce tel quel."""
        lead = self._lead('Muet', stage=stages.NEW, jours=60)
        joint = self._joint(self._lead('Joint', stage=stages.NEW, jours=70))
        apercu = {ligne['lead']: ligne for ligne in self._placer(apply=False)['apercu']}
        self.assertEqual(apercu[lead.pk]['prochaine_touche'], 'Froid, sans réveil')
        self.assertIsNone(apercu[lead.pk]['prochaine_le'])
        rapport = self._placer()
        self.assertEqual((rapport['applique'], rapport['erreurs']), (2, 0))
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        self.assertIn('Jamais chiffré', lead.tags or '')
        self.assertEqual(self._reveils(lead), [])
        # Le seul à prendre un créneau : le premier, le sien.
        quand = self._reveils(joint)[0].due_at.astimezone(horaires.CASABLANCA)
        self.assertEqual((quand.hour, quand.minute), (10, 0))
        self.assertTrue(lead.activites.filter(body__startswith='Placé au Froid, sans réveil').exists())

    def test_le_pilote_prend_un_creneau_et_une_seule_touche(self):
        """CADV86 — l'aperçu annonce le réveil que l'application pose."""
        lead = self._lead('Pilote', stage=stages.NEW, jours=60)
        Lead.objects.filter(pk=lead.pk).update(facture_hiver=2300)
        ligne = self._placer(apply=False)['apercu'][0]
        self.assertEqual(ligne['prochaine_touche'], 'Appel de réveil à 1 mois')
        self._placer()
        self.assertEqual(len(self._reveils(lead)), 1)

    def test_le_dormant_jamais_chiffre_garde_les_gabarits_sans_devis(self):
        lead = self._joint(self._lead('Dormant', stage=stages.NEW, jours=60))
        self._placer()
        # 17/11/2026 — le J30 est un appel : son script d'appel remplace le
        # WhatsApp `reveil_a2` ; le J60 garde `reveil_a3`.
        self.assertEqual([e.template_cle for e in self._reveils(lead)],
                         ['appel_reveil_sans_devis', 'reveil_a3'])

    def test_le_dormant_devis_parle_bien_dune_proposition_recue(self):
        """Ces leads ONT reçu un devis — dans Odoo — même sans devis ERP :
        `_adapter_gabarits_reveil`, qui ne lit que les devis ERP, choisirait
        sinon le message « jamais chiffré », faux pour eux."""
        lead = self._lead('Sans suite', stage=stages.FOLLOW_UP, jours=60)
        rapport = self._placer()
        self.assertEqual(self._codes(rapport), {'dormant_devis': 1})
        self.assertEqual([e.template_cle for e in self._reveils(lead)],
                         ['reveil_a1', 'reveil_a3'])

    def test_deux_reveils_sont_poses(self):
        lead = self._joint(self._lead('Dormant', stage=stages.NEW, jours=60))
        self._placer()
        self.assertEqual(len(self._reveils(lead)), 2)


class PerimetreTests(_PlacementBase):
    slug = 'mry30-perimetre'

    def test_le_miroir_odoo_est_inclus(self):
        """Décision fondateur 06/09 : la garde « miroir » de
        `_garde_cadence_contact` protège un démarrage AUTOMATIQUE, pas un
        placement demandé sur ce même portefeuille."""
        self._lead('Miroir', stage=stages.NEW, jours=2,
                   source=Lead.Source.ODOO_IMPORT_TEST)
        rapport = self._placer()
        self.assertEqual(rapport['total_candidats'], 1)
        self.assertEqual(self._codes(rapport), {'contact_complete': 1})

    def test_un_lead_deja_en_cadence_est_ignore(self):
        lead = self._lead('Déjà suivi', stage=stages.NEW, jours=2)
        initialiser_plan_relance(lead, self.acteur, depart=MERCREDI,
                                 cadence='contact')
        rapport = self._placer()
        self.assertEqual(rapport['ignores']['deja_en_cadence'], 1)
        self.assertEqual(rapport['a_placer'], 0)

    def test_froid_signe_perdu_archive_et_stop_sont_hors_candidats(self):
        self._lead('Froid', stage=stages.COLD)
        self._lead('Signé', stage=stages.SIGNED)
        self._lead('Perdu', stage=stages.NEW, perdu=True)
        self._lead('Archivé', stage=stages.NEW, is_archived=True)
        self._lead('Stop', stage=stages.NEW, ne_plus_contacter=True)
        rapport = self._placer()
        self.assertEqual(rapport['total_candidats'], 0)
        self.assertEqual(rapport['par_etape'], [])

    def test_lapercu_porte_les_champs_du_contrat(self):
        lead = self._lead('Neuf', stage=stages.NEW, jours=2)
        ligne = self._placer(apply=False)['apercu'][0]
        self.assertEqual(
            set(ligne),
            {'lead', 'nom', 'stage_libelle', 'source', 'ancre', 'jours',
             'code', 'cadence', 'prochaine_touche', 'prochaine_le'})
        self.assertEqual(ligne['lead'], lead.pk)
        self.assertEqual(ligne['stage_libelle'], stages.STAGE_LABELS[stages.NEW])
        self.assertEqual(ligne['ancre'], '2026-09-07')
        self.assertEqual(ligne['jours'], 2)
        self.assertTrue(ligne['prochaine_touche'])


# ═══════════════════════════════════════════════════════════════════════════
# 4. L'aperçu, l'idempotence, l'étalement
# ═══════════════════════════════════════════════════════════════════════════

class ApercuTests(_PlacementBase):
    slug = 'mry30-apercu'

    def setUp(self):
        super().setUp()
        self.neuf = self._lead('Neuf', stage=stages.NEW, jours=2)
        self.dormant = self._lead('Dormant', stage=stages.NEW, jours=60)

    def test_lapercu_necrit_rien(self):
        avant = (RelanceEtape.objects.count(), LeadActivity.objects.count())
        rapport = self._placer(apply=False)
        self.assertEqual(rapport['applique'], 0)
        self.assertFalse(rapport['apply'])
        self.assertEqual(
            (RelanceEtape.objects.count(), LeadActivity.objects.count()),
            avant)

    def test_lapercu_ne_deplace_ni_letape_ni_les_etiquettes(self):
        self._placer(apply=False)
        self.dormant.refresh_from_db()
        self.assertEqual(self.dormant.stage, stages.NEW)
        self.assertEqual(self.dormant.tags or '', '')

    def test_lapercu_annonce_exactement_ce_que_apply_fera(self):
        """La leçon de MRY23 : un dry-run qui recalcule « à côté » annonce
        des dossiers que --apply n'atteint jamais."""
        apercu = self._placer(apply=False)
        applique = self._placer(apply=True)
        for cle in ('total_candidats', 'a_placer', 'ignores', 'par_etape',
                    'apercu', 'reveils_jusqu_au'):
            self.assertEqual(apercu[cle], applique[cle], cle)

    def test_le_rapport_porte_les_cles_du_contrat(self):
        self.assertEqual(
            set(self._placer(apply=False)),
            {'apply', 'total_candidats', 'a_placer', 'ignores', 'par_etape',
             'apercu', 'reveils_jusqu_au', 'appels_contact', 'applique',
             'erreurs', 'restants'})

    def test_le_nombre_d_appels_est_celui_du_gabarit_de_la_societe(self):
        # ERR-CADV-SIX-APPELS — jamais un chiffre recopié à l'écran.
        from apps.parametres.models_relance import (
            CadenceRelanceEtape, CanalRelance)
        appels = CadenceRelanceEtape.objects.filter(
            company=self.company, cadence='contact', actif=True,
            canal=CanalRelance.APPEL)
        CadenceRelanceEtape.cadence_pour(self.company, 'contact')
        self.assertEqual(
            self._placer(apply=False)['appels_contact'], appels.count())
        appels.filter(pk=appels.first().pk).update(actif=False)
        avant = appels.count()
        self.assertEqual(self._placer(apply=False)['appels_contact'], avant)

    def test_sans_dormant_reveils_jusqu_au_est_nul(self):
        self.dormant.delete()
        self.assertIsNone(self._placer(apply=False)['reveils_jusqu_au'])


class IdempotenceTests(_PlacementBase):
    slug = 'mry30-idem'

    def test_un_second_passage_ne_replace_personne(self):
        for rang in range(3):
            self._lead(f'Lead {rang}', stage=stages.NEW, jours=2)
        premier = self._placer()
        self.assertEqual(premier['applique'], 3)
        touches = RelanceEtape.objects.count()

        second = self._placer()
        self.assertEqual(second['a_placer'], 0)
        self.assertEqual(second['ignores']['deja_en_cadence'], 3)
        self.assertEqual(second['applique'], 0)
        self.assertEqual(RelanceEtape.objects.count(), touches)


class EtalementTests(_PlacementBase):
    slug = 'mry30-etalement'

    def test_les_reveils_partent_a_huit_par_jour_ouvre(self):
        """Lancer 200 réveils le même matin ferait partir 200 messages en
        rafale depuis le même numéro — le meilleur moyen d'être signalé."""
        leads = [self._joint(self._lead(f'Dormant {rang}', stage=stages.NEW,
                                        jours=60 + rang))
                 for rang in range(PLACEMENT_REVEILS_PAR_JOUR + 2)]
        self._placer()

        premieres = [
            self._reveils(lead)[0].due_at.astimezone(horaires.CASABLANCA)
            for lead in leads]
        # Les ancres les plus RÉCENTES d'abord : `leads[0]` (60 jours) occupe
        # le premier créneau, `leads[9]` (69 jours) le dernier.
        self.assertEqual(
            [(quand.date(), quand.hour, quand.minute) for quand in premieres],
            [(MERCREDI.date(), 10, 0), (MERCREDI.date(), 10, 20),
             (MERCREDI.date(), 10, 40), (MERCREDI.date(), 11, 0),
             (MERCREDI.date(), 11, 20), (MERCREDI.date(), 11, 40),
             (MERCREDI.date(), 12, 0), (MERCREDI.date(), 12, 20),
             (JEUDI, 10, 0), (JEUDI, 10, 20)])

    def test_reveils_jusqu_au_nomme_le_dernier_creneau(self):
        for rang in range(PLACEMENT_REVEILS_PAR_JOUR + 1):
            self._joint(self._lead(f'Dormant {rang}', stage=stages.NEW, jours=60 + rang))
        rapport = self._placer()
        self.assertEqual(rapport['reveils_jusqu_au'], JEUDI.isoformat())

    def test_lance_l_apres_midi_l_etalement_commence_le_lendemain(self):
        """À 15 h, les créneaux 10 h-12 h 20 du jour sont derrière nous : la
        première touche part le prochain jour ouvré — jamais « en retard »
        à la seconde où elle naît."""
        lead = self._joint(self._lead('Dormant tardif', stage=stages.NEW, jours=60))
        with frozen(MERCREDI.replace(hour=15, minute=0)):
            self._placer()
        quand = self._reveils(lead)[0].due_at.astimezone(horaires.CASABLANCA)
        self.assertEqual((quand.date(), quand.hour, quand.minute),
                         (JEUDI, 10, 0))


# ═══════════════════════════════════════════════════════════════════════════
# 5. La porte HTTP et la porte ligne de commande
# ═══════════════════════════════════════════════════════════════════════════

class EndpointTests(_PlacementBase):
    slug = 'mry30-endpoint'

    def setUp(self):
        super().setUp()
        self._lead('Neuf', stage=stages.NEW, jours=2)

    def test_un_role_simple_est_refuse(self):
        simple = User.objects.create_user(
            username=f'{self.slug}-simple', password='x',
            role_legacy='normal', company=self.company)
        resp = self._api(simple).post(PLACEMENT_URL, {}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_le_responsable_recoit_lapercu(self):
        resp = self._api().post(PLACEMENT_URL, {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(resp.data['apply'])
        self.assertEqual(resp.data['applique'], 0)
        self.assertEqual(RelanceEtape.objects.count(), 0)

    def test_la_reponse_a_la_forme_de_lechantillon(self):
        import json
        from pathlib import Path
        echantillon = json.loads(
            (Path(__file__).resolve().parent / 'contract_samples'
             / 'placement_anciens_leads.json').read_text(encoding='utf-8'))
        resp = self._api().post(PLACEMENT_URL, {}, format='json')
        self.assertEqual(set(resp.data), set(echantillon['exemple']))

    def test_apply_true_applique_vraiment(self):
        resp = self._api().post(PLACEMENT_URL, {'apply': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(resp.data['apply'])
        self.assertEqual(resp.data['applique'], 1)
        self.assertGreater(RelanceEtape.objects.count(), 0)

    def test_une_limite_hors_bornes_est_refusee(self):
        """`limite` borne le nombre d'écritures d'UNE requête : 0 ne placerait
        rien pour toujours, 201 ramène le cas qui a produit le 499."""
        for valeur in (0, 201):
            resp = self._api().post(
                PLACEMENT_URL, {'apply': True, 'limite': valeur},
                format='json')
            self.assertEqual(resp.status_code, 400, valeur)
            self.assertIn('limite', resp.data)
        self.assertEqual(RelanceEtape.objects.count(), 0)

    def test_la_limite_borne_le_lot_et_restants_annonce_la_suite(self):
        self._lead('Second', stage=stages.NEW, jours=3)
        resp = self._api().post(PLACEMENT_URL, {'apply': True, 'limite': 1},
                                format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['a_placer'], 2)
        self.assertEqual(resp.data['applique'], 1)
        self.assertEqual(resp.data['restants'], 1)

    def test_un_apply_non_booleen_est_refuse(self):
        resp = self._api().post(PLACEMENT_URL, {'apply': 'oui'},
                                format='json')
        self.assertEqual(resp.status_code, 400)


class CommandeTests(_PlacementBase):
    slug = 'mry30-commande'

    def setUp(self):
        super().setUp()
        self._lead('Neuf', stage=stages.NEW, jours=2)
        self._lead('Dormant', stage=stages.NEW, jours=60)

    def _appeler(self, *args):
        sortie = io.StringIO()
        call_command('placer_anciens_leads', '--company', self.company.slug,
                     *args, stdout=sortie)
        return sortie.getvalue()

    def test_le_dry_run_imprime_les_totaux_sans_rien_ecrire(self):
        texte = self._appeler()
        self.assertIn('Candidats : 2', texte)
        self.assertIn('à placer : 2', texte)
        self.assertIn('contact_complete', texte)
        self.assertIn('dormant_jamais_chiffre', texte)
        self.assertIn('AUCUNE écriture', texte)
        self.assertEqual(RelanceEtape.objects.count(), 0)

    def test_apply_ecrit_et_le_dit(self):
        texte = self._appeler('--apply')
        self.assertIn('2 lead(s) placé(s).', texte)
        self.assertGreater(RelanceEtape.objects.count(), 0)

    def test_apply_par_lots_boucle_jusqu_a_restants_zero(self):
        """La commande suit la même découpe que l'écran : un lot par appel,
        et elle rappelle tant qu'il reste quelque chose. Sans la boucle,
        `--apply --limite 2` laisserait 3 dossiers non placés en silence."""
        for rang in range(3):
            self._lead(f'Dormant {rang}', stage=stages.NEW, jours=70 + rang)
        texte = self._appeler('--apply', '--limite', '2')
        lots = [ligne for ligne in texte.splitlines()
                if ligne.startswith('Lot ')]
        self.assertEqual(len(lots), 3, texte)
        self.assertTrue(lots[-1].endswith('restants 0.'), lots)
        self.assertIn('5 lead(s) placé(s).', texte)
        # CADV25 (D-CADV-2) — un dormant jamais joint ni chiffré est placé SANS
        # touche : au Froid, et le chatter le dit. Aucun autre lead sans touche,
        # aucun placé en silence, et plus rien à placer au passage suivant.
        sans_touche = Lead.objects.filter(company=self.company,
                                          relance_etapes__isnull=True)
        self.assertEqual(sans_touche.exclude(stage=stages.COLD).count(), 0)
        self.assertEqual(
            sans_touche.exclude(
                activites__body__startswith='Placé au Froid, sans réveil',
            ).count(), 0)
        self.assertEqual(self._placer(apply=False)['a_placer'], 0)

    def test_une_limite_hors_bornes_est_refusee(self):
        with self.assertRaises(CommandError):
            call_command('placer_anciens_leads', '--company',
                         self.company.slug, '--apply', '--limite', '0',
                         stdout=io.StringIO())

    def test_une_societe_introuvable_est_refusee(self):
        with self.assertRaises(CommandError):
            call_command('placer_anciens_leads', '--company', 'inexistante',
                         stdout=io.StringIO())

    def test_plusieurs_societes_exigent_le_choix(self):
        """`--company` n'est facultatif que là où il n'y a aucun choix à
        faire : placer des centaines de leads dans la mauvaise société ne se
        défait pas d'un clic."""
        _company(f'{self.slug}-bis')
        with self.assertRaises(CommandError):
            call_command('placer_anciens_leads', stdout=io.StringIO())


# ═══════════════════════════════════════════════════════════════════════════
# 6. Le calcul d'échéances, extrait — et l'aperçu qui s'en sert
# ═══════════════════════════════════════════════════════════════════════════

class CalculEcheancesTests(_Base):
    """`calculer_echeances_cadence` est la fonction que l'aperçu du placement
    utilise pour DATER une cadence sans l'écrire. Si elle divergeait d'un
    cheveu de ce qu'`initialiser_plan_relance` crée, l'aperçu recommencerait à
    mentir — la faute même que le dry-run en transaction annulée évitait."""

    slug = 'mry30-echeances'

    def test_le_calcul_pur_donne_exactement_les_echeances_ecrites(self):
        lead = self._lead('Neuf', stage=stages.NEW, jours=2)
        calcule = [echeance for _, echeance in calculer_echeances_cadence(
            lead, 'contact', MERCREDI)]
        ecrites = [etape.due_at for etape in initialiser_plan_relance(
            lead, self.acteur, cadence='contact', depart=MERCREDI)]
        # CKP2 — la matérialisation est désormais RÉACTIVE : ce qui est écrit
        # est un PRÉFIXE de la partition (les touches déjà échues, plus la
        # première à venir). La garde reste la même — ce qui est écrit ne
        # diverge JAMAIS de ce que l'aperçu annonce.
        self.assertTrue(ecrites)
        self.assertEqual(ecrites, calcule[:len(ecrites)])
        self.assertGreater(len(calcule), 1)

    def test_la_touche_dominicale_est_datee_a_lidentique(self):
        """Le barreau `dimanche_famille` est le seul qui ne suit pas la
        formule : il se PLACE sur un dimanche. C'est donc lui qu'un calcul
        « à côté » raterait en premier."""
        lead = self._lead('Famille', stage=stages.QUOTE_SENT, jours=1,
                          tags='Décision à plusieurs')
        calcule = [echeance for _, echeance in calculer_echeances_cadence(
            lead, 'apres_devis', MERCREDI)]
        ecrites = [etape.due_at for etape in initialiser_plan_relance(
            lead, self.acteur, cadence='apres_devis', depart=MERCREDI)]
        self.assertTrue(ecrites)
        self.assertEqual(ecrites, calcule[:len(ecrites)])
        self.assertTrue(
            any(echeance.astimezone(horaires.CASABLANCA).weekday() == 6
                for echeance in calcule))

    def test_le_calcul_pur_necrit_aucune_touche(self):
        lead = self._lead('Neuf', stage=stages.NEW, jours=2)
        calculer_echeances_cadence(lead, 'contact', MERCREDI)
        self.assertEqual(RelanceEtape.objects.count(), 0)


class ApercuPurTests(_PlacementBase):
    """L'aperçu ne passe plus par une exécution annulée : il CALCULE."""

    slug = 'mry30-apercu-pur'

    def setUp(self):
        super().setUp()
        self.neuf = self._lead('Neuf', stage=stages.NEW, jours=2)
        self.suivi = self._lead('Suivi', stage=stages.CONTACTED, jours=5)  # CADV23
        self.dormant = self._lead('Dormant', stage=stages.NEW, jours=60)

    def test_lapercu_ne_cree_ni_touche_ni_ligne_de_chatter(self):
        avant = (RelanceEtape.objects.count(), LeadActivity.objects.count())
        rapport = self._placer(apply=False)
        self.assertEqual(
            (RelanceEtape.objects.count(), LeadActivity.objects.count()),
            avant)
        self.assertEqual(rapport['applique'], 0)
        self.assertEqual(rapport['erreurs'], 0)

    def test_deux_apercus_de_suite_annoncent_la_meme_chose(self):
        """Rien n'ayant été écrit, le second aperçu doit être le premier —
        au caractère près. Un aperçu qui écrivait « un peu » (un gabarit, une
        touche oubliée) se trahirait ici."""
        premier = self._placer(apply=False)
        second = self._placer(apply=False)
        self.assertEqual(premier['apercu'], second['apercu'])
        self.assertEqual(premier['par_etape'], second['par_etape'])
        self.assertEqual(premier['reveils_jusqu_au'],
                         second['reveils_jusqu_au'])

    def test_en_apercu_restants_vaut_a_placer(self):
        rapport = self._placer(apply=False)
        self.assertEqual(rapport['a_placer'], 3)
        self.assertEqual(rapport['restants'], rapport['a_placer'])

    def test_lapercu_date_chacune_de_ses_lignes(self):
        """Toute touche annoncée est datée, réveil étalé compris. CADV25
        (D-CADV-2) : le dormant jamais joint ni chiffré n'a AUCUNE touche à
        venir — l'aperçu le dit, sans date, plutôt que d'en inventer une."""
        joint = self._joint(self._lead('Joint', stage=stages.NEW, jours=70))
        lignes = {ligne['lead']: ligne
                  for ligne in self._placer(apply=False)['apercu']}
        self.assertEqual(lignes[self.dormant.pk]['prochaine_touche'],
                         PLACEMENT_SANS_REVEIL)
        self.assertIsNone(lignes[self.dormant.pk]['prochaine_le'])
        self.assertIn(joint.pk, lignes)
        for lead, ligne in lignes.items():
            self.assertTrue(ligne['prochaine_touche'], ligne)
            if lead != self.dormant.pk:
                self.assertTrue(ligne['prochaine_le'], ligne)


class ApercuPositionneTests(_PlacementBase):
    slug = 'mry30-apercu-positionne'

    def test_la_ligne_positionnee_date_la_premiere_touche_non_passee(self):
        """La cadence part d'il y a cinq jours : ses premières touches sont
        derrière nous. L'aperçu doit annoncer la première touche À VENIR — et
        exactement celle que l'application créera ensuite."""
        # CADV23 — le protocole tient en 7 jours : à J+5, il reste le J+7 à faire.
        lead = self._lead('Suivi', stage=stages.CONTACTED, jours=5)
        ligne = self._placer(apply=False)['apercu'][0]
        self.assertEqual(ligne['code'], 'contact_positionne')

        self._placer(apply=True)
        touche = (lead.relance_etapes
                  .filter(statut=RelanceEtape.Statut.A_FAIRE)
                  .order_by('due_at').first())
        self.assertIsNotNone(touche)
        self.assertGreaterEqual(touche.due_at, MERCREDI)
        self.assertEqual(ligne['prochaine_touche'], touche.libelle)
        self.assertEqual(
            ligne['prochaine_le'],
            touche.due_at.astimezone(horaires.CASABLANCA).isoformat())

    def test_une_cadence_entierement_passee_est_annoncee_dormante(self):
        """La bascule appartient à la DÉCISION : annoncée « après devis » puis
        écrite « dormant », la carte montrerait deux chiffres différents pour
        le même clic."""
        lead = self._lead('Vieux devis', stage=stages.QUOTE_SENT, jours=110)
        self._devis(lead, jours=100)
        apercu = self._placer(apply=False)
        self.assertEqual(self._codes(apercu), {'dormant_devis': 1})
        self.assertEqual(apercu['apercu'][0]['cadence'], 'reveil')
        self.assertEqual(self._codes(self._placer(apply=True)),
                         {'dormant_devis': 1})


class LotsTests(_PlacementBase):
    """L'application par lots — et la continuité des créneaux entre eux."""

    slug = 'mry30-lots'

    def setUp(self):
        super().setUp()
        # Ancres décroissantes : `dormants[0]` (60 j) prend le premier
        # créneau, `dormants[4]` (64 j) le dernier.
        self.dormants = [
            self._joint(self._lead(f'Dormant {rang}', stage=stages.NEW, jours=60 + rang))
            for rang in range(5)]

    def _creneau(self, rang):
        return datetime.datetime.combine(
            MERCREDI.date(), PLACEMENT_CRENEAUX[rang],
            tzinfo=horaires.CASABLANCA)

    def _premiere(self, lead):
        return self._reveils(lead)[0].due_at.astimezone(horaires.CASABLANCA)

    def test_un_lot_de_deux_place_deux_leads_et_annonce_le_reste(self):
        rapport = self._placer(limite=2)
        self.assertEqual(rapport['a_placer'], 5)
        self.assertEqual(rapport['applique'], 2)
        self.assertEqual(rapport['erreurs'], 0)
        self.assertEqual(rapport['restants'], 3)
        self.assertEqual([self._premiere(lead) for lead in self.dormants[:2]],
                         [self._creneau(0), self._creneau(1)])
        self.assertEqual(
            RelanceEtape.objects.filter(lead__in=self.dormants[2:]).count(), 0)

    def test_le_lot_suivant_prolonge_la_file_au_lieu_de_la_recommencer(self):
        """LE piège des lots : sans compter les réveils déjà posés, les trois
        derniers dormants repartiraient au créneau de 10 h — cinq messages
        empilés sur deux créneaux, depuis le même numéro."""
        self._placer(limite=2)
        rapport = self._placer(limite=40)
        self.assertEqual(rapport['a_placer'], 3)
        self.assertEqual(rapport['applique'], 3)
        self.assertEqual(rapport['restants'], 0)
        self.assertEqual([self._premiere(lead) for lead in self.dormants],
                         [self._creneau(rang) for rang in range(5)])

    def test_un_apercu_entre_deux_lots_annonce_le_prochain_creneau_libre(self):
        self._placer(limite=2)
        ligne = self._placer(apply=False)['apercu'][0]
        self.assertEqual(ligne['lead'], self.dormants[2].pk)
        self.assertEqual(ligne['prochaine_le'], self._creneau(2).isoformat())
        self.assertEqual(ligne['prochaine_touche'], 'Appel de réveil à 1 mois')

    def test_le_lot_ne_deborde_pas_sur_le_jour_suivant_sans_raison(self):
        """Cinq dormants tiennent dans les huit créneaux d'un jour ouvré :
        aucun ne doit partir au lendemain."""
        self._placer(limite=40)
        self.assertEqual(
            {self._premiere(lead).date() for lead in self.dormants},
            {MERCREDI.date()})


# ═══════════════════════════════════════════════════════════════════════════
# 8. CADV1 — réparation des rebonds Odoo (commandes de réparation du parc)
# ═══════════════════════════════════════════════════════════════════════════

class CommandeReparationTests(_PlacementBase):
    slug = 'cadv-reparation'

    def _stage(self, lead, ancien, nouveau, user):
        LeadActivity.objects.create(
            company=self.company, lead=lead, user=user,
            kind=LeadActivity.Kind.MODIFICATION, field='stage',
            old_value=stages.STAGE_LABELS[ancien],
            new_value=stages.STAGE_LABELS[nouveau])

    def _rebondi(self, nom, *, devis=False):
        lead = self._lead(nom, stage=stages.FOLLOW_UP)
        self._stage(lead, stages.FOLLOW_UP, stages.COLD, self.acteur)
        self._stage(lead, stages.COLD, stages.FOLLOW_UP, None)
        if devis:
            self._devis(lead)
        return lead

    def _appeler(self, nom, *args, **kw):
        sortie = io.StringIO()
        call_command(nom, '--company', self.company.slug, *args,
                     stdout=sortie, **kw)
        return sortie.getvalue()

    def test_reparer_rebonds_froid_remet_au_froid_avec_raison(self):
        l1 = self._rebondi('L1')
        l2 = self._rebondi('L2', devis=True)
        isole = self._lead('Normal', stage=stages.FOLLOW_UP)
        texte = self._appeler('reparer_rebonds_froid')
        self.assertIn(f'#{l1.pk}', texte)
        self.assertIn(f'#{l2.pk}', texte)
        self.assertNotIn(f'#{isole.pk}', texte)
        l1.refresh_from_db()
        self.assertEqual(l1.stage, stages.FOLLOW_UP, 'dry-run : rien écrit')
        self._appeler('reparer_rebonds_froid', '--apply')
        for lead in (l1, l2, isole):
            lead.refresh_from_db()
        self.assertEqual(l1.stage, stages.COLD)
        self.assertEqual(l2.stage, stages.COLD)
        self.assertEqual(isole.stage, stages.FOLLOW_UP)
        self.assertIn('Parc — injoignable', l1.tags)
        self.assertIn('Parc — pas maintenant (sans date)', l2.tags)
        for lead in (l1, l2):
            self.assertEqual(lead.activites.filter(
                kind=LeadActivity.Kind.NOTE,
                body__startswith='Réparation du').count(), 1)

    def test_rejouer_apply_ne_retouche_aucun_lead(self):
        self._rebondi('L1')
        self._appeler('reparer_rebonds_froid', '--apply')
        texte = self._appeler('reparer_rebonds_froid', '--apply')
        self.assertIn('0 lead(s) rebondi(s)', texte)

    def test_ids_restreint_le_perimetre(self):
        l1 = self._rebondi('L1')
        l2 = self._rebondi('L2')
        self._appeler('reparer_rebonds_froid', '--apply', '--ids', str(l1.pk))
        l1.refresh_from_db()
        l2.refresh_from_db()
        self.assertEqual((l1.stage, l2.stage),
                         (stages.COLD, stages.FOLLOW_UP))

    def test_normaliser_telephones_ramene_a_la_forme_canonique(self):
        """CADV4 — « 06 12-34 56 78 » → 212612345678 ; l'étranger et le déjà
        canonique ne bougent pas ; sans --apply, rien n'est écrit."""
        l1, l2, l3, l4 = (self._lead(nom) for nom in ('L1', 'L2', 'L3', 'L4'))
        # `_lead` impose un téléphone : on pose les valeurs brutes par UPDATE.
        Lead.objects.filter(pk=l1.pk).update(telephone='06 12-34 56 78')
        Lead.objects.filter(pk=l2.pk).update(telephone='+33612345678')
        Lead.objects.filter(pk=l3.pk).update(telephone='212612345678')
        Lead.objects.filter(pk=l4.pk).update(telephone='',
                                             whatsapp='0612345678')
        texte = self._appeler('normaliser_telephones_leads')
        self.assertIn(f'#{l1.pk} telephone', texte)
        l1.refresh_from_db()
        self.assertEqual(l1.telephone, '06 12-34 56 78', 'dry-run')
        self._appeler('normaliser_telephones_leads', '--apply')
        for lead in (l1, l2, l3, l4):
            lead.refresh_from_db()
        self.assertEqual(l1.telephone, '212612345678')
        self.assertEqual(l4.whatsapp, '212612345678')
        self.assertEqual(l2.telephone, '+33612345678')
        self.assertEqual(l3.telephone, '212612345678')
        rejeu = self._appeler('normaliser_telephones_leads', '--apply')
        self.assertIn('0 lead(s) à normaliser', rejeu)

    def _poser_reveils(self, lead):
        for ordre, canal in ((1, 'whatsapp'), (2, 'appel')):
            RelanceEtape.objects.create(
                company=self.company, lead=lead, cadence='reveil',
                ordre=ordre, due_date=MERCREDI.date(), canal=canal,
                libelle=f'Réveil J{30 * ordre}')

    def test_reveils_aveugles_annules_les_autres_gardes(self):
        """CADV3 — L1 jamais joint ni chiffré : réveils annulés ; L2 chiffré
        et L3 joint gardent les leurs."""
        l1 = self._lead('L1')
        l2 = self._lead('L2')
        l3 = self._lead('L3')
        self._devis(l2)
        LeadActivity.objects.create(
            company=self.company, lead=l3, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, outcome='joint')
        for lead in (l1, l2, l3):
            self._poser_reveils(lead)
        texte = self._appeler('reparer_rebonds_froid', '--population',
                              'reveils')
        self.assertIn(f'#{l1.pk}', texte)
        self.assertNotIn(f'#{l2.pk}', texte)
        self.assertNotIn(f'#{l3.pk}', texte)
        self.assertEqual(l1.relance_etapes.filter(
            statut=RelanceEtape.Statut.A_FAIRE).count(), 2, 'dry-run')
        self._appeler('reparer_rebonds_froid', '--population', 'reveils',
                      '--apply')
        annulees = l1.relance_etapes.filter(
            statut=RelanceEtape.Statut.ANNULEE)
        self.assertEqual(annulees.count(), 2)
        self.assertTrue(all('jamais joint ni chiffré' in e.note
                            for e in annulees))
        for lead in (l2, l3):
            self.assertEqual(lead.relance_etapes.filter(
                cadence='reveil', statut=RelanceEtape.Statut.A_FAIRE).count(), 2)
        rejeu = self._appeler('reparer_rebonds_froid', '--population',
                              'reveils', '--apply')
        self.assertIn('0 lead(s) à réveil', rejeu)

    def test_archiver_froids_odoo_archive_et_etiquette(self):
        """CADV5 — L1 archivé et étiqueté (étape Odoo citée) ; L2 (appel noté
        par un humain) et L3 (en Relance) intacts ; L4 : sa touche ouverte est
        annulée par CADV61. Mutant : inclure L2 ⇒ échec."""
        odoo = {'source': Lead.Source.ODOO_IMPORT_TEST}
        l1 = self._lead('L1', stage=stages.COLD, **odoo)
        l2 = self._lead('L2', stage=stages.COLD, **odoo)
        l3 = self._lead('L3', stage=stages.FOLLOW_UP, **odoo)
        l4 = self._lead('L4', stage=stages.COLD, **odoo)
        Lead.objects.filter(pk=l1.pk).update(note='Étape Odoo: Cold Lead')
        LeadActivity.objects.create(
            company=self.company, lead=l2, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, body='Appel noté')
        touche = RelanceEtape.objects.create(
            company=self.company, lead=l4, cadence='reveil', ordre=1,
            due_date=MERCREDI.date(), canal=RelanceEtape.Canal.APPEL)
        texte = self._appeler('archiver_froids_odoo')
        self.assertIn(f'#{l1.pk} ', texte)
        self.assertNotIn(f'#{l2.pk} ', texte)
        self.assertNotIn(f'#{l3.pk} ', texte)
        l1.refresh_from_db()
        self.assertFalse(l1.is_archived, 'dry-run')
        self._appeler('archiver_froids_odoo', '--apply')
        for lead in (l1, l2, l3, l4):
            lead.refresh_from_db()
        self.assertTrue(l1.is_archived)
        self.assertIsNotNone(l1.archived_at)
        self.assertIn('archive_odoo', [t.strip() for t in l1.tags.split(',')])
        self.assertTrue(l1.activites.filter(
            kind=LeadActivity.Kind.NOTE, body__contains='Cold Lead').exists())
        self.assertFalse(l2.is_archived)
        self.assertFalse(l3.is_archived)
        self.assertTrue(l4.is_archived)
        touche.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.ANNULEE)
        rejeu = self._appeler('archiver_froids_odoo', '--apply')
        self.assertIn('0 contact(s)', rejeu)

    def test_marquer_fiches_test_groupe_partage_et_signes_vides(self):
        """CADV63 — dix fiches sur le même numéro + un Signé du site vide
        sont étiquetées `test` ; le Signé réel (devis accepté) et le lead
        isolé ne le sont pas."""
        groupe = [self._lead(f'G{i}') for i in range(9)]
        groupe.append(self._lead('GS', stage=stages.SIGNED))
        Lead.objects.filter(pk__in=[x.pk for x in groupe]).update(
            phone_normalise='212600000001')
        vide = self._lead('Signe vide', stage=stages.SIGNED,
                          source=Lead.Source.SITE_WEB)
        reel = self._lead('Signe reel', stage=stages.SIGNED,
                          source=Lead.Source.SITE_WEB)
        self._devis(reel, statut='accepte')
        isole = self._lead('Isole')
        texte = self._appeler('marquer_fiches_test')
        self.assertIn(f'#{vide.pk}', texte)
        self.assertNotIn(f'#{reel.pk}', texte)
        vide.refresh_from_db()
        self.assertNotIn('test', vide.tags or '', 'dry-run')
        self._appeler('marquer_fiches_test', '--apply')
        for lead in groupe + [vide, reel, isole]:
            lead.refresh_from_db()
        for lead in groupe + [vide]:
            self.assertIn('test', [t.strip() for t in lead.tags.split(',')])
            self.assertTrue(lead.activites.filter(
                kind=LeadActivity.Kind.NOTE,
                body__contains='CADV63').exists())
        for lead in (reel, isole):
            self.assertNotIn('test', (lead.tags or '').split(', '))
        rejeu = self._appeler('marquer_fiches_test', '--apply')
        self.assertIn('0 fiche(s) à numéro partagé, 0 « Signé »', rejeu)


# ═══════════════════════════════════════════════════════════════════════════
# Liste froide (fondateur, 17/11/2026) — la sœur du placement pour les leads
# au FROID : la commerciale PREND ses appels (`leads/liste-froide/`), jamais
# des étapes poussées. Contrat `contract_samples/liste_froide.json`.
# ═══════════════════════════════════════════════════════════════════════════

#: Mardi 24 novembre 2026, 10 h à Casablanca : jour ouvré, dans la fenêtre
#: d'appel (le prochain créneau d'appel est donc « maintenant »).
MARDI_LF = datetime.datetime(2026, 11, 24, 10, 0, tzinfo=horaires.CASABLANCA)
LISTE_FROIDE_URL = '/api/django/crm/leads/liste-froide/'
A_FAIRE = RelanceEtape.Statut.A_FAIRE


class ListeFroideTests(TestCase):

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        gel = frozen(MARDI_LF)
        self.horloge = gel.start()
        self.addCleanup(gel.stop)
        self.company = _company('liste-froide')
        role = Role.objects.create(company=self.company, nom='Commerciale LF',
                                   permissions=list(COMMERCIAL_PERMISSIONS))
        self.moi = User.objects.create_user(
            username='lf-moi', password='x', company=self.company, role=role)
        self.collegue = User.objects.create_user(
            username='lf-collegue', password='x', company=self.company, role=role)
        self.api = APIClient()
        self.api.force_authenticate(self.moi)
        self._n = 0

    def _froid(self, nom, *, jours=10, **kw):
        """Un lead Meta au Froid, jamais joint, facture d'hiver 2 500 MAD."""
        self._n += 1
        kw.setdefault('owner', self.moi)
        kw.setdefault('source', Lead.Source.META_LEAD_ADS)
        kw.setdefault('facture_hiver', Decimal('2500'))
        # 15/12/2026 — avec la ville, la fiche permet de chiffrer.
        kw.setdefault('ville', 'Casablanca')
        kw.setdefault('telephone', f'+2126612{self._n:05d}')
        lead = Lead.objects.create(company=kw.pop('company', self.company),
                                   nom=nom, stage=stages.COLD, **kw)
        Lead.objects.filter(pk=lead.pk).update(
            date_creation=MARDI_LF - datetime.timedelta(days=jours))
        lead.refresh_from_db()
        return lead

    def _chiffre(self, lead):
        """Joint par une personne et chiffré (devis envoyé), puis rangé au Froid :
        un « joint » humain sort le lead du Froid (MRY9), d'où le retour."""
        LeadActivity.objects.create(
            company=self.company, lead=lead, user=self.moi,
            kind=LeadActivity.Kind.APPEL, outcome='joint', body='Joint.')
        client = Client.objects.create(company=self.company, nom=lead.nom)
        Devis.objects.create(
            company=self.company, reference=f'DEV-LF-{lead.pk}', client=client,
            lead=lead, statut=Devis.Statut.ENVOYE, taux_tva=20,
            date_envoi=MARDI_LF - datetime.timedelta(days=5))
        RelanceEtape.objects.filter(lead=lead).delete()
        Lead.objects.filter(pk=lead.pk).update(stage=stages.COLD)
        lead.refresh_from_db()
        return lead

    def test_lire_montre_les_dossiers_puis_en_prendre_plus_de_cinq(self):
        """Demande 4 du suivi — la liste se lit avant de prendre, et le schéma
        annonce la borne que le service applique (30, il disait 5)."""
        from drf_spectacular.generators import SchemaGenerator

        from apps.crm.liste_froide import PRISE_MAX
        for i in range(7):
            self._froid(f'Froid {i}', jours=10 + i)
        montres = self.api.get(LISTE_FROIDE_URL).data['dossiers']
        self.assertEqual(len(montres), 7)
        self.assertFalse(RelanceEtape.objects.exists())  # lire ne prend rien
        pris = self._prendre(7)
        self.assertEqual([p['lead'] for p in pris['places']],
                         [d['lead'] for d in montres])
        corps = SchemaGenerator().get_schema(request=None, public=True)[
            'components']['schemas']['CrmListeFroideRequestRequest']
        self.assertEqual(corps['properties']['nombre']['maximum'], PRISE_MAX)

    def test_les_pages_servent_tous_les_dossiers_une_fois(self):
        for i in range(32):
            self._froid(f'Froid {i}', jours=10 + i)
        pages = [self.api.get(LISTE_FROIDE_URL, {'page': n}).data
                 for n in ('', 1, 2, 99)]
        self.assertEqual([len(p['dossiers']) for p in pages], [30, 30, 2, 2])
        self.assertEqual([p['page_suivante'] for p in pages], [2, 2, None, None])
        self.assertEqual({p['dossiers_total'] for p in pages}, {32})
        self.assertEqual(len({d['lead'] for p in pages[1:3]
                              for d in p['dossiers']}), 32)
        for faux in ('0', '-1', 'abc', '2.5'):
            res = self.api.get(LISTE_FROIDE_URL, {'page': faux})
            self.assertEqual(res.status_code, 400, faux)
            self.assertIn('page', res.data)

    def _ouverte(self, lead):
        return lead.relance_etapes.get(statut=A_FAIRE)

    def _repondre(self, etape, outcome):
        res = self.api.post(f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
                            {'outcome': outcome}, format='json')
        self.assertEqual(res.status_code, 200, res.content)

    def _prendre(self, nombre):
        res = self.api.post(LISTE_FROIDE_URL, {'nombre': nombre}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        return res.data

    def _restant(self, cle='demandes_sans_reponse'):
        return self.api.get(LISTE_FROIDE_URL).data[cle]

    def test_vivier_deux_groupes_et_exclusions(self):
        from apps.crm.liste_froide import vivier

        a = self._chiffre(self._froid('A chiffre', jours=40, facture_hiver=None))
        b_ancien = self._froid('B ancien', jours=120)
        b_recent = self._froid('B recent', jours=3, facture_hiver=None,
                               project_timeline=Lead.ProjectTimeline.IMMEDIAT)
        b_ete = self._froid('B ete', jours=60, facture_hiver=Decimal('600'),
                            facture_ete=Decimal('2400'))
        exclus = [
            self._froid('Petite facture', facture_hiver=Decimal('600')),
            self._froid('Perdu', perdu=True),
            self._froid('Archive', is_archived=True),
            self._froid('Oppose', ne_plus_contacter=True),
            self._froid('Import', source=Lead.Source.ODOO_IMPORT_TEST,
                        canal=Lead.Canal.META_ADS),
            self._froid('Etranger', telephone='+33612345678'),
            self._froid('Sans numero', telephone=''),
            self._froid('Du collegue', owner=self.collegue),
        ]
        ouvert = self._froid('Etape ouverte')
        RelanceEtape.objects.create(
            company=self.company, lead=ouvert, cadence='generique', ordre=1,
            canal='appel', libelle='Autre', due_at=MARDI_LF,
            due_date=MARDI_LF.date())
        supprime = self._froid('Supprime')
        Lead.all_objects.filter(pk=supprime.pk).update(is_deleted=True)
        autre = Company.objects.create(nom='LF autre', slug='lf-autre')
        self._froid('Autre societe', company=autre)

        ordre = [(lead.pk, groupe) for lead, groupe in vivier(self.company, self.moi)]
        self.assertEqual(ordre, [(a.pk, 'A'), (b_recent.pk, 'B'), (b_ete.pk, 'B'),
                                 (b_ancien.pk, 'B')])
        pris = {pk for pk, _g in ordre}
        for lead in exclus + [ouvert, supprime]:
            self.assertNotIn(lead.pk, pris, lead.nom)
        res = self.api.get(LISTE_FROIDE_URL)
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual([ligne['lead'] for ligne in res.data.pop('dossiers')],
                         [pk for pk, _groupe in ordre])
        self.assertEqual(res.data, {
            'restes_odoo': 0,
            'dossiers_chiffres': 1, 'demandes_sans_reponse': 3, 'appels_ouverts': 0,
            'plafond_appels_ouverts': 30, 'prise_max': 4, 'prise_proposee': 4,
            'peut_prendre': True, 'raison': '',
            'dossiers_total': 4, 'page': 1, 'page_suivante': None})

    def test_la_prise_pose_un_appel_par_dossier_dans_l_ordre(self):
        from apps.crm.cadence_reperes import CLE_LISTE_FROIDE, LIBELLE_LISTE_FROIDE

        a = self._chiffre(self._froid('A chiffre', jours=40))
        b = self._froid('B recent', jours=2)
        self._froid('B ancien', jours=90)
        data = self._prendre(2)
        self.assertEqual([p['lead'] for p in data['places']], [a.pk, b.pk])
        self.assertEqual((data['nombre_places'], data['du_jour'], data['appels_ouverts'],
                          data['demandes_sans_reponse']), (2, True, 2, 1))
        for lead, script in ((a, 'appel_reveil_devis'), (b, 'appel_ouverture')):
            etape = self._ouverte(lead)
            self.assertEqual((etape.cadence, etape.cle, etape.canal, etape.libelle,
                              etape.template_cle),
                             ('reveil', CLE_LISTE_FROIDE, 'appel',
                              LIBELLE_LISTE_FROIDE, script))
            self.assertEqual(etape.due_at, MARDI_LF)
            lead.refresh_from_db()
            self.assertEqual(lead.stage, stages.COLD)
            self.assertEqual(lead.relance_date, MARDI_LF.date())
            note = lead.activites.get(body__contains='prise dans la liste froide')
            self.assertIsNone(note.user_id)  # ligne système : pas un contact (QJ7)
        b.refresh_from_db()
        self.assertIsNone(b.first_contacted_at)

    def test_elle_choisit_le_nombre_sous_un_plafond_de_trente_appels_ouverts(self):
        # Fondateur 20/11/2026 — « ne pas forcer 10 » : elle choisit combien
        # (1..30), l'écran propose 10, et jamais plus de 30 appels ouverts.
        for i in range(32):
            self._froid(f'B{i}', jours=i + 1)
        etat = self.api.get(LISTE_FROIDE_URL).data
        self.assertEqual((etat['prise_max'], etat['prise_proposee']), (30, 10))
        self.assertEqual(self._prendre(3)['nombre_places'], 3)
        etat = self.api.get(LISTE_FROIDE_URL).data
        self.assertEqual((etat['prise_max'], etat['prise_proposee']), (27, 10))
        self.assertEqual(self._prendre(30)['nombre_places'], 27,
                         'au plus 30 ouverts au total')
        etat = self.api.get(LISTE_FROIDE_URL).data
        self.assertEqual((etat['appels_ouverts'], etat['prise_max'],
                          etat['prise_proposee'], etat['peut_prendre']),
                         (30, 0, 0, False))
        self.assertIn('30 appels', etat['raison'])
        refus = self.api.post(LISTE_FROIDE_URL, {'nombre': 1}, format='json')
        self.assertEqual(refus.status_code, 409, refus.content)
        self.assertEqual(refus.data['nombre'], [etat['raison']])
        self.assertEqual(RelanceEtape.objects.filter(
            company=self.company, statut=A_FAIRE).count(), 30)

    def test_sans_nombre_la_prise_pose_les_dix_proposes(self):
        for i in range(12):
            self._froid(f'B{i}', jours=i + 1)
        res = self.api.post(LISTE_FROIDE_URL, {}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data['nombre_places'], 10)

    def _reste_odoo(self, nom, *, stage=None, jours=200, **kw):
        """Un reste de l'import Odoo : vivant, SANS responsable, à une étape
        active (l'état des 108 dossiers de production du 20/11/2026)."""
        self._n += 1
        kw.setdefault('owner', None)
        kw.setdefault('telephone', f'+2126613{self._n:05d}')
        lead = Lead.objects.create(
            # 15/12/2026 — fiche qui permet de chiffrer (sinon : appel d'information).
            conso_mensuelle_kwh=450, ville='Casablanca',
            company=self.company, nom=nom, stage=stage or stages.CONTACTED,
            source=Lead.Source.ODOO_IMPORT_TEST, **kw)
        Lead.objects.filter(pk=lead.pk).update(
            date_creation=MARDI_LF - datetime.timedelta(days=jours))
        lead.refresh_from_db()
        return lead

    def test_les_restes_d_odoo_passent_d_abord_et_deviennent_ses_dossiers(self):
        from apps.crm.cadence_reperes import CLE_LISTE_FROIDE
        from apps.crm.liste_froide import vivier

        ancien = self._reste_odoo('Odoo ancien', jours=300)
        recent = self._reste_odoo('Odoo recent', jours=90,
                                  stage=stages.FOLLOW_UP)
        b = self._froid('B recent', jours=2)
        exclus = [
            self._reste_odoo('Odoo signe', stage=stages.SIGNED),
            self._reste_odoo('Odoo archive', is_archived=True),
            self._reste_odoo('Odoo perdu', perdu=True),
            self._reste_odoo('Odoo oppose', ne_plus_contacter=True),
            self._reste_odoo('Odoo sans numero', telephone=''),
            self._reste_odoo('Odoo du collegue', owner=self.collegue),
            # Un import Odoo que je suis déjà, hors de la liste : pas un reste.
            self._reste_odoo('Odoo que je suis', owner=self.moi),
        ]
        sans_resp = Lead.objects.create(
            # 15/12/2026 — fiche qui permet de chiffrer (sinon : appel d'information).
            conso_mensuelle_kwh=450, ville='Casablanca',
            company=self.company, nom='Meta sans responsable',
            stage=stages.CONTACTED, source=Lead.Source.META_LEAD_ADS,
            telephone='+212661399999')
        ordre = [(lead.pk, g) for lead, g in vivier(self.company, self.moi)]
        self.assertEqual(ordre, [(recent.pk, 'O'), (ancien.pk, 'O'), (b.pk, 'B')])
        for lead in exclus + [sans_resp]:
            self.assertNotIn(lead.pk, {pk for pk, _g in ordre}, lead.nom)
        etat = self.api.get(LISTE_FROIDE_URL).data
        self.assertEqual((etat['restes_odoo'], etat['dossiers_chiffres'],
                          etat['demandes_sans_reponse'], etat['prise_max']),
                         (2, 0, 1, 3))

        data = self._prendre(2)
        self.assertEqual([(pl['lead'], pl['groupe']) for pl in data['places']],
                         [(recent.pk, 'O'), (ancien.pk, 'O')])
        self.assertEqual((data['restes_odoo'], data['appels_ouverts']), (0, 2))
        for lead, etape_avant in ((recent, stages.FOLLOW_UP),
                                  (ancien, stages.CONTACTED)):
            lead.refresh_from_db()
            self.assertEqual(lead.owner_id, self.moi.pk, lead.nom)
            self.assertEqual(lead.stage, etape_avant,
                             'la prise ne change pas l’étape')
            etape = self._ouverte(lead)
            self.assertEqual((etape.cadence, etape.cle, etape.template_cle),
                             ('reveil', CLE_LISTE_FROIDE, 'appel_ouverture'))
            self.assertTrue(lead.activites.filter(field='owner').exists(),
                            'le changement de responsable est tracé')
        # Pris par moi : mon collègue ne les voit plus dans sa liste.
        api = APIClient()
        api.force_authenticate(self.collegue)
        self.assertEqual(api.get(LISTE_FROIDE_URL).data['restes_odoo'], 0)

    def test_un_reste_d_odoo_sans_reponse_revient_une_seule_fois(self):
        lead = self._reste_odoo('Odoo')
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.moi.pk)
        self.assertEqual(lead.stage, stages.COLD,
                         'un réveil sans réponse range le dossier au Froid')
        self.assertFalse(lead.relance_etapes.filter(statut=A_FAIRE).exists())
        self.assertEqual(self._restant('restes_odoo'), 0,
                         'jamais deux fois le même jour')
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=1))
        self.assertEqual(self._restant('restes_odoo'), 1)
        self.assertEqual(self._prendre(1)['places'][0]['groupe'], 'O')
        self._repondre(self._ouverte(lead), 'non_joint')
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=7))
        self.assertEqual(self._restant('restes_odoo'), 0,
                         'deux tentatives : sorti du vivier')

    def test_un_reste_d_odoo_joint_sort_de_la_liste_avec_une_suite(self):
        lead = self._reste_odoo('Odoo')
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'joint')
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.moi.pk)
        self.assertNotEqual(lead.stage, stages.COLD)
        suite = list(lead.relance_etapes.filter(statut=A_FAIRE))
        self.assertTrue(suite, 'une suite est posée')
        self.assertNotIn('liste_froide', [e.cle for e in suite])
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=3))
        self.assertEqual(self._restant('restes_odoo'), 0)

    def test_nombre_invalide_400(self):
        self._froid('B')
        for nombre in (0, 31, '3', True, None, 2.5):
            res = self.api.post(LISTE_FROIDE_URL, {'nombre': nombre}, format='json')
            self.assertEqual(res.status_code, 400, (nombre, res.content))
            self.assertIn('nombre', res.data)
        self.assertFalse(RelanceEtape.objects.filter(company=self.company).exists())

    def test_deux_tentatives_la_seconde_un_autre_jour(self):
        lead = self._froid('B')
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        self.assertFalse(lead.relance_etapes.filter(statut=A_FAIRE).exists(),
                         'pas de réponse : rien d’autre n’est posé')
        self.assertEqual(self._restant(), 0, 'jamais deux fois le même jour')
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=1))
        self.assertEqual(self._restant(), 1)
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=7))
        self.assertEqual(self._restant(), 0, 'deux tentatives : sorti du vivier')

    def test_joint_sort_du_froid_et_pose_la_suite(self):
        from apps.crm import suite_touche as st

        a = self._chiffre(self._froid('A', jours=40))
        b = self._froid('B', jours=3)
        self._prendre(2)
        for lead in (a, b):
            etape = self._ouverte(lead)
            self.assertEqual(st.type_etape(etape), st.TYPE_REVEIL_APPEL)
            self.assertEqual(st.cles_de_reponse(etape)[:-1],
                             list(st.REPONSES_PAR_TYPE[st.TYPE_REVEIL_APPEL]))
            promesses = st.promesses_touche(etape)
            self.assertIn(st.SORT_DU_FROID, promesses['joint'])
            self.assertEqual(promesses['non_joint'], [st.DERNIER_REVEIL])
            self.assertEqual(promesses['rappel'],
                             [st.SORT_DU_FROID, st.ETAPE_RAPPEL_CONVENU_A_LA_DATE])
            self._repondre(etape, 'joint')
            lead.refresh_from_db()
            self.assertNotEqual(lead.stage, stages.COLD, lead.nom)
            suite = list(lead.relance_etapes.filter(statut=A_FAIRE))
            self.assertTrue(suite, f'{lead.nom} : une suite est posée')
            self.assertNotIn('liste_froide', [e.cle for e in suite])
        # A : le suivi de son devis envoyé démarre ; B n'a pas de devis : la
        # suite d'un appel abouti est « Préparer et envoyer le devis ».
        self.assertEqual({e.cadence for e in a.relance_etapes.filter(statut=A_FAIRE)},
                         {'apres_devis'})
        self.assertEqual(self._ouverte(b).cle, 'devis')
        self.assertEqual(self._restant('appels_ouverts'), 0)

    def test_refus_reste_au_froid_et_sort_du_vivier(self):
        lead = self._froid('B')
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'refuse')
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        self.assertFalse(lead.relance_etapes.filter(statut=A_FAIRE).exists())
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=3))
        self.assertEqual(self._restant(), 0)

    def test_droit_crm_modifier_exige_et_seuls_ses_leads(self):
        from apps.roles.models import Role

        self._froid('Du collegue', owner=self.collegue)
        mien = self._froid('Mien')
        self.assertEqual([p['lead'] for p in self._prendre(5)['places']], [mien.pk])
        lecteur = User.objects.create_user(
            username='lf-lecteur', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Lecture LF',
                                     permissions=['crm_voir']))
        api = APIClient()
        api.force_authenticate(lecteur)
        self.assertEqual(api.get(LISTE_FROIDE_URL).status_code, 403)
        self.assertEqual(api.post(LISTE_FROIDE_URL, {'nombre': 1},
                                  format='json').status_code, 403)
        self.assertEqual(APIClient().get(LISTE_FROIDE_URL).status_code, 401)

    def test_les_regles_de_coherence_restent_vertes_sur_un_appel_pris(self):
        from apps.crm.fiche_selectors import (
            leads_fermes_avec_touche_ouverte, leads_parques_sans_touche,
            leads_reveil_aveugle)

        pris = self._froid('Pris')
        self._prendre(1)
        etape = self._ouverte(pris)
        # Témoin : un réveil du gabarit sur un jamais-joint reste signalé.
        aveugle = self._froid('Aveugle', owner=self.collegue)
        RelanceEtape.objects.create(
            company=self.company, lead=aveugle, cadence='reveil', ordre=1,
            canal='appel', libelle='Réveil J30', due_at=MARDI_LF,
            due_date=MARDI_LF.date())
        self.assertEqual([ligne['id'] for ligne in leads_reveil_aveugle(self.company)],
                         [aveugle.pk])
        for regle in (leads_fermes_avec_touche_ouverte, leads_parques_sans_touche):
            self.assertNotIn(pris.pk, [ligne['id'] for ligne in regle(self.company)])
        # « Ne plus me contacter » sur l'appel pris : plus aucune touche ouverte.
        res = self.api.post(f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
                            {'reponse': 'ne_plus_contacter'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertNotIn(pris.pk, [ligne['id'] for ligne in
                                   leads_fermes_avec_touche_ouverte(self.company)])

    # ── 19/11/2026 (fondateur) — « garder deux essais et ajouter la raison
    # honnête après » : la 2e tentative sans réponse écrit la raison de parcage.

    NOTE_DEUX_APPELS = 'Liste froide : deux appels sans réponse.'

    def _deux_appels_sans_reponse(self, lead):
        """Deux prises un autre jour, chacune close « pas de réponse »."""
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=1))
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')

    def test_la_seconde_tentative_sans_reponse_ecrit_la_raison_honnete(self):
        lead = self._froid('B')
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        lead.refresh_from_db()
        self.assertEqual((lead.parc_etat, lead.parc_raison), (None, None),
                         'la première tentative n’écrit rien')
        self.assertFalse(lead.activites.filter(field='parc_raison').exists())
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=1))
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        lead.refresh_from_db()
        self.assertEqual((lead.parc_raison, lead.parc_etat),
                         ('liste_froide_sans_reponse', 'nurture'))
        self.assertEqual(lead.stage, stages.COLD)
        self.assertFalse(lead.perdu)
        self.assertIsNone(lead.parc_jusqu_au)
        ligne = lead.activites.get(field='parc_raison')
        self.assertEqual(ligne.new_value,
                         Lead.ParcRaison.LISTE_FROIDE_SANS_REPONSE.label)
        # L5F-296 — le geste d'une personne écrit la ligne du contrôle.
        self.assertEqual(
            list(lead.activites.filter(field='mise_au_froid')
                 .values_list('new_value', flat=True)),
            ['liste_froide_sans_reponse'])
        self.assertFalse(lead.relance_etapes.filter(statut=A_FAIRE).exists())
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=7))
        self.assertEqual(self._restant(), 0, 'sorti du vivier, resté au Froid')

    def test_une_raison_deja_posee_reste_et_la_note_n_est_ecrite_qu_une_fois(self):
        from apps.crm.liste_froide import noter_deux_appels_sans_reponse

        lead = self._froid('B', parc_etat='nurture', parc_raison='budget')
        self._deux_appels_sans_reponse(lead)
        lead.refresh_from_db()
        self.assertEqual((lead.parc_raison, lead.parc_etat), ('budget', 'nurture'))
        self.assertEqual((lead.stage, lead.perdu), (stages.COLD, False))
        self.assertFalse(lead.activites.filter(field='parc_raison').exists())
        notes = lead.activites.filter(body=self.NOTE_DEUX_APPELS)
        self.assertEqual(notes.count(), 1)
        self.assertIsNone(notes.get().user_id, 'ligne système : pas un contact (QJ7)')
        derniere = lead.relance_etapes.filter(
            cle='liste_froide').order_by('-traite_le', '-pk').first()
        self.assertFalse(noter_deux_appels_sans_reponse(derniere, self.moi),
                         'rejouer la même clôture n’écrit pas deux fois')
        self.assertEqual(notes.count(), 1)

    def test_une_seconde_tentative_jointe_n_ecrit_rien(self):
        lead = self._froid('B')
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=1))
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'joint')
        lead.refresh_from_db()
        self.assertNotEqual(lead.stage, stages.COLD)
        self.assertNotEqual(lead.parc_raison, 'liste_froide_sans_reponse')
        self.assertFalse(lead.activites.filter(
            field='parc_raison',
            new_value=Lead.ParcRaison.LISTE_FROIDE_SANS_REPONSE.label).exists())
        self.assertFalse(lead.activites.filter(body=self.NOTE_DEUX_APPELS).exists())

    def test_une_seconde_tentative_refusee_n_ecrit_rien(self):
        lead = self._froid('B')
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'non_joint')
        self.horloge.move_to(MARDI_LF + datetime.timedelta(days=1))
        self._prendre(1)
        self._repondre(self._ouverte(lead), 'refuse')
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        self.assertNotEqual(lead.parc_raison, 'liste_froide_sans_reponse')
        self.assertFalse(lead.activites.filter(body=self.NOTE_DEUX_APPELS).exists())
