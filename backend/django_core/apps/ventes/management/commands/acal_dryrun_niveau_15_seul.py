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
dernier lien du devis), trois fois en mémoire : niveau actuel, témoin du même
état, puis ``regles_calcul = 15`` posé sur l'instance (jamais enregistré).
N1 : seul ce que le client LIT compte. Document complet et une page : le
texte du HTML que la production remet à WeasyPrint (même dispatch des
renderers, charge utile et rendu dans un même contexte). Page publique : la
charge utile assainie et ce que ``proposal_data`` en tire (synthèses,
pastille de validité). Un drapeau interne ``regles_*`` ne compte jamais en
soi : s'il modifie une valeur rendue (facture « après », arrondi affiché,
mention de validité), le devis change par CETTE valeur ; s'il bouge seul, le
devis est rangé à part, « même rendu », compté et nommé. La LISTE porte
chaque candidat (« niveau N » actuel → 15) et les figures qui changeraient,
avec la sortie quand elles ne changent pas dans les trois. Un devis « même
rendu » reste dans la LISTE relue : ``--appliquer --ids`` le monte comme les
autres. Un devis dont aucune option ne contient d'onduleur (le moteur refuse
son document à options, souvent un devis de démonstration) est « écarté » : dit
en clair, compté à la fin, hors de la LISTE et jamais proposé à ``--appliquer`` ;
les suivants sont rendus. ``--appliquer`` refuse, sans rien écrire, un devis
de ``--ids`` dont aucune ligne ne porte d'onduleur.
LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).

