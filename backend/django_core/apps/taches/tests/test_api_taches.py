"""TCH49, TCH50, TCH51 — tâches : liste, création, fiche, PATCH à verrou, suppression, actions d'état, rappels,
récurrence (api.md §3.2, §4 ; donnees.md invariants 1, 4, 5, 6, 7, 9, 15, 16, 19, 27, 32).

Base requise (`TestCase`) : joué par la CI. Chaque test relit les lignes STOCKÉES ; les réponses sont
comparées aux `exemple` de `contract_samples/` (clés ET ordre).
"""
import datetime
import threading
from unittest import mock

from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType
from apps.taches import balayage
from apps.taches.choix import StatutRappel, StatutTache
from apps.taches.models.gestes import GesteAnnulable
from apps.taches.models.taches import ElementChecklist, Etiquette, EtiquetteTache, Rappel, RegleRecurrence, Tache
from apps.taches.moteur.recurrence import prochaine_occurrence
from apps.taches.services.gestes import annuler_geste
from apps.taches.services.planification import planifier
from apps.taches.services.taches import VERSION_OCCURRENCE_NEUVE
from apps.taches.tests import fabriques
from apps.taches.tests.test_api_saisie import ASSISTANT, CARTE, URL, BaseApi, champs, exemple

TITRE_VIDE = 'Le titre est vide une fois la date et le projet retirés.'


def _j(delta=0):
    return timezone.localdate() + datetime.timedelta(days=delta)


def _relue(tache):
    return Tache.all_objects.get(pk=tache.pk)


class ListeTests(BaseApi):
    def _liste(self, requete='', compte=None, **entetes):
        return self._get(f'taches/?{requete}', compte, **entetes)

    def _ids(self, reponse):
        return {ligne['id'] for ligne in reponse.json()['results']}

    def test_a_trier_est_la_boite_de_reception(self):
        boite = fabriques.tache(self.u1)
        fabriques.tache(self.u1, projet=fabriques.projet(self.u1))        # rangée dans un projet
        fabriques.tache(self.u1, jour_prevu=_j(1))                         # triée par un jour
        fabriques.tache(self.u1, quelque_jour=True, triee_le=timezone.now())
        reponse = self._liste('vue=boite')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(self._ids(reponse), {boite.pk})
        self.assertEqual(list(reponse.json()), ['count', 'next', 'previous', 'results'])
        self.assertEqual(list(reponse.json()['results'][0]), list(exemple('item')))

    def test_en_reserve(self):
        reserve = fabriques.tache(self.u1, quelque_jour=True, triee_le=timezone.now())
        fabriques.tache(self.u1, jour_prevu=_j(1))
        self.assertEqual(self._ids(self._liste('vue=quelque_jour')), {reserve.pk})

    def test_plus_tard_ne_compte_jamais_comme_retard(self):  # TT-87
        en_retard = fabriques.tache(self.u1, echeance=_j(-2))
        fabriques.tache(self.u1, quelque_jour=True, triee_le=timezone.now(), echeance=_j(-2))
        self.assertEqual(self._ids(self._liste('periode=retard')), {en_retard.pk})

    def test_une_liste_ne_montre_que_ses_taches(self):
        propre = fabriques.tache(self.u1)
        fabriques.tache(self.u2)
        fabriques.tache(self.ext)
        self.assertEqual(self._ids(self._liste()), {propre.pk})

    def test_les_sous_taches_ne_sont_pas_des_lignes_de_liste(self):
        parent = fabriques.tache(self.u1)
        fabriques.tache(self.u1, parent=parent)
        self.assertEqual(self._ids(self._liste()), {parent.pk})

    def test_les_faites_sont_masquees_sauf_inclure_faites(self):
        ouverte = fabriques.tache(self.u1)
        faite = fabriques.tache(self.u1, statut=StatutTache.FAIT, fait_le=timezone.now())
        self.assertEqual(self._ids(self._liste()), {ouverte.pk})
        self.assertEqual(self._ids(self._liste('inclure_faites=1')), {ouverte.pk, faite.pk})
        self.assertEqual(self._ids(self._liste('inclure_faites=1&ouvertes=1')), {ouverte.pk})
        self.assertEqual(self._ids(self._liste('statut=fait')), {faite.pk})

    def test_faites_cette_semaine_depuis_lundi_la_plus_recente_d_abord(self):
        """R2-124 — « Qu'ai-je fini cette semaine ? » : `periode=faites_semaine` = les faites depuis lundi 0 h (jour
        de l'appareil), de ce compte seulement, la plus récemment faite d'abord ; jamais une ouverte."""
        from apps.taches.services.taches import liste_taches
        jeudi = datetime.date(2026, 11, 19)

        def a_l_heure(jour, heure):
            return timezone.make_aware(datetime.datetime(2026, 11, jour, heure, 0))
        mardi = fabriques.tache(self.u1, titre='Mardi', statut=StatutTache.FAIT, fait_le=a_l_heure(17, 10))
        ce_jeudi = fabriques.tache(self.u1, titre='Jeudi', statut=StatutTache.FAIT, fait_le=a_l_heure(19, 9))
        lundi_tot = fabriques.tache(self.u1, titre='Lundi', statut=StatutTache.FAIT, fait_le=a_l_heure(16, 0))
        fabriques.tache(self.u1, titre='Dimanche', statut=StatutTache.FAIT, fait_le=a_l_heure(15, 23))
        fabriques.tache(self.u1, titre='Ouverte')
        fabriques.tache(self.u2, titre='Collègue', statut=StatutTache.FAIT, fait_le=a_l_heure(18, 9))
        lues = list(liste_taches(self.u1, {'periode': 'faites_semaine'}, aujourdhui=jeudi))
        self.assertEqual([t.pk for t in lues], [ce_jeudi.pk, mardi.pk, lundi_tot.pk])

    def test_faites_la_semaine_derniere_du_lundi_au_dimanche(self):
        """TT-55 — `periode=faites_semaine_derniere` : lundi 9 0 h à dimanche 15 compris, même enveloppe et même compte
        que « Faites cette semaine »."""
        from testkit.time import frozen

        def a_l_heure(jour, heure):
            return timezone.make_aware(datetime.datetime(2026, 11, jour, heure, 0))
        faites = {jour: fabriques.tache(self.u1, projet=fabriques.projet(self.u1, nom=f'P{jour}'),
                                        statut=StatutTache.FAIT, fait_le=a_l_heure(jour, heure))
                  for jour, heure in ((8, 23), (9, 0), (15, 23), (16, 0))}
        with frozen('2026-11-19 15:00:00'):
            corps = self._liste('periode=faites_semaine_derniere').json()
        self.assertEqual([ligne['id'] for ligne in corps.get('results', [])], [faites[15].pk, faites[9].pk])
        self.assertEqual((corps['total'], corps['activites_closes']), (2, []))

    def test_faites_depuis_4_semaines_28_jours_aujourd_hui_compris(self):
        """TT-83 — `periode=faites_4_semaines` : du 23/10 0 h (J-27) au jeudi 19/11, même enveloppe et même compte
        que « Faites cette semaine »."""
        from testkit.time import frozen

        def a_l_heure(mois, jour, heure=10):
            return timezone.make_aware(datetime.datetime(2026, mois, jour, heure, 0))
        faites = [fabriques.tache(self.u1, projet=fabriques.projet(self.u1, nom=f'P{m}-{j}'),
                                  statut=StatutTache.FAIT, fait_le=a_l_heure(m, j, h))
                  for m, j, h in ((10, 22, 23), (10, 23, 0), (11, 5, 10), (11, 19, 9))]
        activite = fabriques.activite(self.u1, summary='Relance ancienne', due_date=datetime.date(2026, 10, 28))
        activite.done, activite.done_by, activite.done_at = True, self.u1, a_l_heure(10, 28)
        activite.save(update_fields=['done', 'done_by', 'done_at'])
        with frozen('2026-11-19 15:00:00'):
            reponse = self._liste('periode=faites_4_semaines')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        corps = reponse.json()
        self.assertEqual([ligne['id'] for ligne in corps['results']],
                         [faites[3].pk, faites[2].pk, faites[1].pk])
        self.assertEqual(corps['activites_closes'], [{'jour': '2026-10-28', 'titre': 'Relance ancienne'}])
        self.assertEqual(corps['total'], 4)

    def test_faites_cette_semaine_servies_avec_fait_le(self):
        faite = fabriques.tache(self.u1, statut=StatutTache.FAIT, fait_le=timezone.now())
        fabriques.tache(self.u1)
        reponse = self._liste('periode=faites_semaine')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(self._ids(reponse), {faite.pk})
        ligne = reponse.json()['results'][0]
        self.assertEqual(list(ligne), list(exemple('item')))
        self.assertIsNotNone(ligne['fait_le'])

    def test_faites_cette_semaine_dit_son_total_et_ses_activites_closes(self):
        """R3-003 (choix C-16, `faites_semaine.json`) — calcul à la main, jeudi 19/11/2026 : 2 tâches lundi + 1 activité
        ERP close mercredi + 1 tâche aujourd'hui = `total` 4 ; une routine (0) et une sous-tâche (0) faites ne sont ni
        comptées ni listées ; le dimanche 15 est la semaine d'avant. `results` (3) + `activites_closes`
        (1) = `total`."""
        from testkit.time import frozen

        def a_l_heure(jour, heure=10):
            return timezone.make_aware(datetime.datetime(2026, 11, jour, heure, 0))
        projet = fabriques.projet(self.u1)
        lundis = [fabriques.tache(self.u1, projet=projet, statut=StatutTache.FAIT, fait_le=a_l_heure(16, h))
                  for h in (9, 10)]
        jeudi = fabriques.tache(self.u1, projet=projet, statut=StatutTache.FAIT, fait_le=a_l_heure(19))
        regle = RegleRecurrence.objects.create(company=self.u1.company, proprietaire=self.u1, frequence='quotidien',
                                               date_debut=datetime.date(2026, 11, 16))
        fabriques.tache(self.u1, projet=projet, statut=StatutTache.FAIT, fait_le=a_l_heure(17), recurrence=regle)
        fabriques.tache(self.u1, projet=projet, parent=jeudi, statut=StatutTache.FAIT, fait_le=a_l_heure(19, 11))
        fabriques.tache(self.u1, projet=projet, statut=StatutTache.FAIT, fait_le=a_l_heure(15))
        activite = fabriques.activite(self.u1, summary='Rappeler M. Alami', due_date=datetime.date(2026, 11, 18))
        activite.done, activite.done_by, activite.done_at = True, self.u1, a_l_heure(18, 12)
        activite.save(update_fields=['done', 'done_by', 'done_at'])
        with frozen('2026-11-19 15:00:00'):
            corps = self._liste('periode=faites_semaine').json()
            simple = self._liste('vue=boite').json()
        self.assertEqual(list(corps), list(exemple('faites_semaine')))
        self.assertEqual([ligne['id'] for ligne in corps['results']], [jeudi.pk, lundis[1].pk, lundis[0].pk])
        self.assertEqual(corps['activites_closes'], [{'jour': '2026-11-18', 'titre': 'Rappeler M. Alami'}])
        self.assertEqual(corps['total'], 4)
        self.assertEqual(len(corps['results']) + len(corps['activites_closes']), corps['total'])
        self.assertEqual(list(simple), ['count', 'next', 'previous', 'results'])  # les autres listes : inchangées

    def test_faites_cette_semaine_jamais_une_sous_tache_meme_filtree_par_fiche(self):
        """Critique serveur n° 3 — `results` ne porte que ce que `total` compte (`compte_du_jour` : une sous-tâche vaut
        0) : la règle vit dans le filtre de la période, pas seulement dans celui des fiches ERP — avec `cible=` (qui
        garde les sous-tâches des listes ouvertes ✓+), une sous-tâche faite cette semaine n'est toujours pas listée."""
        from apps.taches.services.taches import liste_taches
        jeudi = datetime.date(2026, 11, 19)
        fait_le = timezone.make_aware(datetime.datetime(2026, 11, 18, 10, 0))
        lead = ContentType.objects.get_by_natural_key('crm', 'lead')
        parent = fabriques.tache(self.u1, statut=StatutTache.FAIT, fait_le=fait_le, content_type=lead, object_id=1637)
        fabriques.tache(self.u1, parent=parent, statut=StatutTache.FAIT, fait_le=fait_le, content_type=lead,
                        object_id=1637)
        for params in ({'periode': 'faites_semaine'}, {'periode': 'faites_semaine', 'cible': 'crm.lead'}):
            with self.subTest(params=params):
                self.assertEqual([t.pk for t in liste_taches(self.u1, params, aujourdhui=jeudi)], [parent.pk])

    def test_filtres_projet_priorite_et_mots(self):
        projet = fabriques.projet(self.u1)
        voulue = fabriques.tache(self.u1, projet=projet, titre='Devis Settat', priorite=3)
        fabriques.tache(self.u1, projet=projet, titre='Autre', priorite=1)
        fabriques.tache(self.u1, titre='Devis ailleurs', priorite=3)
        self.assertEqual(self._ids(self._liste(f'projet={projet.pk}&priorite_min=3&q=devis')), {voulue.pk})

    def test_filtre_etiquette(self):
        etiquette = Etiquette.objects.create(company=self.a, proprietaire=self.u1, nom='magasin')
        etiquetee = fabriques.tache(self.u1)
        fabriques.tache(self.u1)
        EtiquetteTache.objects.create(company=self.a, tache=etiquetee, etiquette=etiquette)
        self.assertEqual(self._ids(self._liste(f'etiquette={etiquette.pk}')), {etiquetee.pk})

    def test_taches_liees_a_une_fiche_erp(self):
        cible = ContentType.objects.get_by_natural_key('crm', 'lead')
        liee = fabriques.tache(self.u1, content_type=cible, object_id=1637)
        fabriques.tache(self.u1, content_type=cible, object_id=1638)
        fabriques.tache(self.u1, parent=liee, content_type=cible, object_id=1637)  # sous-tâche : comptée aussi
        reponse = self._liste('cible=crm.lead&cible_id=1637&ouvertes=1')
        self.assertEqual(reponse.json()['count'], 2)
        self.assertIn(liee.pk, self._ids(reponse))

    def test_parametre_inconnu_ou_illisible_400_nomme(self):
        for requete, champ in (('cible=stock.produit', 'cible'), ('priorite_min=abc', 'priorite_min'),
                               ('vue=ailleurs', 'vue'), ('tri=hasard', 'tri'), ('projet=x', 'projet')):
            with self.subTest(requete=requete):
                reponse = self._liste(requete)
                self.assertEqual(reponse.status_code, 400)
                self.assertEqual(list(champs(reponse.json())), [champ])

    def test_pagination(self):
        for _ in range(3):
            fabriques.tache(self.u1)
        reponse = self._liste('page_size=2').json()
        self.assertEqual((reponse['count'], len(reponse['results'])), (3, 2))
        self.assertIsNotNone(reponse['next'])

    def test_l_assistant_ne_voit_aucune_tache_confidentielle(self):
        fabriques.tache(self.u1, titre='Ordinaire')
        fabriques.tache(self.u1, titre='Secret', confidentiel=True)
        titres = [ligne['titre'] for ligne in self._liste('', **ASSISTANT).json()['results']]
        self.assertEqual(titres, ['Ordinaire'])


