# LECTURE SEULE de la production, zoom du round 5. Requetes ORM directes, transaction READ ONLY, agregats seulement.
import collections, datetime, statistics
from zoneinfo import ZoneInfo
from django.db import connection, transaction
from apps.crm.models import Lead, LeadActivity
from apps.crm.models_cadence import RelanceEtape
TZ = ZoneInfo('Africa/Casablanca'); C = collections.Counter
def lire():
    now = datetime.datetime.now(TZ); cid = 1; d0 = now - datetime.timedelta(days=90)
    L = Lead.objects.filter(company_id=cid); E = RelanceEtape.objects.filter(company_id=cid)
    # Fiches arrivees entre J-90 et J-14 (14 jours de recul pour laisser le temps de joindre), hors import
    rec = list(L.filter(date_creation__gte=d0, date_creation__lte=now - datetime.timedelta(days=14)).values_list('id', 'date_creation', 'stage', 'perdu', 'external_system'))
    print('systemes externes :', dict(C(r[4] or 'aucun' for r in rec)))
    rec = [r for r in rec if 'odoo' not in (r[4] or '')]
    ids = [r[0] for r in rec]
    JOINT = {'joint', 'rappel', 'refuse', 'interesse', 'visite_acceptee'}
    prem, joint = {}, set()
    for (lid, kind, oc, ts) in LeadActivity.objects.filter(company_id=cid, lead_id__in=ids, kind__in=['appel', 'whatsapp'], user__isnull=False).order_by('created_at').values_list('lead_id', 'kind', 'outcome', 'created_at'):
        prem.setdefault(lid, ts)
        if kind == 'appel' and oc in JOINT: joint.add(lid)
    for (lid, canal, oc, ts) in E.filter(lead_id__in=ids, statut='fait', traite_par__isnull=False).order_by('traite_le').values_list('lead_id', 'canal', 'outcome', 'traite_le'):
        if ts and (lid not in prem or ts < prem[lid]): prem[lid] = ts
        if canal == 'appel' and oc in JOINT: joint.add(lid)
    rep = set(E.filter(lead_id__in=ids, statut='fait', canal='whatsapp', outcome__in=['repondu', 'reponse', 'joint', 'rappel', 'interesse', 'visite_acceptee']).values_list('lead_id', flat=True))
    print('issues WhatsApp connues :', C(E.filter(lead_id__in=ids, statut='fait', canal='whatsapp').values_list('outcome', flat=True)).most_common(10))
    def moment(ts):
        loc = ts.astimezone(TZ)
        return 'week-end' if loc.weekday() >= 5 else ('semaine 9-18h' if 9 <= loc.hour < 18 else 'semaine hors heures')
    def delai(r):
        if r[0] not in prem: return 'jamais'
        h = (prem[r[0]] - r[1]).total_seconds() / 3600
        return 'sous 1 h' if h <= 1 else ('1 a 4 h' if h <= 4 else ('4 a 24 h' if h <= 24 else 'plus de 24 h'))
    def ligne(nom, grp):
        n = len(grp)
        if not n: return
        j = sum(1 for r in grp if r[0] in joint); w = sum(1 for r in grp if r[0] in rep)
        dv = sum(1 for r in grp if r[2] in ('QUOTE_SENT', 'FOLLOW_UP', 'SIGNED')); sg = sum(1 for r in grp if r[2] == 'SIGNED')
        print('  %-22s fiches %3d | jointes au telephone %3d (%2d %%) | reponse WhatsApp notee %3d | devis ou plus %3d (%2d %%) | signees %d' % (nom, n, j, 100 * j // n, w, dv, 100 * dv // n, sg))
    print('=== fiches arrivees J-90 a J-14, hors import :', len(rec))
    print('A. selon le moment d arrivee')
    for k in ('semaine 9-18h', 'semaine hors heures', 'week-end'): ligne(k, [r for r in rec if moment(r[1]) == k])
    print('B. selon le delai du premier geste humain (appel ou WhatsApp)')
    for k in ('sous 1 h', '1 a 4 h', '4 a 24 h', 'plus de 24 h', 'jamais'): ligne(k, [r for r in rec if delai(r) == k])
    print('C. croise : moment x delai (fiches | jointes)')
    for m in ('semaine 9-18h', 'semaine hors heures', 'week-end'):
        print('  ', m, {k: (sum(1 for r in rec if moment(r[1]) == m and delai(r) == k), sum(1 for r in rec if moment(r[1]) == m and delai(r) == k and r[0] in joint)) for k in ('sous 1 h', '1 a 4 h', '4 a 24 h', 'plus de 24 h', 'jamais')})
    # D. Fiches recentes ouvertes sans etape : comment la derniere etape s'est fermee
    actifs = list(L.filter(is_archived=False, perdu=False, ne_plus_contacter=False, date_creation__gte=d0).exclude(stage__in=['SIGNED', 'COLD']).values_list('id', 'stage', 'external_system'))
    avec = set(E.filter(statut='a_faire').values_list('lead_id', flat=True))
    sans = [a for a in actifs if a[0] not in avec and 'odoo' not in (a[2] or '')]
    der = {}
    for (lid, cad, st, oc, cle, canal) in E.filter(lead_id__in=[a[0] for a in sans]).order_by('due_date', 'id').values_list('lead_id', 'cadence', 'statut', 'outcome', 'cle', 'canal'):
        der[lid] = (cad, st, oc or '-', cle or '-', canal)
    print('=== D. fiches recentes ouvertes sans etape :', len(sans), '| stade', dict(C(a[1] for a in sans)), '| sans aucune etape :', sum(1 for a in sans if a[0] not in der))
    print('   derniere etape (cadence, statut, issue) :', C((v[0], v[1], v[2]) for v in der.values()).most_common(12))
    print('   cle de la derniere etape :', C(v[3] for v in der.values()).most_common(12))
    print('=== fin (lecture seule)')
with transaction.atomic():
    with connection.cursor() as cur:
        cur.execute('SET TRANSACTION READ ONLY')
    lire()
