"""Dossier contractuel — ce qu'un acte relit du CHANTIER à chaque construction
(réserves ouvertes du procès-verbal de réception, phrase de pose de l'acte de
livraison) et ce que la version SANS MONTANT retire des champs LIBRES.

Sorti de ``contenu.py`` (fichier mur) : ``contenu`` appelle ces fonctions,
aucune n'y est redéfinie."""
import re

from core import montants_ecrits as M
from . import types as T


#: La phrase de pose telle que LE SYSTÈME l'écrit, entière (``_livraison_
#: defaut``) : rien avant, rien après. Une phrase tapée qui commence pareil
#: et continue (« Pose le 24 décembre 2026, après accord du syndic ») n'en
#: est pas une.
#: Sans date de pose connue : ``[pose commencée ou faite]`` → la phrase. Une
#: pose déjà commencée n'est jamais « à convenir » (P45-04).
POSE_SANS_DATE = {
    'fr': {False: 'Date de pose à convenir', True: 'Pose commencée'},
    'ar': {False: 'تاريخ التركيب يُحدَّد باتفاق لاحق', True: 'بدأ التركيب'}}

POSE_DATEE = re.compile(
    r'(?:Pose|Pose commencée) le \d{1,2}(?:er)? [^\W\d_]+ \d{4}'
    r'|Date de pose à convenir|Pose commencée'
    r'|(?:بدأ التركيب|التركيب) يوم \d{1,2} \S+ \d{4}'
    r'|تاريخ التركيب يُحدَّد باتفاق لاحق|بدأ التركيب')


def date_de_pose_relue(contenu, lecture, langue):
    """Acte de LIVRAISON, contenu vivant : une phrase de pose DATÉE gardée par
    une personnalisation de la section (« Pose le X ») est relue à chaque
    construction — une replanification ne laisse pas l'ancienne date. Seule
    la phrase générée par le système, entière, est réécrite (``POSE_DATEE``) ;
    toute phrase tapée à la main reste telle quelle."""
    bloc = contenu.get('livraison') if contenu.get('type') == T.LIVRAISON else None
    if bloc and POSE_DATEE.fullmatch(str(bloc.get('suite') or '').strip()):
        from .contenu import _livraison_defaut
        bloc['suite'] = _livraison_defaut(lecture, langue)['suite']


#: L'étape que le chantier doit avoir atteinte avant qu'un acte soit signé, et
#: ce que le client reconnaît s'il le signe plus tôt (D-ACTR-3).
ETAPE_ATTENDUE = {
    T.RECEPTION: ('installe', (
        "Le chantier n'est pas encore « Installé » : en signant ce "
        "procès-verbal, le client reconnaît une installation achevée et les "
        "garanties commencent ce jour.")),
    T.CLOTURE: ('receptionne', (
        "Le chantier n'est pas encore « Réceptionné » : en signant ce quitus, "
        "le client reconnaît un chantier terminé et reçu."))}


def avertissements_etape(acte):
    """Le procès-verbal de réception, brouillon ou émis, d'un chantier pas
    encore « Installé » ; le quitus en brouillon d'un chantier pas encore
    « Réceptionné ». Dit, jamais imposé. L'étape se lit sous son nom
    d'aujourd'hui (``pose`` vaut « Installé ») et ne coûte aucune requête."""
    if acte.type not in ETAPE_ATTENDUE or acte.statut not in (
            (T.BROUILLON, T.EMIS) if acte.type == T.RECEPTION
            else (T.BROUILLON,)):
        return []
    attendue, phrase = ETAPE_ATTENDUE[acte.type]
    ordre = getattr(type(acte.chantier), 'STATUT_ORDER', None) or []
    if attendue not in ordre:
        return []
    etape = type(acte.chantier).canonical_statut(acte.chantier.statut)
    if etape not in ordre or ordre.index(etape) >= ordre.index(attendue):
        return []
    return [phrase]


def _textes_de(valeur):
    """Chaque texte d'une personnalisation, listes et blocs compris."""
    if isinstance(valeur, str):
        yield valeur
    elif isinstance(valeur, (list, dict)):
        for v in (valeur.values() if isinstance(valeur, dict) else valeur):
            yield from _textes_de(v)


