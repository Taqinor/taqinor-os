"""ACAL2065 — montée au niveau de règles 15 SEUL (patron de la migration 0165),
SANS recalcul de l'étude : À BLANC par défaut, écriture sur geste explicite.

Décision du fondateur du 15/12/2026 : montent les devis ENVOYÉS et EXPIRÉS ;
JAMAIS les acceptés ni les refusés (refus clair même demandés par
``--statuts``). Les brouillons ne sont pas montés par cette commande (un
brouillon jamais envoyé monte déjà au niveau courant à sa resynchronisation,
``domain.resynchronisation``). Un devis signé électroniquement n'est jamais
candidat (compté à part).

À BLANC (défaut, aucune option d'écriture) : candidats = devis du périmètre
dont ``regles_calcul`` < 15 et le statut est visé. Chaque candidat est rendu,
pour CHACUNE des trois sorties servies au client (document complet, format une
page, page publique : options de ``public_views._opts_quote_data_public`` du
dernier lien du devis), trois fois en mémoire par ``build_quote_data`` :
niveau actuel, témoin du même état, puis ``regles_calcul = 15`` posé sur
l'instance (jamais enregistré). On compare les VALEURS RENDUES : la charge
utile, plus ce que le rendu en tire par les fonctions mêmes du moteur
(``rendu_synthese`` = ``synthese_economies``, page 1 et page publique ;
``rendu_validite_date_seule`` = ``validite.date_seule``, la pastille). Un
drapeau ``regles_*`` qui bouge fait « changer » le devis, sauf
``regles_validite_historique`` dont tout l'effet est la pastille, mesurée (B1).
La LISTE porte chaque candidat (« niveau N » actuel → 15) et les figures qui
changeraient, avec la sortie quand elles ne changent pas dans les trois.
LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).

``--appliquer`` (``--company`` et ``--sauvegarde`` obligatoires ; en
production ``--confirmer-production`` aussi, D-ACAL-42) : pour chaque
candidat, son ancien niveau et son statut sont d'abord rangés dans le fichier
de sauvegarde JSON (jamais réécrits par une valeur déjà montée ; un fichier
déjà présent est annoncé en clair au début — devis déjà montés, première
montée, société — et refusé s'il est d'une autre société ou d'un autre
format), puis, dans
UNE transaction par devis, le niveau est relu sous verrou et posé à 15 par
``update()`` (seule la colonne ``regles_calcul`` change : ni ``lock_version``,
ni ``updated_at``, ni statut), avec une ligne de chatter ``DevisActivity``
(convention de ``domain.resynchronisation``). Aucun rendu, aucun PDF, aucun
envoi, aucune notification. Un second passage n'écrit rien ; un passage
interrompu se reprend avec le même fichier. Un devis en échec (erreur pendant
sa transaction) est annulé seul, nommé, et le lot continue ; la commande se
termine alors en erreur (code non nul) et la relancer le reprend. De même au
retour arrière.

``--retour-arriere`` (mêmes gardes) : chaque devis noté dans la sauvegarde,
toujours au niveau 15, toujours envoyé ou expiré (la tâche quotidienne fait
passer un envoyé à expiré : envoyé <-> expiré reste ramenable ; accepté, refusé
ou brouillon jamais) et toujours non signé, revient à son niveau noté (chatter
compris) ; sinon il n'est pas touché et la raison est dite. L'entrée est marquée ``retour_le`` : un second retour n'écrit rien.

    python manage.py acal_dryrun_niveau_15_seul [--company ID] [--ids 1,2] [--limit N] [--reseau] [--statuts envoye,expire]
    python manage.py acal_dryrun_niveau_15_seul --company ID --appliquer --sauvegarde CHEMIN.json [--confirmer-production]
    python manage.py acal_dryrun_niveau_15_seul --company ID --retour-arriere --sauvegarde CHEMIN.json [--confirmer-production]
"""
import json
import logging
import os
import tempfile
from datetime import datetime, timezone as dt_timezone

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.ventes.management.acal_dryrun_commun import (
    Bilan, ajouter_options, construire, devis_du_perimetre, etat_en_memoire, figures_qui_changent,
    lecture_seule,
)

