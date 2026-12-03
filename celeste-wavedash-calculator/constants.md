# Constants used by the Celeste wavedash and hyperdash calculator

All sources were accessed on 2026-11-16. Nothing in this file is a guess: a value is either quoted from a source with a line reference, or it is listed under "Unverified" and shown as an assumption in the tool.

Sources:

- **P** = the player source file the game's developers published: https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs
- **M** = a third-party mirror of the public Monocle engine: https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/ (not guaranteed to equal the engine build shipped with the game)
- **FNA** = the FNA framework: https://raw.githubusercontent.com/FNA-XNA/FNA/master/src/Game.cs
- **TAS** = CelesteTAS (community tool-assisted speedrun tool), Jadderline tool: https://raw.githubusercontent.com/EverestAPI/CelesteTAS-EverestInterop/master/Studio/CelesteStudio/Tool/JadderlineForm.cs
- **ART** = developer article on the movement system: https://maddymakesgames.com/articles/celeste_and_towerfall_physics/index.html

## Constants used in the calculation

| Name | Value | Unit | Used for | Source (line) | Accessed |
| :- | :- | :- | :- | :- | :- |
| DashSpeed | 240 | px/s | Speed of a dash along the aim vector | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 75) | 2026-11-16 |
| EndDashSpeed | 160 | px/s | Speed after a horizontal dash or slide ends | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 76) | 2026-11-16 |
| DashTime | 0.15 | s | Wait timer inside the dash coroutine | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 78, used at 3619) | 2026-11-16 |
| DashCooldown | 0.2 | s | Time before another dash can start | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 79, used at 3450) | 2026-11-16 |
| DashRefillCooldown | 0.1 | s | Time before the ground can refill the dash | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 80, used at 3451 and 727 to 738) | 2026-11-16 |
| DashFreezeTime | 0.05 | s | Freeze requested when a dash starts (a literal in the code, named here) | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (lines 3448 to 3449) | 2026-11-16 |
| DashVFloorSnapDist | 3 | px | A dash with no vertical direction yet (the dash input frame) pulls the player down onto ground within this distance | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 83, used at 919 to 925) | 2026-11-16 |
| DodgeSlideSpeedMult | 1.2 | multiplier | Horizontal speed boost when a down-diagonal dash meets the ground | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 44, used at 2550 and 3583) | 2026-11-16 |
| JumpGraceTime | 0.1 | s | Coyote timer, reset every grounded frame | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 48, used at 714 to 720) | 2026-11-16 |
| JumpSpeed | -105 | px/s (up is negative) | Vertical speed of a jump | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 49, used at 1671 and 1706) | 2026-11-16 |
| JumpHBoost | 40 | px/s | Horizontal boost of a normal jump (the "too late" case) | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 50, used at 1670) | 2026-11-16 |
| SuperJumpH | 260 | px/s | Horizontal speed of a jump out of a dash | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 69, used at 1705) | 2026-11-16 |
| DuckSuperJumpXMult | 1.25 | multiplier | Horizontal multiplier when that jump starts crouched | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 45, used at 1714) | 2026-11-16 |
| DuckSuperJumpYMult | 0.5 | multiplier | Vertical multiplier when that jump starts crouched | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 46, used at 1715) | 2026-11-16 |
| MaxRun | 90 | px/s | Speed that friction moves toward | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 30, used at 2888 to 2894) | 2026-11-16 |
| RunAccel | 1000 | px/s² | Horizontal change per second when not above MaxRun in the held direction | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 31, used at 2894) | 2026-11-16 |
| RunReduce | 400 | px/s² | Horizontal loss per second above MaxRun while holding forward | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 32, used at 2892) | 2026-11-16 |
| AirMult | 0.65 | multiplier | Scales RunAccel and RunReduce in the air | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 33, used at 2884) | 2026-11-16 |
| DuckFriction | 500 | px/s² | Ground friction while crouched (after a slide that was not jumped out of) | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (line 40, used at 2881) | 2026-11-16 |

Derived results (not constants): boosted jump speed 260 x 1.25 = 325 px/s and -105 x 0.5 = -52.5 px/s; slide speed 240 x 0.7071 x 1.2 = 203.6 px/s under the unit-vector assumption below.

## Order of operations followed by the simulation