class CreationTachesTests(BaseApi):
    def test_201_a_les_cles_de_l_echantillon(self):
        projet = fabriques.projet(self.u1, nom='Ventes')
        reponse = self._post('taches/', {'titre': 'Devis Settat', 'projet_id': projet.pk,
                                         'jour_prevu': _j(1).isoformat(), 'priorite': 2,
                                         'proprietaire_attendu': self.u1.pk})
        self.assertEqual(reponse.status_code, 201)
        corps = reponse.json()
        self.assertEqual(list(corps), list(exemple('tache_ecrite')))
        self.assertEqual(list(corps['tache']), list(exemple('tache_ecrite')['tache']))
        tache = Tache.objects.get(pk=corps['tache']['id'])
        self.assertEqual((tache.proprietaire, tache.company, tache.source, tache.projet),
                         (self.u1, self.a, 'manuel', projet))
        self.assertIsNotNone(corps['geste_id'])

    def test_un_titre_vide_est_refuse_sous_le_champ(self):
        reponse = self._post('taches/', {'titre': ''})
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(champs(reponse.json()), {'titre': [TITRE_VIDE]})
        self.assertEqual(Tache.objects.count(), 0)

    def test_une_recurrence_invalide_est_refusee_sous_le_champ(self):
        """Revue F2 #8 : `jour_du_mois: 0` levait `ValueError` au calcul de l'occurrence (500)."""
        for regle, champ in (({'frequence': 'mensuel', 'jour_du_mois': 0}, 'jour_du_mois'),
                             ({'frequence': 'quotidien', 'intervalle': 'x'}, 'intervalle')):
            with self.subTest(regle=regle):
                reponse = self._post('taches/', {'titre': 'Payer le loyer', 'recurrence': regle})
                self.assertEqual((reponse.status_code, champs(reponse.json())),
                                 (400, {'recurrence': {champ: ['Valeur inconnue.']}}))
        self.assertEqual((Tache.objects.count(), RegleRecurrence.objects.count()), (0, 0))

    def test_un_rejeu_du_meme_client_id_rend_la_tache_deja_creee(self):
        corps = {'titre': 'Appeler Karim', 'client_id': 'abc'}
        premier = self._post('taches/', corps)
        second = self._post('taches/', corps)
        self.assertEqual((premier.status_code, second.status_code), (201, 200))
        self.assertEqual(second.json()['tache']['id'], premier.json()['tache']['id'])
        self.assertEqual(Tache.objects.count(), 1)

    def test_idempotency_key_est_suffixee_par_compte(self):
        corps = {'titre': 'Appeler Karim'}
        premier = self._post('taches/', corps, HTTP_IDEMPOTENCY_KEY='k-taches')
        rejeu = self._post('taches/', corps, HTTP_IDEMPOTENCY_KEY='k-taches')
        collegue = self._post('taches/', corps, compte=self.u2, HTTP_IDEMPOTENCY_KEY='k-taches')
        self.assertEqual(rejeu.json(), premier.json())
        self.assertNotEqual(collegue.json()['tache']['id'], premier.json()['tache']['id'])
        self.assertEqual(Tache.objects.get(pk=collegue.json()['tache']['id']).proprietaire, self.u2)

    def test_une_sous_tache_prend_le_projet_de_son_parent(self):
        projet = fabriques.projet(self.u1)
        parent = fabriques.tache(self.u1, projet=projet)
        reponse = self._post('taches/', {'titre': 'Relire', 'parent_id': parent.pk})
        self.assertEqual(reponse.status_code, 201)
        enfant = reponse.json()['tache']
        self.assertEqual((enfant['parent_id'], enfant['projet']['id']), (parent.pk, projet.pk))

    def test_le_parent_d_un_autre_compte_repond_comme_inconnu(self):
        parent = fabriques.tache(self.u2)
        self.assertEqual(self._post('taches/', {'titre': 'x', 'parent_id': parent.pk}).status_code, 404)
        self.assertEqual(Tache.objects.filter(titre='x').count(), 0)

    def test_un_rappel_pose_a_la_creation_est_rendu(self):
        corps = {'titre': 'Appeler', 'rappel': {'jour': _j(1).isoformat(), 'heure': '09:00'}}
        reponse = self._post('taches/', corps).json()
        self.assertEqual(list(reponse['rappel']), ['id', 'jour', 'heure', 'ancre', 'decalage_jours', 'statut',
                                                   'hors_fenetre'])
        self.assertEqual((reponse['rappel']['jour'], reponse['rappel']['heure']), (_j(1).isoformat(), '09:00'))
        self.assertTrue(reponse['question_titres'])

    def test_l_assistant_cree_sous_sa_source(self):
        reponse = self._post('taches/', {'titre': 'Appeler'}, **ASSISTANT)
        self.assertEqual(Tache.objects.get(pk=reponse.json()['tache']['id']).source, 'assistant')

    def test_toucher_une_carte_du_copilote_cree_sous_la_source_assistant_a_l_ecran(self):
        """Acceptation F3, ERR 5 (arbitrage A5) : la création validée au doigt sur une carte du Copilote
        (`X-Taqinor-Carte-Assistant: 1`) porte `source='assistant'`, mais la porte reste l'écran : réponse
        en clair (titre d'une tâche confidentielle par son projet, notes servies). Une autre valeur est
        ignorée ; avec l'en-tête de l'assistant, le mode assistant comme avant."""
        projet = fabriques.projet(self.u1, nom='Perso', confidentiel=True)
        corps = {'titre': 'Rendez-vous banque', 'projet_id': projet.pk, 'notes': 'Dossier 42'}
        reponse = self._post('taches/', corps, **CARTE)
        self.assertEqual(reponse.status_code, 201, reponse.content[:300])
        tache = reponse.json()['tache']
        self.assertEqual((tache['titre'], tache['notes'], tache['source']), ('Rendez-vous banque', 'Dossier 42',
                                                                             'assistant'))
        self.assertEqual(Tache.objects.get(pk=tache['id']).source, 'assistant')
        for valeur in ('0', 'oui', 'true', ''):
            with self.subTest(valeur=valeur):
                autre = self._post('taches/', {'titre': f'Autre {valeur}'}, HTTP_X_TAQINOR_CARTE_ASSISTANT=valeur)
                self.assertEqual(Tache.objects.get(pk=autre.json()['tache']['id']).source, 'manuel')
        les_deux = self._post('taches/', corps, **CARTE, **ASSISTANT).json()['tache']
        self.assertEqual((les_deux['titre'], les_deux['notes']), ('Tâche confidentielle', ''))
        self.assertEqual(Tache.objects.get(pk=les_deux['id']).source, 'assistant')

    def test_proprietaire_attendu_d_un_autre_compte_409(self):
        reponse = self._post('taches/', {'titre': 'x', 'proprietaire_attendu': self.u2.pk})
        self.assertEqual((reponse.status_code, reponse.json()['code']), (409, 'autre_compte'))
        self.assertEqual(Tache.objects.count(), 0)


class FicheTests(BaseApi):
    def test_la_fiche_a_les_cles_de_l_echantillon(self):
        tache = fabriques.tache(self.u1)
        fabriques.tache(self.u1, parent=tache)
        reponse = self._get(f'taches/{tache.pk}/')
        self.assertEqual(reponse.status_code, 200)
        corps = reponse.json()
        self.assertEqual(list(corps), list(exemple('tache')))
        self.assertEqual(corps['sous_taches'], {'faites': 0, 'total': 1})

    def test_un_vendredi_la_fiche_sert_lundi_comme_prochain_jour_travaille(self):
        vendredi = datetime.date(2026, 11, 20)
        tache = fabriques.tache(self.u1, jour_prevu=vendredi)
        with mock.patch('apps.taches.services.rythme.aujourdhui', return_value=vendredi):
            corps = self._get(f'taches/{tache.pk}/').json()
        self.assertEqual(corps.get('prochain_jour_ouvre'), '2026-11-23')

    def test_la_tache_d_un_collegue_ou_d_une_autre_societe_repond_comme_inconnue(self):
        for autre in (fabriques.tache(self.u2), fabriques.tache(self.ext)):
            with self.subTest(autre=autre.pk):
                self.assertEqual(self._get(f'taches/{autre.pk}/').status_code, 404)

    def test_la_fiche_revérifie_le_lien_sans_bouger_lock_version(self):
        cible = ContentType.objects.get_by_natural_key('crm', 'lead')
        tache = fabriques.tache(self.u1, content_type=cible, object_id=999_999, lien_etat='ok',
                                lien_libelle='Ancien nom')
        version = _relue(tache).lock_version
        corps = self._get(f'taches/{tache.pk}/').json()
        self.assertEqual((corps['lien']['etat'], corps['lien']['libelle'], corps['lien']['url']),
                         ('introuvable', '', None))
        relue = _relue(tache)
        self.assertEqual((relue.lien_etat, relue.lien_libelle, relue.lock_version), ('introuvable', '', version))

    def test_l_assistant_ne_recoit_ni_notes_ni_titre_confidentiel(self):
        tache = fabriques.tache(self.u1, titre='Secret', notes='Mot de passe', confidentiel=True)
        corps = self._get(f'taches/{tache.pk}/', **ASSISTANT).json()
        self.assertEqual((corps['notes'], corps['titre']), ('', 'Tâche confidentielle'))

    def test_l_etoile_de_la_fiche_et_de_l_ecriture_est_celle_de_la_journee(self):
        """Couture L7 (vague 3) — la ★ ne change pas d'avis entre la liste et la fiche : GET taches/{id}/ et la
        TACHE_ECRITE d'un PATCH lisent `essentielle` / `prevue_au_plan` du plan du jour, comme la journée et la
        vue d'un projet ; une tâche hors du plan reste à `False`."""
        from apps.taches.models.journee import LignePlanJour
        etoilee = fabriques.tache(self.u1, jour_prevu=_j())
        simple = fabriques.tache(self.u1, jour_prevu=_j())
        plan = fabriques.plan(self.u1, _j())
        LignePlanJour.objects.create(company=self.a, plan=plan, tache=etoilee, prevue_au_plan=True, essentielle=True)
        fiche = self._get(f'taches/{etoilee.pk}/').json()
        self.assertEqual((fiche['essentielle'], fiche['prevue_au_plan']), (True, True))
        autre = self._get(f'taches/{simple.pk}/').json()
        self.assertEqual((autre['essentielle'], autre['prevue_au_plan']), (False, False))
        ecrite = self._api().patch(f'{URL}taches/{etoilee.pk}/', {'lock_version': _relue(etoilee).lock_version,
                                                                  'titre': 'Relancer'}, format='json').json()
        self.assertEqual((ecrite['tache']['essentielle'], ecrite['tache']['prevue_au_plan']), (True, True))


