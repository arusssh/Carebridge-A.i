---
name: CareBridge AI
description: Post-discharge prescription validation and home recovery platform for outpatient clinics and family care circles.
colors:
  forest: "#0c2920"
  forest-deep: "#071913"
  forest-mid: "#184235"
  ground: "#f4f7f5"
  surface: "#e6eee9"
  canvas: "#fcfdfc"
  ink: "#0d1f18"
  ink-muted: "#3b5349"
  accent: "#059669"
  accent-text: "#065f46"
  accent-bright: "#34d399"
  teal-tint: "#c8e4d8"
  sage-tint: "#a7d7c5"
  amber: "#e8c56b"
typography:
  display:
    fontFamily: "Schibsted Grotesk, sans-serif"
    fontSize: "clamp(2.5rem, 1.4rem + 5.1vw, 5.5rem)"
    fontWeight: 800
    lineHeight: 0.94
    letterSpacing: "-0.035em"
  head:
    fontFamily: "Schibsted Grotesk, sans-serif"
    fontSize: "clamp(2.125rem, 1.4rem + 2.8vw, 3.75rem)"
    fontWeight: 800
    lineHeight: 1.0
    letterSpacing: "-0.03em"
  lead:
    fontFamily: "Schibsted Grotesk, sans-serif"
    fontSize: "clamp(1.375rem, 1.1rem + 1.15vw, 2rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Schibsted Grotesk, sans-serif"
    fontSize: "clamp(1.0625rem, 1rem + 0.25vw, 1.1875rem)"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  small:
    fontFamily: "Schibsted Grotesk, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "normal"
spacing:
  margin: "clamp(1rem, 2.4vw, 2.25rem)"
  gutter: "clamp(0.75rem, 1.5vw, 1.5rem)"
rounded:
  none: "0px"
components:
  button-primary:
    backgroundColor: "{colors.accent-bright}"
    textColor: "{colors.forest-deep}"
    padding: "14px 24px"
  folder-tab:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    padding: "12px 16px"
---

# Design System: CareBridge AI

## Overview

**Creative North Star: "The Clinical Record Stack"**

CareBridge AI translates handwritten outpatient prescriptions and discharge instructions into calm, verifiable home recovery software. Rather than SaaS gradient cards, dark glass containers, or generic teal hospital tropes, the landing experience and post-discharge workspace organize clinical truth like an indexed physical medical folder: high-contrast editorial typography paired with crisp chamfered tabs and morning-daylight documentary photography.

**Key Characteristics:**
- Deep apothecary forest surfaces paired with crisp mineral off-white record sheets (`#f4f7f5` and `#e6eee9`).
- Single-typeface hierarchy built exclusively on **Schibsted Grotesk** across six modular steps (`16px`, `19px`, `32px`, `60px`, `88px`, and `208px` footer wordmark).
- Zero drop shadows at rest, zero gradients, zero hairline card outlines, and sharp rectangular geometry relieved solely by 10px–22px right-corner folder chamfers.

## Colors

The palette pairs clinical authority (deep forest greens `#0c2920`, `#184235`, `#071913`) with warm paper-tint folder folios (`#f4f7f5`, `#c8e4d8`, `#a7d7c5`, `#e8c56b`) and high-visibility emerald confirmation signals.

- **Dark Section Surfaces:** `--cb-forest` (`#0c2920`), `--cb-forest-mid` (`#184235`), `--cb-forest-deep` (`#071913`).
- **Light Section & Folio Surfaces:** `--cb-ground` (`#f4f7f5`), `--cb-surface` (`#e6eee9`), `--cb-teal-tint` (`#c8e4d8`), `--cb-sage-tint` (`#a7d7c5`), `--cb-amber` (`#e8c56b`).
- **Ink & Accessible Contrast:** `--cb-ink` (`#0d1f18`) and `--cb-muted` (`#3b5349`) on light ground; `#ffffff` and `#cde2d8` on dark forest; `--cb-accent-text` (`#065f46`, `> 7:1` contrast) for text links and metric labels on white/mint backgrounds.
- **Action & Fill:** `--cb-accent-bright` (`#34d399`) paired strictly with `--cb-forest-deep` (`#071913`) dark text on buttons.

## Typography

All prose, headings, controls, and numerical figures use `Schibsted Grotesk` with tight display tracking (`-0.035em` on hero headlines, `-0.025em` to `-0.03em` on section heads) and `tabular-nums` enabled for milligram ceilings and F1 scores.

