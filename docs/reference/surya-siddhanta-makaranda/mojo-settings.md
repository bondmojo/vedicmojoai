# Mojo — JHora Settings Evidence

Source screenshots are preserved in [`source/`](source/). These observations are a
manual transcription of the visible UI, not an interpretation of hidden JHora
preferences.

## Planet Calculation Options

The dialog shows:

| Setting | Visible value | Treatment in our profile |
|---|---|---|
| Position reference | Geocentric positions | JHora notes this screen is irrelevant when SSS is active; do not model it as an SSS switch. |
| Position type | True positions | Drik-only control per JHora note. |
| Refraction | Do not use refraction | Drik-only control per JHora note. |
| Annual aberration | Use annual aberration of light | Drik-only control per JHora note. |
| Gravitational deflection | Use gravitational deflection | Drik-only control per JHora note. |
| Nutation | Use nutation | Drik-only control per JHora note. |
| Nodes | **Mean nodes** | Normative SSS/Makaranda profile setting. |

The dialog explicitly says that, while using **SSS (Sri Surya Siddhanta)**,
changing these controls does not make a difference; they apply only to Drik
Siddhanta. This is why the production profile records mean nodes but does not
falsely describe Drik apparent-position toggles as SSS formula choices.

## Ayanamsa

The Select Ayanamsa dialog shows:

```text
Sri Surya Siddhanta
Additional adjustment: disabled
Adjustment fields: 0° 0′ 0″
```

## Nakshatra Dasa Options

| Setting | Visible value |
|---|---|
| Nakshatra dasa starting point | Janma tara (Moon) |
| Divisional chart | Rasi (D-1) |
| Nakshatra ownership base | Krittika (allocated to Sun) |
| Reckon everything antizodiacally | unchecked |
| Antardasha sequence | `F, G, H, A, B, C, D, E` — start from the dasa lord and go forward |

The background Vimshottari panel visibly states **“Using true sidereal solar
years”** and **“Started from Moon.”**

## Sunrise evidence and profile rule

*Revised 2026-11-22. The original reading below was right about the time but
wrong about the method.*

The fixture's Bhava Lagna and Hora Lagna are consistent with a sunrise near 05:47
local time at Chittaurgarh, not a 06:00 placeholder. That sunrise is **JHora
8.0's SSS siddhantic sunrise**, not the precise astronomical (Swiss) sunrise.

The SSS sunrise (memo §7) uses:
- the SSS Sun's centre, with no refraction;
- a declination from sin 24° × sin(SSS Sun + SSS ayanamsa);
- 6h ± cara in local apparent time.

For Mojo it falls at about 05:46:37 IST. The Swiss rise is about 3.7 minutes
different, which moves Bhava/Hora Lagna by 24′–55′.

*Revised 2026-11-23.* The sunrise **instant** that special lagnas and upagrahas
use comes from JHora's event search (memo §11.1): the UT instant at which the
SSS Lagna reaches the SSS Sun. Elapsed time is clock time from that instant.
- India's Bhava/Hora match exactly.
- With the search emulated exactly (memo §11.1), Mojo's Bhava, Hora, Ghati and
  Vighati Lagna, Pranapada, Gulika and Mandi all match within 0.0074″. JHora's
  sunrise lands about 6 ms after the exact root, and an exact root finder
  misses the fast points by up to about 2″.
- Mojo's natal screen shows the Vedic weekday as Saturday. That is why Gulika
  falls at sunrise: Saturn's part is the first eighth of a Saturday.

The JHora sunrise definition (disc centre, limb, refraction) does apply in SSS
mode, as an offset in that search; both fixtures match the disc centre. The
legacy JHora 06:00 sunrise option is not an SSS fallback.

For pre-sunrise births, the anchor is the preceding civil day's SSS sunrise.
India is a midnight birth, so it provides that regression oracle.
