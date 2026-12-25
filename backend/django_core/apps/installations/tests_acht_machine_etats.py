"""ACHT2 (C-ACHT-002, C-ACHT-003, D-ACHT-2) — la machine d'états du chantier
est gardée par le SERVEUR dans la chaîne unique `_raisons_transition` :
aucun pas en avant ne saute un rang canonique, un chantier annulé ne change
plus de statut, et la création naît « Signé ».

Rejoue CCRE-2 (PATCH signé → réceptionné : 200, sortie 0, parc créé ; POST
statut=cloture : 201) et CCRE-3 (chantier annulé avancé 5×200, rappel de
solde émis).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht_machine_etats"
"""
import json
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.db.models import Sum
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import Client, Lead
from apps.installations.models import (
    Installation, JalonProjet, StockReservation,
)
from apps.installations import regles_etape
from apps.installations.services import (
    TransitionRefusee, notifier_jalon_a_facturer,
)
from apps.stock.models import MouvementStock, Produit
from apps.ventes.models import Devis, LigneDevis
from core import passe_outre
from core.conflit_etat import ConflitEtat
from core.events import devis_accepted

User = get_user_model()
BASE = '/api/django/installations/chantiers/'
CONTRAT = (Path(__file__).resolve().parent / 'contract_samples'
           / 'chantier_changer_statut.json')


def _contrat():
    return json.loads(CONTRAT.read_text('utf-8'))


class ContratChangerStatutTests(SimpleTestCase):
    """ACHT1500 / ACHT1428 — forme du contrat
    ``contract_samples/chantier_changer_statut.json`` (écrit avant le code) :
    la clé qui dit qu'un refus est passable outre est celle du mécanisme
    commun, jamais une clé propre aux chantiers."""

    def test_rejeu_est_le_mecanisme_commun(self):
        self.assertEqual(_contrat()['rejeu'], {
            'entete': passe_outre.ENTETE, 'valeur': passe_outre.VALEUR})

    def test_refus_equipe_sans_marque_refus_directeur_marque(self):
        c = _contrat()
        equipe, directeur = (c['exemple_409_saut_equipe'],
                             c['exemple'])
        self.assertEqual(set(equipe), {'detail', 'statut'})
        self.assertEqual(
            set(directeur),
            {'detail', 'statut', passe_outre.CLE, passe_outre.CLE_EFFET})
        self.assertEqual(directeur[passe_outre.CLE], passe_outre.VALEUR)
        # Le même texte pour tous, mot pour mot celui de la machine d'états.
        libelles = dict(Installation.Statut.choices)
        texte = (f"Passage de {libelles['signe']} à {libelles['installe']} "
                 "refusé : un pas à la fois.")
        for corps in (equipe, directeur):
            self.assertEqual(corps['statut'], [texte])
            self.assertEqual(corps['detail'], texte)
        for cle in ('materiel_commande', 'planifie', 'en_cours', 'installe'):
            self.assertIn(str(libelles[cle]), directeur[passe_outre.CLE_EFFET])

    def test_saut_arrete_par_une_condition_non_marque(self):
        arrete = _contrat()['exemple_409_saut_arrete_par_une_condition']
        self.assertEqual(set(arrete), {'detail', 'statut'})
        self.assertEqual(arrete['statut'], [arrete['detail']])

    def test_refus_du_pv_de_reception(self):
        pv = _contrat()['pv_reception_avant_installe']
        self.assertEqual(set(pv['exemple_409_equipe']), {'detail'})
        self.assertEqual(
            set(pv['exemple_409_directeur']),
            {'detail', passe_outre.CLE, passe_outre.CLE_EFFET})
        self.assertEqual(pv['exemple_409_equipe']['detail'],
                         pv['exemple_409_directeur']['detail'])
        self.assertIn('« Installé »', pv['exemple_409_equipe']['detail'])