- **Display (`--step-display`):** `88px` desktop (`42px` mobile), bold/extrabold, `0.94` leading, max 2 lines.
- **Section Heading (`--step-head`):** `60px` desktop, `1.0` leading.
- **Lead / Folder Title / Data Readout (`--step-lead`):** `32px` desktop, `1.08` leading.
- **Body (`--step-body`):** `19px` desktop (`17px` mobile), `1.55` leading, measure capped at `46ch–58ch`.
- **Small UI / Navigation / Tiles (`--step-small`):** `16px` across viewports for crisp legibility on medical data.

## Layout

Full-bleed alternating tonal bands separate narrative chapters with equal outer horizontal gutters (`--cb-margin: clamp(1rem, 2.4vw, 2.25rem)`) aligned cleanly from header through footer:

1. **Header & Hero Folder Stack:** Deep forest header paired with an asymmetric 12-column headline/intro and a 5-tab medical record folder stack (`Clinic Scan`, `Dosage Audit`, `Home Routine`, `Red Flags`, `Care Circle`).
2. **Method Band (`#method`):** Proportional three-segment clinical timeline (`4 seconds` / `2 seconds` / `30 days at home`) followed by the printed foil strip cross-check narrative.
3. **Interactive Dosage Guard (`#guard`):** Asymmetric 7/5 layout featuring a live Paracetamol ceiling simulator (`data-ui="dosage-guard-simulator"`) and vertical recovery photography.
4. **Family Visibility & Evaluation Benchmarks (`#evidence`):** Left-hand caregiver documentary photograph paired with the `98.1% F1 Score` benchmark bento across five clinical vignettes.
5. **FAQ Accordion (`#faq`) & Launch Banner (`#launch`):** Sticky left question header with `<details name="carebridge-faq">` tiles, leading into an inline patient-name portal launcher and monumental footer wordmark.

## Elevation & Depth

Surface hierarchy relies entirely on adjacent tonal color shifts (`#0c2920` -> `#eef5f0` -> `#f4f7f5` -> `#184235` -> `#e6eee9` -> `#071913`) rather than elevation shadows, frosted blur, or `1px` borders.

## Shapes

Every button, folder tab, and photographic frame repeats a single clipped-corner motif derived from medical file folders:

- `.cb-motif-tab`: `clip-path: polygon(0 100%, 10px 0, calc(100% - 10px) 0, 100% 100%)`
- `.cb-motif-btn`: `clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%)`
- `.cb-motif-frame`: `clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)`

## Components

- **Brand Monogram (`BrandLogo.tsx` & `favicon.svg`):** Interlocking architectural `C` + `B` emblem paired with bold `Schibsted Grotesk` `"CareBridge"` wordmark, switching cleanly between dark forest (`#f4f7f5` / `#34d399`) and mineral light (`#0c2920` / `#059669`) themes.
- **Medical Record Folder Stack:** `role="tablist"` over `role="tabpanel"`, switching paper tones (`#eef5f0`, `#c8e4d8`, `#a7d7c5`, `#e8c56b`, `#184235`) and photographic evidence in place.
- **Paracetamol Ceiling Simulator:** Segmented button group switching between safe cold regimens (`1,500 / 4,000 mg cap`), toxic duplicate self-dosing (`4,100 / 4,000 mg cap`), and blurry strength escalation using GPU-composited `scaleX` transforms.
- **Accessible Motion:** `.cb-reveal`, `.cb-hero-enter`, and `.cb-photo-shutter` execute strictly inside `@media (prefers-reduced-motion: no-preference)`, leaving all elements immediately visible under `prefers-reduced-motion: reduce`.
- **Unified Workspace Chrome (`.cb-panel`, `.cb-panel-muted`, `.cb-btn-primary`, `.cb-btn-accent`, `.cb-btn-secondary`, `.cb-input`, `.cb-badge-*`):** Sign-In (`AuthScreen.tsx`), workspace navigation (`Navigation.tsx`), and all clinical tabs share the deep forest masthead (`#0c2920`), chamfered folder tabs lifting into `#f4f7f5`, sharp unshadowed record sheets, and high-contrast emerald/amber status blocks.

## Do's and Don'ts

- **Do:** Maintain strict contrast (`>= 4.5:1` for prose, `>= 3:1` for large display) using `#065f46` on white/mint cards and `#52937c` or lighter on deep forest backgrounds.
- **Do:** Keep headlines short enough (`<= 2 lines`) across desktop, tablet, and `390px` mobile screens.
- **Don't:** Add rounded pill badges, glassmorphism, drop shadows on resting tiles, or monospace labels inside marketing prose.
- **Don't:** Commit ungrounded visual assets — all four photographs in `frontend/public/images/` were generated via Gemini Vision specifically for CareBridge's clinical workflow (`prescription-desk.jpg`, `medication-strips.jpg`, `home-recovery.jpg`, `family-care.jpg`).