def avertissement_montant_tape(acte):
    """D-CHL5-57 — brouillon : les textes de l'acte où un montant est tapé à
    la main et qui s'émettent quand même. Dit, jamais imposé. Se tait sur ce
    que l'émission refuse déjà (articles, quitus, réserves du PV de réception :
    ``contenu.montants_figes``) et sur les réserves du chantier, imprimées sans
    leur montant."""
    refuses = {'articles', 'quitus'} | (
        {'reserves'} if acte.type == T.RECEPTION else set())
    noms = []
    for surcharges, suffixe in ((acte.surcharges, ''),
                                (acte.surcharges_ar, ' (traduction arabe)')):
        for section in T.SECTIONS_MODIFIABLES[acte.type]:
            for texte in _textes_de((surcharges or {}).get(section)):
                if porte_un_montant(texte) and not (section in refuses and (
                        M.montants_en_dirhams(texte) or ligne_du_systeme(texte))):
                    noms.append(T.LIBELLES_SECTIONS[section] + suffixe)
    if not noms:
        return []
    return ['Un montant est tapé à la main dans : '
            + ', '.join(dict.fromkeys(noms)) + ". Il s'imprimera tel quel et ne "
            "suivra pas la vente : vérifiez-le avant d'émettre."]


#: Le constat « j'ai reçu les notices » se reconnaît à ce mot (fr, ar).
_NOTICES = ('notices', 'دلائل الاستعمال')


def faits_de_reception(contenu):
    """RC6-1 — le PV de réception n'affirme QUE ce qui est daté ou coché :
    ``options.mise_en_service_datee`` (la date de mise en service du PV est
    portée → « l'installation fonctionne ») et ``options.notices_remises``
    (la case « j'ai reçu les notices » est cochée → « notices remises ce
    jour »). Sans la donnée, la phrase n'est pas imprimée."""
    if contenu.get('type') != T.RECEPTION:
        return
    contenu['options']['mise_en_service_datee'] = bool(
        (contenu.get('reception') or {}).get('date_mise_en_service'))
    contenu['options']['notices_remises'] = any(
        isinstance(k, dict) and k.get('cochee')
        and any(mot in str(k.get('texte') or '') for mot in _NOTICES)
        for k in contenu.get('constats') or [])


def constats_de_la_recette(contenu, lecture, textes):
    """D-CHL5-83 — étanchéité et production visible, constatées sur la recette :
    imprimées à la suite des cases du PV (cochée = conforme). Pas constatées :
    aucune ligne. Hors de ``constats``, que l'acte laisse modifier."""
    if contenu.get('type') != T.RECEPTION:
        return
    lignes = [{'texte': texte, 'cochee': ok} for texte, ok in zip(
        textes.CONSTATS_DE_RECETTE, lecture.constats_de_recette()) if ok is not None]
    if lignes:
        contenu['constats_recette'] = lignes


def lignes_ecrites(lignes, du_chantier):
    """Les lignes ÉCRITES À LA MAIN d'une liste de réserves : la liste moins,
    pour CHAQUE réserve ouverte du chantier, AU PLUS UNE ligne strictement
    égale à la sienne (elle s'imprime de toute façon, relue). Aucune règle de
    forme ni de ressemblance : une ligne qui n'est pas, mot pour mot, celle
    d'une réserve ouverte reste — rien n'est jamais retiré d'un PV.

    ``du_chantier`` : les lignes BRUTES. « La sienne » est la ligne brute (un
    acte enregistré avant le retrait des montants) ou celle que l'acte
    imprime, sans montant, dans une des deux langues. Les lignes brutes
    d'abord, sur toute la liste : sinon une réserve voisine au même défaut
    prendrait la place, et la ligne à montant passerait pour écrite."""
    lignes = list(lignes or [])
    reste = [{r} for r in du_chantier]
    imprimees = [{reserve_sans_montant(r, n, langue) for langue in ('fr', 'ar')}
                 for n, r in enumerate(du_chantier, start=1)]
    du_systeme = set()
    for formes in (reste, imprimees):
        for i, ligne in enumerate(lignes):
            if i in du_systeme:
                continue
            j = next((j for j, f in enumerate(formes) if ligne in f), None)
            if j is not None:
                du_systeme.add(i)
                del reste[j], imprimees[j]
    return [ligne for i, ligne in enumerate(lignes) if i not in du_systeme]