class SautDEtapesReglesTests(SimpleTestCase):
    """ACHT1500 (D-CHL5-21) — la règle du saut, sans base : l'entonnoir de la
    société et le service d'écriture sont remplacés."""

    S = Installation.Statut

    def setUp(self):
        ordre = mock.patch(
            'apps.installations.services._ordre_statuts_effectif',
            return_value=list(Installation.STATUT_ORDER))
        ordre.start()
        self.addCleanup(ordre.stop)
        # Par défaut un bon de commande du chantier est envoyé (aucune base).
        bon = mock.patch.object(regles_etape, 'bon_envoye_existe',
                                return_value=True)
        bon.start()
        self.addCleanup(bon.stop)

    def _chantier(self, statut='signe', annule=False):
        return SimpleNamespace(statut=statut, annule=annule, company=None,
                               reference='CH-1', pk=1)

    def _requete(self, entete=True, motif='Rattrapage de saisie'):
        return SimpleNamespace(
            user=SimpleNamespace(is_authenticated=True, is_superuser=True),
            data={regles_etape.CHAMP_MOTIF_SAUT: motif} if motif else {},
            headers=({passe_outre.ENTETE: passe_outre.VALEUR} if entete else {}))

    def test_saut_sans_motif_passe_et_motif_ecrit_au_journal(self):
        """Décision du 25/12/2026 : le motif est facultatif. En-tête sans
        motif → le saut passe et la ligne ne porte aucun motif ; avec un motif
        → il est transmis au journal."""
        cible = self.S.INSTALLE
        for ecrit_par_lui, motif in (('', ''), ('   ', ''),
                                     ('  Chantier posé en avance  ',
                                      'Chantier posé en avance'),
                                     ('Posé hier.', 'Posé hier.')):
            with self.subTest(motif=ecrit_par_lui), mock.patch(
                    'apps.installations.services.changer_statut_chantier',
                    return_value={'nouveau': cible}) as ecrit, \
                    mock.patch('core.passe_outre.tracer') as trace, \
                    mock.patch('apps.installations.activity.log_note') as note, \
                    mock.patch('django.db.transaction.atomic'):
                regles_etape.changer_ou_sauter(
                    self._chantier(), cible,
                    self._requete(motif=ecrit_par_lui),
                    etat_avant=self._chantier())
                self.assertEqual(ecrit.call_count, 4)  # chaque étape traversée
                self.assertEqual(trace.call_args.kwargs['motif'], motif)
                geste = trace.call_args.args[1]
                for attendu in ('de « Signé » à « Installé »',
                                'Matériel commandé, Planifié, En cours, Installé'):
                    self.assertIn(attendu, geste)
                texte = note.call_args.args[2]
                if motif:
                    # ACHT1982 : un motif fini par un point n'en a pas deux.
                    self.assertTrue(texte.endswith(f" — motif : {motif.rstrip('.')}."), texte)
                else:
                    self.assertNotIn('motif :', texte)

    def test_etapes_du_saut(self):
        S = self.S
        self.assertEqual(
            regles_etape.etapes_du_saut(self._chantier(), S.INSTALLE),
            [S.MATERIEL_COMMANDE, S.PLANIFIE, S.EN_COURS, S.INSTALLE])
        # Pas adjacent, recul, chantier annulé : pas un saut.
        self.assertEqual(regles_etape.etapes_du_saut(
            self._chantier(), S.MATERIEL_COMMANDE), [])
        self.assertEqual(regles_etape.etapes_du_saut(
            self._chantier('receptionne'), S.SIGNE), [])
        self.assertEqual(regles_etape.etapes_du_saut(
            self._chantier(annule=True), S.INSTALLE), [])

    def test_saut_sans_bon_annonce_dans_l_effet_et_le_geste(self):
        """Critique du serveur (tour 2) : le saut par-dessus « Matériel
        commandé » sans bon envoyé le dit au Directeur et l'inscrit."""
        S = self.S
        cible = S.INSTALLE
        with mock.patch.object(regles_etape, 'bon_envoye_existe',
                               return_value=False):
            with mock.patch(
                    'apps.installations.services.changer_statut_chantier',
                    side_effect=TransitionRefusee(['Un pas à la fois.'])):
                with self.assertRaises(ConflitEtat) as ctx:
                    regles_etape.changer_ou_sauter(
                        self._chantier(), cible, self._requete(entete=False),
                        etat_avant=self._chantier())
            self.assertTrue(ctx.exception.detail[passe_outre.CLE_EFFET].endswith(
                regles_etape.EFFET_SAUT_SANS_BON))
            with mock.patch(
                    'apps.installations.services.changer_statut_chantier',
                    return_value={'nouveau': cible}), \
                    mock.patch('core.passe_outre.tracer') as trace, \
                    mock.patch('apps.installations.activity.log_note'), \
                    mock.patch('django.db.transaction.atomic'):
                regles_etape.changer_ou_sauter(
                    self._chantier(), cible, self._requete(),
                    etat_avant=self._chantier())
            self.assertTrue(trace.call_args.args[1].endswith(
                regles_etape.GESTE_SAUT_SANS_BON))
        # Un saut qui ne part pas de « Signé » n'annonce rien de plus.
        self.assertFalse(regles_etape.saut_sans_bon(
            self._chantier('planifie'), [S.EN_COURS, S.INSTALLE]))

    def test_effet_annonce_est_celui_du_contrat(self):
        etapes = regles_etape.etapes_du_saut(self._chantier(), self.S.INSTALLE)
        self.assertEqual(
            regles_etape.effet_du_saut(etapes),
            _contrat()['exemple'][passe_outre.CLE_EFFET])

    def test_sans_entete_refus_marque_pour_le_directeur_rien_saute(self):
        refus = TransitionRefusee(
            ['Passage de Signé à Installé refusé : un pas à la fois.'])
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        side_effect=refus) as ecrit:
            with self.assertRaises(ConflitEtat) as ctx:
                regles_etape.changer_ou_sauter(
                    self._chantier(), self.S.INSTALLE,
                    self._requete(entete=False), etat_avant=self._chantier())
        self.assertEqual(ecrit.call_count, 1)  # un seul appel : le pas refusé
        self.assertEqual(
            json.loads(json.dumps(ctx.exception.detail)),
            _contrat()['exemple'])

    def test_entete_d_un_non_directeur_ne_change_rien(self):
        requete = self._requete()
        requete.user = SimpleNamespace(
            is_authenticated=True, is_superuser=False, role_id=None,
            is_admin_role=False)
        refus = TransitionRefusee(
            ['Passage de Signé à Installé refusé : un pas à la fois.'])
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        side_effect=refus) as ecrit:
            with self.assertRaises(ConflitEtat) as ctx:
                regles_etape.changer_ou_sauter(
                    self._chantier(), self.S.INSTALLE, requete,
                    etat_avant=self._chantier())
        self.assertEqual(ecrit.call_count, 1)
        self.assertEqual(
            json.loads(json.dumps(ctx.exception.detail)),
            _contrat()['exemple_409_saut_equipe'])

    def test_recul_de_plusieurs_rangs_marque_puis_passe_motive(self):
        """Rejeu des droits (P42-04) — ROUGE AVANT : le recul de plus d'une
        étape n'était jamais marqué, le Directeur était dans une impasse."""
        S = self.S
        self.assertEqual(
            regles_etape.etapes_du_recul(self._chantier('installe'), S.PLANIFIE),
            [S.EN_COURS, S.PLANIFIE])
        # Un pas, un saut en avant, un chantier annulé, un Clôturé : pas ici.
        for chantier, cible in ((self._chantier('installe'), S.EN_COURS),
                                (self._chantier(), S.INSTALLE),
                                (self._chantier('installe', annule=True), S.SIGNE),
                                (self._chantier('cloture'), S.SIGNE)):
            self.assertEqual(regles_etape.etapes_du_recul(chantier, cible), [])
        texte = 'Passage de Installé à Planifié refusé : un pas à la fois.'
        equipe = self._requete()
        equipe.user = SimpleNamespace(
            is_authenticated=True, is_superuser=False, role_id=None,
            is_admin_role=False)
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        side_effect=TransitionRefusee([texte])):
            for requete, marque in ((equipe, False),
                                    (self._requete(entete=False), True)):
                with self.assertRaises(ConflitEtat) as ctx:
                    regles_etape.changer_ou_sauter(
                        self._chantier('installe'), S.PLANIFIE, requete,
                        etat_avant=self._chantier('installe'))
                self.assertEqual(ctx.exception.detail['statut'], [texte])
                self.assertEqual(passe_outre.CLE in ctx.exception.detail, marque)
        self.assertIn('En cours, Planifié',
                      ctx.exception.detail[passe_outre.CLE_EFFET])
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        return_value={'nouveau': S.PLANIFIE}) as ecrit, \
                mock.patch('core.passe_outre.tracer') as trace, \
                mock.patch('apps.installations.activity.log_note'), \
                mock.patch('django.db.transaction.atomic'):
            regles_etape.changer_ou_sauter(  # en-tête sans motif : il passe
                self._chantier('installe'), S.PLANIFIE,
                self._requete(motif=''), etat_avant=self._chantier('installe'))
            self.assertEqual(ecrit.call_count, 2)
            self.assertEqual(trace.call_args.kwargs['motif'], '')
            ecrit.reset_mock()
            regles_etape.changer_ou_sauter(
                self._chantier('installe'), S.PLANIFIE,
                self._requete(motif='Pose à refaire'),
                etat_avant=self._chantier('installe'))
        self.assertEqual([c.args[1] for c in ecrit.call_args_list],
                         [S.EN_COURS, S.PLANIFIE])
        geste = trace.call_args.args[1]
        self.assertTrue(geste.startswith('Recul du chantier CH-1 de « Installé » '
                                         'à « Planifié » (étapes reculées'))
        self.assertEqual(trace.call_args.kwargs['motif'], 'Pose à refaire')

    def test_avancer_par_etape_plusieurs_rangs_meme_regle(self):
        """``avancer-etape`` : même refus marqué, même passe-outre ;
        l'étape configurée n'est écrite qu'à l'arrivée."""
        S = self.S
        chantier = self._chantier('installe')
        texte = 'Passage de Installé à Planifié refusé : un pas à la fois.'
        with mock.patch('apps.installations.services.raison_machine_etats',
                        return_value=texte), \
                mock.patch('apps.installations.services.changer_statut_chantier',
                           return_value={}) as ecrit, \
                mock.patch('core.passe_outre.tracer'), \
                mock.patch('apps.installations.activity.log_note'), \
                mock.patch('django.db.transaction.atomic'):
            with self.assertRaises(ConflitEtat) as ctx:
                regles_etape.avancer_par_etape(
                    chantier, S.PLANIFIE, self._requete(entete=False),
                    etape='E')
            self.assertEqual(ctx.exception.detail['statut'], [texte])
            self.assertEqual(ctx.exception.detail[passe_outre.CLE],
                             passe_outre.VALEUR)
            ecrit.assert_not_called()
            regles_etape.avancer_par_etape(
                chantier, S.PLANIFIE, self._requete(motif='Pose à refaire'),
                etape='E')
        self.assertEqual(
            [(c.args[1], c.kwargs.get('etape')) for c in ecrit.call_args_list],
            [(S.EN_COURS, None), (S.PLANIFIE, 'E')])

    def test_acht1531_pas_manuel_sans_bon_envoye(self):
        """« Signé » → « Matériel commandé » à la main, aucun bon envoyé :
        409 du contrat (équipe : non marqué ; Directeur : marqué), le service
        d'écriture n'est pas appelé ; avec un bon envoyé, le pas passe."""
        c = _contrat()['passage_manuel_sans_bon_envoye']
        equipe = self._requete()
        equipe.user = SimpleNamespace(
            is_authenticated=True, is_superuser=False, role_id=None,
            is_admin_role=False)
        cible = self.S.MATERIEL_COMMANDE
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        return_value={'nouveau': cible}) as ecrit, \
                mock.patch.object(regles_etape, 'bon_envoye_existe',
                                  return_value=False):
            for requete, attendu in (
                    (equipe, c['exemple_409_equipe']),
                    (self._requete(entete=False), c['exemple_409_directeur'])):
                with self.assertRaises(ConflitEtat) as ctx:
                    regles_etape.changer_ou_sauter(
                        self._chantier(), cible, requete,
                        etat_avant=self._chantier())
                self.assertEqual(
                    json.loads(json.dumps(ctx.exception.detail)), attendu)
            ecrit.assert_not_called()
            # Un chantier annulé garde le refus de la machine d'états.
            self.assertFalse(regles_etape.passage_manuel_sans_bon(
                self._chantier(annule=True), cible))
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        return_value={'nouveau': cible}) as ecrit, \
                mock.patch.object(regles_etape, 'bon_envoye_existe',
                                  return_value=True), \
                mock.patch('core.passe_outre.tracer') as trace:
            regles_etape.changer_ou_sauter(
                self._chantier(), cible, equipe, etat_avant=self._chantier())
        self.assertEqual(ecrit.call_count, 1)
        trace.assert_not_called()

    def test_acht1531_directeur_passe_outre_inscrit_apres_le_passage(self):
        cible = self.S.MATERIEL_COMMANDE
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        return_value={'nouveau': cible}) as ecrit, \
                mock.patch.object(regles_etape, 'bon_envoye_existe',
                                  return_value=False), \
                mock.patch('core.passe_outre.tracer') as trace, \
                mock.patch('apps.installations.activity.log_note') as note:
            regles_etape.changer_ou_sauter(
                self._chantier(), cible, self._requete(),
                etat_avant=self._chantier())
        self.assertEqual(ecrit.call_count, 1)
        self.assertIn('sans bon de commande fournisseur envoyé',
                      trace.call_args.args[1])
        self.assertTrue(note.call_args.args[2].startswith(
            passe_outre.PREFIXE_JOURNAL))
        # Passage refusé par une autre garde : rien n'est inscrit.
        with mock.patch('apps.installations.services.changer_statut_chantier',
                        side_effect=TransitionRefusee(['Étape bloquée.'])), \
                mock.patch.object(regles_etape, 'bon_envoye_existe',
                                  return_value=False), \
                mock.patch('core.passe_outre.tracer') as trace:
            with self.assertRaises(ConflitEtat):
                regles_etape.changer_ou_sauter(
                    self._chantier(), cible, self._requete(),
                    etat_avant=self._chantier())
        trace.assert_not_called()

    def test_saut_arrete_par_une_condition_nomme_l_etape(self):
        raison = ("Planification refusée : l'acompte de ce devis n'est pas "
                  'encore encaissé (réglage société « acompte avant '
                  'planification »).')

        def ecrire(installation, cible, user, **kw):
            if cible == self.S.PLANIFIE:
                raise TransitionRefusee([raison])
            return {'nouveau': cible}

        with mock.patch('apps.installations.services.changer_statut_chantier',
                        side_effect=ecrire), \
                mock.patch('django.db.transaction.atomic'), \
                mock.patch('core.passe_outre.tracer') as trace:
            with self.assertRaises(ConflitEtat) as ctx:
                regles_etape.changer_ou_sauter(
                    self._chantier(), self.S.INSTALLE, self._requete(),
                    etat_avant=self._chantier())
        trace.assert_not_called()
        self.assertEqual(
            json.loads(json.dumps(ctx.exception.detail)),
            _contrat()['exemple_409_saut_arrete_par_une_condition'])

    def test_saut_accorde_traverse_chaque_etape_dans_l_ordre(self):
        S, avant, vus = self.S, self._chantier(), []

        def ecrire(installation, cible, user, **kw):
            vus.append((cible, kw['etat_avant'] is avant,
                        kw['motif_override_acompte']))
            return {'nouveau': cible}

        with mock.patch('apps.installations.services.changer_statut_chantier',
                        side_effect=ecrire), \
                mock.patch('django.db.transaction.atomic'), \
                mock.patch('core.passe_outre.tracer') as trace, \
                mock.patch('apps.installations.activity.log_note') as note:
            recu = regles_etape.changer_ou_sauter(
                self._chantier(), S.INSTALLE, self._requete(),
                etat_avant=avant, motif_override_acompte='accord écrit')
        # Chaque étape par le service ; l'instantané d'avant pour la première
        # seulement ; les motifs transmis à toutes (aucune garde levée ici).
        self.assertEqual(vus, [
            (S.MATERIEL_COMMANDE, True, 'accord écrit'),
            (S.PLANIFIE, False, 'accord écrit'),
            (S.EN_COURS, False, 'accord écrit'),
            (S.INSTALLE, False, 'accord écrit')])
        self.assertEqual(recu, {'nouveau': S.INSTALLE})
        geste = trace.call_args.args[1]
        self.assertIn('de « Signé » à « Installé »', geste)
        self.assertIn('Matériel commandé, Planifié, En cours, Installé', geste)
        self.assertEqual(trace.call_args.kwargs['changes'], [
            {'field': 'statut', 'old': 'signe', 'new': S.INSTALLE}])
        self.assertTrue(note.call_args.args[2].startswith(
            passe_outre.PREFIXE_JOURNAL))


