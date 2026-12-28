"""Chantiers L5, lot 4 : ce que la fiche attendait encore du serveur. Chaque
clé est lue par la ROUTE. Nouveau fichier car : ``tests_carte_chantier.py`` et
``tests_prochaine_action.py`` dépassent déjà mille lignes."""
import datetime
import json
from pathlib import Path
from unittest import mock

from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.crm.models import Lead
from apps.installations import carte_chantier
from apps.installations.models import DocumentProjet, Installation, Reserve
from apps.installations.tests_argent_chantier import ArgentChantierTests, _auth
from apps.installations.tests_carte_chantier import BASE, CarteChantierTests

CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_pret_a_poser.json').read_text(encoding='utf-8'))
EXEMPLES = ('exemple', 'exemple_technicien_sans_ventes', 'exemple_vide',
            'exemple_client_a_confirmer')


class FicheLot4Tests(TestCase):
    setUp = CarteChantierTests.setUp
    _chantier = CarteChantierTests._chantier
    _liste = CarteChantierTests._liste

    def _fiche(self, inst, suite=''):
        r = self.api.get(f'{BASE}{inst.pk}/{suite}')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    # ── point 1 : la fiche dit les mêmes faits que le tableau ─────────────
    def _muet(self, jours):
        """Un chantier dont le client est sans nouvelle depuis ``jours``."""
        inst = self._chantier(bom=False)
        Installation.objects.filter(pk=inst.pk).update(
            lead=Lead.objects.create(company=self.company, nom='Client muet'),
            date_creation=timezone.now() - datetime.timedelta(days=jours))
        return inst

    def _reserve(self, inst, **champs):
        return Reserve.objects.create(
            company=self.company, installation=inst, origine='reception',
            description='Goulotte à reprendre', **champs)

    def test_reserves_et_sans_nouvelle_egaux_au_tableau(self):
        """ROUGE sans la correction : les deux clés étaient absentes du détail."""
        muet, calme = self._muet(9), self._chantier()
        self._reserve(muet)
        self._reserve(muet)
        liste = self._liste()
        for inst, attendu in ((muet, (2, 9)), (calme, (0, None))):
            fiche = self._fiche(inst)
            for lu in (fiche, liste[inst.pk]):
                self.assertEqual(
                    (lu['reserves_ouvertes'], lu['sans_nouvelle_jours']), attendu)
            self.assertEqual(fiche['etat_fiche'], liste[inst.pk]['etat_carte'])
            self.assertNotIn('etat_carte', fiche)  # reste une clé de la liste
            self.assertNotIn('equipements_parc', liste[inst.pk])  # clé du détail
        for exemple in EXEMPLES:
            self.assertLessEqual({'reserves_ouvertes', 'sans_nouvelle_jours'},
                                 set(CONTRAT[exemple]), exemple)

    def test_reponse_d_une_ecriture_sert_les_memes_faits(self):
        inst = self._chantier()
        self._reserve(inst)
        r = self.api.patch(f'{BASE}{inst.pk}/', {'notes': 'relu'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['reserves_ouvertes'], r.data['sans_nouvelle_jours']), (1, None))

    # ── point 5 : les mots de la maquette ─────────────────────────────────
    def test_reserve_ajoutee_sans_le_nom_interne_de_son_origine(self):
        """ROUGE sans la correction : « Réserve ajoutée (Recette) : … »."""
        inst = self._chantier(statut=Installation.Statut.INSTALLE)
        for bloquante, attendu in ((False, 'Réserve ajoutée : Goulotte à refixer'),
                                   (True, 'Réserve bloquante ajoutée : Goulotte à refixer')):
            r = self.api.post(f'{BASE}{inst.pk}/reserves/', {
                'description': 'Goulotte à refixer', 'origine': 'recette',
                'bloquante': bloquante}, format='json')
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(self._fiche(inst, 'fil/')['entrees'][0]['titre'], attendu)

    def test_la_carte_n_est_calculee_qu_une_fois_par_fiche(self):
        """Mutant : une carte recalculée par clé ⇒ trois calculs ⇒ échec."""
        inst = self._chantier()
        self._reserve(inst)
        with mock.patch.object(carte_chantier, 'cartes_de_la_page',
                               wraps=carte_chantier.cartes_de_la_page) as calcul:
            fiche = self._fiche(inst)
        self.assertEqual(fiche['reserves_ouvertes'], 1)
        self.assertEqual(calcul.call_count, 1)

    def test_requetes_constantes_sur_la_liste(self):
        """Mutant : une lecture des réserves, du parc ou des photos par
        chantier de la liste ⇒ le compte grandit avec elle ⇒ échec."""
        def compter(attendu):
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(len(self._liste()), attendu)
            return [sum(1 for q in ctx.captured_queries if f'FROM "{t}"' in q['sql'])
                    for t in ('installations_reserve', 'sav_equipement', 'records_attachment')]
        for _ in range(2):
            self._reserve(self._chantier())
        compter(2)  # caches chauds
        avec_2 = compter(2)
        self.assertTrue(avec_2[0], avec_2)
        for _ in range(4):
            self._reserve(self._chantier())
        self.assertEqual(compter(6), avec_2)


