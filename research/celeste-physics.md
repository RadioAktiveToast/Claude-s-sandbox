# Celeste physics notes: wavedash, hyperdash, extended hyperdash

All line numbers refer to `/home/user/research/sources/Player.cs` (5471 lines) unless prefixed with another file name. "Derived" means I worked it out from the quoted code; it is not a quoted community claim.

## Sources (all accessed 2026-11-16)

| ID | Source | Local copy | Notes |
|---|---|---|---|
| P | https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs | `research/sources/Player.cs` | Developers' release. Primary. |
| R | https://github.com/NoelFB/Celeste (README.md, LICENSE) | not saved | LICENSE is MIT, "Copyright (c) 2018 Noel Berry". README: class files are "here as a learning resource and for general interest" and "the MIT License only applies to the code in this repo and does not include the actual commercial Celeste game or assets." |
| M | https://raw.githubusercontent.com/JamesMcMahon/monocle-engine/master/Monocle/... | `research/sources/monocle/` (Engine, StateMachine, Coroutine, VirtualButton, MInput, Calc, Scene, Entity) | Third-party GitHub mirror of the public Monocle engine. No license file in the mirror. It is NOT guaranteed to equal the engine build shipped with Celeste. |
| T | https://maddymakesgames.com/articles/celeste_and_towerfall_physics/index.html | `research/sources/web/towerfall_physics.html` | Developer article; pseudo-code for Actor movement. |
| F | https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html | `research/sources/web/forgiveness.html` | Developer article; qualitative only (no frame numbers). |

**Not reachable from this session:** celeste.ink (Miraheze bot check, HTTP 403), celestegame.fandom.com (403), web.archive.org (connection reset), CelesteTAS wiki reference pages (404 on raw paths). No community wiki text was read. See "Unverified".

## Constants

| Name | Value | Unit | Line |
|---|---|---|---|
| Gravity | 900 | px/s² | 24 |
| HalfGravThreshold | 40 | px/s | 25 |
| MaxFall | 160 | px/s | 23 |
| FastMaxFall | 240 | px/s | 27 |
| MaxRun | 90 | px/s | 30 |
| RunAccel | 1000 | px/s² | 31 |
| RunReduce | 400 | px/s² | 32 |
| AirMult | 0.65 | multiplier | 33 |
| DuckFriction | 500 | px/s² | 40 |
| DodgeSlideSpeedMult | 1.2 | multiplier | 44 |
| DuckSuperJumpXMult | 1.25 | multiplier | 45 |
| DuckSuperJumpYMult | 0.5 | multiplier | 46 |
| JumpGraceTime (coyote) | 0.1 | s | 48 |
| JumpSpeed | -105 | px/s (up is negative) | 49 |
| JumpHBoost | 40 | px/s | 50 |
| VarJumpTime | 0.2 | s | 51 |
| CeilingVarJumpGrace | 0.05 | s | 52 |
| UpwardCornerCorrection | 4 | px | 53 |
| SuperJumpSpeed | = JumpSpeed (declared, but `SuperJump()` uses `JumpSpeed` directly) | px/s | 68 |
| SuperJumpH | 260 | px/s | 69 |
| DashSpeed | 240 | px/s | 75 |
| EndDashSpeed | 160 | px/s | 76 |
| EndDashUpMult | 0.75 | multiplier | 77 |
| DashTime | 0.15 | s | 78 |
| DashCooldown | 0.2 | s | 79 |
| DashRefillCooldown | 0.1 | s | 80 |
| DashHJumpThruNudge | 6 | px | 81 |
| DashCornerCorrection | 4 | px | 82 |
| DashVFloorSnapDist | 3 | px | 83 |
| DashAttackTime | 0.3 | s | 84 |
| LiftYCap / LiftXCap | -130 / 250 | px/s | 124-125 |
| Dash-start freeze | 0.05 (only if `Engine.TimeRate > 0.25f`) | s | 3448-3449 |
| Normal hitbox | 8 wide, 11 tall, offset (-4, -11) | px | 263 |
| Duck hitbox | 8 wide, 6 tall, offset (-4, -6) | px | 264 |
| Normal / duck hurtbox | 8x9 at (-4,-11) / 8x4 at (-4,-6) | px | 265-266 |
| Frame rate / DeltaTime | NOT in Player.cs. See Unverified. | | |
| Jump buffer time | NOT in Player.cs (Input.cs unreleased). See Unverified. | | |

Position is the bottom-centre of the hitbox (offsets above).

## 2. Dash sequence

**Start (in `NormalUpdate`)**

