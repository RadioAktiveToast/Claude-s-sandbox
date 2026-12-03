# Design notes: Low Tide Lantern

One idea drives the whole game: strong mood in 2D needs only a few simple tools, as long as they all listen to the same two numbers.

- `mood` runs from 0 (dusk) through 1 (night) to 2 (dawn). It follows where the player is in the level.
- `tension` runs from 0 to 1. It is authored per level zone in `js/level.js` and nudged up by danger and low light.

Palette, light, darkness, camera, particles, fog, and every sound parameter read those two values. The arc is told by them and not by text.

## The arc

| Act | Rough length | What changes | Intended feeling |
| --- | --- | --- | --- |
| Dusk | 80 s | Warm plum sky, sinking sun, wide light, no threats, many motes, open major chord | Calm, safe, curious |
| Night | 190 s | Near black, light shrinks with fuel, shades at the rim, fewer motes, minor chord, low drone, heartbeat when threatened | Small, watchful, a little afraid |
| The long dark (end of night) | 30 s | Almost no motes, the pad music fades out, three shades | Held breath before the turn |
| Dawn | 60 s | Sky opens, darkness lifts, shades dissolve, climb, rising notes, the beacon and the sun | Relief, then quiet pride |

## Techniques

Each row names the file and the function that implements the technique.

| Technique | Code | Intended player feeling |
| --- | --- | --- |
| Small deliberate palette: 11 colors per act, three acts, blended by `mood` | `js/palette.js` `paletteAt` | The world changes temperature around you without a single cut. |
| Palette strings cached so color never costs frame time | `js/palette.js` `updatePalette` | Nothing; smoothness is the point. |
| Three brightness tiers (dark backgrounds, mid hazards, bright player and pickups) that survive color vision deficiency | `js/palette.js` `paletteAt` | You always know what is you, what helps, and what hurts. |
| Light radius as the fuel gauge, no bar on screen | `js/game.js` `stepMood` | Your safety is something you see around you, so losing it feels physical. |
| Darkness mask with stepped light holes (destination-out on an offscreen canvas) | `js/render.js` `drawDarkness` | The night presses in; the lantern is a small room you carry. |
| Pre-rendered light sprites with hard alpha steps, plus a warm additive glow | `js/render.js` `makeLightSprite` | Light feels hand placed and warm, not like a filter. |
| Self-lit motes and shades drawn after the darkness | `js/render.js` `drawMotes` | Distant motes are a trail of promises in the dark. |
| Parallax in four layers: sky and stars, far headlands, mid sandbars, near silhouettes | `js/render.js` `drawBackdrop` | The flat feels wide and lonely; the climb feels high. |
| Foreground silhouettes that pass in front of the player | `js/render.js` `drawForeground` | You are inside the scene, not looking at a stage. |
| The goal in view from the first screen: a tiny unlit beacon on the horizon | `js/render.js` `drawBackdrop` | A quiet pull to the right, with no arrow or text. |
| Fog that thickens with night and tension | `js/render.js` `drawFog` | Distance becomes uncertain. |
| Vignette that deepens at night | `js/render.js` `render` | Attention narrows toward the light. |
| Camera dead zone, smoothed look-ahead, and a follow speed that stiffens with tension | `js/game.js` `stepCamera` | Calm scenes drift; tense scenes hold you tighter. |
| Vertical camera that waits for your footing before it moves | `js/game.js` `stepCamera` | Jumps do not make the world bob; the climb reads clearly. |
| Trauma-based screen shake on real events only (splash, flare, shade hit, hard landing, lighting the beacon); off when reduced motion is requested | `js/game.js` `stepShake` | Impact has weight because the screen is otherwise still. |
| Hit pause: four frozen steps when a shade connects | `js/game.js` `step` | A sharp intake of breath. |
| Tight movement: quick acceleration, quicker stops, variable jump height, coyote time, jump buffering, corner forgiveness | `js/game.js` `stepPlayer` | The figure does what you meant, so attention stays on the mood. |
| Squash, stretch, cloak tail, and a lantern that swings on its chain | `js/render.js` `drawPlayer` | The small figure feels alive and a little fragile. |
| Shades that keep to the rim of the light, shiver before they lunge, and scatter from a flare | `js/game.js` `stepShades` | Dread you can read and answer, never a cheap surprise. |
| Flare: spend light to push the dark back | `js/game.js` `stepPickups` | A hard little choice between safety now and light later. |
| Gentle failure: wake at the last lit cairn, motes ahead restored | `js/game.js` `respawn` | Losing the light is sad, not punishing. |
| Authored tension per zone, including a calm pocket and a long dark stretch before dawn | `js/level.js` `buildLevel` | Tension rises in steps with places to breathe, then holds before release. |
| Density as pacing: ambient particles follow tension, and become rising sparks at dawn | `js/game.js` `stepParticles` | The air itself gets busier, then lighter. |
| State-driven sound: chord, filter cutoff, pad level, drone, heartbeat rate, wind, and note density all computed from game state | `js/audio.js` `compute` | You hear the act change before you notice the colors. |
| Pad chord whose third drops to minor at night and returns at dawn, with slow glides | `js/audio.js` `frame` | Night feels like the same place gone wrong; dawn feels like coming home. |
| Near silence in the long dark: pad fades, only sea, drone, and heartbeat remain | `js/audio.js` `compute` | The quiet makes the next light louder. |
| Sea wash from one looped noise buffer through a moving filter | `js/audio.js` `buildGraph` | A place, with weather, before any music. |
| Pickup notes that climb a scale while you keep collecting | `js/audio.js` `sfx` | Small greed, small joy. |
| Every sound envelope ramps in and out; master fades in on first input; pause ducks the mix | `js/audio.js` `tone` | Nothing clicks or startles unless the game means it. |
| Ending: flash, long shake, widening light, sweeping beam, sunrise, one short card | `js/game.js` `igniteBeacon` | Release. The player made the light that ends the night. |
| Pixel font drawn in code, and very little text | `js/render.js` `drawText` | The world speaks through light and sound, not words. |

## Stakes at night

Fuel drains at 0.023 per second of night, a mote gives 0.046, a shade hit costs 0.13, a flare costs 0.1, and a lit cairn refills to 0.82. A careful player ends the night with a thin margin. A careless one (late jumps, long stops, no flares) runs out of light in roughly one run in four and wakes at the last cairn. The tests measure this with a seeded clumsy player.

## Color vision check

`tests/g06-palette.test.mjs` simulates protanopia, deuteranopia, and tritanopia (Machado, Oliveira, and Fernandes 2009 matrices on linear RGB) on the palette in `js/palette.js` and requires a WCAG contrast ratio of at least 3.0 for player against every background color, pickup against every background color, hazard against every background color, and pickup against hazard. Hazards exist only in the night act, and the test checks that too. `tests/g06b-composited.test.mjs` repeats the check on real rendered frames (glows, fog, darkness, and the sun included) at the start, middle, and end of every act, at the ending for the player, flame, and sun, and for a stalking shade. Meaning never rests on hue alone: motes are small, steady, and twinkle; shades are large, drift, shiver, and lunge.

## Engine rules

- Fixed 60 Hz timestep with an accumulator in `js/game.js` `frame`; drawing interpolates between steps.
- One seeded generator for the simulation, a separate one for sound, so runs repeat exactly.
- Particles live in typed arrays; the hot path creates no objects and no color strings.
- `window.__game` exposes read-only state and input injection for tests and does not change normal play.