class ModifierTests(BaseApi):
    def _patch(self, tache, corps, compte=None, **entetes):
        envoi = {'lock_version': _relue(tache).lock_version, **corps}
        return self._api(compte).patch(f'{URL}taches/{tache.pk}/', envoi, format='json', **entetes)

    def test_un_patch_ecrit_et_rend_la_tache_ecrite(self):
        tache = fabriques.tache(self.u1, titre='Devis Settat')
        reponse = self._patch(tache, {'titre': 'Devis Settat — relance', 'priorite': 3, 'echeance': _j(5).isoformat()})
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(list(reponse.json()), list(exemple('tache_ecrite')))
        relue = _relue(tache)
        self.assertEqual((relue.titre, relue.priorite, relue.echeance, relue.lock_version),
                         ('Devis Settat — relance', 3, _j(5), tache.lock_version + 1))
        self.assertIsNotNone(reponse.json()['geste_id'])

    def test_annuler_le_patch_restaure_les_champs(self):
        tache = fabriques.tache(self.u1, titre='Avant', priorite=1)
        geste = self._patch(tache, {'titre': 'Après', 'priorite': 3}).json()['geste_id']
        bilan = annuler_geste(self.u1, geste)
        self.assertEqual(bilan['restaurees'], [{'objet': 'tache', 'id': tache.pk}])
        relue = _relue(tache)
        self.assertEqual((relue.titre, relue.priorite), ('Avant', 1))

    def test_lock_version_est_requis(self):
        tache = fabriques.tache(self.u1)
        reponse = self._api().patch(f'{URL}taches/{tache.pk}/', {'titre': 'x'}, format='json')
        self.assertEqual((reponse.status_code, champs(reponse.json())), (400, {'lock_version': ['Requis.']}))

    def test_une_version_perimee_409_avec_la_tache_complete_et_rien_d_ecrit(self):
        tache = fabriques.tache(self.u1, titre='Avant')
        perimee = _relue(tache).lock_version
        self._patch(tache, {'titre': 'Premier'})
        reponse = self._api().patch(f'{URL}taches/{tache.pk}/', {'titre': 'Second', 'lock_version': perimee},
                                    format='json')
        self.assertEqual(reponse.status_code, 409)
        corps = reponse.json()
        self.assertEqual((corps['code'], corps['lock_version']), ('conflit_version', perimee + 1))
        self.assertEqual(list(corps['actuel']), list(exemple('tache')))
        self.assertEqual((corps['actuel']['titre'], _relue(tache).titre), ('Premier', 'Premier'))

    def test_le_jour_ne_passe_que_par_planifier(self):
        tache = fabriques.tache(self.u1)
        for champ, valeur in (('jour_prevu', _j(1).isoformat()), ('heure_debut', '10:00'), ('moment', 'matin'),
                              ('quelque_jour', True)):
            with self.subTest(champ=champ):
                reponse = self._patch(tache, {champ: valeur})
                self.assertEqual((reponse.status_code, champs(reponse.json())),
                                 (400, {champ: ['Passe par « Quand ».']}))
        self.assertIsNone(_relue(tache).jour_prevu)

    def test_un_champ_inconnu_ou_interdit_est_refuse(self):
        tache = fabriques.tache(self.u1)
        for champ in ('statut', 'proprietaire', 'company', 'reports', 'client_id'):
            with self.subTest(champ=champ):
                reponse = self._patch(tache, {champ: 1})
                self.assertEqual((reponse.status_code, champs(reponse.json())), (400, {champ: ['Non modifiable ici.']}))

    def test_la_tache_d_un_collegue_repond_comme_inconnue(self):
        autre = fabriques.tache(self.u2, titre='Avant')
        reponse = self._patch(autre, {'titre': 'Piraté'})
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(_relue(autre).titre, 'Avant')

    def test_valeurs_refusees_sous_leur_champ(self):
        tache = fabriques.tache(self.u1)
        for corps, attendu in (({'estimation_minutes': 3}, {'estimation_minutes': ['Entre 5 et 960 minutes.']}),
                               ({'titre': ' '}, {'titre': [TITRE_VIDE]}),
                               ({'titre': 'x' * 281}, {'titre': ['280 caractères au plus.']}),
                               ({'priorite': 9}, {'priorite': ['Valeur inconnue.']})):
            with self.subTest(corps=corps):
                reponse = self._patch(tache, corps)
                self.assertEqual((reponse.status_code, champs(reponse.json())), (400, attendu))
        sans_echeance = self._patch(tache, {'echeance_heure': '10:00'})  # la tâche n'a pas d'échéance : état
        self.assertEqual((sans_echeance.status_code, sans_echeance.json()['echeance_heure']),
                         (409, ['Une heure demande une échéance.']))

    def test_une_echeance_et_son_heure(self):
        tache = fabriques.tache(self.u1)
        reponse = self._patch(tache, {'echeance': _j(2).isoformat(), 'echeance_heure': '18:30'})
        self.assertEqual(reponse.status_code, 200)
        relue = _relue(tache)
        self.assertEqual((relue.echeance, relue.echeance_heure), (_j(2), datetime.time(18, 30)))
        self._patch(tache, {'echeance': None})
        relue = _relue(tache)
        self.assertEqual((relue.echeance, relue.echeance_heure), (None, None))

    def test_les_rappels_ancres_suivent_l_echeance(self):
        tache = fabriques.tache(self.u1, echeance=_j(3), jour_prevu=_j(1))
        rappel = Rappel.objects.create(company=self.a, proprietaire=self.u1, tache=tache, ancre='echeance',
                                       decalage_jours=-1, jour=_j(2), heure=datetime.time(9, 0))
        self._patch(tache, {'echeance': _j(6).isoformat()})
        rappel.refresh_from_db()
        self.assertEqual((rappel.jour, rappel.statut), (_j(5), StatutRappel.EN_ATTENTE))
        self._patch(tache, {'echeance': None})
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)

    # --- Invariant 6 : prérequis ---------------------------------------------------------------

    def test_un_prerequis_garde_le_statut_a_faire(self):
        visite, devis = fabriques.tache(self.u1, titre='Visite'), fabriques.tache(self.u1, titre='Devis')
        reponse = self._patch(devis, {'bloquee_par_id': visite.pk})
        self.assertEqual(reponse.status_code, 200)
        corps = reponse.json()['tache']
        self.assertEqual((corps['statut'], corps['bloquee_par']), ('a_faire', {'id': visite.pk, 'titre': 'Visite'}))

    def test_une_boucle_est_refusee_avec_son_message(self):
        visite = fabriques.tache(self.u1, titre='Visite')
        devis = fabriques.tache(self.u1, titre='Devis', bloquee_par=visite)
        reponse = self._patch(visite, {'bloquee_par_id': devis.pk})
        self.assertEqual(reponse.status_code, 409)  # état : 409
        self.assertEqual(reponse.json()['bloquee_par_id'], ['Boucle : « Devis » attend déjà « Visite ».'])

    def test_jamais_soi_meme(self):
        tache = fabriques.tache(self.u1)
        # se bloquer soi-même : règle croisée chemin ↔ corps que le schéma ne peut dire → refus d'état, 409
        reponse = self._patch(tache, {'bloquee_par_id': tache.pk})
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('bloquee_par_id', reponse.json())

    def test_une_chaine_de_plus_de_50_maillons_est_refusee(self):
        precedente = None
        for rang in range(52):
            precedente = fabriques.tache(self.u1, titre=f'maillon {rang}', bloquee_par=precedente)
        neuve = fabriques.tache(self.u1, titre='neuve')
        reponse = self._patch(neuve, {'bloquee_par_id': precedente.pk})
        self.assertEqual(reponse.status_code, 409)  # la chaîne lue en base : état, 409
        self.assertIn('bloquee_par_id', reponse.json())

    def test_le_prerequis_d_un_collegue_repond_comme_inconnu(self):
        tache, autre = fabriques.tache(self.u1), fabriques.tache(self.u2)
        self.assertEqual(self._patch(tache, {'bloquee_par_id': autre.pk}).status_code, 404)

    # --- Invariants 7 et 9 : projet, étape, étiquettes -------------------------------------------

    def test_un_projet_d_un_autre_compte_est_inexistant(self):
        tache = fabriques.tache(self.u1)
        reponse = self._patch(tache, {'projet_id': fabriques.projet(self.ext).pk})
        self.assertEqual((reponse.status_code, champs(reponse.json())), (400, {'projet_id': ['Projet inexistant.']}))

    def test_deplacer_dans_un_projet_trie_et_range_la_tache_et_ses_sous_taches(self):
        projet = fabriques.projet(self.u1)
        section = fabriques.section(projet)
        tache = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=tache)
        reponse = self._patch(tache, {'projet_id': projet.pk, 'section_id': section.pk})
        self.assertEqual(reponse.status_code, 200)
        relue, enfant = _relue(tache), _relue(enfant)
        self.assertEqual((relue.projet_id, relue.section_id), (projet.pk, section.pk))
        self.assertIsNotNone(relue.triee_le)
        self.assertEqual((enfant.projet_id, enfant.section_id), (projet.pk, section.pk))

    def test_changer_de_projet_vide_l_etape(self):
        un, deux = fabriques.projet(self.u1), fabriques.projet(self.u1)
        tache = fabriques.tache(self.u1, projet=un)
        tache.section = fabriques.section(un)
        tache.save(update_fields=['section'])
        self._patch(tache, {'projet_id': deux.pk})
        relue = _relue(tache)
        self.assertEqual((relue.projet_id, relue.section_id), (deux.pk, None))

    def test_une_etape_d_un_autre_projet_repond_comme_inconnue(self):
        un, deux = fabriques.projet(self.u1), fabriques.projet(self.u1)
        tache = fabriques.tache(self.u1, projet=un)
        self.assertEqual(self._patch(tache, {'section_id': fabriques.section(deux).pk}).status_code, 404)

    def test_une_sous_tache_garde_le_projet_de_son_parent(self):
        parent = fabriques.tache(self.u1, projet=fabriques.projet(self.u1))
        enfant = fabriques.tache(self.u1, parent=parent, projet=parent.projet)
        reponse = self._patch(enfant, {'projet_id': None})
        self.assertEqual((reponse.status_code, reponse.json()['projet_id']), (409, ['Non modifiable ici.']))

    def test_les_etiquettes_sont_remplacees(self):
        tache = fabriques.tache(self.u1)
        un = Etiquette.objects.create(company=self.a, proprietaire=self.u1, nom='magasin')
        deux = Etiquette.objects.create(company=self.a, proprietaire=self.u1, nom='urgent')
        reponse = self._patch(tache, {'etiquettes': [un.pk, deux.pk]})
        self.assertEqual({e['id'] for e in reponse.json()['tache']['etiquettes']}, {un.pk, deux.pk})
        reponse = self._patch(tache, {'etiquettes': [deux.pk]})
        self.assertEqual([e['id'] for e in reponse.json()['tache']['etiquettes']], [deux.pk])
        self.assertEqual(EtiquetteTache.objects.filter(tache=tache).count(), 1)

    def test_une_etiquette_d_un_collegue_repond_comme_inconnue(self):
        tache = fabriques.tache(self.u1)
        etrangere = Etiquette.objects.create(company=self.a, proprietaire=self.u2, nom='privee')
        self.assertEqual(self._patch(tache, {'etiquettes': [etrangere.pk]}).status_code, 404)
        self.assertEqual(EtiquetteTache.objects.count(), 0)

    def test_un_lien_hors_cible_liable_est_refuse(self):
        tache = fabriques.tache(self.u1)
        reponse = self._patch(tache, {'lien': {'cible': 'stock.produit', 'id': 3}})
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(champs(reponse.json()), {'lien': ["Ce type d'élément ne peut pas être lié à une tâche."]})

    def test_retirer_le_lien(self):
        cible = ContentType.objects.get_by_natural_key('crm', 'lead')
        tache = fabriques.tache(self.u1, content_type=cible, object_id=7, lien_etat='ok')
        reponse = self._patch(tache, {'lien': None})
        self.assertIsNone(reponse.json()['tache']['lien'])
        relue = _relue(tache)
        self.assertEqual((relue.content_type_id, relue.object_id), (None, None))

    def test_la_confidentialite_et_le_jalon_s_ecrivent(self):
        tache = fabriques.tache(self.u1)
        corps = self._patch(tache, {'confidentiel': True, 'jalon': True, 'duree_reelle_minutes': 25}).json()['tache']
        self.assertEqual((corps['confidentiel'], corps['confidentielle'], corps['jalon'],
                          corps['duree_reelle_minutes']), (True, True, True, 25))