class RefusDEtapeEnFrancaisTests(SimpleTestCase):
    """ACHT1929 — le refus d'une étape se lit en français, sans « gate »."""

    def test_aucun_refus_servi_ne_dit_gate(self):
        import ast
        arbre = ast.parse((Path(__file__).parent / 'views' / 'installation.py')
                          .read_text(encoding='utf-8'))
        details = [
            valeur.value for noeud in ast.walk(arbre) if isinstance(noeud, ast.Dict)
            for cle, valeur in zip(noeud.keys, noeud.values)
            if isinstance(cle, ast.Constant) and cle.value == 'detail'
            and isinstance(valeur, ast.Constant) and isinstance(valeur.value, str)]
        self.assertEqual(
            sum(d == 'Cette étape est bloquée.' for d in details), 3)
        self.assertEqual([d for d in details if 'gate' in d.lower()], [])


class PvReceptionAvantInstalleTests(SimpleTestCase):
    """ACHT1428 — la règle et la garde du PV de réception, sans base."""

    S = Installation.Statut

    def _chantier(self, statut):
        return SimpleNamespace(statut=statut, reference='CH-1428', pk=1)

    def _requete(self, directeur, entete):
        return SimpleNamespace(
            user=SimpleNamespace(
                is_authenticated=True, is_superuser=directeur, role_id=None,
                is_admin_role=False),
            headers=({passe_outre.ENTETE: passe_outre.VALEUR} if entete else {}))

    def test_la_phrase_dit_l_etape_et_ce_qui_manque(self):
        pv = _contrat()['pv_reception_avant_installe']
        self.assertEqual(
            regles_etape.raison_pv_reception_avant_installe(
                self._chantier(self.S.PLANIFIE)),
            pv['exemple_409_equipe']['detail'])
        for statut in (self.S.SIGNE, self.S.MATERIEL_COMMANDE, self.S.EN_COURS):
            raison = regles_etape.raison_pv_reception_avant_installe(
                self._chantier(statut))
            self.assertIn(str(dict(self.S.choices)[statut]), raison)
            self.assertIn('« Installé »', raison)

    def test_rien_a_partir_d_installe(self):
        for statut in (self.S.INSTALLE, self.S.RECEPTIONNE, self.S.CLOTURE):
            self.assertIsNone(regles_etape.raison_pv_reception_avant_installe(
                self._chantier(statut)))
            self.assertFalse(regles_etape.garder_emission_pv_reception(
                self._chantier(statut), self._requete(False, False)))

    def test_refus_409_equipe_et_directeur_selon_le_contrat(self):
        pv = _contrat()['pv_reception_avant_installe']
        for directeur, entete, attendu in (
                (False, False, pv['exemple_409_equipe']),
                (False, True, pv['exemple_409_equipe']),
                (True, False, pv['exemple_409_directeur'])):
            with self.assertRaises(ConflitEtat) as ctx:
                regles_etape.garder_emission_pv_reception(
                    self._chantier(self.S.PLANIFIE),
                    self._requete(directeur, entete))
            self.assertEqual(
                json.loads(json.dumps(ctx.exception.detail)), attendu)

    def test_refus_servi_au_dossier_contractuel(self):
        """``refus_emission_pv_reception`` (appelé par ``apps/documents``) :
        (phrase, effet) tant que le passe-outre n'est pas accordé ; accordé,
        il laisse passer et inscrit le journal."""
        chantier = self._chantier(self.S.SIGNE)
        pv = _contrat()['pv_reception_avant_installe']
        for directeur, entete in ((False, False), (False, True), (True, False)):
            raison, effet = regles_etape.refus_emission_pv_reception(
                chantier, self._requete(directeur, entete))
            self.assertIn("à l'étape « Signé »", raison)
            self.assertEqual(
                effet, pv['exemple_409_directeur'][passe_outre.CLE_EFFET])
        with mock.patch('core.passe_outre.tracer') as trace:
            # Accordé : laisse passer SANS rien inscrire (l'émission peut
            # encore être refusée pour une autre raison).
            self.assertIsNone(regles_etape.refus_emission_pv_reception(
                chantier, self._requete(True, True)))
            trace.assert_not_called()
            # Après l'émission réussie : la ligne, pour le seul passe-outre.
            self.assertFalse(regles_etape.tracer_emission_pv_reception(
                chantier, self._requete(True, False)))
            self.assertFalse(regles_etape.tracer_emission_pv_reception(
                self._chantier(self.S.INSTALLE), self._requete(True, True)))
            trace.assert_not_called()
            self.assertTrue(regles_etape.tracer_emission_pv_reception(
                chantier, self._requete(True, True)))
        self.assertIn('PV de réception du chantier CH-1428',
                      trace.call_args.args[1])
        self.assertIsNone(regles_etape.refus_emission_pv_reception(
            self._chantier(self.S.INSTALLE), self._requete(False, False)))

    def test_f9_emission_tracee_avec_ou_sans_motif(self):
        """Décision du 25/12/2026 : le motif est transmis tel qu'il est
        écrit, vide compris — la ligne du journal est écrite dans les deux
        cas."""
        for motif in ('', 'Client absent en janvier'):
            with self.subTest(motif=motif), \
                    mock.patch('core.passe_outre.tracer') as trace:
                self.assertTrue(regles_etape.tracer_emission_pv_reception(
                    self._chantier(self.S.PLANIFIE), self._requete(True, True), motif))
                self.assertEqual(trace.call_args.kwargs['motif'] or '', motif)

    def test_directeur_passe_outre_et_le_journal_le_dit(self):
        chantier = self._chantier(self.S.PLANIFIE)
        with mock.patch('core.passe_outre.tracer') as trace:
            self.assertTrue(regles_etape.garder_emission_pv_reception(
                chantier, self._requete(True, True)))
        self.assertIs(trace.call_args.args[0], chantier)
        self.assertIn('PV de réception du chantier CH-1428',
                      trace.call_args.args[1])