#: Décision du fondateur du 15/12/2026 : les seuls statuts qui montent.
STATUTS_VISES = ('envoye', 'expire')
#: Jamais montés, même demandés (décision du 15/12/2026).
STATUTS_INTERDITS = {'accepte': '« Accepté »', 'refuse': '« Refusé »'}
#: Format du fichier de sauvegarde (lu par ``--retour-arriere``).
FORMAT_SAUVEGARDE = 'acal2065-niveau-15/1'
#: Libellés des statuts qui ne reviennent jamais en arrière (refus en clair).
LIBELLES_STATUT = {'accepte': 'accepté', 'refuse': 'refusé', 'brouillon': 'brouillon'}
RIEN_ECRIT = " Rien n'a été écrit."

logger = logging.getLogger(__name__)


def niveau_cible():
    from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111
    return REGLES_POSE_REELLE_2111  # le niveau 15


#: Sorties servies au client, dans l'ordre d'impression (B1).
SORTIES = ('document complet', 'une page', 'page publique')
#: Drapeaux dont TOUT l'effet rendu est une valeur rendue comparée ici :
#: ``regles_validite_historique`` n'est lu que par ``validite.date_seule``.
DRAPEAUX_MESURES = frozenset({'regles_validite_historique'})


def options_des_sorties(devis):
    """``[(libellé, options du rendu)]`` des trois sorties. Page publique : les
    options de la page client (``_opts_quote_data_public``) du dernier lien du
    devis (sans lien : celles d'un lien sans jeton)."""
    from apps.ventes.models import ShareLink
    from apps.ventes.public_views import _opts_quote_data_public
    lien = ShareLink.objects.filter(devis_id=devis.pk).order_by('-pk').first()
    return [(SORTIES[0], {'pdf_mode': 'full'}), (SORTIES[1], {'pdf_mode': 'onepage'}),
            (SORTIES[2], _opts_quote_data_public(lien))]


def valeurs_rendues(devis, data, options):
    """La charge utile, plus les valeurs que le rendu en tire par les fonctions
    du moteur : pastille de validité (``validite.date_seule``) et, pour le
    rendu résidentiel, la synthèse de la page 1 et de la page publique
    (``synthese_economies``, drapeaux du rendu posés comme le renderer, dans un
    contexte isolé)."""
    import contextvars

    from apps.ventes.quote_engine import validite
    from apps.ventes.quote_engine.montants import poser_regles_du_rendu
    from apps.ventes.quote_engine.residential.renderer import is_residential, synthese_economies
    rendu = dict(data or {})
    rendu['rendu_validite_date_seule'] = validite.date_seule(rendu)
    if is_residential(devis, options):
        def synthese():
            poser_regles_du_rendu(rendu)
            return synthese_economies(rendu)
        rendu['rendu_synthese'] = contextvars.copy_context().run(synthese)
    return rendu


def comparer(devis):
    """``(change, instables, {figure: {sorties}})`` sur les trois sorties."""
    cible = niveau_cible()
    change, instables, sorties = {}, set(), {}
    for libelle, options in options_des_sorties(devis):
        def rendre(opts=options):
            return valeurs_rendues(devis, construire(devis, opts), opts)
        avant, temoin = rendre(), rendre()
        with etat_en_memoire(devis, regles_calcul=cible):
            apres = rendre()
        bouge, instable = figures_qui_changent(avant, temoin, apres)
        instables |= instable
        for figure, valeurs in bouge.items():
            change.setdefault(figure, valeurs)
            sorties.setdefault(figure, set()).add(libelle)
    return dict(sorted(change.items())), instables, sorties