```
2824  if (CanDash)
2826      Speed += LiftBoost;
2827      return StartDash();
3381  return Input.Dash.Pressed && dashCooldownTimer <= 0 && Dashes > 0 && ...
3361  Dashes = Math.Max(0, Dashes - 1);
3362  Input.Dash.ConsumeBuffer();
3363  return StDash;
```

Returning `StDash` triggers the state change inside the state machine (M `StateMachine.cs` 153-157: `State = updates[state]();` then `if (currentCoroutine.Active) currentCoroutine.Update();`). The setter calls `DashBegin` and starts `DashCoroutine`; the coroutine is then updated in the same frame, so it runs up to its first `yield return null` on the press frame.

**DashBegin**

```
3445  dashStartedOnGround = onGround;
3448  if (Engine.TimeRate > 0.25f)
3449      Celeste.Freeze(.05f);
3450  dashCooldownTimer = DashCooldown;
3451  dashRefillCooldownTimer = DashRefillCooldown;
3460  dashAttackTimer = DashAttackTime;
3461  beforeDashSpeed = Speed;
3462  Speed = Vector2.Zero;
3463  DashDir = Vector2.Zero;
3465  if (!onGround && Ducking && CanUnDuck)
3466      Ducking = false;
```

Speed is zero for the rest of the press frame (the player does not move). `CallDashEvents` (3391-3440) only does counters, sound and listeners; no physics.

**DashCoroutine**

```
3550  yield return null;
3552  var dir = lastAim;
3556  var newSpeed = dir * DashSpeed;
3557  if (Math.Sign(beforeDashSpeed.X) == Math.Sign(newSpeed.X) && Math.Abs(beforeDashSpeed.X) > Math.Abs(newSpeed.X))
3558      newSpeed.X = beforeDashSpeed.X;
3559  Speed = newSpeed;
3564  DashDir = dir;
3567  if (DashDir.X != 0)
3568      Facing = (Facings)Math.Sign(DashDir.X);
3577  if (onGround && DashDir.X != 0 && DashDir.Y > 0 && Speed.Y > 0
3578      && (!Inventory.DreamDash || !CollideCheck<DreamBlock>(Position + Vector2.UnitY)))
3580      DashDir.X = Math.Sign(DashDir.X);
3581      DashDir.Y = 0;
3582      Speed.Y = 0;
3583      Speed.X *= DodgeSlideSpeedMult;
3584      Ducking = true;
3619  yield return DashTime;
3623  AutoJump = true;
3624  AutoJumpTimer = 0;
3625  if (DashDir.Y <= 0)
3627      Speed = DashDir * EndDashSpeed;
3631  if (Speed.Y < 0)
3632      Speed.Y *= EndDashUpMult;
3633  StateMachine.State = StNormal;
```

- Direction is `lastAim`, which is refreshed every `Update` (797: `lastAim = Input.GetAimVector(Facing);`), so the direction used is the one held on the first active frame after the freeze, not on the press frame.
- Player.cs does not normalize the vector; whatever `GetAimVector` returns is multiplied by 240. Normalization lives in unreleased Input.cs (Unverified). If it is a unit vector, a diagonal is (169.71, 169.71) px/s.
- If the pre-dash horizontal speed is in the same direction and larger, it is kept (3557-3558), and the 1.2 multiplier is applied on top of it (chained hypers).
- Grounded down-diagonal dash: converted immediately to a horizontal slide: `DashDir = (±1, 0)`, `Speed.Y = 0`, `Speed.X *= 1.2`, ducking.
- Dash end: for horizontal or upward dashes speed becomes `DashDir * 160`. For dashes still pointing down (`DashDir.Y > 0`) speed is left unchanged. A slid dash has `DashDir = (±1,0)`, so it ends at 160 px/s. `AutoJump = true` is set.
- `yield return DashTime` sets a wait timer that is decremented by `Engine.DeltaTime` once per coroutine update (M `Coroutine.cs` 35-36); the code after it runs on the first update where the timer is `<= 0`.

**DashUpdate (runs before the coroutine each frame)**

```
3495  if (DashDir.Y == 0)
3498      foreach (JumpThru jt in Scene.Tracker.GetEntities<JumpThru>())
3499          if (CollideCheck(jt) && Bottom - jt.Top <= DashHJumpThruNudge)
3500              MoveVExact((int)(jt.Top - Bottom));
3503      if (CanUnDuck && Input.Jump.Pressed && jumpGraceTimer > 0)
3505          SuperJump();
3506          return StNormal;
```

