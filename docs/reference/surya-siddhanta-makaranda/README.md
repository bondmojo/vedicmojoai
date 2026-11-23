# Sri Surya Siddhanta — Generalized Makaranda Reference Bundle

This directory preserves the user-supplied JHora evidence used to specify and
validate the planned `surya_siddhanta_makaranda_v1` calculation profile.

It is **reference data only**. Nothing in this directory is executable input to
the application, and JHora is never a runtime dependency.

Since 2026-11-22 the formula source is JHora 8.0 itself: the rules were traced
from `jhora.exe` and written up in our own words. The project owner made
`jhora.exe` the base for every implementation. JHora's licence terms have not
been checked.

## Contents

- [JHora 8.0 SSS formula memo](jhora-8.0-sss-formula-memo-2026-11-22.md) — the
  authoritative formula source. It covers the day count, mean places, corrections,
  equation of time, ayanamsa, sunrise, Lagna and the dasha year search. It
  reproduces both fixtures to 0.01″, with dasha boundaries within ±2 s.
  Sunrise-based points (special lagnas, Pranapada, Gulika, Mandi) are also
  within 0.01″, using JHora's sunrise search exactly (memo §11, added
  2026-11-23).
- [SSS implementation review](sss-implementation-review-2026-11-22.md) — how the
  existing SSS spec and code compared with JHora 8.0, and what was fixed. It now
  also holds the second review (2026-11-23, section F), with dated status notes
  on the first review's items.
- [JHora settings and fixture transcription](fixtures.md) — approved calculation
  contract, decoded `.jhd` inputs and field formats, displayed longitudes,
  Vimshottari outputs and dated transcription corrections.
- [Mojo settings evidence](mojo-settings.md) — values shown in the three JHora
  options screenshots.
- [`source/`](source/) — unmodified JHora birth records and the original
  user-provided screenshots, renamed only for stable paths.

## Evidence scope

The inputs and outputs establish the following approved target:

```text
Sri Surya Siddhanta — generalized Makaranda
Sri Surya Siddhanta ayanamsa (no additional adjustment)
Mean nodes
Whole-sign houses
SSS siddhantic sunrise (memo §7) inside the Lagna; sunrise/sunset instants by
JHora's event search (memo §11.1) for special lagnas, upagrahas and day/night
Vimshottari: Janma Tara (Moon), D1, Krittika allocated to Sun,
zodiacal forward sequence, true sidereal solar years (JHora year type 3, memo §9)
```

JHora version: **8.0**, as confirmed by the project owner.

The two charts are deliberately retained separately from the existing internal
“Mojo” Drik test fixture. Their coordinates are not interchangeable.

## Handling guidance

- Do not edit source artifacts. Add a new dated artifact when revised JHora output
  is supplied.
- Tests should use human-reviewed, independently typed fixtures, not OCR or a
  parser of these screenshots. Corrections to a transcription must cite the
  source artifact, as fixtures.md's "Transcription corrections" does.
- Implemented formulas follow the JHora 8.0 formula memo exactly, including its
  operation order, in VedicMojoAI's own TypeScript. If a rule is not in the memo,
  trace it in JHora 8.0 and add it to a new dated memo before implementing it.