def lire_statuts(valeur):
    """Les statuts demandés, validés ; un refus dit l'option et la raison."""
    demandes = [s for s in str(valeur or '').replace(' ', '').split(',') if s]
    if not demandes:
        raise CommandError('Option --statuts : aucun statut donné ; valeurs permises : envoye, expire.' + RIEN_ECRIT)
    interdits = [s for s in demandes if s in STATUTS_INTERDITS]
    if interdits:
        raise CommandError(
            'Option --statuts : les devis « Accepté » et « Refusé » ne montent jamais au niveau 15 '
            '(décision du fondateur du 15/12/2026). Retirez ' + ', '.join(f'« {s} »' for s in interdits)
            + ' de la liste.' + RIEN_ECRIT)
    if 'brouillon' in demandes:
        raise CommandError(
            'Option --statuts : les brouillons ne sont pas montés par cette commande (la décision du '
            '15/12/2026 vise les devis envoyés et expirés ; un brouillon jamais envoyé monte déjà au '
            'niveau courant à sa resynchronisation).' + RIEN_ECRIT)
    inconnus = [s for s in demandes if s not in STATUTS_VISES]
    if inconnus:
        raise CommandError('Option --statuts : statut inconnu ' + ', '.join(f'« {s} »' for s in inconnus)
                           + ' ; valeurs permises : envoye, expire.' + RIEN_ECRIT)
    return tuple(s for s in STATUTS_VISES if s in demandes)


class Sauvegarde:
    """Fichier JSON rejouable : ``{"format", "niveau_cible", "societe",
    "devis": {"<pk>": {"regles_calcul", "statut", "note_le", "monte_le",
    "retour_le"}}}``. Ni référence, ni montant, ni nom de client. Chaque
    écriture du fichier passe par un fichier temporaire du même dossier puis
    ``os.replace`` (jamais un fichier à moitié écrit)."""

    def __init__(self, chemin, societe, creer):
        self.chemin = chemin
        self.reprise = os.path.exists(chemin)
        if self.reprise:
            with open(chemin, encoding='utf-8') as fichier:
                try:
                    self.contenu = json.load(fichier)
                except ValueError:
                    raise CommandError(f'Option --sauvegarde : le fichier {chemin} n\'est pas une sauvegarde '
                                       'lisible de cette commande.' + RIEN_ECRIT) from None
            if not isinstance(self.contenu, dict) or self.contenu.get('format') != FORMAT_SAUVEGARDE:
                raise CommandError(f'Option --sauvegarde : le fichier {chemin} n\'est pas une sauvegarde '
                                   'de cette commande.' + RIEN_ECRIT)
            if self.contenu.get('societe') != societe:
                raise CommandError(f'Option --sauvegarde : ce fichier est celui de la société '
                                   f'{self.contenu.get("societe")}, pas de la société {societe}.' + RIEN_ECRIT)
        elif creer:
            self.contenu = {'format': FORMAT_SAUVEGARDE, 'niveau_cible': niveau_cible(),
                            'societe': societe, 'devis': {}}
        else:
            raise CommandError(f'Option --sauvegarde : le fichier {chemin} n\'existe pas ; '
                               'aucun retour arrière possible sans lui.' + RIEN_ECRIT)

    @property
    def entrees(self):
        return self.contenu['devis']

    def annonce(self):
        """R3 : un fichier déjà présent n'est jamais repris en silence. Rend la
        ligne qui le dit (devis déjà montés, déjà revenus, première montée,
        société), ou ``None`` pour un fichier neuf."""
        if not self.reprise:
            return None
        entrees = self.entrees.values()
        montes = sum(1 for e in entrees if e.get('monte_le') and not e.get('retour_le'))
        revenus = sum(1 for e in entrees if e.get('retour_le'))
        dates = [e['monte_le'] for e in entrees if e.get('monte_le')]
        premiere = 'aucune'
        if dates:
            moment = datetime.fromisoformat(min(dates))
            if moment.tzinfo is not None:
                moment = moment.astimezone(dt_timezone.utc)
            premiere = moment.strftime('le %d/%m/%Y à %H:%M') + (' UTC' if moment.tzinfo is not None else '')
        return (f'fichier de sauvegarde existant repris : {self.chemin} ; {montes} devis déjà montés, '
                f'{revenus} déjà revenus en arrière ; première montée {premiere} ; '
                f'société {self.contenu.get("societe")}')

    def noter(self, devis):
        """Range l'ancien niveau AVANT l'écriture. Une entrée existante (passage
        interrompu) n'est jamais réécrite ; seule une entrée déjà revenue en
        arrière est remplacée (le devis est alors de nouveau sous 15)."""
        entree = self.entrees.get(str(devis.pk))
        if entree is not None and not entree.get('retour_le'):
            return
        self.entrees[str(devis.pk)] = {
            'regles_calcul': devis.regles_calcul, 'statut': devis.statut,
            'note_le': timezone.now().isoformat(), 'monte_le': None, 'retour_le': None}
        self.ecrire()

    def marquer(self, pk, cle):
        self.entrees[str(pk)][cle] = timezone.now().isoformat()
        self.ecrire()

    def ecrire(self):
        dossier = os.path.dirname(os.path.abspath(self.chemin))
        descripteur, temporaire = tempfile.mkstemp(dir=dossier, prefix='.sauvegarde-', suffix='.json')
        try:
            with os.fdopen(descripteur, 'w', encoding='utf-8') as fichier:
                json.dump(self.contenu, fichier, ensure_ascii=False, indent=2, sort_keys=True)
                fichier.flush()
                os.fsync(fichier.fileno())
            os.replace(temporaire, self.chemin)
        except BaseException:
            if os.path.exists(temporaire):
                os.remove(temporaire)
            raise


