# Jagannatha Hora 8.0 — Sri Surya Siddhanta (generalized Makaranda) formula memo

> Repository copy, 2026-11-22, of the memo kept outside the repo with the JHora analysis workspace. It is the authoritative formula source for `surya_siddhanta_makaranda_v1`. See `sss-implementation-review-2026-11-22.md` for how the existing SSS work was checked against it.

**Status:** traced and checked against JHora output, 2026-11-22. Updated 2026-11-23 after the spec review:
- the observer-longitude dependence (§2);
- the SSS ayanamsa under Drik (§6);
- loop and latitude limits (§7, §8);
- partial house cusps (§8);
- the sunrise/sunset event search, special lagnas and upagrahas (§11), fully traced the same day, so every sunrise-based point matches within 0.01″;
- the Indu and Varnada degree rules (§11.2);
- fifth and sixth fixture corrections (§10).
**Source:** static analysis of `jhora.exe` (Jagannatha Hora 8.0, About dialog "Version 8.0") with Ghidra 12.2. The program was never run.
**Decision on record:** on 2026-11-20 the VedicMojoAI owner chose to obtain JHora's SSS formulas by tracing `jhora.exe`. That reverses the SSS spec's "do not decompile or copy JHora" rule. JHora's licence has not been checked: the installer contains no licence or EULA file.

