"""ACAL2059 — À BLANC : devis marqués ``regles_pdf_historique_lot10``
(migration 0164) et non signés électroniquement dont le DOCUMENT change depuis
que la marque n'est lue que pour un devis signé (D-ACAL-221, D-ACAL-299).

La marque n'est lue que par ``regles_calcul.marque_pdf_lot10``, au rendu HTML
(``ci.onepage.pdf_historique_lot10``, drapeau ``pdf_lot10_neuf`` du builder) :
``legacy_onepage`` (document une-page, tout marché : adresse et téléphone) et
``agricole.pages.page1`` (document agricole complet : liste du point d'eau).
Chaque candidat est donc rendu, pour chaque document qui le concerne, jusqu'au
HTML remis à WeasyPrint : charge utile par ``build_quote_data`` (chemin de
production) puis ``render_html_for`` (une-page) ou ``agricole.pages.build_html``
(premier passage du renderer agricole, avant la répartition du vide). Trois
rendus en mémoire : règle d'hier (charge utile sans le drapeau ``pdf_lot10_neuf``,
marque lue), témoin du même état, règle d'aujourd'hui (charge utile du builder).
Un HTML identique donne un PDF identique ; un HTML différent hors fragments
instables (témoin) est compté comme « le PDF change ».

Verdict par devis et au total : « texte seul » quand les nombres lus du
document (texte visible, hors adresse, ville et téléphone du client, hors
nombres instables du témoin) sont les mêmes avant et après ; sinon « chiffre
changé : ceux qui disparaissent -> ceux qui apparaissent ».

Non rendus ici : l'affiche du toit et la planche du calepinage, lues dans le
stockage d'objets par le seul chemin PDF (sans rapport avec la marque).
Un devis signé électroniquement n'est jamais candidat (compté à part).

LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).
Chaque document est nommé avec CE qui change (adresse, téléphone, liste du
point d'eau), jamais la donnée ; avant -> après : taille du HTML (caractères).

    python manage.py acal_dryrun_pdf_lot10 [--company ID] [--ids 1,2] [--limit N] [--reseau] [--detail]
"""
import re
from collections import Counter
from html import unescape

from django.core.management.base import BaseCommand

from apps.ventes.management.acal_dryrun_commun import (
    Bilan, _entete, ajouter_options, construire, devis_du_perimetre, lecture_seule, reserve_du_verdict,
)

UNE_PAGE = 'document une-page'
AGRICOLE = 'document agricole complet'


def est_marque(devis):
    from apps.ventes.domain.regles_calcul import marque_pdf_lot10
    return marque_pdf_lot10(devis.etude_params, False) is not None


def html_une_page(data):
    """Le HTML du une-page, tel que ``generate_premium_pdf`` le remet à WeasyPrint."""
    from apps.ventes.quote_engine.generate_devis_premium import _RENDER_LOCK, render_html_for
    with _RENDER_LOCK:
        return render_html_for(data)


def html_agricole(data):
    """Le HTML du premier passage de ``agricole.renderer.render_pdf_bytes``."""
    from apps.ventes.quote_engine.agricole import pages, renderer
    from apps.ventes.quote_engine.builder import echapper_textes_client
    from apps.ventes.quote_engine.montants import poser_regles_origine
    poser_regles_origine(data.get('regles_calcul_origine'),
                         arrondi_historique=data.get('regles_arrondi_historique'))
    return pages.build_html(renderer._augment(echapper_textes_client(data)))


def documents(devis):
    """``[(nom, options de rendu)]`` des documents qui lisent la marque pour ce devis."""
    docs = [(UNE_PAGE, {'pdf_mode': 'onepage'})]
    if (getattr(devis, 'mode_installation', '') or '').strip().lower() == 'agricole':
        docs.append((AGRICOLE, {'pdf_mode': 'full'}))
    return docs


def _rendre(nom, devis, options, hier=False):
    """``(html, charge utile)`` ; ``hier`` : sans le drapeau ``pdf_lot10_neuf`` (marque lue)."""
    data = construire(devis, options)
    if hier:
        data.pop('pdf_lot10_neuf', None)
    return (html_une_page(data) if nom == UNE_PAGE else html_agricole(data)), data


def _client(data):
    """``(chiffres, adresse, téléphone, ville)`` du client, tels que le une-page les lit."""
    # téléphone mis en forme pour tout devis non C&I (``chiffres is None``) seulement
    chiffres = {} if str(data.get('mode_installation') or '').strip().lower() in ('commercial', 'industriel') else None
    adr, tel = str(data.get('client_addr') or ''), str(data.get('client_phone') or '')
    return chiffres, adr, tel, str(data.get('client_ville_libelle') or data.get('client_city') or '').strip()


def textes_du_client(data):
    """Adresse, ville et téléphone du client, bruts et mis en forme : écartés du relevé des nombres."""
    from apps.ventes.quote_engine.ci import onepage
    chiffres, adr, tel, ville = _client(data)
    textes = {adr, tel, ville, onepage.adresse(adr, ville, False), onepage.telephone(tel, chiffres, False)}
    return sorted((t for t in textes if t), key=len, reverse=True)