class SupprimerTests(BaseApi):
    def _supprimer(self, tache, compte=None):
        return self._api(compte).delete(f'{URL}taches/{tache.pk}/')

    def test_supprimer_emporte_les_sous_taches_dans_un_geste(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        reponse = self._supprimer(parent)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(list(reponse.json()), ['geste_id'])
        self.assertTrue(_relue(parent).is_deleted)
        self.assertTrue(_relue(enfant).is_deleted)
        self.assertFalse(Tache.objects.filter(pk__in=[parent.pk, enfant.pk]).exists())

    def test_annuler_la_suppression_les_restaure_tous_les_deux(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        geste = self._supprimer(parent).json()['geste_id']
        bilan = annuler_geste(self.u1, geste)
        self.assertEqual({(r['objet'], r['id']) for r in bilan['restaurees']},
                         {('tache', parent.pk), ('tache', enfant.pk)})
        self.assertFalse(_relue(parent).is_deleted or _relue(enfant).is_deleted)

    def test_les_rappels_en_attente_sont_annules(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        rappel = Rappel.objects.create(company=self.a, proprietaire=self.u1, tache=tache, jour=_j(1),
                                       heure=datetime.time(9, 0))
        self._supprimer(tache)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)

    def test_la_tache_d_un_collegue_repond_comme_inconnue(self):
        autre = fabriques.tache(self.u2)
        self.assertEqual(self._supprimer(autre).status_code, 404)
        self.assertFalse(_relue(autre).is_deleted)

    def test_sans_le_droit_403_et_anonyme_401(self):
        sans = fabriques.compte(self.a, voir=False, nom='sans')
        tache = fabriques.tache(self.u1)
        self.assertEqual(self._supprimer(tache, sans).status_code, 403)
        self.assertEqual(APIClient().delete(f'{URL}taches/{tache.pk}/').status_code, 401)


# --- TCH50 : actions d'état -------------------------------------------------------------------------

def _serie_hebdo(compte, **champs):
    """Règle « chaque lundi » (calendrier) du compte, débutée il y a une semaine."""
    champs.setdefault('frequence', 'hebdo')
    champs.setdefault('jours_semaine', '1000000')
    champs.setdefault('date_debut', _j(-7))
    return RegleRecurrence.objects.create(company=compte.company, proprietaire=compte, **champs)


def _occurrence(compte, regle, jour, **champs):
    """L'occurrence OUVERTE d'une série, posée par l'ORM."""
    return fabriques.tache(compte, titre='Rapport hebdo', recurrence=regle, occurrence_du=jour, jour_prevu=jour,
                           **champs)


class PlanifierActionTests(BaseApi):
    def _planifier(self, tache, corps, compte=None):
        envoi = {'lock_version': _relue(tache).lock_version, **corps}
        return self._post(f'taches/{tache.pk}/planifier/', envoi, compte)

    def test_pose_un_jour_une_heure_et_rend_la_tache_ecrite(self):
        tache = fabriques.tache(self.u1)
        reponse = self._planifier(tache, {'jour_prevu': _j(2).isoformat(), 'heure_debut': '10:00'})
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(list(reponse.json()), list(exemple('tache_ecrite')))
        relue = _relue(tache)
        self.assertEqual((relue.jour_prevu, relue.heure_debut, relue.moment, relue.reports),
                         (_j(2), datetime.time(10, 0), 'matin', 0))
        self.assertIsNotNone(reponse.json()['geste_id'])

    def test_cle_heure_absente_la_garde_null_l_efface(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(0), heure_debut=datetime.time(11, 0), moment='matin')
        self._planifier(tache, {'jour_prevu': _j(1).isoformat(), 'moment': ''})
        self.assertEqual(_relue(tache).heure_debut, datetime.time(11, 0))
        self._planifier(tache, {'jour_prevu': _j(2).isoformat(), 'heure_debut': None})
        self.assertIsNone(_relue(tache).heure_debut)

    def test_lock_version_est_requis(self):
        tache = fabriques.tache(self.u1)
        reponse = self._post(f'taches/{tache.pk}/planifier/', {'jour_prevu': _j(1).isoformat()})
        self.assertEqual((reponse.status_code, champs(reponse.json())), (400, {'lock_version': ['Requis.']}))

    def test_une_version_perimee_409_avec_la_tache_complete(self):
        tache = fabriques.tache(self.u1)
        perimee = _relue(tache).lock_version
        self._planifier(tache, {'jour_prevu': _j(1).isoformat()})
        reponse = self._post(f'taches/{tache.pk}/planifier/', {'jour_prevu': _j(3).isoformat(),
                                                               'lock_version': perimee})
        self.assertEqual(reponse.status_code, 409)
        corps = reponse.json()
        self.assertEqual(corps['code'], 'conflit_version')
        self.assertEqual(list(corps['actuel']), list(exemple('tache')))
        self.assertEqual(_relue(tache).jour_prevu, _j(1))

    def test_rejeu_avec_la_meme_cle_rend_la_reponse_gardee(self):
        """ATCH2 : un report appliqué dont la réponse s'est perdue se rejoue sans conflit ni second effet."""
        tache = fabriques.tache(self.u1)
        depart = _relue(tache).lock_version
        corps = {'jour_prevu': _j(2).isoformat(), 'lock_version': depart}
        premier = self._post(f'taches/{tache.pk}/planifier/', corps, HTTP_IDEMPOTENCY_KEY='k1')
        rejeu = self._post(f'taches/{tache.pk}/planifier/', corps, HTTP_IDEMPOTENCY_KEY='k1')
        self.assertEqual((premier.status_code, rejeu.status_code), (200, 200))
        self.assertEqual(rejeu.json(), premier.json())
        self.assertEqual((_relue(tache).jour_prevu, _relue(tache).lock_version), (_j(2), depart + 1))
        sans_cle = self._post(f'taches/{tache.pk}/planifier/', corps)
        self.assertEqual(sans_cle.status_code, 409)

    def test_une_cle_ne_sert_ni_un_autre_compte_ni_une_autre_tache(self):
        """ATCH2 : même clé et même corps, jamais la réponse gardée d'un autre compte ou d'une autre tâche."""
        tache, autre = fabriques.tache(self.u1), fabriques.tache(self.u1)
        corps = {'jour_prevu': _j(2).isoformat(), 'lock_version': _relue(tache).lock_version}
        self._post(f'taches/{tache.pk}/planifier/', corps, HTTP_IDEMPOTENCY_KEY='k1')
        intrus = self._post(f'taches/{tache.pk}/planifier/', corps, self.u2, HTTP_IDEMPOTENCY_KEY='k1')
        self.assertEqual(intrus.status_code, 404)
        reponse = self._post(f'taches/{autre.pk}/planifier/', corps, HTTP_IDEMPOTENCY_KEY='k1')
        self.assertEqual((reponse.status_code, reponse.json()['tache']['id']), (200, autre.pk))
        self.assertEqual(_relue(autre).jour_prevu, _j(2))

    def test_une_heure_sans_jour_est_refusee_sous_son_champ(self):
        tache = fabriques.tache(self.u1)
        reponse = self._planifier(tache, {'heure_debut': '10:00'})
        self.assertEqual((reponse.status_code, champs(reponse.json())),
                         (400, {'heure_debut': ['Une heure demande un jour prévu.']}))

    def test_un_report_est_compte_seulement_selon_l_invariant_4(self):
        retard = fabriques.tache(self.u1, jour_prevu=_j(-1))
        self._planifier(retard, {'jour_prevu': _j(2).isoformat()})
        self.assertEqual(_relue(retard).reports, 1)
        futur = fabriques.tache(self.u1, jour_prevu=_j(3))
        self._planifier(futur, {'jour_prevu': _j(5).isoformat()})
        premier = fabriques.tache(self.u1)
        self._planifier(premier, {'jour_prevu': _j(5).isoformat()})
        self.assertEqual((_relue(futur).reports, _relue(premier).reports), (0, 0))

    def test_en_reserve_compte_un_report_pour_une_tache_en_retard(self):
        retard = fabriques.tache(self.u1, jour_prevu=_j(0))
        self._planifier(retard, {'quelque_jour': True})
        relue = _relue(retard)
        self.assertEqual((relue.reports, relue.quelque_jour, relue.jour_prevu), (1, True, None))

    def test_prevue_apres_l_echeance_est_un_avertissement(self):
        tache = fabriques.tache(self.u1, echeance=_j(2))
        reponse = self._planifier(tache, {'jour_prevu': _j(4).isoformat()})
        self.assertIn('prevue_apres_echeance', [a['code'] for a in reponse.json()['avertissements']])

    def test_proprietaire_attendu_et_collegue(self):
        tache = fabriques.tache(self.u1)
        self.assertEqual(self._planifier(tache, {'proprietaire_attendu': self.u2.pk}).status_code, 409)
        autre = fabriques.tache(self.u2)
        self.assertEqual(self._planifier(autre, {'jour_prevu': _j(1).isoformat()}).status_code, 404)


def _terminer_avec_rappel_sur_la_suivante(cas):
    """Une série hebdo cochée, un rappel sur l'occurrence née → (tâche, réponse, rappel, son instant)."""
    fabriques.reglages(cas.u1)
    tache = _occurrence(cas.u1, _serie_hebdo(cas.u1), _j(0))
    corps = cas._post(f'taches/{tache.pk}/terminer/').json()
    suivante = Tache.objects.get(pk=corps['suivante']['id'])
    rappel = _rappel(suivante, suivante.jour_prevu)
    instant = timezone.make_aware(datetime.datetime.combine(rappel.jour, rappel.heure))
    return tache, corps, rappel, instant


def _balayer(cas, instant):
    """Balaie à `instant` → le nombre de notifications de rappel du compte."""
    balayage.executer(instant)
    return Notification.objects.filter(recipient=cas.u1, event_type=EventType.TACHES_RAPPEL).count()


class TerminerTests(BaseApi):
    def test_annuler_la_terminaison_annule_les_rappels_de_la_suivante(self):
        _tache, corps, rappel, instant = _terminer_avec_rappel_sur_la_suivante(self)
        annuler_geste(self.u1, corps['geste_id'])
        self.assertEqual(_balayer(self, instant), 0)
        self.assertEqual(_statuts(rappel), [StatutRappel.ANNULE])

    def test_le_rappel_d_une_tache_supprimee_n_est_jamais_envoye(self):
        fabriques.reglages(self.u1)
        tache = fabriques.tache(self.u1)
        rappel = _rappel(tache, _j(1))
        tache.soft_delete(self.u1, record=False)
        self.assertEqual(_balayer(self, timezone.make_aware(datetime.datetime.combine(_j(1), rappel.heure))), 0)

    def _terminer(self, tache, compte=None, corps=None):
        return self._post(f'taches/{tache.pk}/terminer/', corps, compte)

    def test_cocher_pose_fait_le_et_rend_la_tache_ecrite(self):
        tache = fabriques.tache(self.u1)
        reponse = self._terminer(tache, corps={'proprietaire_attendu': self.u1.pk})
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(list(reponse.json()), list(exemple('tache_ecrite')))
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.annule_le), (StatutTache.FAIT, None))
        self.assertIsNotNone(relue.fait_le)
        self.assertIsNone(reponse.json()['suivante'])
        self.assertEqual(GesteAnnulable.objects.get(pk=reponse.json()['geste_id']).message, 'Faite')

    def test_cocher_rend_la_progression_du_jour(self):
        """La TACHE_ECRITE porte la PROGRESSION d'`aujourdhui/` (plus jamais `null`)."""
        projet = fabriques.projet(self.u1)
        tache = fabriques.tache(self.u1, projet=projet, jour_prevu=_j())
        fabriques.tache(self.u1, projet=projet, jour_prevu=_j())
        progression = self._terminer(tache).json()['progression']
        self.assertEqual(list(progression), list(exemple('tache_ecrite')['progression']))
        self.assertEqual((progression['faites'], progression['prevues']), (1, 2))
        self.assertFalse(progression['reprise'])

    def test_la_progression_ne_coute_pas_une_requete_par_tache(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        projet = fabriques.projet(self.u1)
        premiere, deuxieme, troisieme = (fabriques.tache(self.u1, projet=projet, jour_prevu=_j()) for _ in range(3))
        self._terminer(premiere)  # chauffe les caches (agendas externes, fenêtre de travail)
        with CaptureQueriesContext(connection) as peu:
            self._terminer(deuxieme)
        autre = fabriques.projet(self.u1)
        for _ in range(10):
            fabriques.tache(self.u1, projet=autre, jour_prevu=_j(), estimation_minutes=30)
        with CaptureQueriesContext(connection) as beaucoup:
            self._terminer(troisieme)
        self.assertEqual(len(beaucoup), len(peu))

    def test_cocher_deux_fois_ne_change_rien(self):
        tache = fabriques.tache(self.u1)
        premier = self._terminer(tache).json()
        fait_le = _relue(tache).fait_le
        second = self._terminer(tache).json()
        self.assertIsNone(second['geste_id'])
        self.assertEqual((_relue(tache).fait_le, premier['tache']['statut']), (fait_le, 'fait'))

    def test_terminer_un_parent_termine_ses_sous_taches_ouvertes(self):
        parent = fabriques.tache(self.u1)
        ouverte = fabriques.tache(self.u1, parent=parent)
        hier = timezone.now() - datetime.timedelta(days=1)
        deja = fabriques.tache(self.u1, parent=parent, statut=StatutTache.FAIT, fait_le=hier)
        fait_avant = _relue(deja).fait_le
        self._terminer(parent)
        self.assertEqual(_relue(ouverte).statut, StatutTache.FAIT)
        self.assertIsNotNone(_relue(ouverte).fait_le)
        self.assertEqual(_relue(deja).fait_le, fait_avant)

    def test_les_rappels_en_attente_sont_annules(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        rappel = Rappel.objects.create(company=self.a, proprietaire=self.u1, tache=tache, jour=_j(1),
                                       heure=datetime.time(9, 0))
        self._terminer(tache)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)

    def test_cocher_sort_la_tache_d_a_trier(self):
        tache = fabriques.tache(self.u1)
        self.assertIsNone(tache.triee_le)
        self._terminer(tache)
        self.assertIsNotNone(_relue(tache).triee_le)

    def test_annuler_la_terminaison_rouvre_tout(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        geste = self._terminer(parent).json()['geste_id']
        annuler_geste(self.u1, geste)
        for tache in (parent, enfant):
            relue = _relue(tache)
            self.assertEqual((relue.statut, relue.fait_le), (StatutTache.A_FAIRE, None))

    def test_la_tache_d_un_collegue_repond_comme_inconnue(self):
        autre = fabriques.tache(self.u2)
        self.assertEqual(self._terminer(autre).status_code, 404)
        propre = fabriques.tache(self.u1)
        reponse = self._terminer(propre, corps={'proprietaire_attendu': self.u2.pk})
        self.assertEqual((reponse.status_code, _relue(propre).statut), (409, StatutTache.A_FAIRE))

    # --- Invariant 5 : récurrence ----------------------------------------------------------------

    def test_cocher_une_occurrence_fait_naitre_la_suivante(self):
        regle = _serie_hebdo(self.u1)
        tache = _occurrence(self.u1, regle, _j(0))
        reponse = self._terminer(tache)
        corps = reponse.json()
        self.assertEqual(list(corps), list(exemple('tache_recurrente_ecrite')))
        attendu = prochaine_occurrence(regle, _j(0), _j(0), fait_le=_j(0))
        suivante = Tache.objects.get(pk=corps['suivante']['id'])
        self.assertEqual((suivante.jour_prevu, suivante.occurrence_du, suivante.recurrence, suivante.statut),
                         (attendu, attendu, regle, StatutTache.A_FAIRE))
        self.assertEqual((suivante.source, suivante.titre), ('recurrence', 'Rapport hebdo'))
        self.assertEqual(Tache.objects.filter(recurrence=regle, statut=StatutTache.A_FAIRE).count(), 1)
        self.assertTrue(GesteAnnulable.objects.get(pk=corps['geste_id']).message.startswith('Faite · prochaine '))

    def test_la_suivante_nait_a_la_version_que_rouvrir_attend(self):
        regle = _serie_hebdo(self.u1)
        reponse = self._terminer(_occurrence(self.u1, regle, _j(0))).json()
        self.assertEqual(Tache.objects.get(pk=reponse['suivante']['id']).lock_version, VERSION_OCCURRENCE_NEUVE)

    def test_la_suivante_reprend_projet_etiquettes_et_check_list_remise_a_zero(self):
        regle = _serie_hebdo(self.u1)
        projet = fabriques.projet(self.u1)
        tache = _occurrence(self.u1, regle, _j(0), projet=projet)
        etiquette = Etiquette.objects.create(company=self.a, proprietaire=self.u1, nom='bureau')
        EtiquetteTache.objects.create(company=self.a, tache=tache, etiquette=etiquette)
        ElementChecklist.objects.create(company=self.a, tache=tache, libelle='Chiffres', fait=True, rang=1024)
        suivante = Tache.objects.get(pk=self._terminer(tache).json()['suivante']['id'])
        self.assertEqual(suivante.projet, projet)
        self.assertEqual(list(EtiquetteTache.objects.filter(tache=suivante).values_list('etiquette_id', flat=True)),
                         [etiquette.pk])
        self.assertEqual(list(ElementChecklist.objects.filter(tache=suivante).values_list('libelle', 'fait')),
                         [('Chiffres', False)])

    def test_une_serie_close_n_a_plus_de_suivante(self):
        regle = _serie_hebdo(self.u1, date_fin=_j(0))
        reponse = self._terminer(_occurrence(self.u1, regle, _j(0))).json()
        self.assertIsNone(reponse['suivante'])
        regle.refresh_from_db()
        self.assertFalse(regle.actif)

    def test_une_serie_arretee_n_a_plus_de_suivante(self):
        regle = _serie_hebdo(self.u1, actif=False)
        reponse = self._terminer(_occurrence(self.u1, regle, _j(0))).json()
        self.assertIsNone(reponse['suivante'])

    def test_annuler_la_terminaison_retire_la_suivante(self):
        regle = _serie_hebdo(self.u1)
        tache = _occurrence(self.u1, regle, _j(0))
        corps = self._terminer(tache).json()
        annuler_geste(self.u1, corps['geste_id'])
        self.assertEqual(_relue(tache).statut, StatutTache.A_FAIRE)
        self.assertTrue(Tache.all_objects.get(pk=corps['suivante']['id']).is_deleted)


class RouvrirTests(BaseApi):
    def test_rouvrir_annule_les_rappels_de_la_suivante(self):
        tache, _corps, rappel, instant = _terminer_avec_rappel_sur_la_suivante(self)
        geste = self._rouvrir(tache).json()['geste_id']
        self.assertEqual(_statuts(rappel), [StatutRappel.ANNULE])
        annuler_geste(self.u1, geste)
        self.assertEqual(_statuts(rappel), [StatutRappel.EN_ATTENTE])
        self.assertFalse(Tache.all_objects.get(pk=rappel.tache_id).is_deleted)

    def test_rouvrir_puis_balayer_n_envoie_pas_le_rappel_de_la_suivante(self):
        tache, _corps, rappel, instant = _terminer_avec_rappel_sur_la_suivante(self)
        self._rouvrir(tache)
        self.assertEqual(_balayer(self, instant), 0)
        self.assertEqual(_statuts(rappel), [StatutRappel.ANNULE])

    def _rouvrir(self, tache, compte=None):
        return self._post(f'taches/{tache.pk}/rouvrir/', None, compte)

    def test_rouvrir_remet_fait_le_et_annule_le_a_nul(self):
        for statut, champ in ((StatutTache.FAIT, 'fait_le'), (StatutTache.ANNULE, 'annule_le')):
            with self.subTest(statut=statut):
                tache = fabriques.tache(self.u1, statut=statut, **{champ: timezone.now()})
                reponse = self._rouvrir(tache)
                self.assertEqual(reponse.status_code, 200)
                self.assertEqual(list(reponse.json()), list(exemple('tache_ecrite')))
                relue = _relue(tache)
                self.assertEqual((relue.statut, relue.fait_le, relue.annule_le), (StatutTache.A_FAIRE, None, None))

    def test_rouvrir_une_tache_ouverte_ne_change_rien(self):
        tache = fabriques.tache(self.u1)
        self.assertIsNone(self._rouvrir(tache).json()['geste_id'])

    def test_rouvrir_supprime_la_suivante_intacte(self):
        regle = _serie_hebdo(self.u1)
        tache = _occurrence(self.u1, regle, _j(0))
        suivante = self._post(f'taches/{tache.pk}/terminer/')
        suivante = Tache.objects.get(pk=suivante.json()['suivante']['id'])
        self._rouvrir(tache)
        self.assertTrue(Tache.all_objects.get(pk=suivante.pk).is_deleted)
        self.assertEqual(_relue(tache).statut, StatutTache.A_FAIRE)

    def test_rouvrir_garde_la_suivante_deja_modifiee(self):
        regle = _serie_hebdo(self.u1)
        tache = _occurrence(self.u1, regle, _j(0))
        suivante = Tache.objects.get(pk=self._post(f'taches/{tache.pk}/terminer/').json()['suivante']['id'])
        corps = {'titre': 'Déjà reprise', 'lock_version': suivante.lock_version}
        self._api().patch(f'{URL}taches/{suivante.pk}/', corps, format='json')
        self._rouvrir(tache)
        self.assertFalse(Tache.all_objects.get(pk=suivante.pk).is_deleted)

    def test_annuler_la_reouverture_referme(self):
        tache = fabriques.tache(self.u1, statut=StatutTache.FAIT, fait_le=timezone.now())
        geste = self._rouvrir(tache).json()['geste_id']
        annuler_geste(self.u1, geste)
        self.assertEqual(_relue(tache).statut, StatutTache.FAIT)

    def test_la_tache_d_un_collegue_repond_comme_inconnue(self):
        autre = fabriques.tache(self.u2, statut=StatutTache.FAIT, fait_le=timezone.now())
        self.assertEqual(self._rouvrir(autre).status_code, 404)


class SauterTests(BaseApi):
    def test_sauter_abandonne_l_occurrence_et_fait_naitre_la_suivante(self):
        regle = _serie_hebdo(self.u1)
        tache = _occurrence(self.u1, regle, _j(0))
        corps = self._post(f'taches/{tache.pk}/sauter/').json()
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.fait_le), (StatutTache.ANNULE, None))
        self.assertIsNotNone(relue.annule_le)
        self.assertEqual(corps['suivante']['recurrente'], True)
        self.assertEqual(Tache.objects.filter(recurrence=regle, statut=StatutTache.A_FAIRE).count(), 1)

    def test_sauter_une_tache_qui_ne_se_repete_pas_est_refuse(self):
        tache = fabriques.tache(self.u1)
        reponse = self._post(f'taches/{tache.pk}/sauter/')
        self.assertEqual(reponse.status_code, 409)  # état : 409
        self.assertIn('recurrence', reponse.json())
        self.assertEqual(_relue(tache).statut, StatutTache.A_FAIRE)