SuperJump needs all of: state is StDash; `DashDir.Y == 0`; standing room (`CanUnDuck`, 2136-2148: the 11-tall hitbox must not overlap a Solid); `Input.Jump.Pressed`; `jumpGraceTimer > 0`. It does not check `DashAttacking` or `Dashes`. `Input.Jump.Pressed` is true on the press frame or while the button's buffer counter is positive (M `VirtualButton.cs` 127); releasing the button clears the buffer (M 80-84). DashUpdate has no dash check, so you cannot re-dash until the state ends.

Because `DashDir` is zero on the first active frame (before the coroutine sets it), 3495 is true there too; a jump on that frame is a SuperJump before the slide has applied ducking (derived).

## 3. Ground rules

**Ground detection and coyote timer (top of `Update`)**

```
636  else if (Speed.Y >= 0)
638      Platform first = CollideFirst<Solid>(Position + Vector2.UnitY);
640          first = CollideFirstOutside<JumpThru>(Position + Vector2.UnitY);
644          onGround = true;
650  else
651      onGround = OnSafeGround = false;
714  if (onGround)
717      jumpGraceTimer = JumpGraceTime;
719  else if (jumpGraceTimer > 0)
720      jumpGraceTimer -= Engine.DeltaTime;
```

Grounded means `Speed.Y >= 0` and a Solid (or JumpThru) one pixel below. It is evaluated once per frame, before the state update and before movement. So a landing during movement is first seen on the next frame.

**Dash refill (top of `Update`)**

```
724  if (dashCooldownTimer > 0)
725      dashCooldownTimer -= Engine.DeltaTime;
727  if (dashRefillCooldownTimer > 0)
728      dashRefillCooldownTimer -= Engine.DeltaTime;
731  else if (!Inventory.NoRefills)
735      else if (onGround)
736          if (CollideCheck<Solid, NegaBlock>(Position + Vector2.UnitY) || CollideCheckOutside<JumpThru>(Position + Vector2.UnitY))
737              if (!CollideCheck<Spikes>(Position) || ...)
738                  RefillDash();
2004  if (Dashes < MaxDashes)
2006      Dashes = MaxDashes;
```

The refill is in the `else` of the decrement, so it first happens on the frame after the timer reached `<= 0`. `MaxDashes` is `Inventory.Dashes` (1998). The refill happens before `DashUpdate` in the same frame, so a SuperJump on that frame leaves the ground with the dash restored.

"Extended" hyper: per the task brief, the wiki defines it as jumping late enough that the dash has refilled. The code supports that reading; I could not read the wiki wording itself.

**Landing a down-diagonal dash (`OnCollideV`, `Speed.Y > 0`)**

```
2507  if ((StateMachine.State == StDash || StateMachine.State == StRedDash) && !dashStartedOnGround)
        ... up to DashCornerCorrection px sideways off a ledge corner, then return
2545  if (DashDir.X != 0 && DashDir.Y > 0 && Speed.Y > 0)
2547      DashDir.X = Math.Sign(DashDir.X);
2548      DashDir.Y = 0;
2549      Speed.Y = 0;
2550      Speed.X *= DodgeSlideSpeedMult;
2551      Ducking = true;
2631  dashAttackTimer = 0;
2632  Speed.Y = 0;
```

This is the wavedash conversion. It does not check the state, only `DashDir`, so it also fires after the dash has ended (that case is ultra territory, out of scope). On the landing frame `MoveH` has already run with the un-multiplied speed (933-935: `MoveH` then `MoveV`).

## 4. SuperJump

```
1697  Input.Jump.ConsumeBuffer();
1698  jumpGraceTimer = 0;
1699  varJumpTimer = VarJumpTime;
1700  AutoJump = false;
1701  dashAttackTimer = 0;
1705  Speed.X = SuperJumpH * (int)Facing;
1706  Speed.Y = JumpSpeed;
1707  Speed += LiftBoost;
1711  if (Ducking)
1713      Ducking = false;
1714      Speed.X *= DuckSuperJumpXMult;
1715      Speed.Y *= DuckSuperJumpYMult;
1721  varJumpSpeed = Speed.Y;
```

| Case | Speed.X | Speed.Y |
|---|---|---|
| Not ducking (horizontal dash, "super") | ±260 | -105 |
| Ducking (hyper and wavedash) | ±325 | -52.5 |

- Previous horizontal speed is overwritten, not added to.
- Direction is `Facing`, which follows the held direction every frame, including in StDash (787-793), so holding backwards reverses the jump.
- `LiftBoost` (2091-2107, platform speed clamped to |X| <= 250, Y in [-130, 0]) is added before the duck multipliers, so it is scaled too. Zero on static ground.
- A normal `Jump()` for contrast (1670-1671): `Speed.X += JumpHBoost * moveX; Speed.Y = JumpSpeed;`. That is what you get once the state is back to StNormal.