class CaseFigeeParLePvTests(SimpleTestCase):
    """ACHT1973 — ce que la signature du PV de réception fige : décocher une
    pièce cochée, rien d'autre."""

    def _fige(self, remis, cochee=True, signe=True):
        from apps.installations import remise_client
        with mock.patch.object(remise_client, 'coches',
                               return_value={'numeros_serie': {}} if cochee else {}), \
                mock.patch('apps.installations.selectors_recette.pv_reception_signe',
                           return_value=signe):
            return remise_client.fige_par_le_pv(object(), 'numeros_serie', remis)

    def test_seul_decocher_une_piece_cochee_est_fige(self):
        self.assertTrue(self._fige(remis=False))
        self.assertFalse(self._fige(remis=False, signe=False))
        self.assertFalse(self._fige(remis=False, cochee=False))
        self.assertFalse(self._fige(remis=True))
        self.assertFalse(self._fige(remis=True, cochee=False))


class GarantiesDeReceptionTests(SimpleTestCase):
    """« Remis au client » : les durées du matériel viennent du lecteur du
    procès-verbal, jamais d'une constante de l'écran."""

    def _lire(self, lues, devis=True):
        from apps.installations.selectors_recette import garanties_de_reception
        with mock.patch('apps.ventes.utils.garanties.garanties_de_la_vente',
                        return_value=[{'designation': d, 'duree': n, 'detail': '',
                                       'texte': ''} for d, n in lues]) as lecteur:
            chantier = mock.Mock(devis=object() if devis else None)
            return garanties_de_reception(chantier), lecteur

    def test_durees_du_produit_pas_celle_de_la_production(self):
        g, _ = self._lire([('Performance', '30 ans'), ('Panneaux', '25 ans'),
                           ('Onduleur', '10 ans'), ('Installation', '2 ans')])
        self.assertEqual(g, {'panneaux': '25 ans', 'onduleur': '10 ans', 'sans_vente': False})

    def test_deux_onduleurs_differents_sont_dits_tous_les_deux(self):
        g, _ = self._lire([('Onduleur (option 1)', '10 ans'), ('Onduleur (option 2)', '5 ans')])
        self.assertEqual(g['onduleur'], '10 ans et 5 ans')
        g, _ = self._lire([('Onduleur (option 1)', '10 ans'), ('Onduleur (option 2)', '10 ans')])
        self.assertEqual(g['onduleur'], '10 ans')

    def test_sans_donnee_aucune_duree(self):
        g, _ = self._lire([('Performance', '30 ans')])
        self.assertEqual(g, {'panneaux': None, 'onduleur': None, 'sans_vente': False})
        g, lecteur = self._lire([('Panneaux', '25 ans')], devis=False)
        self.assertEqual(g, {'panneaux': None, 'onduleur': None, 'sans_vente': True})
        lecteur.assert_not_called()