class TrancherTests(BaseApi):
    def _trancher(self, tache, corps):
        return self._post(f'taches/{tache.pk}/trancher/', corps)

    def test_aujourdhui_compte_le_report_et_pose_reports_tranches(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(-2), reports=3)
        reponse = self._trancher(tache, {'choix': 'aujourdhui'})
        self.assertEqual(reponse.status_code, 200)
        relue = _relue(tache)
        self.assertEqual((relue.jour_prevu, relue.reports, relue.reports_tranches), (_j(0), 4, 4))

    def test_garder_une_date_future_la_conserve(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(3), reports=3)
        self._trancher(tache, {'choix': 'garder'})
        relue = _relue(tache)
        self.assertEqual((relue.jour_prevu, relue.reports, relue.reports_tranches), (_j(3), 3, 3))

    def test_garder_une_date_passee_la_ramene_a_aujourdhui(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(-4), reports=3)
        self._trancher(tache, {'choix': 'garder'})
        self.assertEqual(_relue(tache).jour_prevu, _j(0))

    def test_un_jour_precis(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(0), reports=3)
        self._trancher(tache, {'choix': 'jour', 'jour': _j(6).isoformat()})
        relue = _relue(tache)
        self.assertEqual((relue.jour_prevu, relue.reports_tranches), (_j(6), relue.reports))

    def test_jour_est_requis_pour_choisir_un_jour(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(0))
        reponse = self._trancher(tache, {'choix': 'jour'})
        self.assertEqual((reponse.status_code, champs(reponse.json())), (400, {'jour': ['Requis.']}))

    def test_un_jour_met_en_reserve(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(0))
        self._trancher(tache, {'choix': 'un_jour'})
        relue = _relue(tache)
        self.assertEqual((relue.quelque_jour, relue.jour_prevu), (True, None))

    def test_abandonner(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(0))
        reponse = self._trancher(tache, {'choix': 'abandonner'})
        relue = _relue(tache)
        self.assertEqual((relue.statut, reponse.json()['tache']['statut']), (StatutTache.ANNULE, 'annule'))
        self.assertIsNotNone(relue.annule_le)

    def test_choix_inconnu_refuse(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(0))
        for corps in ({'choix': 'plus_tard'}, {'choix': 'prochain_jour_ouvre'}, {}):
            with self.subTest(corps=corps):
                self.assertEqual(self._trancher(tache, corps).status_code, 400)

    def test_annuler_la_decision_restaure_le_jour_et_le_compteur(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(-2), reports=3)
        geste = self._trancher(tache, {'choix': 'aujourdhui'}).json()['geste_id']
        annuler_geste(self.u1, geste)
        relue = _relue(tache)
        self.assertEqual((relue.jour_prevu, relue.reports, relue.reports_tranches), (_j(-2), 3, 0))


class AttendreEtRecuTests(BaseApi):
    def test_attendre_sans_date_ni_jour_a_venir_est_refuse_sous_relancer_le(self):
        for jour in (None, _j(0), _j(-2)):
            with self.subTest(jour=jour):
                tache = fabriques.tache(self.u1, jour_prevu=jour)
                reponse = self._post(f'taches/{tache.pk}/attendre/', {'en_attente_de': 'Lydec'})
                message = 'Dis quand relancer : choisis une date.'
                self.assertEqual((reponse.status_code, champs(reponse.json())),
                                 (409, {'relancer_le': [message], 'detail': message, 'code': 'state_conflict'}))
                self.assertEqual(_relue(tache).statut, StatutTache.A_FAIRE)

    def test_attendre_avec_une_date_passee_est_refuse(self):
        tache = fabriques.tache(self.u1)
        reponse = self._post(f'taches/{tache.pk}/attendre/',
                             {'en_attente_de': 'Lydec', 'relancer_le': _j(-1).isoformat()})
        message = "Choisis aujourd'hui ou un jour à venir."
        self.assertEqual((reponse.status_code, champs(reponse.json())),
                         (409, {'relancer_le': [message], 'detail': message, 'code': 'state_conflict'}))

    def test_attendre_pose_le_jour_de_relance_efface_l_heure_et_s_annule(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1), heure_debut=datetime.time(9, 30))
        reponse = self._post(f'taches/{tache.pk}/attendre/',
                             {'en_attente_de': 'Lydec', 'relancer_le': _j(3).isoformat()})
        self.assertEqual(reponse.status_code, 200)
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.jour_prevu, relue.heure_debut, relue.moment, relue.reports),
                         (StatutTache.EN_ATTENTE, _j(3), None, '', 0))
        annuler_geste(self.u1, reponse.json()['geste_id'])
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.en_attente_de, relue.jour_prevu, relue.heure_debut),
                         (StatutTache.A_FAIRE, '', _j(1), datetime.time(9, 30)))

    def test_recu_avant_la_relance_ramene_a_aujourd_hui_et_s_annule(self):
        """TT-78 — la réponse arrivée en avance : la tâche ne reste pas cachée jusqu'au jour de relance."""
        tache = fabriques.tache(self.u1, jour_prevu=_j(0))
        self._post(f'taches/{tache.pk}/attendre/', {'en_attente_de': 'Lydec', 'relancer_le': _j(3).isoformat()})
        reponse = self._post(f'taches/{tache.pk}/recu/')
        relue = _relue(tache)
        self.assertEqual((reponse.status_code, relue.statut, relue.jour_prevu, relue.reports),
                         (200, StatutTache.A_FAIRE, _j(0), 0))
        annuler_geste(self.u1, reponse.json()['geste_id'])
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.en_attente_de, relue.jour_prevu),
                         (StatutTache.EN_ATTENTE, 'Lydec', _j(3)))

    def test_recu_le_jour_ou_apres_la_relance_garde_le_jour(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(-2), statut=StatutTache.EN_ATTENTE, en_attente_de='Lydec')
        self.assertEqual(self._post(f'taches/{tache.pk}/recu/').status_code, 200)
        self.assertEqual(_relue(tache).jour_prevu, _j(-2))

    def test_attendre_sans_date_garde_un_jour_deja_prevu_a_venir(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(2), heure_debut=datetime.time(9, 30))
        self.assertEqual(self._post(f'taches/{tache.pk}/attendre/', {'en_attente_de': 'Lydec'}).status_code, 200)
        relue = _relue(tache)
        self.assertEqual((relue.jour_prevu, relue.heure_debut), (_j(2), None))

    def test_attendre_pose_le_statut_et_le_texte(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(2))
        reponse = self._post(f'taches/{tache.pk}/attendre/', {'en_attente_de': 'Lydec'})
        self.assertEqual(reponse.status_code, 200)
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.en_attente_de), (StatutTache.EN_ATTENTE, 'Lydec'))
        self.assertEqual(reponse.json()['tache']['en_attente_de'], 'Lydec')

    def test_attendre_sans_texte_est_refuse_sous_son_champ(self):
        tache = fabriques.tache(self.u1)
        for corps in ({}, {'en_attente_de': '  '}):
            with self.subTest(corps=corps):
                reponse = self._post(f'taches/{tache.pk}/attendre/', corps)
                self.assertEqual((reponse.status_code, champs(reponse.json())),
                                 (400, {'en_attente_de': ['Dis de qui ou de quoi tu attends.']}))
        self.assertEqual(_relue(tache).statut, StatutTache.A_FAIRE)

    def test_recu_remet_a_faire_et_vide_le_texte(self):
        tache = fabriques.tache(self.u1, statut=StatutTache.EN_ATTENTE, en_attente_de='Lydec')
        reponse = self._post(f'taches/{tache.pk}/recu/')
        self.assertEqual(reponse.status_code, 200)
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.en_attente_de), (StatutTache.A_FAIRE, ''))

    def test_annuler_l_attente(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(2))
        geste = self._post(f'taches/{tache.pk}/attendre/', {'en_attente_de': 'Lydec'}).json()['geste_id']
        annuler_geste(self.u1, geste)
        relue = _relue(tache)
        self.assertEqual((relue.statut, relue.en_attente_de), (StatutTache.A_FAIRE, ''))

    def test_la_tache_d_un_collegue_repond_comme_inconnue(self):
        autre = fabriques.tache(self.u2)
        self.assertEqual(self._post(f'taches/{autre.pk}/attendre/', {'en_attente_de': 'x'}).status_code, 404)
        self.assertEqual(self._post(f'taches/{autre.pk}/recu/').status_code, 404)


def _rappel(tache, jour, heure='09:00'):
    return Rappel.objects.create(company=tache.company, proprietaire=tache.proprietaire, tache=tache,
                                 jour=jour, heure=datetime.time.fromisoformat(heure))


def _statuts(*rappels):
    return [Rappel.objects.get(pk=rappel.pk).statut for rappel in rappels]