| Rule | Source (line) | Accessed |
| :- | :- | :- |
| Ground check, coyote timer, dash cooldown, refill timer or refill, in that order, before the state update | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (lines 633 to 738) | 2026-11-16 |
| State function runs first, then the active coroutine, in the same frame | https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/Components/Logic/StateMachine.cs (lines 149 to 157) | 2026-11-16 |
| Coroutine wait timer loses one frame time per update; the code after it runs on the first update where it is not positive | https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/Components/Logic/Coroutine.cs (lines 31 to 45) | 2026-11-16 |
| Dash start, dash coroutine, jump out of a dash | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (lines 3442 to 3466, 3548 to 3634, 3495 to 3508, 1695 to 1721) | 2026-11-16 |
| Landing conversion of a down-diagonal dash | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (lines 2545 to 2552) | 2026-11-16 |
| Horizontal move, then vertical move | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (lines 931 to 935) | 2026-11-16 |
| While the freeze timer is positive the scene is not updated | https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/Engine.cs (lines 196 to 227) | 2026-11-16 |

## Unverified

These are model parameters or behaviors that could not be confirmed from a primary source. The tool shows each one on screen as an assumption.

| Item | What the model uses | What is known | Source | Accessed |
| :- | :- | :- | :- | :- |
| Frame time (FrameTime) | 0.0166667 s by default; 1/60 s as a 32-bit float selectable | The FNA framework default is a fixed time step with `TargetElapsedTime = TimeSpan.FromTicks(166667)`. The community CelesteTAS Jadderline tool uses `const float DeltaTime = 0.0166667f`. The Monocle engine mirror, on the other hand, sets `IsFixedTimeStep = false` (https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/Engine.cs, line 121) and takes DeltaTime from elapsed time, so the engine alone does not give a frame time. Neither source proves that the shipped game keeps the framework default, and the game's own engine setup is not public. Effect of the alternative (all timers are 32-bit floats, so 0.15 s takes 10 subtractions of float(1/60)): the dash refill moves from frame 7 to frame 8, the cooldown from frame 12 to 13, and the dash and the window end on frame 12 instead of 11. | https://raw.githubusercontent.com/FNA-XNA/FNA/master/src/Game.cs (lines 246 to 247) and https://raw.githubusercontent.com/EverestAPI/CelesteTAS-EverestInterop/master/Studio/CelesteStudio/Tool/JadderlineForm.cs (line 161) | 2026-11-16 |
| Diagonal aim length | Unit vector, each component 0.7071 (169.7 px/s); not normalized (240 px/s each way) selectable | Player.cs multiplies the aim vector by DashSpeed without normalizing it. The aim code (Input.cs) is not public. | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (lines 3552 to 3559, 797) | 2026-11-16 |
| Freeze implementation | The 0.05 s freeze stops scene updates for 3 engine ticks (counted down with the frame time) | `Celeste.Freeze` is not public. The engine mirror shows a FreezeTimer that skips scene updates. | https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/Engine.cs (lines 196 to 227) | 2026-11-16 |
| Jump buffer length | Not modeled (0 frames): the jump counts only on the frame entered | The buffer time is set in Input.cs, which is not public. A press is "pressed" while its buffer counter is positive. | https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/Input/VirtualButton.cs (lines 62 to 84, 117 to 130) | 2026-11-16 |
| Subpixel movement and rounding | Whole-pixel position plus a 32-bit float remainder, rounded half to even, moved one pixel at a time | The developer article gives this as pseudo-code with `Round`. The CelesteTAS Jadderline tool uses `MidpointRounding.ToEven`. The game's Actor.cs is not public. Whether the remainder is cleared on a collision is unknown and does not affect any output here. | https://maddymakesgames.com/articles/celeste_and_towerfall_physics/index.html and https://raw.githubusercontent.com/EverestAPI/CelesteTAS-EverestInterop/master/Studio/CelesteStudio/Tool/JadderlineForm.cs (lines 299 to 306) | 2026-11-16 |
| 32-bit float arithmetic | Timers and speeds are computed with 32-bit floats (`Math.fround`) | The published code declares them as `float`. Whether the shipped build ever evaluates them at higher precision is unknown. | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs (lines 23 to 84) | 2026-11-16 |
| Component update order | State machine updates inside `base.Update()` between the timer block and the movement | Taken from the engine mirror, which may differ from the shipped engine. | https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/Components/Logic/StateMachine.cs (lines 149 to 157) | 2026-11-16 |
| Meaning of "extended" | A jump late enough that the dash has refilled | The community wiki (celeste.ink) blocks automated access and was not read. No frame window in this tool has been compared against the wiki or against a TAS input file. | none read | 2026-11-16 |
| Match with the current game version | The published Player.cs is taken as is | The repository does not state which game version it matches. | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs | 2026-11-16 |
| Tile size | Not used. The tool has no tiles helper | No cited source for the tile size was found, so heights are in pixels only. | none | 2026-11-16 |