#: Le suffixe que LE SYSTÈME pose à la ligne d'une réserve du chantier
#: (``installations.selectors_recette.reserves_pour_acte``).
SIGNALEE = re.compile(r'\(signalée le \d{2}/\d{2}/\d{4}[^()]*\)\s*$')


def ligne_du_systeme(ligne):
    """La ligne porte-t-elle la forme d'une réserve du CHANTIER ?"""
    return isinstance(ligne, str) and bool(SIGNALEE.search(ligne))


def reserves_imprimees(brutes, langue='fr'):
    """Les réserves OUVERTES du chantier telles qu'un document remis au client
    les imprime, sans leur montant — source unique du PV de réception du
    dossier contractuel et du PV après-vente (``documents.builders``)."""
    return [reserve_sans_montant(r, n, langue)
            for n, r in enumerate(brutes, start=1)]


def ecrites_relues(ecrites, ouvertes, langue='fr'):
    """Une ligne BRUTE du chantier gardée par un acte d'avant le retrait des
    montants n'est plus reconnue par ``lignes_ecrites`` dès que sa réserve est
    levée, retirée ou corrigée. Elle reste imprimée, sans son montant — sauf
    si elle ne ferait que répéter une ligne de ``ouvertes`` (réserve corrigée
    en ôtant le montant). Toute autre ligne reste mot pour mot : un montant
    tapé à la main est refusé à l'émission (``contenu.montants_figes``)."""
    sortie = []
    for ligne in ecrites or []:
        if ligne_du_systeme(ligne) and porte_un_montant(ligne):
            ligne = reserve_sans_montant(
                ligne, len(ouvertes) + len(sortie) + 1, langue)
            if ligne in ouvertes:
                continue
        sortie.append(ligne)
    return sortie


def contenu_fige(acte, langue='fr'):
    """Le contenu figé d'un acte, tel qu'on le SERT. Un PV de réception émis,
    non signé, figé avant le retrait des montants perd ceux des réserves du
    chantier : l'écran, le PDF, le lien du client et son empreinte lisent tous
    ceci, et la signature fige ce qui a été lu. Un acte SIGNÉ (même annulé
    depuis) est rendu tel quel. Ne modifie pas l'acte."""
    fige = acte.contenu_ar if langue == 'ar' else acte.contenu
    if (not fige or acte.type != T.RECEPTION or acte.statut == T.SIGNE
            or acte.signe_le):
        return fige
    sortie = dict(fige)
    if 'reserves_ecrites' in fige:
        ouvertes = reserves_imprimees(fige.get('reserves_chantier') or [], langue)
        ecrites = ecrites_relues(fige['reserves_ecrites'], ouvertes, langue)
        sortie = {**fige, 'reserves_chantier': ouvertes,
                  'reserves_ecrites': ecrites, 'reserves': ouvertes + ecrites}
    else:  # figé avant que l'acte ne distingue les lignes écrites à la main
        for cle in ('reserves', 'reserves_chantier'):
            if fige.get(cle):
                sortie[cle] = ecrites_relues(fige[cle], (), langue)
    return sortie


