---
name: page-client-batteries-0412
description: Reda 04/12/2026 — client quote page battery choice keeps « battery fills daily » but never reduces panels below sold; added panels explained (roof, inverter); capacity shown NOMINAL (5,12 kWh), never usable 4,6
metadata:
  type: project
---

Founder decisions of 04/12/2026 (lead Mohamed Rahmouni, DEV-202612-0012):

- **Battery choice on the client page (`/proposition/<token>`)**: the rule « every battery fills every day » is KEPT (panels may be added for a bigger bank), but it must NEVER REDUCE the panels below those SOLD (bug of 04/12: adding a battery took the client from 16 to 15 panels). When panels are added, the client gets a short explanation: how many and why, whether the roof of the calepinage holds them (said only when the roof capacity is measured), and whether the sold inverter still fits (Reda's example: 16 panels use 78 % of the Deye 12 kW, +1 panel keeps it; +3 or more probably needs a bigger inverter, priced in). Price = quote TTC + the difference (batteries, added panels, inverter if changed), never a whole recomposed kit replacing the quote's price. The ERP's own sizing (generator, QJR612, see [[qjr5-decisions-fondateur]]) is unchanged.
- **Capacity shown to the client = NOMINAL** (Dyness 5,12 kWh per battery, total N × 5,12), the figure the client pays for — never the usable 4,6 kWh (5,12 × DoD 90 %). Energy calculations keep the usable capacity.
- The client page draws the quote's calepinage; a layout for MORE panels is derived only when the roof holds them.

**Why:** the client saw panels change when touching the battery choice and a capacity smaller than the battery bought.

**How to apply:** any client-facing battery label reads the fiche's `kwh_nominal`; never derive it from usable ÷ DoD (5,11). A battery tier on the client page never goes below the sold panel count.

Also established that day: copying/sharing the client-page link with « envoi » marks the quote « envoyé » (QJ-FUNNEL rule of 09/09) — that is by design, not a bug.