class PhotoChantierNettoyeTests(SimpleTestCase):
    """« Chantier nettoyé » n'est prouvé que par la photo de ce créneau."""

    def _lire(self, piece):
        from apps.installations.selectors_recette import photo_chantier_nettoye
        chantier = mock.Mock(company=object())
        with mock.patch('django.contrib.contenttypes.models.ContentType.objects'), \
                mock.patch('apps.records.models.Attachment.objects') as pieces:
            # Les pièces à la corbeille, puis le son d'un mémo à la corbeille, sont écartés d'abord.
            requete = pieces.exclude.return_value.exclude.return_value.filter
            requete.return_value.order_by.return_value.first.return_value = piece
            return photo_chantier_nettoye(chantier), requete.call_args.kwargs, chantier

    def test_la_photo_du_creneau_sert_son_adresse_protegee_et_son_jour(self):
        envoi = datetime.datetime(2026, 12, 23, 10, 50, tzinfo=datetime.timezone.utc)
        lue, filtre, chantier = self._lire(mock.Mock(pk=63, object_id=88, created_at=envoi))
        self.assertEqual(set(lue), {'id', 'url', 'ajoutee_le'})
        self.assertEqual(lue['url'], '/api/django/installations/interventions/88/photos/63/fichier/')
        self.assertEqual(datetime.datetime.fromisoformat(lue['ajoutee_le']), envoi)
        # La société du chantier, ce créneau et lui seul, une image, une intervention non annulée.
        self.assertIs(filtre['company'], chantier.company)
        self.assertEqual(filtre['filename__startswith'], 'slot:chantier_nettoye|')
        self.assertEqual(filtre['mime__startswith'], 'image/')
        chantier.interventions.actives.assert_called_once_with()

    def test_sans_photo_rien_n_est_affirme(self):
        self.assertIsNone(self._lire(None)[0])