## 5. After the jump (`NormalUpdate`, airborne)

```
2880  if (Ducking && onGround)
2881      Speed.X = Calc.Approach(Speed.X, 0, DuckFriction * Engine.DeltaTime);
2884  float mult = onGround ? 1 : AirMult;
2891  if (Math.Abs(Speed.X) > max && Math.Sign(Speed.X) == moveX)
2892      Speed.X = Calc.Approach(Speed.X, max * moveX, RunReduce * mult * Engine.DeltaTime);
2894  else Speed.X = Calc.Approach(Speed.X, max * moveX, RunAccel * mult * Engine.DeltaTime);
2952  float mult = (Math.Abs(Speed.Y) < HalfGravThreshold && (Input.Jump.Check || AutoJump)) ? .5f : 1f;
2957  Speed.Y = Calc.Approach(Speed.Y, max, Gravity * mult * Engine.DeltaTime);
2961  if (varJumpTimer > 0)
2963      if (AutoJump || Input.Jump.Check)
2964          Speed.Y = Math.Min(Speed.Y, varJumpSpeed);
2966      else varJumpTimer = 0;
```

`Calc.Approach` moves toward the target by at most the step, never past it (M `Calc.cs` 852-855). `max` is 90 with nothing held.

Per frame at 60 fps (derived):

- Horizontal, airborne, above 90, holding the travel direction: lose 400 x 0.65 / 60 = 4.333 px/s per frame. From 325 that is about 54 frames to reach 90.
- Horizontal, airborne, neutral or holding backwards: lose 1000 x 0.65 / 60 = 10.833 px/s per frame (target 0 or -90).
- On the ground: 6.667 (holding forward, above 90) or 16.667 per frame; ducking on ground: 8.333 per frame toward 0.
- Gravity: 15 px/s per frame; 7.5 while |Speed.Y| < 40 and Jump is held (or AutoJump). Capped at `maxFall` (160, or up to 240 while holding down).
- Variable jump: while `varJumpTimer > 0` and Jump is held, vertical speed is clamped back to `varJumpSpeed` after gravity each frame, so a held wavedash/hyper rises at a constant -52.5 px/s for the timer's duration. Releasing Jump zeroes the timer; gravity then acts normally (no speed cut).
- Order within the frame: friction, gravity, variable-jump clamp, jump check; then `MoveH`, then `MoveV`.
- The jump frame itself is a `DashUpdate` frame: no friction or gravity is applied; the player moves at the full new speed.

## 6. Ceiling rules (`OnCollideV`, `Speed.Y < 0`)

```
2589  if (Speed.X <= 0)  for i = 1..UpwardCornerCorrection:
2593      if (!CollideCheck<Solid>(Position + new Vector2(-i, -1)))
2595          Position += new Vector2(-i, -1);  return;
2601  if (Speed.X >= 0)  ... same with +i
2614  if (varJumpTimer < VarJumpTime - CeilingVarJumpGrace)
2615      varJumpTimer = 0;
2631  dashAttackTimer = 0;
2632  Speed.Y = 0;
```

Hitting a ceiling first tries to shift up to 4 px sideways in the direction of travel (speed kept). Otherwise vertical speed is zeroed. The variable-jump timer survives only if the bonk is within the first 0.05 s of the jump, in which case the next frame's clamp restores upward speed. Separately, a ceiling too low to stand under blocks the SuperJump entirely (`CanUnDuck`).

## 7. Frame windows

**Community-stated: none obtained.** The wiki pages could not be fetched. The only community figure seen was a search-result snippet attributing to the Fandom wiki that coyote time is 5 frames; that matches the derivation below but I did not read the page.

**Derived from the code** (for checking the simulation, then to be compared with the wiki by someone with access). A0 = the active frame on which dash is pressed; A1, A2, ... = subsequent active frames (frozen engine ticks between A0 and A1 are not counted). Assumes DeltaTime is the 32-bit float 0.0166667 and flat static ground.

| Event | Frame |
|---|---|
| Dash begins, speed zeroed, freeze requested | A0 |
| Engine ticks with no scene update | 3 |
| Direction read, speed set, grounded slide applied (first movement) | A1 |
| Dash refill becomes possible (if grounded) | top of A7 |
| Last frame `DashUpdate` runs; dash ends after it | A11 |
| `dashCooldownTimer <= 0` (can dash again in StNormal) | A12 |