This memo describes the rules and constants in our own words and maths. It contains no decompiled code. Each section names the JHora function it was read from (Ghidra's address-based names), as provenance:
- **[code]** means read directly from the instructions.
- **[inferred]** means it follows from context.
- **[verified]** means a throwaway implementation built from these rules reproduced JHora's displayed output.

Notation:
- `N(a)` adds or subtracts 360 until the angle is in [0, 360).
- `trunc` truncates toward zero.
- `frac(v) = v − trunc(v)`.
- Angles are in degrees unless marked otherwise.

`rad = 0.017453292519943295`, `deg = 57.29577951308232`, `R = 3437.746770784939` (the radius in arc-minutes). Every constant below is given as the exact double the program stores. Where the order of operations changes the last bits, the order is written out.

---

## 1. Inputs and conventions

- **`.jhd` birth files** store time as `h.mm` with decimal minutes, the time zone as `h.mm`, and longitude and latitude as `d.mm` with decimal minutes. Convert as `d + m/60`. [code/verified]
  - **File signs:** east longitudes and east time zones are written as negative numbers in the file. North latitude is positive.
  - India's time `0.000167` is 0 h 00.0167 min = **1.002 s**, not 0.6012 s.
  - Mojo's longitude `-74.376167` is 74° 37.6167′ E.
- **JHora keeps four values per chart** [code], after flipping the file signs above:
  - `hour`: local clock hours.
  - `tz`: positive east, so +5.5 for India; `corr = −tz` (−5.5 for India).
  - `L_stored = −eastLongitude`.
  - `φ`: latitude, north positive.
- **Julian Day (UT):** `JD = julday(Y, M, D, corr + hour)`. The `julday` function is Swiss Ephemeris' `swe_julday` (Gregorian), and the operation order matters at the last bit:
  1. `u = year`, minus 1 if month < 3.
  2. `jd = floor((u + 4712)·365.25) + floor(30.6·m′ + 0.000001) + day + hour/24 − 63.5`, where `m′ = month + 1` (plus 12 if below 4).
  3. `jd = jd − (floor(|u|/100) − floor(|u|/400)) + 2`.
- **Inverse `revjul(jd)`** is Swiss Ephemeris' `swe_revjul`, Gregorian:
  1. `u0 = jd + 32082.5`.
  2. `u1 = u0 + floor(u0/36525) − floor(u0/146100) − 38`; add 1 if `jd ≥ 1830691.5`.
  3. `u0 = u0 + floor(u1/36525) − floor(u1/146100) − 38`.
  4. `u2 = floor(u0 + 123)`, `u3 = floor((u2 − 122.2)/365.25)`, `u4 = floor((u2 − floor(365.25·u3))/30.6001)`.
  5. `month = u4 − 1`, minus 12 if above 12.
  6. `day = u2 − floor(365.25·u3) − floor(30.6001·u4)`.
  7. `year = u3 + floor((u4 − 2)/12) − 4800`.
  8. `hour = (jd − floor(jd + 0.5) + 0.5) × 24`, kept at full precision.
- **asin:** JHora computes every asin as `atan(v / √(1 − v²))`.

## 2. Day count and desantara — `FUN_0049aaa0` [code, verified]

- `x = ((JD − 2415022.0) + 1826556.5) − L_stored × 0.002777777777777778`.
  - This equals `JD − 588465.5 + eastLon/360`: days since the Kali epoch, counted in local mean time from midnight.
- `y = (−L_stored) − 75.7684565`.
  - This is the desantara in degrees: east longitude minus Ujjain.
- **Every SSS value depends on the observer's east longitude** [follows from §2–§3; added 2026-11-23]. `x` adds eastLon/360 days, and the §3 desantara term takes back `Rᵢ/4320000 × y/360` degrees. That is not the body's daily motion, so the two don't cancel:
  - A body shifts by (daily motion − Rᵢ/4320000) × y/360 degrees.
  - Moon: −0.1925° × y/360. That is about −2.8″ at Delhi (y ≈ +1.45°) and about +4.8′ at New York (y ≈ −150°).
  - Sun: −0.0144° × y/360, about 22″ at New York.
  - The ayanamsa `f(x′)` moves 0.148″ a day, so it varies by up to about 0.15″ with longitude.
  - So every SSS evaluation, including transits and the §9 dasha search, needs the observer's east longitude (and latitude for the Lagna and sunrise). A location-free "longitude at instant" cannot give JHora's values.

## 3. Mean places, apogees and anomalies — `FUN_004bf030` [code, verified]

**Revolution, bija and apogee constants by body:**

| i | Body | Revolutions per mahayuga `Rᵢ` | Bija `Bᵢ` | Apogee revolutions per kalpa `Pᵢ` |
|---|---|---|---|---|
| 1 | Sun | 4320000 | 0 | 387 |
| 2 | Moon | 57753336 | 0 | 488203000 |
| 3 | Mars | 2296832 | 7.1151017357437 | 204 |
| 4 | Mercury (śīghrocca) | 17937060 | 31.215202568113 | 368 |
| 5 | Jupiter | 364220 | −15.6076012840565 | 900 |
| 6 | Venus (śīghrocca) | 7022376 | −23.4114019260847 | 535 |
| 7 | Saturn | 146568 | 23.4114019260847 | 39 |
| 8 | Node | −232238 | −7.80380064202824 | 0 |

The civil days per mahayuga are `D = 1577917828`. Steps for body `i` at day count `x` and desantara `y`:

1. `Y = x × 0.002737785151635919`. This is SS sidereal years since Kali; 1/0.0027377… = 365.2587565 days.
2. `n = trunc(Y − 3179)`.
3. `T = ((Y − (n + 3179)) + n) + 1955883179`. This is years since creation, Kali year + 1,955,880,000, built this way to keep precision.
4. `revs = x / (D / Rᵢ)`. The division `D / Rᵢ` happens first.
5. `Z = y × 0.002777777777777778`.
6. **Mean:** `Mᵢ = N(frac(revs) × 360 + Bᵢ × T × 1e−10) − Rᵢ × 2.3148148148148148e−07 × Z`.
   - The desantara term is applied after normalising, and the result is **not** re-normalised.
7. **Mean Sun used by the planets:** the Sun's `M₁` from the same (x, y). JHora caches it.
8. **Apogee:** `Uᵢ = N(frac(Pᵢ × ((Y + 1955880000) × 2.3148148148148147e−10)) × 360)`.
   - Moon only: `U₂ = (U₂ − T × 7.80380064202824e−10) − Z × 0.1130099537037037`.
9. **Anomaly `A`:**
   - Sun, Moon and node: `N(U − M)`.
   - Mars, Jupiter and Saturn: `N(M_sun − M)`.
   - Mercury and Venus: `N(M − M_sun)`. For these two, `M` is the śīghrocca.
10. **Folding:**
    - Sun, Moon and node: if A ≤ 180, then b = (A > 90 ? 180 − A : A) and s = +1. Else if A ≤ 270, then b = A − 180 and s = −1. Else b = 360 − A and s = −1.
    - Planets: if A ≤ 180 (or A > 360), a₁ = A and s₁ = +1. Else a₁ = 360 − A and s₁ = −1.

## 4. True places

**Sun — `FUN_004be510` [code, verified]**
- With `b` in degrees and `bʳ = b·rad`:
  - `k = (6383.39600310841 / (1 − cos bʳ × 0.8860136684023698)) × 0.00015665642543765852`
  - `q = sin bʳ × ((b × 0.02276247586910956 + 4904.05431317952) + k × (13.962634015954622 − b × 0.003325821600036921)) × 7.71604938271605e−06`
- `true = N(asin(q)·deg × s + M)`.
  - JHora computes asin as atan(q/√(1−q²)).

**Moon — `FUN_004be5b0` [code, verified]**
- If b = 0, use b = 1e−11.
- `S = sin(b·rad)`.
- `θ = (S × 5.046428631 + b)·rad`.
- `r = (32 − S × 0.33333333333333215) × 0.002777777777777778 × R`.
- `true = N(atan(r·sin θ / (r·cos θ + R))·deg × s + M)`.

**Five planets — `FUN_004be650` [code, verified]**

For Mars, Jupiter and Saturn: mean planet = `M`, śīghrocca = `M_sun`. For Mercury and Venus: mean planet = `M_sun`, śīghrocca = their `M`. The manda apogee `U` is the planet's own.

**Epicycle equation** `E(a, e, o, c)`, in degrees:
- If a = 0, use a = 1e−11.
- `S = sin(a·rad)`.
- `θ = (S × c + a)·rad`.
- `r = (e − (e − o) × S) × 0.002777777777777778 × R`.
- `E = atan(r·sin θ / (r·cos θ + R))·deg`.

**Epicycle tables:** `e` is the even-quadrant value and `o` the odd one, listed for steps 1–4; `c` is the manda shift coefficient.

| Planet | e (steps 1, 2, 3, 4) | o (steps 1, 2, 3, 4) | c (steps 2 and 3; 0 for steps 1 and 4) | Retrograde if final folded śīghra anomaly ≥ |
|---|---|---|---|---|
| Mars | 235, 75, 75, 235 | 232, 72, 72, 232 | 5.769713121 | 169.392457108346 |
| Mercury | 133, 30, 30, 133 | 132, 28, 28, 132 | 2.229731213 | 145.003089170517 |
| Jupiter | 70, 33, 33, 70 | 72, 32, 32, 72 | 2.547318183 | 123.999650368356 |
| Venus | 262, 12, 12, 262 | 260, 11, 11, 260 | 0.8753862433 | 167.0 |
| Saturn | 39, 49, 49, 39 | 40, 48, 48, 40 | 3.822553729 | 114.8 |

The retrograde test also has an upper limit of 360 minus the lower one, which never matters for a folded anomaly.

**`fold(a)`** gives (a, +1) when a ≤ 180. Otherwise it gives (360 − a, −1). The one exception is a ≥ 360: the value is still 360 − a, but the sign carries over from the previous step (`s₁` for step 2, and so on). This does not happen in normal use.

**The four steps** (`P₁`–`P₃` are intermediate positions, not the Sun's mean):
1. **Half śīghra:** `P₁ = N(E(a₁, e₁, o₁, 0) × 0.5 × s₁ + M)`.
2. **Half manda:**
   - `a₂ = U − P₁`, plus 360 if below 0, then `(a₂, s₂) = fold(a₂)`.
   - `P₂ = E(a₂, e₂, o₂, c) × s₂ × 0.5 + P₁`. This is not normalised.
3. **Full manda, from the original mean:**
   - `a₃ = U − P₂`, minus 360 if ≥ 360, plus 360 if below 0, then fold.
   - `P₃ = E(a₃, e₃, o₃, c) × s₃ + M`, minus 360 if ≥ 360, plus 360 if below 0.
4. **Full śīghra:**
   - `a₄ = śīghrocca − P₃`, plus 360 if below 0, then fold.
   - `true = N(E(a₄, e₄, o₄, 0) × s₄ + P₃)`.

**Nodes [code, verified]:** the node routine's output is the unnormalised mean of body 8.
- **Ketu = that value; Rahu = that value + 180.**
- Both are normalised for display.
- JHora reports SSS speeds as 0.

## 5. Equation of time and apparent time — `FUN_004be460`, `FUN_004bf640` [code, verified]

**Equation of time**, in days, from the Sun's mean `M`, anomaly `A` and the active ayanamsa `ay`:
- `L = N(M + ay)·rad`, `Aʳ = N(A)·rad`, `yε = tan(0.20943951023931953)²`. That is tan²12°, an obliquity of 24°.
- `v = (sin(L+L)·yε − sin(4L)·yε·yε·0.5) − sin Aʳ × 0.037968001610174`
- `v = v − sin(Aʳ+Aʳ) × 0.0004504903582094299`
- `v = v + cos(L+L)·sin Aʳ·yε × 0.075936003220348`
- `EoT = v × deg × 0.002777777777777778`

**Apparent day count:**
- `e₁ = EoT(Sun at x)`, then `e₂ = EoT(Sun at e₁ + x)`, then **`x′ = e₂ + x`**.
- "Sun at t" here means the Sun's mean and anomaly from §3 at day count `t` with the chart's `y`.
- The ayanamsa passed in is the **active ayanamsa evaluated at `x`**. With the SSS ayanamsa, that is `f(x)` plus the user adjustment, which is normally 0.
- After `x′` is found, **both the reported SSS ayanamsa and the active ayanamsa are re-evaluated at `x′`**. They are used everywhere afterwards; see §6.
- **Grahas, the Lagna machinery and the dasha Sun are all evaluated at `x′`.**
- **`Sun_true(t)` notation:** §7 and §8 use `Sun_true(t)` for the §3–§4 true Sun at day count `t` with the chart's `y`, **without** another equation-of-time step. §9 uses it differently; see there.

## 6. SSS ayanamsa and mixing with other ayanamsas — `FUN_0049a290`, `FUN_0049aaa0` [code, verified]

**SSS ayanamsa** `f(x)`:
- `t = x × 0.002737785151635915 × 0.0001388888888888889`. That is SS years ÷ 7200; note the last digit differs from the planet routine's constant.
- `a = frac(t) × 108`.
- `f = −a` on [−27, 27]. On (27, 81]: `a − 54`. On (81, 108): `108 − a`. Mirrored for negative `a`: on [−81, −27): `a + 54`; on [−108, −81): `−(a + 108)`.
- This is a ±27° libration over 7,200 years, 54″ a year. India: f(x′) = 21°43′29.86″. Mojo: 22°16′35.99″.

**Mixing rule:**
- Every SSS graha and the Lagna = SSS value + (f(x′) − active ayanamsa at x′).
- With the SSS ayanamsa (JHora ayanamsa id 18) the active ayanamsa at x′ is `f(x′) + adjustment`. With no adjustment the correction is exactly 0.
- The small difference between `f(x)` and `f(x′)` (about 10⁻⁷°) only enters through the equation of time. It is never applied to the longitudes.
- With another ayanamsa, that ayanamsa (as JHora computes it for the JD) is also the one fed to the equation of time.

**Not used:** Swiss Ephemeris' `SE_SIDM_SURYASIDDHANTA` plays no part.

**SSS ayanamsa with the Drik model** [code, `FUN_0049aaa0`; not checked against a JHora display; added 2026-11-23]:
- JHora enters this day-count block when the SSS model is on **or** when the active ayanamsa is the SSS one (id 18).
- With Drik planets and the SSS ayanamsa, it computes `x` and `x′` for the chart exactly as in §2 and §5. The §5 equation of time still uses the SSS Sun's mean and anomaly.
- The ayanamsa is `f(x′)` plus the user adjustment.
- So Drik + SSS ayanamsa also depends on the observer's longitude (§2).

## 7. SSS sunrise — `FUN_004bf760` [code, used for the Lagna, verified indirectly]

For civil day `d = trunc(X)`, starting with `h = 6`:
1. `X = h × 0.041666666666666664 + d`.
2. `λ = Sun_true(X) + f(X)`, minus 360 if above 360. `Sun_true(X)` is the §4 Sun at day count `X` with the chart's `y`, with no equation of time.
3. Bhuja `b`: `λ` if λ ≤ 90; `180 − λ` if λ ≤ 180; `λ − 180` if λ ≤ 270; otherwise `360 − λ`. Sign = +1 if λ ≤ 180, else −1.
4. `δ = asin(sin(b·rad) × sin(0.41887902047863906))`. The constant is 24° in radians.
5. `p = tan δ × tan(φ·rad)`.
6. `cara = p ≥ 1 ? 900 : asin(p) × 572.9577951308232`, in palas. JHora has no case for p ≤ −1, so far-southern polar latitudes are undefined.
7. `h = (60 − (cara × 0.016666666666666666 × sign + 45)) × 0.4`.
8. Repeat until `|Δh| ≤ 1.1574074074074074e−06`.

The result is in local apparent hours.

- JHora sets **no iteration limit** on this loop [code].
- Because |δ| ≤ 24°, `|p| < 1` whenever |φ| < 66°. The 900-pala branch and the undefined `p ≤ −1` case only arise at |φ| ≥ 66°, where the §8 Lagna is undefined anyway.
- This sunrise is used **inside the Lagna machinery only**. The sunrise and sunset instants used for special lagnas, upagrahas and day/night come from the event search in §11.1.

## 8. Lagna — `FUN_0049aaa0`, `FUN_004bfd60`, `FUN_004bfa50`, `FUN_004bf960` [code, verified]

**Elapsed time since sunrise:**
1. `J_birth = (JD − L_stored × 0.002777777777777778) + (x′ − x)`. This is the local apparent JD.
2. `n = trunc(x′)`. Compute `h₁ = sunrise(n + 0.5)` and `J₁ = julday(revjul-date(J_birth), h₁)`.
3. Pick the sunrise:
   - If `J₁ ≤ J_birth`: this sunrise is `h₁` and the next is `sunrise(n + 1.5)`.
   - Otherwise: the next is `h₁`, this is `h₀ = sunrise(n − 0.5)`, and `J₁ = julday(revjul-date(J_birth − 1), h₀)`.
4. `t = ((J_birth − J₁) × 34560) / ((next + 24) − this)`. This is minutes, scaled to a 1440-minute sunrise-to-sunrise day.
5. `Sun_sr = Sun_true(x′ + (J₁ − J_birth))` and `Sun_now = Sun_true(x′)`.

**Rising part** `ρ(φ, λ, s)` = `4·asin(cos ε·sin λ / cos(24·sin λ°))·deg + s·4·asin(tan φ·tan δ)·deg`, in minutes of time.
- `ε = 24°` and `δ = asin(sin ε·sin λ)`.
- The cosine term really uses 24·sin λ degrees.
- If the asin argument is exactly ±1, the first term is ±360.

**Oblique ascension** `OA(λ_nirayana, ay)`:
1. `L = N(λ + ay)`.
2. `B = ρ(φ, 90, +1) + ρ(φ, 90, −1)`. JHora caches this per latitude.
3. `q = trunc(L × 0.011111111111111112)`.
4. The argument is `L`, `180−L`, `L−180`, `360−L`, `L−360` for q = 0…4.
5. The sign `s` is −1, +1, +1, −1, −1.
6. The result is `ρ + base` for q ∈ {0, 2, 4}, or `base − ρ` otherwise. The base is 0, B, B, 2B, 2B.
7. Return `N(result × 0.25) × 4`.

**Solve for the Lagna** (with `ay = f(x′)`, always the SSS one):
1. `target = OA(Sun_sr) + t`. This can exceed 360.
2. Start from `L = N(t × 0.25 + Sun_sr)`.
3. While `dist(OA(L) × 0.25, target × 0.25)` exceeds 0.00020833333333333335°, set `L = N((target − OA(L)) × 0.25 + L)`.
   - `dist(p, q)` is the shortest arc: `|p − q|`, reduced by 360 while it is ≥ 360, then `360 − value` if above 180.
   - **Do not iterate to full convergence.** JHora stops at this tolerance, and converging further moves the Lagna by up to about 0.4″.

**Lagna = N((N(L) + Sun_now) − Sun_sr)**, plus the mixing correction from §6. `Sun_now` and `Sun_sr` are the §4 Sun at day counts `x′` and `x′ + (J₁ − J_birth)`, with no further equation of time.

**Limits** [code; added 2026-11-23]:
- ρ takes `asin(tan φ · tan δ)` with |δ| up to 24°. For |φ| ≥ 66° (tan|φ| · tan 24° ≥ 1) the Lagna is undefined; JHora's atan form of asin yields NaN.
- The solve loop has no iteration limit.

**Other house cusps** [code, partly traced, not verified; added 2026-11-23]. The same SSS block also fills a cusp table:
- **SSS sunset** (`FUN_004bfec0`, asked for the point 180° from the Sun):
  1. Take the §7 sunrise of the day and of the next day.
  2. Convert the sunrise to mean time with a single equation-of-time step, using the Sun's mean and anomaly at the apparent sunrise.
  3. Iterate a damped search (factor 0.5) for the time after that sunrise at which OA(Sun + 180°) − OA(Sun) equals the scaled elapsed time.
- **MC** (`FUN_004bfc00`): solved like the Lagna, but in right ascension (the latitude term dropped). The elapsed time is measured from local noon, the midpoint of SSS sunrise and sunset. For a birth before noon, the previous day's noon is used.
- **IC** = MC + 180°.
- **Intermediate cusps:** the quadrants are trisected, starting with cusp 2 = Lagna + (IC − Lagna)/3.
- The §6 mixing correction is added to each cusp.
- VedicMojoAI does not need these while it uses whole-sign houses. They matter for an SSS house system or KP-style cusps.

## 9. Vimshottari dates with "Using true sidereal solar years" — `FUN_0049dae0`, `FUN_0049dc20`, `FUN_0049c130` [code, verified within ±2 s]

**Year-type labels.** The labels are set by `FUN_0044a330`. Type 3 prints "Using true sidereal solar years" and type 7 prints "true tropical", which is the reverse of what the earlier Vimshottari notes inferred. Full mapping:

| Type | Label / method |
|---|---|
| 0 | mean tropical, 365.24219 days |
| 1 | 360 days |
| 2 | custom length |
| **3** | **"true sidereal": search using the active ayanamsa** |
| 4 | 354.36708 days |
| 6 | mean sidereal, 365.256364 days |
| 7 | "true tropical": search after temporarily switching to ayanamsa type 16 (Spica-fixed) |

**Balance:**
- `idx = floor(Moon / (40/3))`. [inferred: JHora reads the index from a table built elsewhere]
- `rem = 1 − (Moon × 0.07500000000000001 − idx)`.
- The first lord is `idx mod 9` in the order Ketu 7, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17.

**Period starts, in years from birth:**
- The first MD starts at `−(1 − rem) × Y₁`.
- ADs and PDs add `Y_parent × Y_child / 120` cumulatively.

**Years to an instant (type 3):**
1. `guess = (JD_birth + years × 365.24219) + 30`. Store it as a local date and time through `revjul(guess − corr × 0.041666666666666664)`, keeping the hour at full precision. Read it back as `J = julday(date, corr + hour)`.
2. `target = years × 360 + natalSun`. The natal Sun is the chart's SSS Sun at birth, through the full chain.
3. `d(J) = (SunAt(J) − target)` reduced to [0, 360) by repeatedly adding or subtracting 360.
   - **`SunAt(J)` is the full chain** for that instant: `JD = J` → §2 day count → §5 apparent day count (with `f` evaluated at that instant) → §4 true Sun.
   - Skipping the equation of time, or holding the natal ayanamsa fixed, puts the dates off by minutes.
4. Define `straddle(dᵤ, dᵥ)` = (dᵤ > 240 and dᵥ < 120) or (dᵤ < 120 and dᵥ > 240).
5. Start with `cur = J`, `d_cur = d(J)` and `d_prev = d_cur`. Repeat until `straddle(d_prev, d_cur)`: set `prev = cur`, `d_prev = d_cur`, `cur = cur − 10`, `d_cur = d(cur)`.
6. While `|prev − cur| > 1.1574074074074073e−05` days (1 s):
   1. If `d_prev = d_cur`, stop.
   2. Let the smaller-d point be (t_s, d_s) and the larger-d point (t_l, d_l).
   3. `x₀ = (t_s × (360 − d_l) + t_l × d_s) / (d_s + (360 − d_l))`.
   4. For k = 1024, then k = 16:
      - `A = (prev − x₀)/k + x₀` and `B = (cur − x₀)/k + x₀`.
      - If **not** `straddle(d(A), d_prev)`, and `straddle(d(B), d(A))`, then set `prev = A`, `d_prev = d(A)`, `cur = B`, `d_cur = d(B)`, and continue with the next round of step 6.
   5. If neither k worked, take `m = (prev + cur) × 0.5`. If `straddle(d(m), d_prev)`, set `cur = m`, `d_cur = d(m)`. Otherwise set `prev = m`, `d_prev = d(m)`.
7. The result is **the later of `prev` and `cur`**. It is shown as local time through `revjul(result − corr × 0.041666666666666664)`.
8. Whether JHora rounds or truncates the displayed seconds was not traced. Rounding fits the fixtures slightly better.

## 10. Verification against the JHora 8.0 fixtures

The throwaway implementation that produced these checks is not part of this repository.

| Check | India | Mojo |
|---|---|---|
| 9 grahas + Rahu/Ketu, to 0.01″ | all exact | all exact |
| Lagna, to 0.01″ | Ta 7°30′43.22″, exact | Ta 29°36′59.12″, exact |
| Retrograde flags | none, matches | Mars, Jupiter, Saturn, matches |
| MD/AD/PD boundaries (27 per chart) | all within ±2 s, most exact | all within ±1 s, most exact |

**Dasha residuals.** JHora's own search stops at a 1-second bracket and returns the later end. On top of that each chart has a constant offset under a second: India about +0.5 s, Mojo about 0 s. It fits a Moon difference of about 1×10⁻⁸°, which would take bit-exact x87 emulation to remove. **An acceptance tolerance of ±2 s on SSS dasha boundaries is recommended.**

**Errors found in VedicMojoAI's transcribed fixtures** (`docs/reference/surya-siddhanta-makaranda/fixtures.md` and `engine/compute/__fixtures__/suryaSiddhantaMakaranda.ts`), checked against the stored screenshots:
- India birth time is **00:00:01.002**, not 00:00:00.6012.
- India Mars–Saturn PD **Moon starts 2027-05-25 14:32:38**, not 14:32:23. The screenshot shows 14:32:38.
- Mojo Venus MD: **Rahu AD ends and Jupiter AD starts 2016-12-06 06:25:34**, not 06:25:54.
- *(2026-11-23)* Mojo **Bhrigu Bindu is Libra 16°42′54.86″**, not 16°26′54.86″. The additional-points screenshot shows 16°42′.
- *(2026-11-23)* Mojo **Rahu is Rohini pada 2**, not pada 3. Both Mojo screenshots show 2, and Taurus 15°28′31.31″ lies in pada 2.

**Clean-room check, 2026-11-22.** An implementer who saw only this memo, not the decompiled code or my scratch scripts, reproduced every longitude and both Lagnas within 0.005″. Its mahadasha starts were all within ±0.92 s, and every §12 scalar was bit-identical. The ambiguities it reported are now resolved in §1, §4, §5, §6, §7, §8 and §9.

## 11. Sunrise and sunset instants, special lagnas and upagrahas; what is still not covered

*Rewritten 2026-11-23. The earlier version of this section said the special-lagna sunrise step was untraced and that Bhrigu Bindu did not match. Both are now resolved.*

### 11.1 Sunrise and sunset instants — `FUN_004a1350` → `FUN_0049c0d0` → `FUN_0049c130` [code, verified]

In SSS mode, the sunrise and sunset **instants** used for the day/night split, the weekday, special lagnas and upagrahas are found by an **event search**. It is the same routine as the §9 dasha search, used here with two bodies: JHora body 0, the Lagna (§8, full chain), and body 1, the Sun (§2–§5, full chain). *Fully traced 2026-11-23.*

**The quantity searched.** At a trial UT instant `J`:
`d(J) = N(Lagna(J) − (Sun(J) + offset))`, reduced to [0, 360) by adding or subtracting 360.

**Three searches, in this order** (`FUN_004a1350`):
1. **Sunrise:** offset `−h₀`. Start at the birth instant and search **backward**.
2. **Sunset:** offset `180 + h₀`. Start at the stored sunrise and search forward.
3. **Next sunrise:** offset `−h₀`. Start at the stored sunset and search forward.

**Sunrise definition offset `h₀`,** from JHora's sunrise-definition setting:
- setting 0 or 3: 0, the disc centre;
- setting 1: 0.2680986783777464°;
- any other value: 0.834765345044413°.

So the upper limb rises when the Lagna is `h₀` behind the Sun, and sets when the Lagna is `180 + h₀` ahead of it. Both fixtures use `h₀ = 0`.

**Search steps** (`FUN_0049c130`; for the Lagna these differ from §9):
1. **Start:** `J = julday(date, hour + corr)` of the starting object: the birth, or the stored previous result.
2. **Scan:** step **2 hours** (0.08333333333333333 day): backward for search 1, forward for 2 and 3. Keep the previous point and stop at the first step where `straddle(d_prev, d_cur)` holds. The straddle test and its 240/120 thresholds are as in §9.
3. **Refine:** the §9 refinement, including the interpolation `x₀`, the 1/1024 and 1/16 probes, and bisection. It stops when `|prev − cur| ≤ 7.716049382716049e−07` day (1/15 s), not 1 s.
4. **Result:** the **later** of `prev` and `cur`. Store it as a local date and time through `revjul(result − corr/24)`, keeping the hour at full precision (`FUN_0049d250`). Read it back as `julday(date, hour + corr)` (`FUN_0049d210`).

The time from sunrise to birth is the difference of these UT instants: **plain clock time**. This replaces the 2026-11-22 "mean-time elapsed" reading. The earlier 0.1–0.5″ residuals came from the search's landing point, not from the equation of time. Emulating the search exactly brings every sunrise-based point within 0.01″ (§11.2).

### 11.2 Points [verified numerically unless marked]

`S` = SSS Sun at the sunrise instant (full chain). `e` = hours from that sunrise to the birth, by the clock. The Vedic day starts at the sunrise before the birth. "Day" or "night" birth: night if the §11.1 sunset is at or before the birth.

The residuals below use the §11.1 search exactly as traced, against the fixtures' natal-screen values:

| Point | Rule | Residual |
|---|---|---|
| Bhava Lagna | `S + 15°·e` | India −0.0007″. Mojo +0.0064″ |
| Hora Lagna | `S + 30°·e` | India −0.0048″. Mojo +0.0074″ |
| Ghati Lagna | `S + 75°·e` | Mojo +0.0004″ |
| Vighati Lagna | `S + 300°·e` (2° per vighati) | Mojo −0.0046″ |
| Pranapada | natal SSS Sun + `300°·e` + 0°, 240° or 120° when the natal Sun is in a movable, fixed or dual sign | Mojo −0.0024″ |
| Gulika | the SSS Lagna at the **start** of Saturn's eighth of the day or night. Day parts start from the weekday lord. Night parts start from the fifth lord, counting the weekday lord as first. The sunset and next sunrise come from §11.1. | India −0.0016″. Mojo +0.0002″ |
| Mandi | the SSS Lagna at the **middle** of that eighth | India +0.0036″. Mojo +0.0051″ |
| Bhrigu Bindu | forward midpoint `Rahu + N(Moon − Rahu)/2` | Mojo exact, after the fixture correction in §10 |
| Indu Lagna | sign by the usual Indu rule, **degree within the sign = the Moon's** | Mojo exact (Vi 17°57′18.41″; the Moon is Pi 17°57′18.41″) [verified on Mojo only; code not traced] |
| Varnada Lagna | sign by the usual Varnada rule (from the Lagna and Hora Lagna signs), **degree within the sign = the Lagna's** | Mojo exact (Le 29°36′59.12″; the Lagna is Ta 29°36′59.12″) [verified on Mojo only; code not traced] |
| Dhooma, Vyatipata, Sree | from the SSS values, as for Drik | Mojo exact (earlier check) |

The values above match the Mojo additional-points screen to the displayed digit. The natal screen shows Bhava Lagna, Hora Lagna and Mandi 0.01″ lower. Swiss-Ephemeris sunrise plus the SSS Sun is wrong by 24′–55′.

### 11.3 Still not covered

- **Indu and Varnada degrees in code.** The rules above rest on one chart. A second chart, or tracing the code, would confirm them.
- **Non-centre sunrise definitions** (`h₀ ≠ 0`): traced, but not checked against a JHora display.
- Kunda Lagna and any point not shown in the fixtures.
- **Shadbala and Bhava Bala** in SSS mode. JHora reports SSS speeds as 0, and its Cheshta and Ayana rules for SSS are untraced.
- **The SSS house system** (house type 11): §8 records the cusp table only partly.
- **Other year types in SSS mode** (0, 1, 2, 4, 5, 6, 7) beyond the labels above. Chara and the other dashas. Varshaphal.
- **Supported date range.** The release notes say pre-Kali dates are unsupported in SSS mode; the code limits were not traced.
- **The x87 precision question** behind the sub-second dasha offsets.
- **JHora's other ayanamsas** as used in mixing (Lahiri, Raman, KP, true Chitra, Spica-fixed). Several are star-based in JHora (`swe_fixstar`), not plain Swiss modes.

## 12. Intermediate values from the rules above

Computed by the scratch implementation. Final longitudes are verified against JHora's display; the intermediates are not independently verified.

### India

| Quantity | Value |
|---|---|
| JD (UT) | 2432412.270844931 |
| day count x (local mean) | 1843946.9853356716 |
| desantara y (deg) | 1.4482101666666694 |
| SSS ayanamsa at x | 21.724960152837156 |
| apparent day count x′ | 1843946.9823754546 |
| equation of time, (x′ − x) × 1440 (min) | −4.26271241158247 |
| SSS ayanamsa at x′ | 21.724960031270584 (21°43′29.86″) |
| SS years since Kali at x′ | 5048.33066875138 |
| years since creation T | 1955885048.3306687 |

| Body | mean | apogee / śīghrocca | anomaly | true | true (dms) |
|---|---|---|---|---|---|
| Sun | 119.036727691 | 77.292808664 | 318.256080973 | 117.580780405 | Cn 27°34′50.81″ |
| Moon | 94.725511727 | 272.654668249 | 177.929156522 | 94.909346172 | Cn 4°54′33.65″ |
| Mars | 25.341707419 | 130.045821621 | 93.695020272 | 67.070379001 | Ge 7°04′13.36″ |
| Mercury | 63.597401185 | 220.474815474 | 304.560673494 | 108.388564716 | Cn 18°23′18.83″ |
| Jupiter | 222.196674490 | 171.378624800 | 256.840053201 | 207.252108660 | Li 27°15′07.59″ |
| Venus | 108.425151599 | 79.875071409 | 349.388423908 | 113.956177485 | Cn 23°57′22.24″ |
| Saturn | 104.889652743 | 236.626407075 | 14.147074947 | 111.976538934 | Cn 21°58′35.54″ |
| Node (Ketu) | 217.289061771 | — | 142.710938229 | 217.289061771 | Sc 7°17′20.62″ |

### Mojo

| Quantity | Value |
|---|---|
| JD (UT) | 2445846.5625 |
| day count x (local mean) | 1857381.2697970695 |
| desantara y (deg) | −1.141511499999993 |
| SSS ayanamsa at x | 22.27666292065618 |
| apparent day count x′ | 1857381.2719578925 |
| equation of time, (x′ − x) × 1440 (min) | 3.1115850806236267 |
| SSS ayanamsa at x′ | 22.276663009394213 (22°16′35.99″) |
| SS years since Kali at x′ | 5085.110867292955 |
| years since creation T | 1955885085.1108673 |

| Body | mean | apogee / śīghrocca | anomaly | true | true (dms) |
|---|---|---|---|---|---|
| Sun | 39.915396329 | 77.293994825 | 37.378598496 | 41.244482673 | Ta 11°14′40.14″ |
| Moon | 349.752059206 | 329.005752879 | 339.253693673 | 347.955113153 | Pi 17°57′18.41″ |
| Mars | 225.173613521 | 130.046446885 | 174.741782808 | 202.197073311 | Li 22°11′49.46″ |
| Mercury | 321.012941134 | 220.475943400 | 281.097544805 | 20.598073353 | Ar 20°35′53.06″ |
| Jupiter | 258.537607000 | 171.381383315 | 141.377789329 | 260.890619400 | Sg 20°53′26.23″ |
| Venus | 32.135471317 | 79.876711193 | 352.220074988 | 37.319762739 | Ta 7°19′11.15″ |
| Saturn | 194.123241881 | 236.626526610 | 205.792154448 | 196.493763008 | Li 16°29′37.55″ |
| Node (Ketu) | 225.475362611 | — | 134.524637389 | 225.475362611 | Sc 15°28′31.31″ |