def texte_montee(cible):
    """F3 : texte du chatter lu par le commercial, sans code interne ni nom
    technique (l'ancien et le nouveau niveau sont dans la ligne elle-même)."""
    return (f'Niveau des règles de calcul monté à {cible} (décision du fondateur du 15/12/2026), '
            "sans recalcul de l'étude ; aucun envoi, statut inchangé.")


#: F3 : texte du chatter au retour arrière (mêmes règles que ``texte_montee``).
TEXTE_RETOUR = ("Niveau des règles de calcul remis à son niveau d'avant (retour arrière de la montée "
                'décidée le 15/12/2026) ; aucun envoi, statut inchangé.')


def _journaliser(devis, ancien, nouveau, texte):
    from apps.ventes.models import DevisActivity
    DevisActivity.objects.create(
        company_id=devis.company_id, devis_id=devis.pk, kind=DevisActivity.Kind.MODIFICATION,
        field='regles_calcul', field_label='Règles de calcul',
        old_value=str(ancien), new_value=str(nouveau), body=texte)


def monter_un_devis(devis, statuts, cible):
    """Une transaction : relit le devis sous verrou (même société, toujours sous
    ``cible``, statut visé, non signé), pose ``cible`` par ``update()`` et
    journalise. Rend l'ancien niveau, ou ``None`` si le devis a changé."""
    from apps.ventes.models import Devis
    with transaction.atomic():
        verrou = (Devis.objects.select_for_update()
                  .filter(pk=devis.pk, company_id=devis.company_id, regles_calcul__lt=cible,
                          statut__in=statuts)
                  .values('regles_calcul').first())
        if verrou is None or Devis.objects.filter(pk=devis.pk, signature__isnull=False).exists():
            return None
        Devis.objects.filter(pk=devis.pk).update(regles_calcul=cible)
        _journaliser(devis, verrou['regles_calcul'], cible, texte_montee(cible))
        return verrou['regles_calcul']


def ramener_un_devis(pk, societe, entree, cible):
    """Une transaction : ramène le devis à son niveau noté s'il est toujours au
    niveau ``cible``, au statut noté et non signé. Rend la raison d'un refus,
    ou ``None`` quand il est revenu."""
    from apps.ventes.models import Devis
    with transaction.atomic():
        ligne = (Devis.objects.select_for_update().filter(pk=pk, company_id=societe)
                 .values('regles_calcul', 'statut').first())
        if ligne is None:
            return 'introuvable dans cette société'
        if ligne['regles_calcul'] == entree['regles_calcul']:
            return "déjà à son niveau d'avant (jamais monté), non touché"
        if ligne['regles_calcul'] != cible:
            return f'niveau changé depuis la montée ({ligne["regles_calcul"]}), non touché'
        # R1 : la tâche quotidienne (recouvrement) fait passer un envoyé à expiré ;
        # envoyé <-> expiré reste ramenable, tout autre statut jamais.
        if ligne['statut'] not in STATUTS_VISES:
            libelle = LIBELLES_STATUT.get(ligne['statut'], ligne['statut'])
            return (f'statut « {libelle} » depuis la montée ({entree["statut"]} -> {ligne["statut"]}) : '
                    'seuls envoyé et expiré reviennent, non touché')
        if Devis.objects.filter(pk=pk, signature__isnull=False).exists():
            return 'signé électroniquement depuis la montée, intouché'
        Devis.objects.filter(pk=pk).update(regles_calcul=entree['regles_calcul'])
        _journaliser(Devis(pk=pk, company_id=societe), cible, entree['regles_calcul'], TEXTE_RETOUR)
        return None


