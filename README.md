# Deepcore

Deepcore is a browser-only subterranean dig-and-build game. Drill down, haul ore back to the surface, sell it for Credits, buy upgrades and field supplies, recover exotic materials, assemble the escape rocket, and launch before the unstable Core Sample detonates.

## Run

```bash
npm ci
npm run dev
```

## Build

```bash
npm run build
```

The production site is emitted to `dist/` with relative URLs, so it can be served from any sub-path. Asset-generation tools are not invoked by the build; produced sprites, particle systems, and audio live under `assets/`.

## Controls

Move/drill left/right with `A`/`D` or arrows. Drill down with `S`/Down. Thrust with `W`, Up, or Space. Use `E`/Enter at surface buildings. Open inventory with `I`, pause with Esc, mute with `M`, use field supplies with `1`-`6`, jettison a Core Sample with `J`, and toggle the debug overlay with backtick.