def reserves_du_chantier(contenu, lecture):
    """PV de RÉCEPTION, contenu vivant : les réserves OUVERTES du chantier
    (celles de l'écran Réception) sont imprimées par l'acte, relues à chaque
    construction (``reserves_chantier``, lecture seule pour l'éditeur) ; ce
    que quelqu'un a écrit à la main (``reserves_ecrites``) s'y AJOUTE, tel
    quel. L'enregistrement (``personnaliser``) ne garde que l'écrit : une
    réserve corrigée ou levée ensuite ne laisse pas d'ancienne ligne. Un acte
    émis garde son contenu figé (``contenu_de``).

    Le PV est remis au client : la ligne d'une réserve du chantier n'y porte
    JAMAIS le montant écrit dans son texte, quel que soit l'émetteur
    (Directeur compris) ; le défaut, lui, reste écrit."""
    if contenu.get('type') != T.RECEPTION:
        return
    brutes, datees = lecture.reserves_ouvertes()  # jamais une lecture directe
    langue = contenu.get('langue', 'fr')
    ouvertes = reserves_imprimees(brutes, langue)
    ecrites = ecrites_relues(
        lignes_ecrites(contenu.get('reserves'), brutes), ouvertes, langue)
    contenu['reserves_chantier'] = ouvertes
    contenu['reserves_ecrites'] = ecrites
    contenu['reserves'] = ouvertes + ecrites
    if ouvertes:
        contenu['reception']['avec_reserves'] = True
        contenu['reception']['reserves_datees'] = datees


#: Ce qui remplace, dans la version sans montant, une phrase LIBRE qui porte
#: un montant : la phrase entière part (jamais le seul mot « dirhams », qui
#: laisserait le chiffre), la ligne reste.
MENTION_SANS_MONTANT = M.MENTION_ACTE


#: Ce qui remplace la seule EXPRESSION du montant en mode lecture, sans
#: mention fournie par le lecteur.
MENTION_EXPRESSION = '[montant]'


def porte_un_montant(texte):
    """``texte`` porte-t-il un montant écrit ? LA détection est
    ``montants_ecrits.portees`` (module pur, source unique) : la version sans
    montant des actes, le refus d'émission et le masquage du texte libre du
    chantier la lisent tous — jamais une copie du motif."""
    return bool(M.portees(texte))


def texte_sans_montant(texte, langue='fr', mention=None, expression=False):
    """``texte`` libre sans ses montants écrits — deux modes, UNE détection.

    Mode ACTE (défaut, document remis au client) : toute LIGNE qui porte un
    montant est remplacée EN ENTIER par la mention neutre — jamais le seul
    mot « DH », qui laisserait le chiffre.
    Mode LECTURE (``expression=True``, profil interne sans le droit) : seule
    l'EXPRESSION du montant est remplacée par ``mention`` ; le reste de la
    phrase reste (le défaut à réparer, l'échéance).
    ``mention`` : celle du lecteur (défaut : celle des actes, ou
    ``MENTION_EXPRESSION`` en mode lecture)."""
    if expression:
        return M.sans_montant(texte, mention or MENTION_EXPRESSION, True)
    return M.sans_montant(
        texte, mention or MENTION_SANS_MONTANT.get(langue) or MENTION_SANS_MONTANT['fr'])


# Gelé n° 40 (règle précisée) : la règle vit dans ``core`` (les PDF du
# chantier l'appellent aussi) ; les noms d'ici restent ceux des actes.
RESERVE_SANS_DETAIL = M.RESERVE_SANS_DETAIL
reserve_sans_montant = M.reserve_sans_montant


def champs_libres_sans_montant(sortie):
    """Tous les champs LIBRES d'un acte (réserves, conditions, suite de la
    livraison, constats, délai de levée) passés par ``texte_sans_montant``."""
    langue = sortie.get('langue', 'fr')
    for cle in ('reserves', 'reserves_chantier', 'reserves_ecrites'):
        # Une réserve reste une réserve (la case « avec réserves » en dépend).
        if sortie.get(cle):
            sortie[cle] = [reserve_sans_montant(r, n, langue)
                           for n, r in enumerate(sortie[cle], start=1)]
    if sortie.get('conditions_particulieres'):
        sortie['conditions_particulieres'] = texte_sans_montant(
            sortie['conditions_particulieres'], langue)
    for bloc, cles in (('livraison', ('suite', 'suite_detail')),
                       ('reception', ('delai_levee_reserves',))):
        for cle in cles:
            if (sortie.get(bloc) or {}).get(cle):
                sortie[bloc][cle] = texte_sans_montant(sortie[bloc][cle], langue)
    for constat in sortie.get('constats') or []:
        if isinstance(constat, dict) and constat.get('texte'):
            constat['texte'] = texte_sans_montant(constat['texte'], langue)
