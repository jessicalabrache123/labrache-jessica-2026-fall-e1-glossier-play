# Avatar Customization (Stage 1) — Framer simulation

`src/` holds verbatim copies of the experiments-branch Framer code files:

- New in Stage 1: `Game/AvatarOptions.tsx`, `Components/CategoryTabs.tsx`, `SwatchPicker.tsx`, `OptionTile.tsx`,
  `NameField.tsx`, `AvatarPreview.tsx`, `AvatarCreator.tsx`
- Existing, imported unchanged: `Components/PixelButton.tsx`, `Components/PixelWindow_1.tsx`, `Game/GameSettings_1.tsx`

`shims/` replaces `framer` (property controls) and `framer-motion` (plain elements) so the components render in jsdom.

    cd tests/framer-sim-avatar && npm install && npx vitest run --config vitest.config.mts