class RestaurerTests(BaseApi):
    def test_restaurer_repose_les_rappels_a_venir(self):
        tache = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=tache)
        demain, sous_tache = _rappel(tache, _j(1)), _rappel(enfant, _j(2), '08:00')
        passes = _rappel(tache, _j(-1)), _rappel(tache, _j(0), '00:00')
        retire = _rappel(tache, _j(3))
        Rappel.objects.filter(pk=retire.pk).update(statut=StatutRappel.ANNULE,
                                                   updated_at=timezone.now() - datetime.timedelta(hours=1))
        self._api().delete(f'{URL}taches/{tache.pk}/')
        geste = self._post(f'taches/{tache.pk}/restaurer/').json()['geste_id']
        attente, annule = StatutRappel.EN_ATTENTE, StatutRappel.ANNULE
        self.assertEqual(_statuts(demain, sous_tache), [attente, attente])
        self.assertEqual(_statuts(*passes, retire), [annule, annule, annule])
        annuler_geste(self.u1, geste)
        self.assertEqual(_statuts(demain, sous_tache), [annule, annule])

    def test_restaurer_une_tache_supprimee_avec_ses_sous_taches(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        self._api().delete(f'{URL}taches/{parent.pk}/')
        reponse = self._post(f'taches/{parent.pk}/restaurer/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(list(reponse.json()), list(exemple('tache_ecrite')))
        self.assertFalse(_relue(parent).is_deleted or _relue(enfant).is_deleted)

    def test_restaurer_dont_le_projet_reste_supprime_revient_dans_a_trier(self):
        projet = fabriques.projet(self.u1)
        tache = fabriques.tache(self.u1, projet=projet)
        self._api().delete(f'{URL}taches/{tache.pk}/')
        projet.soft_delete(self.u1, record=False)
        reponse = self._post(f'taches/{tache.pk}/restaurer/')
        relue = _relue(tache)
        self.assertEqual((relue.is_deleted, relue.projet_id, relue.triee_le), (False, None, None))
        self.assertEqual(GesteAnnulable.objects.get(pk=reponse.json()['geste_id']).message,
                         'Restaurée dans À trier')

    def test_restaurer_une_sous_tache_dont_le_parent_reste_supprime_la_detache(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        self._api().delete(f'{URL}taches/{enfant.pk}/')
        self._api().delete(f'{URL}taches/{parent.pk}/')
        reponse = self._post(f'taches/{enfant.pk}/restaurer/')
        self.assertEqual(reponse.status_code, 200)
        self.assertIsNone(reponse.json()['tache']['parent_id'])
        self.assertEqual((_relue(enfant).is_deleted, _relue(enfant).parent_id), (False, None))

    def test_restaurer_un_parent_supprime_garde_ses_sous_taches_attachees(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        self._api().delete(f'{URL}taches/{parent.pk}/')
        self._post(f'taches/{parent.pk}/restaurer/')
        self.assertEqual((_relue(enfant).is_deleted, _relue(enfant).parent_id), (False, parent.pk))

    def test_restaurer_une_sous_tache_dont_le_parent_est_vivant_la_garde_attachee(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        self._api().delete(f'{URL}taches/{enfant.pk}/')
        self._post(f'taches/{enfant.pk}/restaurer/')
        self.assertEqual(_relue(enfant).parent_id, parent.pk)

    def test_annuler_la_suppression_d_une_sous_tache_dont_le_parent_a_ete_supprime_la_detache(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        geste = self._api().delete(f'{URL}taches/{enfant.pk}/').json()['geste_id']
        self._api().delete(f'{URL}taches/{parent.pk}/')
        annuler_geste(self.u1, geste)
        relue = _relue(enfant)
        self.assertEqual((relue.is_deleted, relue.parent_id), (False, None))
        self.assertIn(enfant.pk, [ligne['id'] for ligne in self._get('taches/').json()['results']])

    def test_une_tache_vivante_ou_d_un_collegue_repond_comme_inconnue(self):
        vivante = fabriques.tache(self.u1)
        self.assertEqual(self._post(f'taches/{vivante.pk}/restaurer/').status_code, 404)
        autre = fabriques.tache(self.u2)
        autre.soft_delete(self.u2, record=False)
        self.assertEqual(self._post(f'taches/{autre.pk}/restaurer/').status_code, 404)
        self.assertTrue(_relue(autre).is_deleted)

    def test_annuler_la_restauration_supprime_de_nouveau(self):
        tache = fabriques.tache(self.u1)
        self._api().delete(f'{URL}taches/{tache.pk}/')
        geste = self._post(f'taches/{tache.pk}/restaurer/').json()['geste_id']
        annuler_geste(self.u1, geste)
        self.assertTrue(_relue(tache).is_deleted)


# --- TCH51 : réordonner, écho de changement, rappels, règle de récurrence ---------------------------

class ReordonnerTests(BaseApi):
    def _reordonner(self, tache, corps, compte=None):
        return self._post(f'taches/{tache.pk}/reordonner/', corps, compte)

    def _ordre(self, projet):
        return list(Tache.objects.filter(projet=projet).order_by('rang_projet').values_list('pk', flat=True))

    def _trois(self):
        projet = fabriques.projet(self.u1)
        return projet, [fabriques.tache(self.u1, projet=projet) for _ in range(3)]

    def test_placer_entre_deux_voisins_et_numeroter_toute_la_liste(self):
        projet, (a, b, c) = self._trois()
        version = _relue(c).lock_version
        reponse = self._reordonner(c, {'liste': 'projet', 'avant_id': a.pk, 'apres_id': b.pk})
        self.assertEqual(reponse.status_code, 204)
        self.assertEqual(self._ordre(projet), [a.pk, c.pk, b.pk])
        rangs = list(Tache.objects.filter(projet=projet).order_by('rang_projet').values_list('rang_projet', flat=True))
        self.assertEqual(rangs, [1024, 2048, 3072])
        self.assertEqual(_relue(c).lock_version, version)

    def test_un_seul_voisin_suffit(self):
        projet, (a, b, c) = self._trois()
        self._reordonner(c, {'liste': 'projet', 'apres_id': a.pk})
        self.assertEqual(self._ordre(projet), [c.pk, a.pk, b.pk])
        self._reordonner(c, {'liste': 'projet', 'avant_id': b.pk})
        self.assertEqual(self._ordre(projet), [a.pk, b.pk, c.pk])

    def test_une_liste_du_jour_est_numerotee(self):
        jour = _j(1)
        a, b, c = (fabriques.tache(self.u1, jour_prevu=jour) for _ in range(3))
        self._reordonner(c, {'liste': 'jour', 'apres_id': a.pk})
        classes = list(Tache.objects.filter(jour_prevu=jour).order_by('rang_jour').values_list('pk', flat=True))
        self.assertEqual(classes, [c.pk, a.pk, b.pk])
        self.assertEqual(_relue(c).rang_jour, 1024)

    def test_la_liste_d_aujourdhui_est_celle_de_la_journee(self):
        """R3-007 — Alt+↓ entre une tâche du jour et une ★ GARDÉE par son échéance (prévue demain, échéance aujourd'hui)
        : les deux sont des voisines d'Aujourd'hui (`gardee_aujourdhui`), 200 — plus « Avant id : Valeur inconnue. »."""
        from testkit.time import frozen
        J = datetime.date(2026, 11, 17)
        with frozen('2026-11-17 10:00:00'):
            du_jour = fabriques.tache(self.u1, jour_prevu=J)
            par_echeance = fabriques.tache(self.u1, jour_prevu=J + datetime.timedelta(days=1), echeance=J)
            demain = fabriques.tache(self.u1, jour_prevu=J + datetime.timedelta(days=1))
            reponse = self._reordonner(du_jour, {'liste': 'jour', 'avant_id': par_echeance.pk})
            self.assertEqual(reponse.status_code, 204, reponse.content[:300])  # réordonner ne rend aucun corps
            self.assertEqual([_relue(par_echeance).rang_jour, _relue(du_jour).rang_jour], [1024, 2048])
            self.assertIsNone(_relue(demain).rang_jour)  # une tâche de demain n'est pas de la liste d'aujourd'hui
            refus = self._reordonner(du_jour, {'liste': 'jour', 'avant_id': demain.pk})
            # voisin pris dans une AUTRE liste (demain) : refus d'état, 409 au même champ
            self.assertEqual((refus.status_code, refus.json()['avant_id']), (409, ['Valeur inconnue.']))

    def test_la_liste_du_jour_demande_un_jour(self):
        tache = fabriques.tache(self.u1)
        voisin = fabriques.tache(self.u1)
        reponse = self._reordonner(tache, {'liste': 'jour', 'apres_id': voisin.pk})
        # refus d'ÉTAT de la tâche (elle n'a pas de jour) : 409, même champ (api-fuzz r2)
        self.assertEqual((reponse.status_code, reponse.json()['liste']), (409, ['Valeur inconnue.']))

    def test_un_voisin_d_un_collegue_repond_comme_inconnu(self):
        projet, (a, b, c) = self._trois()
        etranger = fabriques.tache(self.u2)
        self.assertEqual(self._reordonner(c, {'liste': 'projet', 'avant_id': etranger.pk}).status_code, 404)
        self.assertEqual(self._ordre(projet), [a.pk, b.pk, c.pk])

    def test_un_voisin_d_une_autre_liste_est_refuse(self):
        projet, (a, b, c) = self._trois()
        ailleurs = fabriques.tache(self.u1, projet=fabriques.projet(self.u1))
        reponse = self._reordonner(c, {'liste': 'projet', 'avant_id': ailleurs.pk})
        self.assertEqual((reponse.status_code, reponse.json()['avant_id']), (409, ['Valeur inconnue.']))  # état : 409

    def test_liste_inconnue_ou_sans_voisin_refusees(self):
        projet, (a, b, c) = self._trois()
        self.assertEqual(self._reordonner(c, {'liste': 'agenda', 'avant_id': a.pk}).status_code, 400)
        reponse = self._reordonner(c, {'liste': 'projet'})
        self.assertEqual((reponse.status_code, champs(reponse.json())), (400, {'avant_id': ['Requis.']}))

    def test_la_tache_d_un_collegue_repond_comme_inconnue(self):
        autre = fabriques.tache(self.u2)
        self.assertEqual(self._reordonner(autre, {'liste': 'projet', 'avant_id': autre.pk}).status_code, 404)


class ChangementApercuTests(BaseApi):
    def _apercu(self, tache, corps, **entetes):
        return self._post(f'taches/{tache.pk}/changement/apercu/', corps, **entetes)

    def test_renommer_rend_la_tache_et_l_echo_sans_rien_ecrire(self):
        tache = fabriques.tache(self.u1, titre='Devis Settat')
        reponse = self._apercu(tache, {'geste': 'renommer', 'titre': 'Devis Settat — relance'})
        self.assertEqual(reponse.status_code, 200)
        corps = reponse.json()
        modele = exemple('tache_changement')
        self.assertEqual(list(corps), list(modele))
        self.assertEqual(list(corps['tache']), list(modele['tache']))
        self.assertEqual(corps['proposition'], {'geste': 'renommer', 'avant': 'Devis Settat',
                                                'apres': 'Devis Settat — relance'})
        self.assertEqual(_relue(tache).titre, 'Devis Settat')

    def test_abandonner_et_supprimer_n_ont_pas_d_apres(self):
        tache = fabriques.tache(self.u1, titre='Devis')
        for geste in ('abandonner', 'supprimer'):
            with self.subTest(geste=geste):
                corps = self._apercu(tache, {'geste': geste}).json()
                self.assertEqual(corps['proposition'], {'geste': geste, 'avant': 'Devis', 'apres': None})
        self.assertEqual((_relue(tache).statut, _relue(tache).is_deleted), (StatutTache.A_FAIRE, False))

    def test_geste_inconnu_ou_titre_vide_refuses(self):
        tache = fabriques.tache(self.u1)
        self.assertEqual(self._apercu(tache, {'geste': 'effacer'}).status_code, 400)
        reponse = self._apercu(tache, {'geste': 'renommer', 'titre': ' '})
        self.assertEqual((reponse.status_code, list(champs(reponse.json()))), (400, ['titre']))

    def test_l_assistant_ne_lit_pas_un_titre_confidentiel(self):
        tache = fabriques.tache(self.u1, titre='Secret', confidentiel=True)
        corps = self._apercu(tache, {'geste': 'abandonner'}, **ASSISTANT).json()
        self.assertEqual(corps['proposition']['avant'], 'Tâche confidentielle')
        self.assertEqual(corps['tache']['titre'], 'Tâche confidentielle')

    def test_la_tache_d_un_collegue_repond_comme_inconnue(self):
        autre = fabriques.tache(self.u2)
        self.assertEqual(self._apercu(autre, {'geste': 'abandonner'}).status_code, 404)


class RappelsTests(BaseApi):
    def _poser(self, tache, corps, compte=None):
        return self._post(f'taches/{tache.pk}/rappels/', corps, compte)

    def test_poser_un_rappel_rend_la_tache_ecrite_et_pose_la_question_du_1er_rappel(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        reponse = self._poser(tache, {'jour': _j(1).isoformat(), 'heure': '15:00'})
        self.assertEqual(reponse.status_code, 200)
        corps = reponse.json()
        self.assertEqual(list(corps), list(exemple('tache_ecrite')))
        self.assertEqual(list(corps['rappel']), list(exemple('rappel_repeter')['rappel']))
        self.assertEqual((corps['rappel']['jour'], corps['rappel']['heure'], corps['rappel']['statut']),
                         (_j(1).isoformat(), '15:00', 'en_attente'))
        self.assertTrue(corps['question_titres'])
        self.assertEqual(Rappel.objects.filter(tache=tache, statut=StatutRappel.EN_ATTENTE).count(), 1)
        self.assertIsNotNone(corps['geste_id'])

    def test_la_question_n_est_plus_posee_apres_la_reponse(self):
        fabriques.reglages(self.u1, titres_notifications_demande_le=timezone.now())
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        corps = self._poser(tache, {'jour': _j(1).isoformat(), 'heure': '15:00'}).json()
        self.assertFalse(corps['question_titres'])

    def test_un_rappel_ancre_suit_l_echeance(self):
        tache = fabriques.tache(self.u1, echeance=_j(4))
        corps = self._poser(tache, {'ancre': 'echeance', 'decalage_jours': -1, 'heure': '18:00'}).json()
        self.assertEqual((corps['rappel']['jour'], corps['rappel']['ancre'], corps['rappel']['decalage_jours']),
                         (_j(3).isoformat(), 'echeance', -1))

    def test_une_ancre_sans_date_est_refusee(self):
        tache = fabriques.tache(self.u1)
        reponse = self._poser(tache, {'ancre': 'echeance', 'decalage_jours': -1, 'heure': '18:00'})
        # la date n'est pas posée sur la tâche : état, 409 (même champ, + detail/code des 409 du module)
        self.assertEqual((reponse.status_code, list(champs(reponse.json()))), (409, ['ancre', 'detail', 'code']))

    def test_cinq_rappels_au_plus_par_tache(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        for heure in range(8, 13):
            reponse = self._poser(tache, {'jour': _j(1).isoformat(), 'heure': f'{heure:02d}:00'})
            self.assertEqual(reponse.status_code, 200)
        reponse = self._poser(tache, {'jour': _j(1).isoformat(), 'heure': '14:00'})
        self.assertEqual((reponse.status_code, reponse.json()['rappel']),
                         (409, ['5 rappels au plus par tâche.']))  # état : 409

    def test_heure_requise_et_lisible(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        self.assertEqual(champs(self._poser(tache, {'jour': _j(1).isoformat()}).json()), {'heure': ['Requis.']})
        reponse = self._poser(tache, {'jour': _j(1).isoformat(), 'heure': 'midi'})
        self.assertEqual(champs(reponse.json()), {'heure': ['Heure attendue (HH:MM).']})

    def test_une_tache_close_ou_d_un_collegue_est_refusee(self):
        close = fabriques.tache(self.u1, statut=StatutTache.FAIT, fait_le=timezone.now())
        self.assertEqual(self._poser(close, {'jour': _j(1).isoformat(), 'heure': '09:00'}).status_code, 409)  # close
        autre = fabriques.tache(self.u2)
        self.assertEqual(self._poser(autre, {'jour': _j(1).isoformat(), 'heure': '09:00'}).status_code, 404)
        self.assertEqual(Rappel.objects.count(), 0)

    def test_annuler_la_pose_retire_le_rappel(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        geste = self._poser(tache, {'jour': _j(1).isoformat(), 'heure': '15:00'}).json()['geste_id']
        annuler_geste(self.u1, geste)
        self.assertFalse(Rappel.objects.filter(tache=tache, statut=StatutRappel.EN_ATTENTE).exists())


class RappelRetirerEtRepeterTests(BaseApi):
    def _rappel(self, compte=None, **champs):
        compte = compte or self.u1
        tache = fabriques.tache(compte, jour_prevu=_j(1))
        champs.setdefault('jour', _j(1))
        champs.setdefault('heure', datetime.time(15, 0))
        return Rappel.objects.create(company=compte.company, proprietaire=compte, tache=tache, **champs)

    def test_retirer_annule_le_rappel_et_rend_son_geste(self):
        rappel = self._rappel()
        reponse = self._api().delete(f'{URL}rappels/{rappel.pk}/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(list(reponse.json()), ['geste_id'])
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)
        annuler_geste(self.u1, reponse.json()['geste_id'])
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.EN_ATTENTE)

    def test_retirer_deux_fois_est_sans_effet(self):
        rappel = self._rappel()
        self._api().delete(f'{URL}rappels/{rappel.pk}/')
        second = self._api().delete(f'{URL}rappels/{rappel.pk}/')
        self.assertEqual((second.status_code, second.json()), (200, {'geste_id': None}))

    def test_le_rappel_d_un_collegue_repond_comme_inconnu(self):
        rappel = self._rappel(self.u2)
        self.assertEqual(self._api().delete(f'{URL}rappels/{rappel.pk}/').status_code, 404)
        self.assertEqual(self._post(f'rappels/{rappel.pk}/repeter/', {'dans_minutes': 10}).status_code, 404)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.EN_ATTENTE)

    def test_repeter_dans_minutes_cree_un_nouveau_rappel(self):
        rappel = self._rappel()
        reponse = self._post(f'rappels/{rappel.pk}/repeter/', {'dans_minutes': 60})
        self.assertEqual(reponse.status_code, 200)
        corps = reponse.json()
        modele = exemple('rappel_repeter')
        self.assertEqual(list(corps), list(modele))
        self.assertEqual(list(corps['rappel']), list(modele['rappel']))
        neuf = Rappel.objects.get(pk=corps['rappel']['id'])
        self.assertEqual((neuf.tache_id, neuf.source, neuf.statut), (rappel.tache_id, 'repetition', 'en_attente'))
        self.assertNotEqual(neuf.pk, rappel.pk)
        self.assertIsNotNone(corps['geste_id'])

    def test_repeter_a_un_jour_et_une_heure(self):
        rappel = self._rappel()
        corps = self._post(f'rappels/{rappel.pk}/repeter/', {'jour': _j(2).isoformat(), 'heure': '09:00'}).json()
        self.assertEqual((corps['rappel']['jour'], corps['rappel']['heure']), (_j(2).isoformat(), '09:00'))

    def test_repeter_sans_rien_est_refuse(self):
        rappel = self._rappel()
        reponse = self._post(f'rappels/{rappel.pk}/repeter/', {})
        self.assertEqual((reponse.status_code, champs(reponse.json())), (400, {'dans_minutes': ['Requis.']}))

    # --- TT-71 : un rappel « insistant » --------------------------------------------------------

    def _insister(self, rappel, valeur=True):
        return self._post(f'rappels/{rappel.pk}/repeter/', {'insister': valeur})

    def _attente(self, tache):
        lignes = Rappel.objects.filter(tache=tache, statut=StatutRappel.EN_ATTENTE).order_by('jour', 'heure')
        return [(r.jour, r.heure.strftime('%H:%M'), r.ancre, r.decalage_jours) for r in lignes]

    def test_insister_pose_deux_rappels_a_dix_et_vingt_minutes(self):
        rappel = self._rappel(ancre='jour_prevu')
        reponse = self._insister(rappel)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()['rappel']['id'], rappel.pk)
        attendu = [(_j(1), h, 'jour_prevu', 0) for h in ('15:00', '15:10', '15:20')]
        self.assertEqual(self._attente(rappel.tache), attendu)
        again = self._insister(rappel)
        self.assertEqual((again.status_code, again.json()['geste_id']), (200, None))
        self.assertEqual(self._attente(rappel.tache), attendu)
        annuler_geste(self.u1, reponse.json()['geste_id'])
        self.assertEqual(self._attente(rappel.tache), attendu[:1])

    def test_insister_passe_minuit(self):
        rappel = self._rappel(heure=datetime.time(23, 45), ancre='jour_prevu')
        self.assertEqual(self._insister(rappel).status_code, 200)
        self.assertEqual(self._attente(rappel.tache)[1:], [
            (_j(1), '23:55', 'jour_prevu', 0), (_j(2), '00:05', 'jour_prevu', 1)])

    def test_ne_plus_insister_retire_les_deux_suivants(self):
        rappel = self._rappel()
        self._insister(rappel)
        reponse = self._insister(rappel, False)
        self.assertIsNotNone(reponse.json()['geste_id'])
        self.assertEqual(self._attente(rappel.tache), [(_j(1), '15:00', '', 0)])

    def test_retirer_un_rappel_insistant_retire_les_suivants(self):
        rappel = self._rappel()
        self._insister(rappel)
        geste = self._api().delete(f'{URL}rappels/{rappel.pk}/').json()['geste_id']
        self.assertEqual(self._attente(rappel.tache), [])
        annuler_geste(self.u1, geste)
        self.assertEqual(len(self._attente(rappel.tache)), 3)

    def test_insister_respecte_le_plafond_par_tache(self):
        rappel = self._rappel()
        for h in (9, 10, 11):
            Rappel.objects.create(company=self.u1.company, proprietaire=self.u1, tache=rappel.tache,
                                  jour=_j(1), heure=datetime.time(h, 0))
        reponse = self._insister(rappel)
        self.assertEqual((reponse.status_code, champs(reponse.json())['rappel']),
                         (409, ['5 rappels au plus par tâche.']))
        self.assertEqual(len(self._attente(rappel.tache)), 4)

    def test_insister_respecte_le_plafond_par_compte(self):
        rappel = self._rappel()
        with mock.patch('apps.taches.services.rappels.MAX_PAR_COMPTE', 2):
            reponse = self._insister(rappel)
        self.assertEqual((reponse.status_code, champs(reponse.json())['rappel']),
                         (409, ['2 rappels en attente au plus.']))
        self.assertEqual(len(self._attente(rappel.tache)), 1)

    def test_une_tache_reportee_n_insiste_plus(self):
        rappel = self._rappel()
        self._insister(rappel)
        resultat = planifier(rappel.tache, acteur=self.u1, jour_prevu=_j(3))
        self.assertEqual(self._attente(rappel.tache), [(_j(1), '15:00', '', 0)])
        annuler_geste(self.u1, resultat.geste.pk)
        self.assertEqual(len(self._attente(rappel.tache)), 3)

    def test_un_rappel_ancre_reporte_deplace_les_trois(self):
        rappel = self._rappel(ancre='jour_prevu')
        self._insister(rappel)
        planifier(rappel.tache, acteur=self.u1, jour_prevu=_j(3))
        self.assertEqual(self._attente(rappel.tache), [
            (_j(3), h, 'jour_prevu', 0) for h in ('15:00', '15:10', '15:20')])


class RegleDeRecurrenceTests(BaseApi):
    def _regle(self, **champs):
        regle = _serie_hebdo(self.u1, **champs)
        return regle, _occurrence(self.u1, regle, _j(1))

    def _patch(self, regle, corps, compte=None):
        return self._api(compte).patch(f'{URL}recurrences/{regle.pk}/', corps, format='json')

    def test_modifier_la_regle_rend_la_tache_ecrite_et_son_libelle(self):
        regle, tache = self._regle()
        reponse = self._patch(regle, {'intervalle': 2})
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(list(reponse.json()), list(exemple('tache_ecrite')))
        regle.refresh_from_db()
        self.assertEqual(regle.intervalle, 2)
        self.assertEqual(reponse.json()['tache']['recurrence']['libelle'], 'toutes les 2 semaines le lundi')
        self.assertEqual((_relue(tache).jour_prevu, reponse.json()['tache']['id']), (_j(1), tache.pk))

    def test_arreter_la_serie(self):
        regle, tache = self._regle()
        self._patch(regle, {'actif': False})
        regle.refresh_from_db()
        self.assertFalse(regle.actif)
        corps = self._post(f'taches/{tache.pk}/terminer/').json()
        self.assertIsNone(corps['suivante'])

    def test_cocher_une_occurrence_quand_la_serie_en_a_deja_une_autre_ouverte(self):
        """La série porte DEUX occurrences ouvertes (donnée d'avant l'invariant 5, ou née ailleurs) : cocher l'une
        réussit (200, faite) sans faire naître une 3e — `creation._regle_existante` refuserait (409 d'état) et la
        coche entière tomberait ; l'autre occurrence reste la seule ouverte de la série."""
        regle, tache = self._regle()
        autre = _occurrence(self.u1, regle, _j(8))
        reponse = self._post(f'taches/{tache.pk}/terminer/')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertIsNone(reponse.json()['suivante'])
        self.assertEqual(_relue(tache).statut, StatutTache.FAIT)
        ouvertes = Tache.objects.filter(recurrence=regle, statut__in=('a_faire', 'en_attente'))
        self.assertEqual(list(ouvertes.values_list('pk', flat=True)), [autre.pk])

    def test_appliquer_a_l_ouverte_recale_sans_report(self):
        regle = _serie_hebdo(self.u1)
        retard = _occurrence(self.u1, regle, _j(-3))
        reponse = self._patch(regle, {'jours_semaine': '0100000', 'appliquer_a_l_ouverte': True})
        self.assertEqual(reponse.status_code, 200)
        regle.refresh_from_db()
        attendu = prochaine_occurrence(regle, _j(-1), _j(-1))
        relue = _relue(retard)
        self.assertEqual((relue.jour_prevu, relue.occurrence_du, relue.reports), (attendu, attendu, 0))
        self.assertGreaterEqual(attendu, _j(0))

    def test_sans_appliquer_l_ouverte_ne_bouge_pas(self):
        regle = _serie_hebdo(self.u1)
        retard = _occurrence(self.u1, regle, _j(-3))
        self._patch(regle, {'jours_semaine': '0100000'})
        self.assertEqual(_relue(retard).jour_prevu, _j(-3))

    def test_la_derniere_occurrence_faite_ou_sautee_ferme_la_serie(self):
        for geste in ('terminer', 'sauter'):
            with self.subTest(geste=geste):
                regle = _serie_hebdo(self.u1, date_fin=_j(3), frequence='quotidien')
                tache = _occurrence(self.u1, regle, _j(3))
                corps = self._post(f'taches/{tache.pk}/{geste}/').json()
                regle.refresh_from_db()
                self.assertEqual((corps['suivante'], regle.actif), (None, False))
                self.assertFalse(Tache.objects.filter(recurrence=regle, statut=StatutTache.A_FAIRE).exists())

    def test_sauter_ne_touche_ni_la_regle_ni_les_occurrences_passees(self):
        regle = _serie_hebdo(self.u1, frequence='quotidien')
        hier = _occurrence(self.u1, regle, _j(-1), statut=StatutTache.FAIT, fait_le=timezone.now())
        tache = _occurrence(self.u1, regle, _j(0))
        corps = self._post(f'taches/{tache.pk}/sauter/').json()
        regle.refresh_from_db()
        self.assertEqual((regle.actif, regle.frequence, regle.date_debut), (True, 'quotidien', _j(-7)))
        self.assertEqual((_relue(hier).statut, corps['suivante']['jour_prevu']), (StatutTache.FAIT, _j(1).isoformat()))

    def test_celle_ci_seule_deplacer_ne_change_pas_la_serie(self):
        """« Celle-ci seulement » : la déplacer d'un jour ne décale pas les suivantes."""
        regle = _serie_hebdo(self.u1, frequence='quotidien', intervalle=7, date_debut=_j(0))
        tache = _occurrence(self.u1, regle, _j(0))
        self._post(f'taches/{tache.pk}/planifier/',
                   {'jour_prevu': _j(2).isoformat(), 'lock_version': _relue(tache).lock_version})
        self.assertEqual((_relue(tache).jour_prevu, _relue(tache).occurrence_du), (_j(2), _j(0)))
        suivante = self._post(f'taches/{tache.pk}/terminer/').json()['suivante']
        self.assertEqual(suivante['jour_prevu'], _j(7).isoformat())

    def test_toutes_les_suivantes_la_regle_change_sans_l_ouverte(self):
        regle = _serie_hebdo(self.u1, frequence='quotidien', intervalle=7, date_debut=_j(0))
        tache = _occurrence(self.u1, regle, _j(0))
        self._patch(regle, {'intervalle': 3})
        self.assertEqual(_relue(tache).jour_prevu, _j(0))
        suivante = self._post(f'taches/{tache.pk}/terminer/').json()['suivante']
        self.assertEqual(suivante['jour_prevu'], _j(3).isoformat())

    def test_arretee_la_tache_ne_dit_plus_qu_elle_se_repete_et_la_serie_reprend(self):
        regle, tache = self._regle()
        self.assertTrue(self._get(f'taches/{tache.pk}/').json()['recurrente'])
        self._patch(regle, {'actif': False})
        fiche = self._get(f'taches/{tache.pk}/').json()
        self.assertEqual((fiche['recurrente'], fiche['recurrence']['actif']), (False, False))
        reponse = self._patch(regle, {'actif': True, 'frequence': 'quotidien', 'jours_semaine': '0000000'})
        self.assertTrue(reponse.json()['tache']['recurrente'])
        self.assertIsNotNone(self._post(f'taches/{tache.pk}/terminer/').json()['suivante'])

    def test_passer_du_dernier_vendredi_a_une_date_du_mois(self):
        """La fiche remet à zéro ce que le choix ne dit pas : sinon le rang l'emporterait sur le quantième."""
        regle, _tache = self._regle(frequence='mensuel', jours_semaine='0000100', rang_dans_mois=-1)
        reponse = self._patch(regle, {'frequence': 'mensuel', 'intervalle': 1, 'jour_du_mois': 5,
                                      'jours_semaine': '0000000', 'rang_dans_mois': None})
        self.assertEqual(reponse.json()['tache']['recurrence']['libelle'], 'chaque mois le 5')

    def test_la_phrase_avec_une_fin_cree_une_serie_qui_finit(self):
        fin = _j(20)
        texte = f"Arroser chaque jour jusqu'au {fin:%d/%m/%Y}"
        lignes = self._post('saisie-rapide/', {'texte': texte, 'apercu': True}).json()['lignes']
        reponse = self._post('saisie-rapide/', {'apercu': False, 'lignes': [
            {'index': 0, 'client_id': 'serie-fin:0', 'titre': lignes[0]['titre'], **lignes[0]['champs']}]})
        self.assertEqual(reponse.status_code, 201, reponse.content[:400])
        tache = Tache.objects.get(titre='Arroser')
        self.assertEqual((tache.jour_prevu, tache.recurrence.date_fin), (_j(0), fin))

    def test_pt14_trois_fois_puis_la_serie_s_arrete(self):
        ligne = {'index': 0, 'client_id': 'trois:0', 'titre': 'Arroser', 'recurrence': {
            'frequence': 'quotidien', 'intervalle': 1, 'fin_apres': 3}}
        reponse = self._post('saisie-rapide/', {'apercu': False, 'lignes': [ligne]})
        self.assertEqual(reponse.status_code, 201, reponse.content[:400])
        premiere = Tache.objects.get(titre='Arroser')
        self.assertEqual(self._get(f'taches/{premiere.pk}/').json()['recurrence']['libelle'], 'chaque jour, 3 fois')
        deuxieme = self._post(f'taches/{premiere.pk}/terminer/').json()['suivante']['id']
        # rouvrir puis refermer ne consomme pas une fois de plus
        self._post(f'taches/{premiere.pk}/rouvrir/')
        self.assertFalse(Tache.objects.filter(pk=deuxieme).exists())
        deuxieme = self._post(f'taches/{premiere.pk}/terminer/').json()['suivante']['id']
        troisieme = self._post(f'taches/{deuxieme}/sauter/').json()['suivante']['id']  # sautée : elle compte
        self.assertIsNone(self._post(f'taches/{troisieme}/terminer/').json()['suivante'])
        self.assertEqual(Tache.objects.filter(titre='Arroser').count(), 3)
        premiere.recurrence.refresh_from_db()
        self.assertFalse(premiere.recurrence.actif)

    def test_pt14_n_fois_se_compte_depuis_le_depart_de_la_regle(self):
        """« 2 fois » posé dans la fiche sur une vieille série : à partir de celle-ci."""
        regle, tache = self._regle()
        for recul in (7, 14, 21):
            _occurrence(self.u1, regle, tache.occurrence_du - datetime.timedelta(days=recul), statut='fait')
        self._patch(regle, {'fin_apres': 2, 'date_debut': tache.occurrence_du.isoformat()})
        suivante = self._post(f'taches/{tache.pk}/terminer/').json()['suivante']
        self.assertIsNotNone(suivante)
        self.assertIsNone(self._post(f"taches/{suivante['id']}/terminer/").json()['suivante'])

    def test_valeurs_refusees_sous_leur_champ(self):
        regle, _tache = self._regle()
        for corps, champ in (({'fin_apres': 0}, 'fin_apres'), ({'fin_apres': 1000}, 'fin_apres'),
                             ({'frequence': 'toutes'}, 'frequence'), ({'intervalle': 0}, 'intervalle'),
                             ({'intervalle': 100}, 'intervalle'), ({'jours_semaine': 'abc'}, 'jours_semaine'),
                             ({'mode': 'jamais'}, 'mode'), ({'rang_dans_mois': 7}, 'rang_dans_mois'),
                             ({'jour_du_mois': 40}, 'jour_du_mois')):
            with self.subTest(corps=corps):
                reponse = self._patch(regle, corps)
                self.assertEqual((reponse.status_code, list(champs(reponse.json()))), (400, [champ]))

    def test_la_fin_ne_precede_pas_le_debut(self):
        regle, _tache = self._regle()
        reponse = self._patch(regle, {'date_fin': (regle.date_debut - datetime.timedelta(days=1)).isoformat()})
        self.assertEqual((reponse.status_code, reponse.json()['date_fin']),
                         (409, ['La date de fin précède la date de début.']))  # état : 409

    def test_la_regle_d_un_collegue_repond_comme_inconnue(self):
        regle = _serie_hebdo(self.u2)
        _occurrence(self.u2, regle, _j(1))
        self.assertEqual(self._patch(regle, {'intervalle': 3}).status_code, 404)
        regle.refresh_from_db()
        self.assertEqual(regle.intervalle, 1)

    def test_la_fiche_porte_le_libelle_de_la_regle(self):
        _regle, tache = self._regle()
        corps = self._get(f'taches/{tache.pk}/').json()
        self.assertEqual(corps['recurrence']['libelle'], 'chaque lundi')
        self.assertEqual(corps['recurrence']['libelle'],
                         exemple('tache_recurrente_ecrite')['suivante']['recurrence']['libelle'])

    def test_patch_de_la_tache_cree_une_regle(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(2))
        corps = {'recurrence': {'frequence': 'quotidien'}, 'lock_version': _relue(tache).lock_version}
        reponse = self._api().patch(f'{URL}taches/{tache.pk}/', corps, format='json')
        self.assertEqual(reponse.status_code, 200)
        corps = reponse.json()['tache']
        self.assertEqual((corps['recurrente'], corps['recurrence']['libelle'], corps['routine']),
                         (True, 'chaque jour', True))
        relue = _relue(tache)
        self.assertEqual((relue.occurrence_du, relue.recurrence.proprietaire), (_j(2), self.u1))

    def test_patch_de_la_tache_sans_frequence_est_refuse_et_null_detache(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(2))
        corps = {'recurrence': {'intervalle': 2}, 'lock_version': _relue(tache).lock_version}
        reponse = self._api().patch(f'{URL}taches/{tache.pk}/', corps, format='json')
        self.assertEqual((reponse.status_code, reponse.json()['recurrence']),
                         (409, {'frequence': ['Requis.']}))  # état : 409
        regle, serie = self._regle()
        self._api().patch(f'{URL}taches/{serie.pk}/', {'recurrence': None, 'lock_version': _relue(serie).lock_version},
                          format='json')
        relue = _relue(serie)
        self.assertEqual((relue.recurrence_id, relue.occurrence_du), (None, None))


FAITE_AILLEURS = 'Déjà faite sur un autre écran.'
ABANDONNEE_AILLEURS = 'Déjà abandonnée sur un autre écran.'


class DeuxEcransTests(BaseApi):
    """Deux écrans du même compte : le premier geste passe, le second part d'un écran PÉRIMÉ. Rien
    n'est écrasé en silence : refus dit (409 `deja_close`) ou sans effet, avec un avertissement."""

    def _premier(self, geste, champs_tache=None):
        """Une tâche ouverte, l'état que l'écran garde, puis `geste` fait sur l'autre écran."""
        tache = fabriques.tache(self.u1, **{'jour_prevu': _j(), **(champs_tache or {})})
        vu = tache.lock_version
        if geste == 'fait':
            reponse = self._post(f'taches/{tache.pk}/terminer/')
        elif geste == 'abandonner':
            reponse = self._post(f'taches/{tache.pk}/trancher/', {'choix': 'abandonner'})
        elif geste == 'supprimer':
            reponse = self._api().delete(URL + f'taches/{tache.pk}/')
        elif geste == 'reporter':
            reponse = self._post(f'taches/{tache.pk}/planifier/',
                                 {'jour_prevu': _j(3).isoformat(), 'lock_version': vu})
        elif geste == 'modifier':
            reponse = self._api().patch(URL + f'taches/{tache.pk}/', {'titre': 'Neuf', 'lock_version': vu},
                                        format='json')
        elif geste == 'attendre':
            reponse = self._post(f'taches/{tache.pk}/attendre/',
                                 {'en_attente_de': 'Karim', 'relancer_le': _j(2).isoformat()})
        elif geste == 'recu':
            reponse = self._post(f'taches/{tache.pk}/recu/')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return tache, vu

    def _seconds(self, tache, vu):
        """Les gestes de l'écran périmé, avec l'état qu'il croyait (`vu`)."""
        pk, demain = tache.pk, _j(1).isoformat()
        return {
            'planifier': lambda: self._post(f'taches/{pk}/planifier/', {'jour_prevu': demain, 'lock_version': vu}),
            'modifier': lambda: self._api().patch(URL + f'taches/{pk}/', {'titre': 'Périmé', 'lock_version': vu},
                                                  format='json'),
            'fait': lambda: self._post(f'taches/{pk}/terminer/'),
            'attendre': lambda: self._post(f'taches/{pk}/attendre/', {
                'en_attente_de': 'Sara', 'relancer_le': demain, 'lock_version': vu}),
            'trancher_jour': lambda: self._post(f'taches/{pk}/trancher/',
                                                {'choix': 'jour', 'jour': demain, 'lock_version': vu}),
            'abandonner': lambda: self._post(f'taches/{pk}/trancher/', {'choix': 'abandonner', 'lock_version': vu}),
        }

    def _photo(self, tache):
        t = _relue(tache)
        return (t.statut, t.fait_le, t.annule_le, t.jour_prevu, t.titre, t.en_attente_de)

    def test_sur_une_tache_close_ailleurs_tout_geste_perime_est_refuse(self):
        for premier, phrase in (('fait', FAITE_AILLEURS), ('abandonner', ABANDONNEE_AILLEURS)):
            for second in ('planifier', 'modifier', 'attendre', 'trancher_jour', 'abandonner', 'fait'):
                if second == ('fait' if premier == 'fait' else 'abandonner'):
                    continue  # le même geste : sans effet (test suivant)
                with self.subTest(premier=premier, second=second):
                    tache, vu = self._premier(premier)
                    avant = self._photo(tache)
                    reponse = self._seconds(tache, vu)[second]()
                    self.assertEqual(reponse.status_code, 409, reponse.content)
                    self.assertEqual(reponse.json()['detail'], phrase)
                    self.assertEqual(reponse.json()['code'], 'deja_close')
                    self.assertEqual(self._photo(tache), avant)

    def test_le_meme_geste_deux_fois_ne_change_rien_et_le_dit(self):
        for geste, phrase in (('fait', FAITE_AILLEURS), ('abandonner', ABANDONNEE_AILLEURS)):
            with self.subTest(geste=geste):
                tache, vu = self._premier(geste)
                avant = self._photo(tache)
                reponse = self._seconds(tache, vu)[geste]()
                self.assertEqual(reponse.status_code, 200, reponse.content)
                self.assertEqual(reponse.json()['avertissements'], [{'code': 'deja_close', 'message': phrase}])
                self.assertIsNone(reponse.json()['geste_id'])
                self.assertEqual(self._photo(tache), avant)

    def test_sauter_et_recu_sur_une_tache_close_le_disent(self):
        regle = RegleRecurrence.objects.create(
            company=self.u1.company, proprietaire=self.u1, frequence='jour', date_debut=_j())
        for chemin in ('sauter', 'recu'):
            with self.subTest(chemin=chemin):
                tache, _ = self._premier('fait', {'recurrence': regle, 'occurrence_du': _j()}
                                         if chemin == 'sauter' else None)
                avant = self._photo(tache)
                reponse = self._post(f'taches/{tache.pk}/{chemin}/')
                self.assertEqual(reponse.status_code, 200, reponse.content)
                self.assertEqual(reponse.json()['avertissements'], [{'code': 'deja_close', 'message': FAITE_AILLEURS}])
                self.assertEqual(self._photo(tache), avant)

    def test_un_ecran_a_jour_peut_abandonner_une_tache_faite(self):
        tache, _ = self._premier('fait')
        reponse = self._post(f'taches/{tache.pk}/trancher/',
                             {'choix': 'abandonner', 'lock_version': _relue(tache).lock_version})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(_relue(tache).statut, StatutTache.ANNULE)

    def test_sur_une_tache_ouverte_changee_ailleurs_rien_n_est_ecrase(self):
        for premier in ('reporter', 'modifier'):
            for second in ('planifier', 'modifier', 'attendre', 'trancher_jour', 'abandonner'):
                with self.subTest(premier=premier, second=second):
                    tache, vu = self._premier(premier)
                    avant = self._photo(tache)
                    reponse = self._seconds(tache, vu)[second]()
                    self.assertEqual(reponse.status_code, 409, reponse.content)
                    self.assertEqual(reponse.json()['code'], 'conflit_version')
                    self.assertEqual(self._photo(tache), avant)

    def test_fait_apres_un_report_une_modification_une_attente_passe_et_garde_tout(self):
        for premier in ('reporter', 'modifier', 'attendre', 'recu'):
            with self.subTest(premier=premier):
                tache, vu = self._premier(premier)
                avant = _relue(tache)
                self.assertEqual(self._seconds(tache, vu)['fait']().status_code, 200)
                apres = _relue(tache)
                self.assertEqual((apres.statut, apres.jour_prevu, apres.titre),
                                 (StatutTache.FAIT, avant.jour_prevu, avant.titre))

    def test_sur_une_tache_supprimee_ailleurs_tout_geste_repond_introuvable(self):
        for second in ('planifier', 'modifier', 'fait', 'attendre', 'trancher_jour', 'abandonner'):
            with self.subTest(second=second):
                tache, vu = self._premier('supprimer')
                self.assertEqual(self._seconds(tache, vu)[second]().status_code, 404)
                self.assertTrue(_relue(tache).is_deleted)

    def test_insister_et_repeter_sur_une_tache_close_ailleurs_sont_refuses(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(1))
        rappel = Rappel.objects.create(company=self.u1.company, proprietaire=self.u1, tache=tache,
                                       jour=_j(1), heure=datetime.time(9, 0))
        self._post(f'taches/{tache.pk}/terminer/')
        for corps in ({'insister': True}, {'dans_minutes': 60}):
            with self.subTest(corps=corps):
                reponse = self._post(f'rappels/{rappel.pk}/repeter/', corps)
                self.assertIn(reponse.status_code, (404, 409), reponse.content)
        self.assertFalse(Rappel.objects.filter(tache=tache, statut=StatutRappel.EN_ATTENTE).exists())

    def test_un_lot_dit_la_ligne_changee_et_passe_les_autres(self):
        autre = fabriques.tache(self.u1, jour_prevu=_j())
        for premier, raison in (('reporter', 'modifiee'), ('modifier', 'modifiee'), ('fait', 'close'),
                                ('abandonner', 'close'), ('supprimer', 'introuvable')):
            with self.subTest(premier=premier):
                tache, vu = self._premier(premier)
                avant = self._photo(tache) if premier != 'supprimer' else None
                reponse = self._post('taches/lot/', {
                    'ids': [tache.pk, autre.pk], 'action': 'planifier',
                    'valeurs': {'jour_prevu': _j(5).isoformat()},
                    'versions': {str(tache.pk): vu, str(autre.pk): _relue(autre).lock_version}})
                self.assertEqual(reponse.status_code, 200, reponse.content)
                self.assertEqual(reponse.json()['appliquees'], [autre.pk])
                self.assertEqual(reponse.json()['versions'], {str(autre.pk): _relue(autre).lock_version})
                self.assertEqual(reponse.json()['refusees'], [{'id': tache.pk, 'raison': raison}])
                if avant:
                    self.assertEqual(self._photo(tache), avant)

    def test_un_lot_sans_versions_ne_termine_pas_une_tache_abandonnee(self):
        tache, _ = self._premier('abandonner')
        avant = self._photo(tache)
        reponse = self._post('taches/lot/', {'ids': [tache.pk], 'action': 'terminer'})
        self.assertEqual(reponse.json()['refusees'], [{'id': tache.pk, 'raison': 'close'}], reponse.content)
        self.assertEqual(self._photo(tache), avant)


class DeuxConnexionsTests(TransactionTestCase):
    """« Fait » et « Reporter » au même instant, sur deux connexions : le verrou de ligne les met en file."""

    def test_fait_et_reporter_en_meme_temps(self):
        u1 = fabriques.compte(fabriques.societe('a'), nom='u1')
        for tour in range(4):
            with self.subTest(tour=tour):
                tache = fabriques.tache(u1, jour_prevu=_j())
                depart, codes = threading.Barrier(2), {}

                def jouer(nom, chemin, corps):
                    api = APIClient()
                    api.force_authenticate(u1)
                    try:
                        depart.wait(timeout=10)
                        codes[nom] = api.post(URL + chemin, corps, format='json').status_code
                    finally:
                        connection.close()

                fils = [threading.Thread(target=jouer, args=('fait', f'taches/{tache.pk}/terminer/', {})),
                        threading.Thread(target=jouer, args=('reporter', f'taches/{tache.pk}/planifier/', {
                            'jour_prevu': _j(4).isoformat(), 'lock_version': tache.lock_version}))]
                for fil in fils:
                    fil.start()
                for fil in fils:
                    fil.join(timeout=30)
                t = _relue(tache)
                self.assertEqual(t.statut, StatutTache.FAIT)
                self.assertEqual(codes['fait'], 200)
                # Reporter passe AVANT Fait (200, la date reste) ou APRÈS (409, la date d'origine reste).
                attendu = {200: _j(4), 409: _j()}
                self.assertEqual(t.jour_prevu, attendu[codes['reporter']])