class RemiseClientTests(TestCase):
    """Point 7 — « Remis au client aujourd'hui » : les cases de la maquette se
    cochent, et le journal du chantier les garde."""
    setUp = ArgentChantierTests.setUp
    _user = ArgentChantierTests._user
    MODELE = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                         / 'chantier_remise_client.json').read_text(encoding='utf-8'))

    def _remise(self, user=None):
        r = _auth(user or self.directeur).get(f'{BASE}{self.inst.pk}/reception/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['remise']

    def _noter(self, user, piece='garantie-pose', remis=True, **entetes):
        return _auth(user).post(f'{BASE}{self.inst.pk}/remise-client/',
                                {'piece': piece, 'remis': remis}, format='json', **entetes)

    def _garantie_de_pose(self):
        Installation.objects.filter(pk=self.inst.pk).update(garantie_installation_mois=36)

    def test_cocher_puis_decocher_garde_la_trace(self):
        self._garantie_de_pose()
        self.assertEqual(self._remise()['remis'], {})
        r = self._noter(self.technicien)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(self.MODELE['exemple']))
        self.assertEqual(set(r.data['remis']['garantie-pose']), {'le', 'par'})
        self.assertEqual(self._remise()['remis'], r.data['remis'])
        self.assertEqual(self._noter(self.technicien).status_code, 200)  # déjà coché
        lignes = self.inst.activites.filter(field='remise_client:garantie-pose')
        self.assertEqual(lignes.count(), 1)
        fil = _auth(self.directeur).get(f'{BASE}{self.inst.pk}/fil/').data['entrees']
        self.assertIn('Garantie de pose : Pas remis → Remis au client', [e['titre'] for e in fil])
        self.assertEqual(self._noter(self.directeur, remis=False).data['remis'], {})
        self.assertEqual(lignes.count(), 2)  # rien d'effacé

    def test_pv_signe_sans_coche_garde_l_ancien_compte(self):
        """Chantier reçu avant les cases : l'écran compte les pièces au dossier,
        jamais « 0 sur N ». La première coche, ou un PV non signé : les cases.
        Mutant : servir ``False`` partout, ou ``True`` sans PV ⇒ échec."""
        from django.utils import timezone
        self._garantie_de_pose()
        self.assertIs(self._remise()['compte_presentes'], False)  # pas signé
        Installation.objects.filter(pk=self.inst.pk).update(signe_le=timezone.now())
        remise = self._remise()
        self.assertEqual((remise['compte_presentes'], remise['remis']), (True, {}))
        r = self._noter(self.directeur)
        self.assertIs(r.data['compte_presentes'], False)
        self.assertEqual(list(self._remise()['remis']), ['garantie-pose'])
        # Décochée (PV signé : par le passe-outre, ACHT1973) : un geste a eu lieu.
        r = self._noter(self.directeur, remis=False, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIs(self._remise()['compte_presentes'], False)

    def test_pv_signe_une_case_cochee_ne_se_decoche_plus(self):
        """ACHT1973 — le client a signé avec ces pièces remises : décocher est
        refusé (409) à l'équipe et passe outre pour le Directeur, tracé ; noter
        une pièce remise APRÈS la signature reste permis."""
        self._garantie_de_pose()
        Installation.objects.filter(pk=self.inst.pk).update(signe_le=timezone.now())
        self.assertEqual(self._noter(self.technicien).status_code, 200)  # après la signature
        lignes = self.inst.activites.filter(field='remise_client:garantie-pose')
        r = self._noter(self.technicien, remis=False)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = self._noter(self.technicien, remis=False, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 409, r.data)
        r = self._noter(self.directeur, remis=False)
        self.assertEqual((r.status_code, r.data['passe_outre']), (409, 'directeur'))
        self.assertTrue(r.data['passe_outre_effet'])
        self.assertEqual((lignes.count(), list(self._remise()['remis'])), (1, ['garantie-pose']))
        r = self._noter(self.directeur, remis=False, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual((r.status_code, r.data['remis']), (200, {}))
        # Déjà décochée : redemander le même état ne change rien, donc ne refuse rien.
        self.assertEqual(self._noter(self.technicien, remis=False).status_code, 200)

    def test_une_piece_absente_du_dossier_ne_se_remet_pas(self):
        for piece in ('garantie-pose', 'numeros_serie'):
            r = self._noter(self.directeur, piece)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn("n'est pas encore au dossier", r.data['detail'])
        # Un corps bien formé qui nomme une pièce que ce chantier n'a pas : introuvable, pas invalide.
        r = self._noter(self.directeur, 'inconnue')
        self.assertEqual((r.status_code, str(r.data['detail'])), (404, 'Pièce inconnue pour ce chantier.'))
        self.assertEqual(self._remise()['remis'], {})

    def test_les_numeros_de_serie_se_remettent_jamais_une_notice(self):
        """D-CHL5-45 — seuls les numéros relevés rejoignent la liste ; une
        notice rangée au chantier n'y figure pas."""
        from apps.sav.models import Equipement
        remise = self._remise()
        self.assertEqual(remise['numeros_serie'], {'releves': 0, 'attendus': 3})
        produit_id = self.inst.bom[0]['produit_id']
        for n in range(3):
            Equipement.objects.create(company=self.company, installation=self.inst,
                                      produit_id=produit_id, numero_serie=f'L4-{n}')
        DocumentProjet.objects.create(company=self.company, installation=self.inst,
                                      type_doc='manuel_om', titre='Notice simple')
        remise = self._remise()
        self.assertEqual(remise['numeros_serie'], {'releves': 3, 'attendus': 3})
        self.assertNotIn('notice', remise)
        self.assertEqual(self._noter(self.directeur, 'notice').status_code, 404)
        self.assertEqual(self._noter(self.directeur, 'numeros_serie').status_code, 200)

    def test_droits_portee_et_chantier_annule(self):
        self._garantie_de_pose()
        self.assertEqual(self._noter(self.commercial).status_code, 403)
        self.assertEqual(self._noter(self._user('Technicien')).status_code, 404)
        self.assertIs(self._remise(self.technicien)['peut_cocher'], True)
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        self.assertIs(self._remise(self.technicien)['peut_cocher'], False)
        self.assertEqual(self._noter(self.technicien).status_code, 409)
        self.assertEqual(self._noter(self.directeur).status_code, 409)
        r = self._noter(self.directeur, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)

    def test_une_autre_societe_recoit_404(self):
        self._garantie_de_pose()
        directeur, chantier = self.directeur, self.inst
        ArgentChantierTests.setUp(self)  # une seconde société, ses comptes
        self.inst, voisin = chantier, self.directeur
        self.assertNotEqual(voisin.company_id, directeur.company_id)
        self.assertEqual(self._noter(voisin).status_code, 404)
        self.assertEqual(self._remise(directeur)['remis'], {})