- Hyper (grounded down-diagonal dash): 325 px/s jump possible on A2-A11 (10 frames). A2-A6 leaves with no dash (plain hyper, 5 frames); A7-A11 leaves with the dash restored (extended hyper, 5 frames). A1 gives a SuperJump too, but ducking is only applied if the player was already ducking. From A12 the jump is a normal jump from 160 px/s.
- Ground slide speed before the jump is 240 x d x 1.2 where d is the aim vector's X component (203.6 px/s if normalized).
- Wavedash (airborne down-diagonal dash): if the landing happens during movement of frame AL, the first jump frame is A(L+1) and the last is A11. The dash is restored if the jump frame is A7 or later. Landing after A10 gives no SuperJump.
- Coyote: `jumpGraceTimer` stays positive for 5 frames after the last grounded frame.
- Variable jump hold: clamp active on the 11 frames after the jump frame.

## 8. Update order (one frame)

1. Engine (M `Engine.cs` 196-227): compute DeltaTime; `MInput.Update()` (polls input and updates every virtual button, including buffer countdown); then `if (FreezeTimer > 0) FreezeTimer = Math.Max(FreezeTimer - RawDeltaTime, 0); else` update the scene. So frozen ticks still poll input and still burn jump/dash buffer time, and a freeze of 0.05 s skips 3 scene updates.
2. `Player.Update` top section (603-895), in order: ground check; `dashAttackTimer`; `jumpGraceTimer`; `dashCooldownTimer`; `dashRefillCooldownTimer` or refill; `varJumpTimer`; `moveX`; `Facing`; `lastAim`.
3. `base.Update()` (908): the state machine runs the state's update function, applies any state change (End, Begin, start coroutine), then updates the active coroutine.
4. Dash floor snap (921-924): airborne with horizontal `DashDir` and a floor within 3 px: snap down.
5. `MoveH(Speed.X * Engine.DeltaTime, onCollideH)` then `MoveV(...)` (933-935).

Consequences: timers set in a state function are first decremented on the next frame; a timer of n/60 s set on frame k is still positive during the state update of frame k+n-1 and non-positive on frame k+n (with the float DeltaTime above); the refill lags one extra frame because of the `else`; the freeze starts after the press frame has fully executed.

**Subpixels (T):** the developer article gives `xRemainder += amount; int move = Round(xRemainder); if (move != 0) { xRemainder -= move; ...move one pixel at a time, calling onCollide and stopping at a solid }`. Position is integer; the fractional remainder persists between frames.

## Unverified

1. **Frame rate and exact DeltaTime.** Not in Player.cs. The Monocle mirror has `IsFixedTimeStep = false` and takes DeltaTime from elapsed time, which is not what a fixed 60 fps game does; the shipped Celeste engine must differ. This matters: with float 0.0166667 the timers 0.1 / 0.15 / 0.2 expire after 6 / 9 / 12 decrements; with float(1/60) = 0.016666668 they take 7 / 10 / 13, shifting every window in section 7 by one frame. The freeze (3 ticks) and DashAttackTime (18) are the same under both.
2. **`Celeste.Freeze` implementation** (Celeste.cs unreleased). Assumed to set `Engine.FreezeTimer`.
3. **Aim vector normalization** for diagonals (`Input.GetAimVector`, Input.cs unreleased).
4. **Jump (and dash) buffer duration.** `BufferTime` is set in unreleased Input.cs. No value confirmed.
5. **Actor.MoveH/MoveV exact code** (Actor.cs unreleased): rounding mode of `Round`, whether the remainder is zeroed on collision, behaviour of `MoveVExact`. Only the article's pseudo-code was seen.
6. **Component update order inside `base.Update()`** in the shipped build (assumed: state machine as in the mirror).
7. **All wiki content**: definitions and frame windows for wavedash, hyperdash, extended hyperdash, freeze frames, coyote time, subpixels. Nothing in section 7 is community-confirmed.
8. Whether the released Player.cs matches the current game version exactly (the repo does not state a version).

## Open questions for the simulation author

1. Make DeltaTime a parameter and use 32-bit float arithmetic for timers; run both values from Unverified 1 until someone confirms it against the wiki or a TAS tool.
2. Make jump buffer time and diagonal normalization parameters. Remember the buffer counts down during the 3 frozen ticks and is cleared on button release.
3. Decide how to number frames for users: active frames (A-numbering above) or real frames including the 3 frozen ticks. Community figures may use either.
4. For A1 jumps, model the pre-dash ducking state, or exclude A1 from the reported window and say so.
5. Wavedash needs a start height and subpixel remainder as inputs; the landing frame depends on both.
6. Distance calculations need the held direction after the jump (4.333 vs 10.833 px/s per frame) and whether Jump stays held.