## Assumptions made by the model

- Flat, solid, motionless ground. No walls, ceilings, corners, wind, water, moving platforms, or held objects. With no ceiling the player can always stand up, so the crouch check never blocks the jump.
- The player has one dash (MaxDashes = 1), is not moving sideways faster than the horizontal part of the dash when it starts (169.7 px/s for a diagonal under the unit-vector assumption, 240 px/s otherwise; Player.cs 3557 to 3558 keeps a faster speed and chains it, which is not modeled), and when starting in the air has no coyote time left.
- The dash direction is held from the dash input until the jump. In the "too late" case the same direction is still held on the jump frame.
- JumpBufferFrames = 0: the jump is pressed exactly on the entered frame (see Unverified).
- Frame numbering: frame 0 is the frame of the dash input. In "game frames" the 3 freeze ticks are skipped, so frame 1 is the first frame the dash moves the player. In "every 60 fps frame" numbering the freeze ticks are frames 1 to 3 and every later frame number is 3 higher.
- Frame 1 on the ground: the jump check runs before the dash coroutine applies the slide, so a jump on frame 1 has no crouch boost unless the player was already crouching. The tool reports frame 1 separately and starts the hyperdash window at frame 2.
- Vertical motion after the jump frame (gravity, variable jump height) is not modeled. The look-ahead reports horizontal speed and horizontal distance only and assumes the player stays in the air.
- If the dash ends before the player reaches the ground, the tool says so and stops. Landing after the dash has ended (ultra territory) is out of scope.
- Timer lengths in frames are found by counting 32-bit float subtractions of float timers, not by dividing, because the two frame-time values round differently (0.1 s lasts 6 subtractions with 0.0166667 and 7 with float 1/60; 0.15 s lasts 9 and 10).
- Starts 1 or 2 px above the ground: on the dash input frame `DashDir` is zero and the player is dashing in the air, so dash floor snapping (Player.cs 919 to 925) moves the player onto the ground. The model then treats the dash as a hyperdash: jump window frames 2 to 11 for every subpixel.
- Dash floor snapping on later frames (for example after a late normal jump while the dash-attack timer still runs) and everything vertical after the jump frame are not modeled.
- Subpixel at a half-pixel boundary: the simulation adds 32-bit floats frame by frame and the closed form uses exact sums, so when the fall lands within 1e-5 px of a half pixel the two can differ by one frame in the landing. The page says so instead of claiming an exact match.

## Closed-form model

With dt the frame time, N(T) the number of float subtractions of dt until a timer of T seconds is no longer positive, h the start height in pixels, r the start subpixel, a = float(240 x d x dt) the fall per frame (d = 0.7071 or 1), and roundEven rounding half to even:

- Freeze ticks F = N(0.05) = 3. Refill frame R0 = N(0.1) + 1 = 7. Last dash frame E = N(0.15) + 2 = 11. Cooldown over on frame N(0.2) = 12. (Default frame time. With float 1/60: 3, 8, 12, 13.)
- Start height 1 or 2 px: snapped to the ground on frame 0, so treat it as h = 0 (hyperdash).
- Pixels fallen after k frames: P(k) = roundEven(r + k x a). Touch frame T = first k with P(k) >= h. Landing frame L = first k with P(k) > h, which is ceil((h + 0.5 - r) / a) apart from exact ties.
- Wavedash window (h of 3 px or more): first = L + 1, last = E, extended from max(R0, T + 1), which never differs from max(R0, L + 1) inside the window. A window exists only if L <= E - 1, that is h <= P(E - 1) - 1 (27 px at subpixel 0 with the defaults).
- Hyperdash (h = 0): window 2 to E, extended from R0. Frame 1 gives 260 and -105 without the crouch boost.
- Speed after a boosted jump: 325 px/s horizontal, -52.5 px/s vertical. After the window (frame E + n, crouched): max(0, 160 - n x 500 x dt) + 40 horizontal and -105 vertical.
- In the air n frames later, holding forward: max(90, v - n x 400 x 0.65 x dt). Holding nothing: max(0, v - n x 1000 x 0.65 x dt). Holding backward: max(-90, v - n x 1000 x 0.65 x dt).