def signaler_echecs(ecrire, echecs):
    """Nomme les devis en échec (identifiant interne) et termine en erreur
    (code de sortie non nul) s'il y en a : relancer la même commande les reprend."""
    if not echecs:
        return
    ecrire(f'devis en échec : {len(echecs)} (identifiants internes : {", ".join(str(pk) for pk in echecs)})')
    raise CommandError(f'{len(echecs)} devis en échec : rien n\'a été écrit pour eux, les autres sont faits. '
                       'Relancez la même commande pour les reprendre.')


class Command(BaseCommand):
    help = ("ACAL2065 — devis envoyés et expirés, non signés, sous le niveau de règles 15 : À BLANC par "
            "défaut (liste et figures client qui changeraient) ; --appliquer les monte au niveau 15 "
            "(niveau seul, sans recalcul d'étude) avec sauvegarde ; --retour-arriere les ramène.")

    def add_arguments(self, parser):
        ajouter_options(parser)
        # --dry-run reste sans effet à blanc, mais ici il doit se voir quand il est tapé :
        # sans lui la valeur est None, tapé elle vaut True (refusé avec une écriture).
        parser.set_defaults(dry_run=None)
        parser.add_argument('--statuts', default=','.join(STATUTS_VISES),
                            help='statuts visés, parmi envoye et expire (accepte, refuse et brouillon refusés)')
        mode = parser.add_mutually_exclusive_group()
        mode.add_argument('--appliquer', action='store_true',
                          help='écrit la montée au niveau 15 (sans cette option : à blanc, rien n\'est écrit)')
        mode.add_argument('--retour-arriere', action='store_true',
                          help='ramène les devis de la sauvegarde à leur niveau d\'avant')
        parser.add_argument('--sauvegarde', default=None,
                            help='fichier JSON des anciennes valeurs (obligatoire pour écrire)')
        parser.add_argument('--confirmer-production', action='store_true',
                            help='requis pour écrire sur un environnement de production (D-ACAL-42)')

    def handle(self, *args, **opts):
        ecriture = '--appliquer' if opts.get('appliquer') else '--retour-arriere' if opts.get('retour_arriere') else None
        if opts.get('dry_run') and ecriture:
            raise CommandError(f'Options --dry-run et {ecriture} incompatibles : --dry-run demande de ne rien '
                               f'écrire, {ecriture} écrit. Rien n\'a été écrit ; retirez l\'une des deux.')
        statuts = lire_statuts(opts.get('statuts'))
        if opts.get('appliquer') or opts.get('retour_arriere'):
            return self._ecrire(statuts, opts)
        cible = niveau_cible()
        bilan = Bilan(f'ACAL2065 — montée au niveau {cible} seul, sans recalcul d\'étude',
                      libelle_hors_tache=f'déjà au niveau {cible} ou plus',
                      libelle_hors_statut='statut non visé, jamais candidats',
                      drapeaux_mesures=DRAPEAUX_MESURES, sorties=SORTIES)
        self.stdout.write(f'À BLANC (rien n\'est écrit) ; statuts visés : {", ".join(statuts)} ; '
                          f'chaque devis de la LISTE passerait de son niveau au niveau {cible}')
        self.stdout.write(f'sorties comparées (valeurs rendues au client) : {", ".join(SORTIES)}')
        with lecture_seule() as etat:
            for devis in devis_du_perimetre(opts).iterator():
                bilan.trier(devis, concerne=devis.regles_calcul < cible, statut_vise=devis.statut in statuts)
            bilan.comparer(comparer, opts.get('limit'), reseau=opts.get('reseau'))
        bilan.imprimer(self.stdout.write, etat, detail=opts.get('detail'), liste=bilan.candidats,
                       montants=False)  # D-ACAL-243 : liste sans montant

    def _ecrire(self, statuts, opts):
        from core import checks
        if not opts.get('sauvegarde'):
            raise CommandError('Option --sauvegarde : donnez le chemin du fichier où ranger les anciennes '
                               'valeurs (obligatoire pour écrire ou revenir en arrière).' + RIEN_ECRIT)
        if not opts.get('company'):
            raise CommandError('Option --company : obligatoire pour écrire ou revenir en arrière '
                               '(une seule société à la fois).' + RIEN_ECRIT)
        if checks.environnement_de_production() and not opts.get('confirmer_production'):
            raise CommandError('Environnement de production : ajoutez --confirmer-production pour écrire.'
                               + RIEN_ECRIT)
        societe, cible = opts['company'], niveau_cible()
        if opts.get('retour_arriere'):
            return self._retour_arriere(Sauvegarde(opts['sauvegarde'], societe, creer=False), societe, cible)
        bilan = Bilan('tri', libelle_hors_statut='hors statut')
        for devis in devis_du_perimetre(opts).iterator():
            bilan.trier(devis, concerne=devis.regles_calcul < cible, statut_vise=devis.statut in statuts)
        candidats = bilan.candidats
        if opts.get('limit') is not None:
            candidats = candidats[:max(opts['limit'], 0)]
        # Lue et contrôlée d'emblée ; le fichier n'est écrit que s'il y a un devis à noter.
        sauvegarde = Sauvegarde(opts['sauvegarde'], societe, creer=True)
        ecrire = self.stdout.write
        ecrire(f'ACAL2065 — ÉCRITURE : montée au niveau {cible} seul (société {societe}, statuts visés : '
               f'{", ".join(statuts)}) ; sauvegarde : {opts["sauvegarde"]}')
        if sauvegarde.annonce():
            ecrire(sauvegarde.annonce())
        montes, echecs = 0, []
        for devis in candidats:
            try:
                sauvegarde.noter(devis)  # l'ancienne valeur est rangée AVANT l'écriture
                ancien = monter_un_devis(devis, statuts, cible)
            except Exception as exc:  # noqa: BLE001 — un devis en échec n'arrête pas le lot ; sa transaction est annulée
                logger.warning('ACAL2065 : montée impossible pour le devis %s', devis.pk, exc_info=True)
                echecs.append(devis.pk)
                ecrire(f'  devis {devis.pk} ({devis.statut}) : ÉCHEC, rien n\'a été écrit pour ce devis '
                       f'({type(exc).__name__})')
                continue
            if ancien is None:
                ecrire(f'  devis {devis.pk} ({devis.statut}) : changé entre-temps, non touché')
                continue
            sauvegarde.marquer(devis.pk, 'monte_le')
            montes += 1
            ecrire(f'  devis {devis.pk} ({devis.statut}) : niveau {ancien} -> {cible}')
        ecrire(f'signés électroniquement, intouchés : {len(bilan.signes)} ; statut non visé, intouchés : '
               f'{len(bilan.hors_statut)}')
        ecrire(f'devis montés au niveau {cible} : {montes}')
        signaler_echecs(ecrire, echecs)

    def _retour_arriere(self, sauvegarde, societe, cible):
        ecrire = self.stdout.write
        ecrire(f'ACAL2065 — RETOUR ARRIÈRE depuis {sauvegarde.chemin} (société {societe})')
        ecrire(sauvegarde.annonce())
        revenus, echecs = 0, []
        for pk, entree in sorted(sauvegarde.entrees.items(), key=lambda e: int(e[0])):
            if entree.get('retour_le'):
                continue
            try:
                refus = ramener_un_devis(int(pk), societe, entree, cible)
            except Exception as exc:  # noqa: BLE001 — un devis en échec n'arrête pas le retour ; sa transaction est annulée
                logger.warning('ACAL2065 : retour arrière impossible pour le devis %s', pk, exc_info=True)
                echecs.append(int(pk))
                ecrire(f'  devis {pk} : ÉCHEC, rien n\'a été écrit pour ce devis ({type(exc).__name__})')
                continue
            if refus:
                ecrire(f'  devis {pk} : {refus}')
                continue
            sauvegarde.marquer(pk, 'retour_le')
            revenus += 1
            ecrire(f'  devis {pk} : niveau {cible} -> {entree["regles_calcul"]}')
        ecrire(f'devis revenus à leur niveau d\'avant : {revenus}')
        signaler_echecs(ecrire, echecs)