def nombres_lus(html, textes_client):
    """Les nombres du texte visible du document, hors textes du client."""
    texte = unescape(re.sub(r'<[^>]+>', ' ', str(html)))
    for t in textes_client:
        texte = texte.replace(t, ' ')
    return Counter(re.findall(r'\d+(?:[.,]\d+)*', texte))


def chiffres_changes(avant, temoin, apres, textes_client):
    """``(disparus, apparus)`` : nombres lus qui changent, hors nombres instables du témoin."""
    a, t, b = (nombres_lus(h, textes_client) for h in (avant, temoin, apres))
    instables = set((a - t) + (t - a))
    return ([n for n in (a - b).elements() if n not in instables],
            [n for n in (b - a).elements() if n not in instables])


def verdict(disparus, apparus):
    if not (disparus or apparus):
        return 'texte seul'
    return f"chiffre changé : {', '.join(disparus) or '-'} -> {', '.join(apparus) or '-'}"


def ce_qui_change(nom, data):
    """Ce que la marque change dans le document, par NOM : adresse, téléphone
    (une-page) ou liste du point d'eau (agricole). Jamais la donnée elle-même."""
    if nom != UNE_PAGE:
        return ['liste du point d\'eau']
    from apps.ventes.quote_engine.ci import onepage
    chiffres, adr, tel, ville = _client(data)
    quoi = []
    if onepage.adresse(adr, ville, True) != onepage.adresse(adr, ville, False):
        quoi.append('adresse')
    if onepage.telephone(tel, chiffres, True) != onepage.telephone(tel, chiffres, False):
        quoi.append('téléphone')
    return quoi


def _fragments(html):
    return Counter(str(html).replace('>', '>\n').splitlines())


def ecart_html(avant, temoin, apres):
    """``(fragments qui changent, instable)`` — un fragment qui diffère déjà
    entre deux rendus du même état n'est jamais compté."""
    if avant == apres:
        return 0, avant != temoin
    a, t, b = _fragments(avant), _fragments(temoin), _fragments(apres)
    instables = set((a - t) + (t - a))
    return sum(n for frag, n in ((a - b) + (b - a)).items() if frag not in instables), bool(instables)


def comparer(devis, verdicts=None):
    """``(change, instables)`` ; ``verdicts[pk]`` reçoit ``(disparus, apparus)`` d'un devis qui change."""
    change, instables, disparus, apparus = {}, set(), [], []
    for nom, options in documents(devis):
        (avant, data), (temoin, _) = _rendre(nom, devis, options, True), _rendre(nom, devis, options, True)
        apres, _ = _rendre(nom, devis, options)
        fragments, instable = ecart_html(avant, temoin, apres)
        if instable:
            instables.add(nom)
        if fragments:
            quoi = ', '.join(ce_qui_change(nom, data)) or 'cause non identifiée'
            change[f'{nom} ({quoi})'] = (len(avant), len(apres))
            moins, plus = chiffres_changes(avant, temoin, apres, textes_du_client(data))
            disparus, apparus = disparus + moins, apparus + plus
    if change and verdicts is not None:
        verdicts[devis.pk] = (disparus, apparus)
    return change, instables


def pied_verdicts(bilan, verdicts):
    """Verdict par devis listé, au total, puis la conclusion en clair, sous réserve
    (:func:`reserve_du_verdict`) quand des devis n'ont pas été évalués."""
    lignes = ['verdict par devis (texte seul : aucun nombre lu ne bouge ; chiffre changé : '
              'nombres qui disparaissent -> nombres qui apparaissent) :']
    chiffres = 0
    for devis, _ in bilan.changent:
        texte = verdict(*verdicts.get(devis.pk, ([], [])))
        chiffres += texte != 'texte seul'
        lignes.append(f'  {_entete(devis)} : {texte}')
    lignes.append(f'au total : texte seul {len(bilan.changent) - chiffres} devis ; chiffre changé {chiffres} devis')
    lignes.append(f'CHIFFRE CHANGÉ dans {chiffres} devis : la liste est à montrer avant tout retrait de la marque'
                  if chiffres else
                  'TEXTE SEUL : aucun chiffre ne bouge, seuls le texte et la mise en page changent'
                  + reserve_du_verdict(bilan))
    return lignes


class Command(BaseCommand):
    help = ("ACAL2059 — À BLANC : devis marqués par la migration 0164, non signés, dont le "
            "document changerait si la marque du lot 10 était ignorée. N'écrit rien.")

    def add_arguments(self, parser):
        ajouter_options(parser)

    def handle(self, *args, **opts):
        bilan, verdicts = Bilan('ACAL2059 — marque regles_pdf_historique_lot10 ignorée'), {}
        with lecture_seule() as etat:
            for devis in devis_du_perimetre(opts).iterator():
                bilan.trier(devis, concerne=est_marque(devis))
            bilan.comparer(lambda d: comparer(d, verdicts), opts.get('limit'), reseau=opts.get('reseau'))
        bilan.imprimer(self.stdout.write, etat, detail=opts.get('detail'), pied=pied_verdicts(bilan, verdicts))