``--appliquer`` (``--company`` et ``--sauvegarde`` obligatoires ; en
production ``--confirmer-production`` aussi, D-ACAL-42) : pour chaque
candidat, son ancien niveau et son statut sont d'abord rangés dans le fichier
de sauvegarde JSON, copie en plus jamais écrasée (une entrée n'est jamais
réécrite ; celle d'un devis revenu puis remonté est gardée sous
``precedentes`` ; un fichier déjà présent est annoncé en clair au début —
devis déjà montés, première montée, société — et refusé s'il est d'une autre
société ou d'un autre format), puis, dans UNE transaction par devis, le
niveau est relu sous verrou et posé à 15 par ``update()`` (seule la colonne
``regles_calcul`` change : ni ``lock_version``, ni ``updated_at``, ni
statut), avec, DANS LA MÊME TRANSACTION, une ligne de chatter
``DevisActivity`` (convention de ``domain.resynchronisation``) dont
l'ancienne valeur est l'ancien niveau : c'est la trace de retour EN BASE
(B2, arbitrage de l'orchestrateur : une commande, aucune migration). Aucun
rendu, aucun PDF, aucun envoi, aucune notification. Un second passage n'écrit rien ; un passage
interrompu se reprend avec le même fichier. Un devis en échec (erreur pendant
sa transaction) est annulé seul, nommé, et le lot continue ; la commande se
termine alors en erreur (code non nul) et la relancer le reprend. De même au
retour arrière.

``--retour-arriere`` (``--company`` obligatoire) : À BLANC par défaut, il
dit quels devis reviendraient et à quel niveau, sans rien écrire ; il
n'écrit qu'avec ``--appliquer`` (en production ``--confirmer-production``
aussi). L'ancien niveau est RELU EN BASE, sans le fichier : pour chaque devis
de la société, la DERNIÈRE ligne de chatter écrite par cette commande (même
société, même devis, champ des règles, sans auteur, texte exact de la montée
ou du retour ; toute autre ligne est ignorée) ; si c'est une montée, son
ancienne valeur est le niveau d'avant ; si c'est un retour, le devis est déjà
revenu et n'est pas touché. Un devis toujours au niveau 15, toujours envoyé
ou expiré (la tâche quotidienne fait passer un envoyé à expiré : envoyé <->
expiré reste ramenable ; accepté, refusé ou brouillon jamais) et toujours non
signé revient à ce niveau, chatter compris ; sinon il n'est pas touché et la
raison est dite. ``--sauvegarde`` y est facultatif : s'il est donné, le
fichier doit dire le même ancien niveau que la base (sinon le devis n'est pas
touché), et son entrée est marquée ``retour_le``.

    python manage.py acal_dryrun_niveau_15_seul [--company ID] [--ids 1,2] [--limit N] [--reseau]
        [--statuts envoye,expire] [--max 147 : au-delà, refus, rien écrit (toutes les formes) ;
         jamais plus de 147 en tout, devis déjà montés compris, toutes sociétés]
    python manage.py acal_dryrun_niveau_15_seul --company ID --appliquer --ids 1,2 --sauvegarde CHEMIN.json
        [--confirmer-production]
    python manage.py acal_dryrun_niveau_15_seul --company ID --retour-arriere [--ids 1,2] [--sauvegarde CHEMIN.json]
    python manage.py acal_dryrun_niveau_15_seul --company ID --retour-arriere --appliquer --ids 1,2
        [--sauvegarde CHEMIN.json] [--confirmer-production]
"""
import contextlib
import contextvars
import hashlib
import json
import logging
import os
import tempfile
from collections import Counter
from datetime import datetime, timezone as dt_timezone
from html.parser import HTMLParser

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.ventes.management.acal_dryrun_commun import (
    LIBELLE_ECARTE, Bilan, ajouter_options, construire_ou_ecarter, devis_du_perimetre, ecartes_sans_trace,
    est_drapeau_regles, etat_en_memoire, figures_qui_changent, lecture_seule, ligne_ecartes, nommer_ecartes,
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
#: D-ACAL-297 : plafond de la sélection (au-delà : refus, nouvelle question au fondateur).
PLAFOND = 147
SIGNES_AUTREMENT = 'signés autrement (acceptation notée, signature archivée ou bon de commande)'

logger = logging.getLogger(__name__)


def niveau_cible():
    from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111
    return REGLES_POSE_REELLE_2111  # le niveau 15


#: Sorties servies au client, dans l'ordre d'impression (B1).
SORTIES = ('document complet', 'une page', 'page publique')
#: Figure « ce que le client lit dans le document » (document complet, une page).
TEXTE_DOCUMENT = 'texte du document'


def options_des_sorties(devis):
    """``[(libellé, options du rendu)]`` des trois sorties. Page publique : les
    options de la page client (``_opts_quote_data_public``) du dernier lien du
    devis (sans lien : celles d'un lien sans jeton)."""
    from apps.ventes.models import ShareLink
    from apps.ventes.public_views import _opts_quote_data_public
    lien = ShareLink.objects.filter(devis_id=devis.pk).order_by('-pk').first()
    return [(SORTIES[0], {'pdf_mode': 'full'}), (SORTIES[1], {'pdf_mode': 'onepage'}),
            (SORTIES[2], _opts_quote_data_public(lien))]


class _TexteLu(HTMLParser):
    """Ce que le client lit dans un HTML de document : chaque nœud de texte
    (espaces réduits), hors ``style`` et ``script``, plus une empreinte de
    chaque image (graphique rendu en image)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.fragments, self._masque = Counter(), 0

    def handle_starttag(self, tag, attrs):
        if tag in ('style', 'script'):
            self._masque += 1
        elif tag == 'img':
            source = dict(attrs).get('src') or ''
            self.fragments[f'[image {hashlib.sha256(source.encode()).hexdigest()[:16]}]'] += 1

    def handle_endtag(self, tag):
        if tag in ('style', 'script') and self._masque:
            self._masque -= 1

    def handle_data(self, data):
        texte = ' '.join(data.split())
        if texte and not self._masque:
            self.fragments[texte] += 1


def texte_lu(html):
    """``Counter`` des fragments lus par le client dans ``html``."""
    lecteur = _TexteLu()
    lecteur.feed(str(html or ''))
    lecteur.close()
    return lecteur.fragments


def _premier_passage(marche, module, data_rendu):
    """Le HTML du premier passage de ``module.render_pdf_bytes`` : mêmes
    drapeaux de rendu posés, même ``_augment``, même ``build_html`` (le second
    passage ne fait que répartir le vide des pages)."""
    from apps.ventes.quote_engine.montants import poser_regles_origine
    origine, arrondi = data_rendu.get('regles_calcul_origine'), data_rendu.get('regles_arrondi_historique')
    if marche in ('commercial', 'industriel'):
        if marche == 'commercial':
            from apps.ventes.quote_engine.commercial import render
        else:
            from apps.ventes.quote_engine.industriel import render
        poser_regles_origine(origine, avant_2710=data_rendu.get('regles_avant_2710'), arrondi_historique=arrondi)
        return render.build_html(module._augment(data_rendu))  # palier de densité 0 (``pdf_adaptatif``)
    poser_regles_origine(origine, arrondi_historique=arrondi)
    if marche == 'agricole':
        from apps.ventes.quote_engine.agricole import pages
        return pages.build_html(module._augment(data_rendu))
    from apps.ventes.quote_engine.residential import render
    return render.build_html(module._augment(data_rendu))


def html_du_document(devis, data, options):
    """Le HTML que ``generate_premium_devis_pdf`` remet à WeasyPrint pour ces
    options : même dispatch (mode retenu par le builder, registre des
    renderers dans l'ordre, refus ``Unsupported`` ⇒ entrée suivante, C&I sans
    rendu ⇒ refus, sinon moteur legacy sur la donnée non échappée). Une autre
    erreur d'un renderer (repli legacy en production) remonte : le devis est
    compté « rendu impossible », jamais comparé sur un autre document."""
    from apps.ventes.quote_engine.builder import echapper_textes_client, registre_renderers
    from apps.ventes.quote_engine.generate_devis_premium import _RENDER_LOCK, render_html_for
    dispatch = dict(options or {})
    dispatch['pdf_mode'] = data.get('pdf_mode') or dispatch.get('pdf_mode') or 'full'
    data_rendu = echapper_textes_client(data)
    servi = None
    for marche, module, sert in registre_renderers():
        if not sert(devis, dispatch):
            continue
        servi = marche
        try:
            return _premier_passage(marche, module, data_rendu)
        except module.Unsupported:
            continue
    if servi in ('commercial', 'industriel'):
        raise ValueError('rendu premium C&I refusé, aucun repli legacy')
    with _RENDER_LOCK:
        return render_html_for(data)


def valeurs_publiques(devis, data):
    """Ce que la page publique reçoit : la charge utile assainie
    (``_strip_confidential_deep``), plus les valeurs que ``proposal_data`` en
    tire par les fonctions du moteur : synthèse résidentielle (facture
    « après », ``synthese_economies``), agricole et C&I, pastille de validité
    (``validite.date_seule``)."""
    from apps.ventes.public_views import _strip_confidential_deep
    from apps.ventes.quote_engine import validite
    from apps.ventes.quote_engine.ci.synthese import synthese_ci
    from apps.ventes.quote_engine.residential.renderer import is_residential, synthese_economies
    rendu = dict(_strip_confidential_deep(data or {}))
    rendu['rendu_validite_date_seule'] = validite.date_seule(rendu)
    if is_residential(devis, {'pdf_mode': 'full'}):
        rendu['rendu_synthese'] = synthese_economies(rendu)
    if str(rendu.get('mode_installation') or '').strip().lower() == 'agricole':
        from apps.ventes.quote_engine.agricole.synthese import synthese_agricole
        rendu['rendu_synthese_agricole'] = synthese_agricole(rendu)
    rendu['rendu_synthese_ci'] = synthese_ci(rendu)
    return rendu


def rendre_sortie(devis, libelle, options):
    """``(valeurs comparées, fragments lus ou None)`` d'une sortie. La charge
    utile et son rendu tournent dans UN contexte neuf : les drapeaux de rendu
    que le builder pose (variables de contexte) sont ceux que le rendu lit, et
    ne fuient ni vers l'autre rendu ni vers l'autre devis. Document complet et
    une page : seuls les drapeaux ``regles_*`` de la charge utile sont gardés
    en valeurs (pour nommer un « même rendu ») ; ce qui est lu est le texte
    du document."""
    def tout():
        data = construire_ou_ecarter(devis, options)
        if libelle == SORTIES[2]:
            return valeurs_publiques(devis, data), None
        drapeaux = {k: v for k, v in (data or {}).items() if est_drapeau_regles(k)}
        return drapeaux, texte_lu(html_du_document(devis, data, options))
    return contextvars.copy_context().run(tout)


def ecart_texte(avant, temoin, apres):
    """``(fragments qui changent, fragments instables)`` — un fragment qui
    diffère déjà entre deux rendus du même état n'est jamais compté."""
    instables = set((avant - temoin) + (temoin - avant))
    ecart = (avant - apres) + (apres - avant)
    return sum(n for fragment, n in ecart.items() if fragment not in instables), instables


def comparer(devis):
    """``(change, instables, {figure: {sorties}})`` sur les trois sorties."""
    cible = niveau_cible()
    change, instables, sorties = {}, set(), {}
    for libelle, options in options_des_sorties(devis):
        avant, temoin = rendre_sortie(devis, libelle, options), rendre_sortie(devis, libelle, options)
        with etat_en_memoire(devis, regles_calcul=cible):
            apres = rendre_sortie(devis, libelle, options)
        bouge, instable = figures_qui_changent(avant[0], temoin[0], apres[0])
        instables |= instable
        if avant[1] is not None:
            fragments, instable = ecart_texte(avant[1], temoin[1], apres[1])
            if instable:
                instables.add(f'{TEXTE_DOCUMENT} ({libelle})')
            if fragments:
                bouge[TEXTE_DOCUMENT] = (sum(avant[1].values()), sum(apres[1].values()))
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

    def __init__(self, chemin, societe, creer, pour_retour=False):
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
        elif pour_retour:
            raise CommandError(f'Option --sauvegarde : le fichier {chemin} n\'existe pas. Le retour arrière '
                               'relit les anciens niveaux en base : retirez --sauvegarde pour revenir sans '
                               'lui.' + RIEN_ECRIT)
        else:
            raise CommandError(f'Option --sauvegarde : le fichier {chemin} n\'existe pas.' + RIEN_ECRIT)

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
        interrompu) n'est jamais réécrite ; celle d'un devis déjà revenu en
        arrière (de nouveau sous 15) est gardée sous ``precedentes`` de la
        nouvelle : le fichier n'est jamais écrasé (B2)."""
        entree = self.entrees.get(str(devis.pk))
        if entree is not None and not entree.get('retour_le'):
            return
        nouvelle = {'regles_calcul': devis.regles_calcul, 'statut': devis.statut,
                    'note_le': timezone.now().isoformat(), 'monte_le': None, 'retour_le': None}
        if entree is not None:
            nouvelle['precedentes'] = entree.pop('precedentes', []) + [entree]
        self.entrees[str(devis.pk)] = nouvelle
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
    return (f'Niveau des règles de calcul monté à {cible} (décisions du fondateur du 15/12/2026 et du '
            "19/12/2026, 147 devis au plus), sans recalcul de l'étude ; aucun envoi, statut inchangé.")


def textes_montee(cible):
    """Les textes de montée relus en base : l'actuel et celui d'avant la décision du 19/12/2026
    (une montée déjà tracée reste lisible au retour arrière et au compte du plafond)."""
    return (texte_montee(cible), f'Niveau des règles de calcul monté à {cible} (décision du fondateur du '
            "15/12/2026), sans recalcul de l'étude ; aucun envoi, statut inchangé.")


#: F3 : texte du chatter au retour arrière (mêmes règles que ``texte_montee``).
TEXTE_RETOUR = ("Niveau des règles de calcul remis à son niveau d'avant (retour arrière de la montée "
                'décidée le 15/12/2026) ; aucun envoi, statut inchangé.')


def q_signe_autrement():
    """Devis signés autrement qu'en ligne : acceptation datée ou nommée, signature
    archivée (vente dés-acceptée), bon de commande. Jamais montés ni ramenés."""
    from django.db.models import Q
    return (Q(date_acceptation__isnull=False) | ~Q(accepte_par_nom='') | Q(signatures_archivees__isnull=False)
            | Q(bon_commande__isnull=False))


def signes_autrement(qs):
    return set(qs.filter(q_signe_autrement()).values_list('pk', flat=True))


def refuser_au_dela_du_plafond(nombre, plafond, deja=0):
    """Refus (code de sortie non nul) d'une sélection qui, avec les ``deja`` devis déjà montés par
    la commande ailleurs que dans elle, dépasse ``--max`` (147 au plus, D-ACAL-297)."""
    if plafond > PLAFOND:
        raise CommandError(f'Plafond de {plafond} devis demandé : la décision du fondateur du 19/12/2026 '
                           f'autorise {PLAFOND} devis au plus, en tout.{RIEN_ECRIT}')
    if nombre + deja > plafond:
        raise CommandError(f'Sélection de {nombre} devis (déjà montés par cette commande : {deja}) au-delà du '
                           f'plafond de {plafond} (--max) : la commande refuse.{RIEN_ECRIT} Au-delà de '
                           f'{PLAFOND} devis en tout, reposez la question au fondateur.')


def montes_par_la_commande(cible):
    """Devis de TOUTES les sociétés dont la dernière trace de cette commande est une montée vers
    ``cible`` (pas encore revenus) : ils comptent dans le plafond de 147 en tout."""
    from apps.ventes.models import DevisActivity
    montees = textes_montee(cible)
    dernieres = dict(DevisActivity.objects.filter(
        kind=DevisActivity.Kind.MODIFICATION, field='regles_calcul', user__isnull=True,
        body__in=(*montees, TEXTE_RETOUR)).order_by('devis_id', 'pk').values_list('devis_id', 'body'))
    return {pk for pk, corps in dernieres.items() if corps in montees}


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
    from django.db.models import Q

    from apps.ventes.models import Devis
    with transaction.atomic():
        verrou = (Devis.objects.select_for_update()
                  .filter(pk=devis.pk, company_id=devis.company_id, regles_calcul__lt=cible,
                          statut__in=statuts)
                  .values('regles_calcul').first())
        signe = Devis.objects.filter(pk=devis.pk).filter(Q(signature__isnull=False) | q_signe_autrement())
        if verrou is None or signe.exists():
            return None
        Devis.objects.filter(pk=devis.pk).update(regles_calcul=cible)
        _journaliser(devis, verrou['regles_calcul'], cible, texte_montee(cible))
        return verrou['regles_calcul']


#: États de la dernière trace de cette commande dans le journal d'un devis (B2).
MONTE, REVENU, ILLISIBLE = 'monte', 'revenu', 'illisible'


def traces_en_base(societe, cible, ids=None):
    """B2 — ``{pk: (état, ancien niveau)}`` relu EN BASE : pour chaque devis de
    ``societe``, la DERNIÈRE ligne de chatter écrite par cette commande. Une
    ligne n'est lue que si TOUT concorde : même société (ligne et devis),
    modification du champ des règles, sans auteur (aucune ligne d'utilisateur),
    texte exact de la montée vers ``cible`` ou du retour. ``MONTE`` porte
    l'ancien niveau (ancienne valeur, entier sous ``cible``, nouvelle valeur
    ``cible``) ; ``REVENU`` : déjà revenu ; ``ILLISIBLE`` : jamais utilisé."""
    from apps.ventes.models import DevisActivity
    qs = DevisActivity.objects.filter(
        company_id=societe, devis__company_id=societe, kind=DevisActivity.Kind.MODIFICATION,
        field='regles_calcul', user__isnull=True, body__in=(*textes_montee(cible), TEXTE_RETOUR))
    if ids is not None:
        qs = qs.filter(devis_id__in=ids)
    dernieres = {}
    for ligne in qs.order_by('devis_id', 'pk').values('devis_id', 'body', 'old_value', 'new_value'):
        dernieres[ligne['devis_id']] = ligne
    traces = {}
    for pk, ligne in dernieres.items():
        ancien = str(ligne['old_value'] or '')
        if ligne['body'] == TEXTE_RETOUR:
            traces[pk] = (REVENU, None)
        elif ancien.isascii() and ancien.isdigit() and int(ancien) < cible and ligne['new_value'] == str(cible):
            traces[pk] = (MONTE, int(ancien))
        else:
            traces[pk] = (ILLISIBLE, None)
    return traces


def ramener_un_devis(pk, societe, cible, entree=None, ecrire=True):
    """Une transaction : relit le devis (sous verrou quand on écrit) puis sa
    dernière trace EN BASE, et le ramène à son niveau d'avant s'il est
    toujours au niveau ``cible``, envoyé ou expiré, non signé et, si le
    fichier ``entree`` est donné, si le fichier dit le même ancien niveau.
    Rend ``(raison du refus, None)`` ou ``(None, ancien niveau)`` ; à blanc
    (``ecrire=False``) rien n'est écrit."""
    from apps.ventes.models import Devis
    with transaction.atomic():
        qs = Devis.objects.filter(pk=pk, company_id=societe)
        ligne = (qs.select_for_update() if ecrire else qs).values('regles_calcul', 'statut').first()
        if ligne is None:
            return 'introuvable dans cette société, non touché', None
        etat, ancien = traces_en_base(societe, cible, [pk]).get(pk, (None, None))
        if etat is None:
            return "aucune montée par cette commande dans le journal du devis, non touché", None
        if etat == REVENU:
            return "déjà revenu à son niveau d'avant, non touché", None
        if etat == ILLISIBLE:
            return "la trace de la montée dans le journal du devis est illisible, non touché", None
        if entree is not None and entree.get('regles_calcul') != ancien:
            return (f'le fichier de sauvegarde dit niveau {entree.get("regles_calcul")}, le journal du devis '
                    f'dit niveau {ancien} : non touché'), None
        if ligne['regles_calcul'] == ancien:
            return "déjà à son niveau d'avant, non touché", None
        if ligne['regles_calcul'] != cible:
            return f'niveau changé depuis la montée ({ligne["regles_calcul"]}), non touché', None
        # R1 : la tâche quotidienne (recouvrement) fait passer un envoyé à expiré ;
        # envoyé <-> expiré reste ramenable, tout autre statut jamais.
        if ligne['statut'] not in STATUTS_VISES:
            libelle = LIBELLES_STATUT.get(ligne['statut'], ligne['statut'])
            avant = entree['statut'] if entree is not None else 'envoye ou expire'
            return (f'statut « {libelle} » depuis la montée ({avant} -> {ligne["statut"]}) : '
                    'seuls envoyé et expiré reviennent, non touché'), None
        if Devis.objects.filter(pk=pk, signature__isnull=False).exists():
            return 'signé électroniquement depuis la montée, intouché', None
        if signes_autrement(Devis.objects.filter(pk=pk)):
            return 'signé autrement depuis la montée, intouché', None
        if ecrire:
            Devis.objects.filter(pk=pk).update(regles_calcul=ancien)
            _journaliser(Devis(pk=pk, company_id=societe), cible, ancien, TEXTE_RETOUR)
        return None, ancien


def exiger_societe(opts):
    if not opts.get('company'):
        raise CommandError('Option --company : obligatoire pour écrire ou revenir en arrière '
                           '(une seule société à la fois).' + RIEN_ECRIT)


def lire_ids(opts):
    """Les identifiants de ``--ids`` (validés par ``devis_du_perimetre``), ou ``None``."""
    valeurs = [x for x in str(opts.get('ids') or '').replace(' ', '').split(',') if x]
    for x in valeurs:
        if not (x.isascii() and x.isdigit()):
            raise CommandError(f"identifiants de devis (--ids) : « {x} » n'est pas un nombre ; "
                               'donnez des identifiants internes séparés par des virgules (ex. 12,34).'
                               + RIEN_ECRIT)
    return [int(x) for x in valeurs] or None


def exiger_liste_relue(opts):
    """F1 : toute écriture est liée à la liste relue à blanc (``--ids``)."""
    ids = lire_ids(opts)
    if not ids:
        raise CommandError('Option --ids : obligatoire avec --appliquer. Donnez la liste relue à blanc '
                           '(identifiants internes séparés par des virgules, ex. 12,34) : seuls ces devis '
                           'sont écrits.' + RIEN_ECRIT)
    return list(dict.fromkeys(ids))


def sans_onduleur(devis):
    """Vrai si aucune ligne du devis ne porte d'onduleur (réseau, hybride ou
    autonome), hors pompage agricole : le moteur refuse alors toujours son
    document à options (familles lues par les briques qu'il importe)."""
    from apps.ventes.utils.options import familles_des_lignes, lignes_avec_produit
    if str(devis.mode_installation or '').strip().lower() == 'agricole':
        return False
    familles = familles_des_lignes(lignes_avec_produit(devis))
    return not (familles['has_reseau'] or familles['has_hybride'] or familles['has_offgrid'])


def controler_liste_relue(ids, trouves, traces, statuts, cible, societe, autrement=()):
    """F1 : relit chaque devis de la liste AVANT toute écriture. Rend les devis
    déjà montés par cette commande (reprise : rien à faire) ; refuse TOUT le lot,
    en nommant chaque devis et la raison, si l'un a changé depuis la relecture
    (statut, niveau, signature) ou n'est pas de la société."""
    refus, deja = [], []
    for pk in ids:
        devis = trouves.get(pk)
        if devis is None:
            refus.append(f'devis {pk} : introuvable dans la société {societe}')
        elif devis.signe_electroniquement:
            refus.append(f'devis {pk} : signé électroniquement : un devis signé ne monte jamais')
        elif pk in autrement:
            refus.append(f'devis {pk} : signé autrement (acceptation notée, signature archivée ou bon de '
                         'commande) : un devis signé ne monte jamais')
        elif devis.regles_calcul >= cible:
            if devis.regles_calcul == cible and traces.get(pk, (None,))[0] == MONTE:
                deja.append(pk)
            else:
                refus.append(f'devis {pk} : déjà au niveau {devis.regles_calcul} : rien à monter')
        elif devis.statut not in STATUTS_VISES:
            refus.append(f'devis {pk} : statut « {LIBELLES_STATUT.get(devis.statut, devis.statut)} » : '
                         'seuls les devis envoyés et expirés montent')
        elif devis.statut not in statuts:
            refus.append(f'devis {pk} : statut « {devis.statut} » : hors des statuts demandés '
                         f'(--statuts {",".join(statuts)})')
        elif sans_onduleur(devis):
            refus.append(f'devis {pk} : {LIBELLE_ECARTE}')
    if refus:
        nombre = (f'{len(refus)} devis ne peut pas monter' if len(refus) == 1
                  else f'{len(refus)} devis ne peuvent pas monter')
        raise CommandError(f'Liste --ids refusée : {nombre}.{RIEN_ECRIT} Relancez à blanc pour relire la '
                           'liste, puis donnez-la à nouveau.\n' + '\n'.join(refus))
    return deja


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
            "(niveau seul, sans recalcul d'étude) avec sauvegarde ; --retour-arriere dit qui reviendrait "
            "(à blanc) et, avec --appliquer, les ramène au niveau relu en base.")

    def add_arguments(self, parser):
        ajouter_options(parser)
        # --dry-run reste sans effet à blanc, mais ici il doit se voir quand il est tapé :
        # sans lui la valeur est None, tapé elle vaut True (refusé avec une écriture).
        parser.set_defaults(dry_run=None)
        parser.add_argument('--statuts', default=','.join(STATUTS_VISES),
                            help='statuts visés, parmi envoye et expire (accepte, refuse et brouillon refusés)')
        parser.add_argument('--appliquer', action='store_true',
                            help='écrit (montée au niveau 15, ou retour arrière avec --retour-arriere) ; '
                                 'sans cette option : à blanc, rien n\'est écrit')
        parser.add_argument('--retour-arriere', action='store_true',
                            help='ramène les devis montés à leur niveau d\'avant, relu en base ; à blanc '
                                 'sauf avec --appliquer')
        parser.add_argument('--sauvegarde', default=None,
                            help='fichier JSON des anciennes valeurs (obligatoire pour monter ; copie en '
                                 'plus, facultative au retour)')
        parser.add_argument('--max', type=int, default=PLAFOND,
                            help=f'plafond de la sélection (défaut {PLAFOND}) : au-delà, refus et rien n\'est écrit')
        parser.add_argument('--confirmer-production', action='store_true',
                            help='requis pour écrire sur un environnement de production (D-ACAL-42)')

    def handle(self, *args, **opts):
        ecriture = (('--retour-arriere --appliquer' if opts.get('retour_arriere') else '--appliquer')
                    if opts.get('appliquer') else None)
        if opts.get('dry_run') and ecriture:
            raise CommandError(f'Options --dry-run et {ecriture} incompatibles : --dry-run demande de ne rien '
                               f'écrire, {ecriture} écrit. Rien n\'a été écrit ; retirez l\'une des deux.')
        statuts = lire_statuts(opts.get('statuts'))
        if opts.get('retour_arriere'):
            return self._retour_arriere(opts, ecrire_en_base=bool(opts.get('appliquer')))
        if opts.get('appliquer'):
            return self._ecrire(statuts, opts)
        cible = niveau_cible()
        bilan = Bilan(f'ACAL2065 — montée au niveau {cible} seul, sans recalcul d\'étude',
                      libelle_hors_tache=f'déjà au niveau {cible} ou plus',
                      libelle_hors_statut='statut non visé, jamais candidats',
                      rendu_lu=True, sorties=SORTIES)
        self.stdout.write(f'À BLANC (rien n\'est écrit) ; statuts visés : {", ".join(statuts)} ; '
                          f'chaque devis de la LISTE passerait de son niveau au niveau {cible}')
        self.stdout.write(f'sorties comparées (valeurs rendues au client) : {", ".join(SORTIES)}')
        autres = []
        with ecartes_sans_trace(), lecture_seule() as etat:
            autrement = signes_autrement(devis_du_perimetre(opts))
            for devis in devis_du_perimetre(opts).iterator():
                if (devis.pk in autrement and devis.regles_calcul < cible and devis.statut in statuts
                        and not devis.signe_electroniquement):
                    bilan.perimetre += 1
                    autres.append(devis.pk)
                    continue
                bilan.trier(devis, concerne=devis.regles_calcul < cible, statut_vise=devis.statut in statuts)
            refuser_au_dela_du_plafond(0, opts['max'])  # seul un --max au-delà de 147 est refusé à blanc
            bilan.comparer(comparer, opts.get('limit'), reseau=opts.get('reseau'))
        ecartes = nommer_ecartes(bilan)  # jamais dans la LISTE relue ni proposés à l'écriture
        liste = [d for d in bilan.candidats if d.pk not in ecartes]
        # F1 : l'écriture ne prend que la liste relue ; elle est donnée prête à copier.
        pied = [f'{SIGNES_AUTREMENT}, jamais candidats (intouchés) : {len(autres)}'
                + (f' (identifiants internes : {", ".join(str(pk) for pk in sorted(autres))})' if autres else '')]
        if liste:
            pied.append('pour monter toute la LISTE relue : --appliquer --ids ' + ','.join(str(d.pk) for d in liste))
        if bilan.changent:
            pied.append('pour ne monter que les devis qui changent : --appliquer --ids '
                        + ','.join(str(d.pk) for d, _ in bilan.changent))
        if bilan.meme_rendu:
            pied.append('devis au même rendu (dans la LISTE relue, montés avec elle) : '
                        + ','.join(str(d.pk) for d, _ in bilan.meme_rendu))
        if ecartes:  # sans écarté, la sortie reste celle d'avant (D-ACAL-243 : aucun mot « écart »)
            pied.append(ligne_ecartes(len(ecartes)))
        # Lot 51 : la liste est TOUJOURS rendue ; le plafond se compte sur la liste à écrire (sans les
        # écartés) et les devis déjà montés hors d'elle ; au-delà, seul --appliquer sera refusé.
        deja = len(montes_par_la_commande(cible) - {d.pk for d in liste})
        if len(liste) + deja > opts['max']:
            pied.append(f'au-delà du plafond : {len(liste)} devis à écrire (déjà montés par cette commande : '
                        f'{deja}) pour un plafond de {opts["max"]} ; rien ne pourra être écrit, reposez la '
                        'question au fondateur avec cette liste')
        bilan.imprimer(self.stdout.write, etat, detail=opts.get('detail'), liste=liste,
                       montants=False, pied=pied)  # D-ACAL-243 : liste sans montant

    def _ecrire(self, statuts, opts):
        from core import checks
        if not opts.get('sauvegarde'):
            raise CommandError('Option --sauvegarde : donnez le chemin du fichier où ranger les anciennes '
                               'valeurs (obligatoire pour monter).' + RIEN_ECRIT)
        exiger_societe(opts)
        ids = exiger_liste_relue(opts)
        refuser_au_dela_du_plafond(len(ids), opts['max'], len(montes_par_la_commande(niveau_cible()) - set(ids)))
        if checks.environnement_de_production() and not opts.get('confirmer_production'):
            raise CommandError('Environnement de production : ajoutez --confirmer-production pour écrire.'
                               + RIEN_ECRIT)
        societe, cible = opts['company'], niveau_cible()
        trouves = {devis.pk: devis for devis in devis_du_perimetre(opts).iterator()}
        deja = controler_liste_relue(ids, trouves, traces_en_base(societe, cible, ids), statuts, cible, societe,
                                     signes_autrement(devis_du_perimetre(opts).filter(pk__in=ids)))
        bilan = Bilan('tri', libelle_hors_statut='hors statut')
        for pk in ids:
            if pk not in deja:
                devis = trouves[pk]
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
        for pk in deja:
            ecrire(f'  devis {pk} : déjà monté au niveau {cible} par cette commande, rien à faire')
        montes, echecs = 0, []
        for devis in candidats:
            try:
                sauvegarde.noter(devis)  # l'ancienne valeur est rangée AVANT l'écriture
                ancien = monter_un_devis(devis, statuts, cible)
            # un devis en échec n'arrête pas le lot ; sa transaction est annulée
            except Exception as exc:  # noqa: BLE001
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
        ecrire(f'déjà au niveau {cible} par cette commande (rien à faire) : {len(deja)}')
        ecrire(f'devis montés au niveau {cible} : {montes}')
        signaler_echecs(ecrire, echecs)

    def _retour_arriere(self, opts, ecrire_en_base):
        """B2 : anciens niveaux relus EN BASE (``traces_en_base``) ; à blanc sauf
        ``--appliquer`` ; le fichier, s'il est donné, n'est qu'une copie contrôlée."""
        from core import checks
        exiger_societe(opts)
        if ecrire_en_base:
            exiger_liste_relue(opts)
        if ecrire_en_base and checks.environnement_de_production() and not opts.get('confirmer_production'):
            raise CommandError('Environnement de production : ajoutez --confirmer-production pour écrire.'
                               + RIEN_ECRIT)
        societe, cible = opts['company'], niveau_cible()
        ids = lire_ids(opts)
        sauvegarde = (Sauvegarde(opts['sauvegarde'], societe, creer=False, pour_retour=True)
                      if opts.get('sauvegarde') else None)
        ecrire = self.stdout.write
        mode = 'ÉCRITURE' if ecrire_en_base else "À BLANC (rien n'est écrit ; --appliquer pour écrire)"
        ecrire(f'ACAL2065 — RETOUR ARRIÈRE, {mode} : anciens niveaux relus en base, dans le journal de chaque '
               f'devis (société {societe})')
        if sauvegarde is not None:
            ecrire(sauvegarde.annonce())
        traces = traces_en_base(societe, cible, ids)
        deja = sorted(pk for pk, (etat, _) in traces.items() if etat == REVENU)
        a_voir = sorted({pk for pk, (etat, _) in traces.items() if etat != REVENU} | (set(ids or ()) - set(traces)))
        refuser_au_dela_du_plafond(len(a_voir), opts['max'])
        revenus, echecs = [], []
        with (contextlib.nullcontext() if ecrire_en_base else lecture_seule()):
            for pk in a_voir:
                entree = sauvegarde.entrees.get(str(pk)) if sauvegarde is not None else None
                if entree is not None and entree.get('retour_le'):
                    entree = None  # entrée d'une montée déjà revenue : la base fait foi
                try:
                    refus, ancien = ramener_un_devis(pk, societe, cible, entree, ecrire=ecrire_en_base)
                # un devis en échec n'arrête pas le retour ; sa transaction est annulée
                except Exception as exc:  # noqa: BLE001
                    logger.warning('ACAL2065 : retour arrière impossible pour le devis %s', pk, exc_info=True)
                    echecs.append(pk)
                    ecrire(f'  devis {pk} : ÉCHEC, rien n\'a été écrit pour ce devis ({type(exc).__name__})')
                    continue
                if refus:
                    ecrire(f'  devis {pk} : {refus}')
                    continue
                if ecrire_en_base and entree is not None:
                    sauvegarde.marquer(pk, 'retour_le')
                revenus.append(pk)
                ecrire(f'  devis {pk} : niveau {cible} -> {ancien}')
        ecrire(f'déjà revenus à leur niveau d\'avant (rien à faire) : {len(deja)}')
        if ecrire_en_base:
            ecrire(f'devis revenus à leur niveau d\'avant : {len(revenus)}')
            signaler_echecs(ecrire, echecs)
            return
        ecrire(f'devis qui reviendraient à leur niveau d\'avant : {len(revenus)}')
        if revenus:
            ecrire('pour écrire ce retour : --retour-arriere --appliquer --ids '
                   + ','.join(str(pk) for pk in revenus))