class MachineEtatsChantierTests(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-acht2', defaults={'nom': 'Co ACHT2'})
        self.user = User.objects.create_user(
            username='resp-acht2', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau ACHT2', sku='PAN-ACHT2',
            prix_vente=Decimal('100'), quantite_stock=50)
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur ACHT2', sku='OND-ACHT2',
            prix_vente=Decimal('1000'), quantite_stock=5)
        client = Client.objects.create(
            company=self.company, nom='Site', prenom='Client',
            email='acht2@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Site', prenom='Client',
            stage='SIGNED', type_installation='residentiel')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-ACHT2-1', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            mode_installation='residentiel')
        LigneDevis.objects.create(
            devis=devis, produit=self.panneau, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('100'))
        LigneDevis.objects.create(
            devis=devis, produit=self.onduleur, designation='Onduleur',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'))
        devis_accepted.send(sender=None, devis=devis, user=self.user,
                            ancien_statut='envoye')
        self.inst = Installation.objects.get(devis=devis)
        self.assertEqual(self.inst.statut, Installation.Statut.SIGNE)

    # ── helpers ──────────────────────────────────────────────────────────
    def _patch(self, statut, inst=None):
        inst = inst or self.inst
        return self.api.patch(f'{BASE}{inst.id}/', {'statut': statut},
                              format='json')

    def _sortie(self):
        return (MouvementStock.objects
                .filter(reference=self.inst.reference,
                        type_mouvement=MouvementStock.TypeMouvement.SORTIE)
                .aggregate(t=Sum('quantite'))['t']) or 0

    def _resas(self):
        return sorted(StockReservation.objects.filter(
            installation=self.inst).values_list(
                'produit_id', 'quantite', 'active', 'consomme'))

    def _jalons_reception(self):
        return JalonProjet.objects.filter(
            installation=self.inst, phase=JalonProjet.Phase.RECEPTION,
            atteint=True).count()

    def _assert_rien_ecrit(self, statut_attendu, resas_avant):
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, statut_attendu)
        self.assertEqual(self._sortie(), 0)
        self.assertEqual(self._resas(), resas_avant)
        self.assertEqual(self._jalons_reception(), 0)
        self.assertIsNone(self.inst.date_reception)

    def _annuler(self):
        r = self.api.post(f'{BASE}{self.inst.id}/annuler/',
                          {'motif': 'test ACHT2'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    # ── tests ────────────────────────────────────────────────────────────
    def test_patch_saut_refuse(self):
        resas = self._resas()
        r = self._patch(Installation.Statut.RECEPTIONNE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Passage de Signé à Réceptionné refusé : un pas à la '
                      'fois', str(r.data))
        # CI #997 api-fuzz : refus d'état = 409 ; le corps garde la clé
        # `statut` (liste de raisons) que lit l'écran du chantier.
        self.assertIsInstance(r.data['statut'], list)
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)

    def test_mise_en_service_depuis_signe_refusee(self):
        resas = self._resas()
        r = self.api.post(f'{BASE}{self.inst.id}/mise-en-service/',
                          {'date_mise_en_service': '2026-10-08'},
                          format='json')
        self.assertEqual(r.status_code, 409, r.data)  # ERR-ENF11 : refus d'état = 409
        self.assertIn('un pas à la fois', str(r.data))
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)

    def test_creation_nait_signe(self):
        for statut in (Installation.Statut.CLOTURE,
                       Installation.Statut.RECEPTIONNE):
            r = self.api.post(BASE, {'statut': statut}, format='json')
            self.assertEqual(r.status_code, 201, r.data)
            cree = Installation.objects.get(pk=r.data['id'])
            self.assertEqual(cree.statut, Installation.Statut.SIGNE)

    def test_annule_ne_change_plus_de_statut(self):
        self._annuler()
        resas = self._resas()
        r = self._patch(Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Chantier annulé : réactivez-le avant de changer son '
                      'statut', str(r.data))
        r = self.api.post(f'{BASE}{self.inst.id}/mise-en-service/', {},
                          format='json')
        self.assertEqual(r.status_code, 409, r.data)  # ERR-ENF11 : refus d'état = 409
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)

    def test_rappel_solde_muet_si_annule(self):
        jalon = JalonProjet.objects.create(
            company=self.company, installation=self.inst,
            phase=JalonProjet.Phase.RECEPTION, libelle='Réception',
            atteint=True, tranche_echeancier=JalonProjet.TRANCHE_SOLDE)
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        jalon.refresh_from_db()
        self.assertFalse(notifier_jalon_a_facturer(jalon, self.user))
        jalon.refresh_from_db()
        self.assertFalse(jalon.rappel_facturation_envoye)

    def _bon_envoye(self):
        """ACHT1531 — un bon de commande fournisseur ENVOYÉ de ce chantier."""
        from apps.stock.models import BonCommandeFournisseur, Fournisseur
        fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Fournisseur ACHT1531')
        return BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-ACHT1531-{self.inst.pk}',
            fournisseur=fournisseur, chantier_origine=self.inst,
            statut=BonCommandeFournisseur.Statut.ENVOYE)

    def test_temoin_pas_a_pas(self):
        self._bon_envoye()  # ACHT1531 : le pas manuel exige un bon envoyé
        for statut in (Installation.Statut.MATERIEL_COMMANDE,
                       Installation.Statut.PLANIFIE,
                       Installation.Statut.EN_COURS,
                       Installation.Statut.INSTALLE,
                       Installation.Statut.RECEPTIONNE):
            r = self._patch(statut)
            self.assertEqual(r.status_code, 200, (statut, r.data))
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.RECEPTIONNE)
        self.assertEqual(
            (MouvementStock.objects
             .filter(reference=self.inst.reference, produit=self.panneau,
                     type_mouvement=MouvementStock.TypeMouvement.SORTIE)
             .aggregate(t=Sum('quantite'))['t']), 10)

    def test_recul_reste_permis(self):
        # ACHT118 — un recul d'UN rang reste permis (Planifié → Matériel
        # commandé) ; En cours → Matériel commandé (2 rangs) est désormais
        # refusé, comme `canMoveStatus` (cf. test suivant).
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.PLANIFIE)
        r = self._patch(Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(r.status_code, 200, r.data)

    def test_recul_de_plus_d_un_rang_refuse(self):
        """ACHT118 (C-ACHT-VER-009) — miroir de `canMoveStatus` : un recul de
        plus d'un rang canonique est refusé (409), statut inchangé, aucune
        note ; un recul d'un rang passe. ROUGE AVANT : Réceptionné → Signé
        200. La réouverture d'un Clôturé reste à AUD326
        (tests_aud326_cloture_gelee, inchangés)."""
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.RECEPTIONNE)
        notes = self.inst.activites.count()
        r = self._patch(Installation.Statut.SIGNE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Passage de Réceptionné à Signé refusé : un pas à la '
                      'fois.', str(r.data))
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.RECEPTIONNE)
        self.assertEqual(self.inst.activites.count(), notes)
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.EN_COURS)
        r = self._patch(Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(r.status_code, 409, r.data)
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.RECEPTIONNE)
        r = self._patch(Installation.Statut.INSTALLE)
        self.assertEqual(r.status_code, 200, r.data)

    # ── ACHT1500 (D-CHL5-21) — le Directeur saute des étapes par passe-outre ──

    def _directeur(self):
        directeur = User.objects.create_user(
            username='dir-acht1500', password='x', company=self.company,
            role_legacy='admin')
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(directeur)}')
        return api

    def _saut(self, api, entete=True, motif='Rattrapage de saisie'):
        extra = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'} if entete else {}
        corps = {'statut': Installation.Statut.INSTALLE}
        if motif:
            corps['motif_passe_outre'] = motif
        return api.patch(f'{BASE}{self.inst.id}/', corps,
                         format='json', **extra)

    def test_acht1500_saut_sans_motif_passe_sans_motif_au_journal(self):
        """Décision du 25/12/2026 — le motif est facultatif : l'en-tête seul
        fait passer le saut, UNE ligne l'inscrit, sans « — motif : ». Un
        responsable garde le 409 non marqué, même avec l'en-tête et un motif."""
        resas = self._resas()
        r = self._saut(self.api, motif='Je veux sauter')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)
        self.assertFalse(self._journal_saut().exists())
        r = self._saut(self._directeur(), motif='')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.INSTALLE)
        ligne = self._journal_saut().get()
        self.assertIn('de « Signé » à « Installé »', ligne.detail)
        self.assertNotIn('motif :', ligne.detail)
        self.assertEqual(ligne.user.username, 'dir-acht1500')

    def test_acht1500_saut_avec_motif_le_porte_au_journal(self):
        """UNE ligne : étape quittée, atteinte, traversées, auteur, motif."""
        r = self._saut(self._directeur(), motif='Chantier posé en avance')
        self.assertEqual(r.status_code, 200, r.data)
        ligne = self._journal_saut().get()
        for attendu in ('de « Signé » à « Installé »',
                        'Matériel commandé, Planifié, En cours, Installé',
                        '— motif : Chantier posé en avance'):
            self.assertIn(attendu, ligne.detail)
        self.assertEqual(ligne.user.username, 'dir-acht1500')

    def _journal_saut(self):
        from django.apps import apps as django_apps
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        return AuditLog.objects.filter(
            object_id=str(self.inst.pk),
            detail__startswith='Passe-outre du directeur')

    def test_acht1500_directeur_sans_entete_meme_refus_marque(self):
        """Même texte que l'équipe, marqué passable outre ; rien n'est écrit."""
        resas = self._resas()
        r = self._saut(self._directeur(), entete=False)
        self.assertEqual(r.status_code, 409, r.data)
        texte = 'Passage de Signé à Installé refusé : un pas à la fois.'
        self.assertEqual([str(x) for x in r.data['statut']], [texte])
        self.assertEqual(str(r.data['detail']), texte)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('Matériel commandé, Planifié, En cours, Installé',
                      r.data['passe_outre_effet'])
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)
        self.assertFalse(self._journal_saut().exists())

    def test_recul_de_deux_etapes_par_le_patch(self):
        """Rejeu des droits (P42-04), par la route : Installé → Planifié.
        Responsable : 409 sans marque (même avec en-tête et motif) ;
        Directeur : 409 marqué, puis 200 avec passe-outre et motif, une ligne."""
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.INSTALLE)
        url = f'{BASE}{self.inst.id}/'
        corps = {'statut': Installation.Statut.PLANIFIE,
                 'motif_passe_outre': 'Pose à refaire'}
        entete = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
        texte = 'Passage de Installé à Planifié refusé : un pas à la fois.'
        r = self.api.patch(url, corps, format='json', **entete)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual([str(x) for x in r.data['statut']], [texte])
        self.assertNotIn('passe_outre', r.data)
        api = self._directeur()
        r = api.patch(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual([str(x) for x in r.data['statut']], [texte])
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('En cours, Planifié', r.data['passe_outre_effet'])
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.INSTALLE)
        self.assertFalse(self._journal_saut().exists())
        r = api.patch(url, corps, format='json', **entete)
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.PLANIFIE)
        ligne = self._journal_saut().get()
        for attendu in ('Recul du chantier', 'de « Installé » à « Planifié »',
                        'En cours, Planifié', '— motif : Pose à refaire'):
            self.assertIn(attendu, ligne.detail)
        self.assertEqual(ligne.user.username, 'dir-acht1500')

    def test_recul_de_deux_etapes_par_avancer_etape(self):
        from apps.installations.services import seed_stages
        seed_stages(self.company)
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.INSTALLE)
        url = f'{BASE}{self.inst.id}/avancer-etape/'
        corps = {'etape': 'approvisionnement',
                 'motif_passe_outre': 'Commande à refaire'}
        entete = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
        r = self.api.post(url, corps, format='json', **entete)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        api = self._directeur()
        r = api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.INSTALLE)
        r = api.post(url, corps, format='json', **entete)
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut,
                         Installation.Statut.MATERIEL_COMMANDE)
        self.assertIn('Recul du chantier', self._journal_saut().get().detail)

    def test_acht1500_equipe_avec_entete_refus_non_marque(self):
        resas = self._resas()
        r = self._saut(self.api)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertNotIn('passe_outre_effet', r.data)
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)

    def test_acht1500_directeur_saute_avec_les_effets_de_chaque_etape(self):
        """ROUGE AVANT : 409 « un pas à la fois » même avec l'en-tête."""
        notes = self.inst.activites.count()
        r = self._saut(self._directeur())
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.INSTALLE)
        # Effets de CHAQUE étape traversée, comme pas à pas.
        self.assertIsNotNone(self.inst.date_materiel_commande)
        self.assertIsNotNone(self.inst.date_pose_reelle)
        self.assertEqual(
            (MouvementStock.objects
             .filter(reference=self.inst.reference, produit=self.panneau,
                     type_mouvement=MouvementStock.TypeMouvement.SORTIE)
             .aggregate(t=Sum('quantite'))['t']), 10)
        for phase in (JalonProjet.Phase.APPRO, JalonProjet.Phase.POSE):
            self.assertTrue(JalonProjet.objects.get(
                installation=self.inst, phase=phase).atteint)
        # Le saut est tracé : journal d'activité + historique du chantier.
        self.assertEqual(self._journal_saut().count(), 1)
        self.assertIn('de « Signé » à « Installé »',
                      self._journal_saut().get().detail)
        self.assertGreater(self.inst.activites.count(), notes)
        self.assertTrue(self.inst.activites.filter(
            body__startswith='Passe-outre du directeur : Saut du chantier'
        ).exists())

    def test_acht1500_saut_arrete_par_l_acompte_rien_ecrit(self):
        """Une condition autre que « un pas à la fois » arrête TOUT le saut :
        le 409 nomme l'étape, n'est pas marqué, et rien n'est écrit."""
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(self.company)
        profil.exiger_acompte_avant_planification = True
        profil.save(update_fields=['exiger_acompte_avant_planification'])
        resas = self._resas()
        r = self._saut(self._directeur())
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(str(r.data['statut'][0]).startswith(
            "Saut arrêté à l'étape « Planifié » : Planification refusée"))
        self.assertTrue(str(r.data['statut'][0]).endswith(
            "Rien n'a été modifié."))
        self.assertNotIn('passe_outre', r.data)
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)
        self.inst.refresh_from_db()
        self.assertIsNone(self.inst.date_materiel_commande)
        self.assertFalse(self._journal_saut().exists())

    # ── ACHT1531 — le passage manuel à « Matériel commandé » exige un bon envoyé ──

    def test_acht1531_patch_manuel_sans_bon_refuse_puis_passe(self):
        """ROUGE AVANT : 200 sans aucun bon. Sans bon : 409 en clair, rien
        écrit ; un bon au brouillon ne suffit pas ; un bon envoyé : 200."""
        from apps.stock.models import BonCommandeFournisseur
        resas = self._resas()
        r = self._patch(Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn("aucun bon de commande fournisseur de ce chantier "
                      "n'est envoyé", str(r.data['statut'][0]))
        self.assertNotIn('passe_outre', r.data)
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)
        bon = self._bon_envoye()
        BonCommandeFournisseur.objects.filter(pk=bon.pk).update(
            statut=BonCommandeFournisseur.Statut.BROUILLON)
        self.assertEqual(
            self._patch(Installation.Statut.MATERIEL_COMMANDE).status_code, 409)
        BonCommandeFournisseur.objects.filter(pk=bon.pk).update(
            statut=BonCommandeFournisseur.Statut.ENVOYE)
        r = self._patch(Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(r.status_code, 200, r.data)

    def test_acht1531_directeur_passe_outre_sans_bon(self):
        api = self._directeur()
        url = f'{BASE}{self.inst.id}/'
        corps = {'statut': Installation.Statut.MATERIEL_COMMANDE}
        r = api.patch(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = api.patch(url, corps, format='json',
                      HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut,
                         Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(self._journal_saut().count(), 1)
        self.assertIn('sans bon de commande fournisseur envoyé',
                      self._journal_saut().get().detail)

    # ── Critique du serveur (tour 2) ──────────────────────────────────────────

    def test_avancer_etape_exige_le_meme_bon_envoye(self):
        """ROUGE AVANT : 200. Société à étapes, chantier « Signé », aucun bon
        envoyé : ``avancer-etape`` rend le même 409 que le PATCH (marqué pour
        le Directeur, qui passe outre) ; avec un bon envoyé, 200."""
        from apps.installations.services import seed_stages
        seed_stages(self.company)
        url = f'{BASE}{self.inst.id}/avancer-etape/'
        corps = {'etape': 'approvisionnement'}
        resas = self._resas()
        r = self.api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn("aucun bon de commande fournisseur de ce chantier "
                      "n'est envoyé", str(r.data['statut'][0]))
        self.assertNotIn('passe_outre', r.data)
        self._assert_rien_ecrit(Installation.Statut.SIGNE, resas)
        api = self._directeur()
        r = api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = api.post(url, corps, format='json',
                     HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut,
                         Installation.Statut.MATERIEL_COMMANDE)
        self.assertEqual(self._journal_saut().count(), 1)

    def test_avancer_etape_passe_avec_un_bon_envoye(self):
        from apps.installations.services import seed_stages
        seed_stages(self.company)
        self._bon_envoye()
        r = self.api.post(f'{BASE}{self.inst.id}/avancer-etape/',
                          {'etape': 'approvisionnement'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_saut_du_directeur_sans_bon_annonce_et_inscrit(self):
        api = self._directeur()
        r = self._saut(api, entete=False)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn("Aucun bon de commande fournisseur de ce chantier "
                      "n'est envoyé", r.data['passe_outre_effet'])
        r = self._saut(api)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn('aucun bon de commande fournisseur envoyé',
                      self._journal_saut().get().detail)
