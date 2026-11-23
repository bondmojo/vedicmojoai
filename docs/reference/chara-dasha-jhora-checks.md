# Chara Dasha — Jagannatha Hora check sheet

Synthetic births (no real people) chosen to test the Chara Dasha rules in
`engine/compute/charaDasha.ts` that are not yet confirmed against Jagannatha
Hora (see the open questions in `docs/computation_chara_dasha.md`). Each
"VedicMojoAI" column is the engine's output today; fill in the "Jagannatha Hora"
column from the program.

Every planet and the Lagna is at least 3.5° from a sign edge in all five charts,
so small differences between programs cannot move a planet into another sign.
Where a chart tests a Scorpio/Aquarius lord, the two co-lords sit in different
signs and give different years, so the years show which lord Jagannatha Hora
picked.

## How to enter them

- **Place:** New Delhi, 28°36'50" N, 77°12'32" E (28.6139, 77.2090)
- **Time zone:** +5:30 (IST)
- **Ayanamsa:** Lahiri, with the same Chara Dasha type used for the Nitin Maloo
  and Devendra comparisons (the ones that matched)
- **Read off:** the first-cycle mahadashas with their years, and the
  antardashas of the first mahadasha

Dates are not needed: they also depend on year length.

## Priority charts

### 1. Moon-sign seed, reverse — 1974-01-08 05:00

Tests: first dasha from the **Moon** sign (seed test (d), quadrant);
antardasha order when the seed is not the Lagna, running in reverse.

| | VedicMojoAI | Jagannatha Hora |
|---|---|---|
| Lagna / Moon / Sun signs | Scorpio / Gemini / Sagittarius | |
| First dasha | Gemini (Moon) — its lord Mercury is in a quadrant from it | |
| Mahadashas (years) | Gemini 6, Taurus 8, Aries 12, Pisces 2, Aquarius 8, Capricorn 7, Sagittarius 1, Scorpio 7, Libra 3, Virgo 9, Leo 8, Cancer 1 | |
| Gemini MD antardashas | Taurus, Aries, Pisces, Aquarius, Capricorn, Sagittarius, Scorpio, Libra, Virgo, Leo, Cancer, Gemini | |

Co-lords: Aquarius → Saturn, 8 years (Rahu would give 2); Scorpio → Ketu,
7 years (Mars would give 5).

### 2. Sun-sign seed, reverse — 1969-01-08 05:00

Tests: first dasha from the **Sun** sign (seed test (d), quadrant);
antardasha order for a Sun seed.

| | VedicMojoAI | Jagannatha Hora |
|---|---|---|
| Lagna / Moon / Sun signs | Scorpio / Leo / Sagittarius | |
| First dasha | Sagittarius (Sun) — its lord Jupiter is in a quadrant from it | |
| Mahadashas (years) | Sagittarius 9, Scorpio 10, Libra 4, Virgo 8, Leo 8, Cancer 11, Gemini 7, Taurus 9, Aries 6, Pisces 6, Aquarius 11, Capricorn 10 | |
| Sagittarius MD antardashas | Scorpio, Libra, Virgo, Leo, Cancer, Gemini, Taurus, Aries, Pisces, Aquarius, Capricorn, Sagittarius | |

Co-lords: Scorpio → Ketu, 10 years (Mars would give 11). Aquarius is 11 years
either way: Saturn and Rahu both sit in Pisces.

### 3. Co-lord by advancement, Rahu counted backwards — 1976-01-08 05:00

Tests: the "more advanced in its sign" co-lord tie-break, and whether a node's
advancement is 30° − degree. Saturn (Cancer 7.0°) and Rahu (Libra 26.4°) tie on
every earlier test.

- Rahu counted backwards: 30 − 26.4 = 3.6°, so **Saturn** → Aquarius **7 years**
  (what VedicMojoAI does).
- Rahu counted forwards: 26.4°, so **Rahu** → Aquarius **4 years**.

| | VedicMojoAI | Jagannatha Hora |
|---|---|---|
| Lagna / Moon / Sun signs | Scorpio / Pisces / Sagittarius | |
| First dasha | Pisces (Moon) — its lord Jupiter is in a trine from it | |
| Mahadashas (years) | Pisces 12, Aries 1, Taurus 6, Gemini 7, Cancer 4, Leo 8, Virgo 8, Libra 1, Scorpio 6, Sagittarius 3, Capricorn 6, Aquarius 7 | |
| Pisces MD antardashas | Aries, Taurus, Gemini, Cancer, Leo, Virgo, Libra, Scorpio, Sagittarius, Capricorn, Aquarius, Pisces | |

Also a Moon-sign seed running forward (seed test (c), trine).

## Further charts

### 4. Rahu exalted in Taurus; seed by advancement — 2002-10-23 05:00

Tests: node exaltation signs (Rahu in Taurus/Gemini) in the co-lord choice, and
seed test (e). Saturn (Gemini) and Rahu (Taurus) tie until exaltation.

| | VedicMojoAI | Jagannatha Hora |
|---|---|---|
| Lagna / Moon / Sun signs | Virgo / Aries / Libra | |
| First dasha | Virgo (Lagna) — its lord Mercury (21.3°) is more advanced than Venus (18.8°) | |
| Mahadashas (years) | Virgo 12, Libra 12, Scorpio 10, Sagittarius 7, Capricorn 7, Aquarius 9, Pisces 8, Aries 5, Taurus 5, Gemini 3, Cancer 3, Leo 10 | |
| Virgo MD antardashas | Libra, Scorpio, Sagittarius, Capricorn, Aquarius, Pisces, Aries, Taurus, Gemini, Cancer, Leo, Virgo | |

Co-lords: Aquarius → Rahu (exalted), 9 years (Saturn would give 8).

### 5. Seed by sign oddity, reverse — 1982-04-08 11:00

Tests seed test (g): the candidate signs share one lord.

| | VedicMojoAI | Jagannatha Hora |
|---|---|---|
| Lagna / Moon / Sun signs | Gemini / Virgo / Pisces | |
| First dasha | Gemini (Lagna) — its oddity differs from the sign Mercury occupies | |
| Mahadashas (years) | Gemini 9, Taurus 9, Aries 5, Pisces 5, Aquarius 5, Capricorn 4, Sagittarius 10, Scorpio 10, Libra 4, Virgo 6, Leo 5, Cancer 10 | |
| Gemini MD antardashas | Taurus, Aries, Pisces, Aquarius, Capricorn, Sagittarius, Scorpio, Libra, Virgo, Leo, Cancer, Gemini | |

Co-lords: Aquarius → Saturn, 5 years (Rahu would give 8); Scorpio → Mars,
10 years (Ketu would give 1).
