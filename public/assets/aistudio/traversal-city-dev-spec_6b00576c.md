# Traversal City — Dev Spec

Development Specification v1.0

How to build a city that is fun to skate: rideable surfaces, vertical routes, floaty jumps, grind transfers, and the systems that hold a line together.

![Illustrated futuristic city with a skater grinding a median rail above a street, wires, billboards and elevated plazas forming connected routes](.src/media/media-generation-cover-city-traversal-0-b082e4c7-8223-47ea-b307-0f8f186bd641.webp)

*Cover illustration. The city reads as one connected route system: rail in the centre, wires above, plazas and rooftops to the sides.*

> **Build order in one line:** teach flat, ramp, rail in a small plaza. Prove one polished district with a complete movement sentence. Scale to a city only after strangers can finish a line without a tutorial prompt.

**Audience:** gameplay engineering, level design, animation, camera, tools, and QA.

**Reference analysed:** Jet Set Radio Future gameplay (Xbox footage, cleaner gameplay video supplied for this analysis) and the earlier soundtrack-mix gameplay from the same location. Timestamps in Section 2 point to the cleaner video.

**How to read the numbers:** Values marked *Target* are tuning starting points for greybox playtests. They are not measurements from the reference footage. Values marked *Observed* come from the footage analysis.

## Contents

- [1. The city is route hardware, not a backdrop](#1-the-city-is-route-hardware-not-a-backdrop)
- [2. What the footage proves, and what it does not](#2-what-the-footage-proves-and-what-it-does-not)
- [3. Rideable surface taxonomy: every object gets one role](#3-rideable-surface-taxonomy-every-object-gets-one-role)
- [4. Vertical layering: height is a route choice](#4-vertical-layering-height-is-a-route-choice)
- [5. Skater physics: jump, float, and air control](#5-skater-physics-jump-float-and-air-control)
- [6. Grind, transfer, and landing systems](#6-grind-transfer-and-landing-systems)
- [7. Tricks, combo, and feedback](#7-tricks-combo-and-feedback)
- [8. Camera and readability](#8-camera-and-readability)
- [9. Level construction metrics and validation](#9-level-construction-metrics-and-validation)
- [10. Technical architecture](#10-technical-architecture)
- [11. User stories](#11-user-stories)
- [12. MVP slice, test plan, and definition of done](#12-mvp-slice-test-plan-and-definition-of-done)

## 1. The city is route hardware, not a backdrop

Jet Set Radio Future treats streets, rails, signs, and rooftops as parts of one instrument. The player does not travel through decoration. The player plays the city.

### The core philosophy

1. **Every object earns a route role.** If a player can see it, the player should be able to guess what it does: guide, lift, link, land on, block, or mark the way.
2. **The fast line sits where the eye lands first.** In the reference, a median rail runs down the centre of the street. The best route is the most visible route.
3. **Speed comes from continuity, not from a speed stat.** Rails carry speed. Ramps turn speed upward. Drops trade height for speed. Breaks in the line are the real difficulty.
4. **Height is a choice, not a reward screen.** Street, plaza, underpass, billboard, and rooftop layers run at the same time. Going up changes risk, escape options, and score.
5. **A miss costs speed before it costs the run.** Wide sidewalks and plazas sit beside narrow rails. The player recovers in motion instead of stopping to restart.
6. **Feedback makes flow legible.** Sparks, trick names, combo counters, and timers tell the player whether a line is alive.

**The movement sentence:** `APPROACH → LAUNCH → GRIND → TRANSFER → LAND → RECOVER`

Build every block as this sentence. Approach gives speed and a clear read. Launch converts speed to height. Grind carries the line. Transfer connects two surfaces without touching the ground. Landing keeps motion. Recovery space catches a failed transfer and feeds the next approach. A block that drops any word in the sentence feels broken, even if each prop looks right on its own.

### Design pillars

| Pillar | Test | Fail signal |
| --- | --- | --- |
| Readable first | A new player names the main line in 3 seconds from the entry point | Players stop, turn the camera, or ask where to go |
| Flow over punishment | A missed grind keeps at least rolling speed | Full stops, backtracking on foot, dead ends |
| Height with purpose | Each layer offers a distinct payoff: speed, escape, score, or shortcut | Rooftops that are only scenery with a view |
| Skill in the line | Score grows from linking surfaces, not from repeating one safe rail | One dominant rail solves every district |
| City stays a city | Routes use believable street furniture first | Floating platforms with no street logic |

## 2. What the footage proves, and what it does not

Build on the verified layer. Treat the unverified layer as a design extension that needs its own prototype proof.

| Claim | Evidence | Status |
| --- | --- | --- |
| Tutorial teaches flat ground, wedge ramp, then rail grind, in that order | Cleaner video, about 1:00 and 2:01 | Observed |
| One terminal district stacks low rails, an upper plaza, underpass pillars, and a street canyon | Shibuya Terminal, about 9:36 | Observed |
| A median rail works as the fast centre line; sidewalks and plazas work as recovery space | About 11:01 | Observed |
| Height works as an escape tool under police pressure; the skater crosses rooftops and billboards and balances on a narrow pole-top bar | About 19:00 | Observed; exact pole fixture uncertain at this image quality |
| Police vans act as roadblocks that break a street line | About 21:00 | Observed |
| Rail drops and crouch landings continue into motion | About 11:01 and 25:00 | Observed |
| Riding on a vehicle roof | Not seen in the primary samples | Not verified. Spec it as an extension in Section 3.6 and prototype it separately |
| Grinding overhead wires | Seen in the earlier soundtrack-mix demo of the same location; not confirmed in the primary samples | Secondary support only. Include wires, but do not cite the primary video for them |
| Exact jump hang time and jump height in metres | Not measured from sampled frames | Not measured. Section 5 gives tuning targets instead |

> **Honesty rule for the team:** marketing, tutorials, and patch notes may only claim the Observed rows as reference behaviour. Vehicle roofs and wires ship on their own playtest evidence.

### Reference links

- Cleaner gameplay video: https://www.youtube.com/watch?v=0dtTGCzgIHw — key moments at 1:00 (tutorial), 9:36 (Shibuya Terminal), 11:01 (median rail), 19:00 (height escape), 21:00 (police vans), 25:00 (landing flow).
- First video supplied (soundtrack mix with gameplay): https://www.youtube.com/watch?v=j2UrW3nGjaM

## 3. Rideable surface taxonomy: every object gets one role

Tag every mesh in the city with exactly one primary role and one surface class. Untagged street furniture is decoration and must sit outside the main line, so it never reads as a false promise.

| Role | Meaning | Examples |
| --- | --- | --- |
| Guide | Carries the player along a line | Rails, ledges, wires, pipes, billboard frames |
| Lift | Converts ground speed into height | Wedge ramps, quarter pipes, sloped roofs, stairs with a rail |
| Link | Connects two guides across a gap | Wallride panels, billboard faces, awnings, wire crossings |
| Land | Catches a fall or a transfer | Plazas, rooftops, wide roads, vehicle roofs (extension) |
| Block | Breaks a line on purpose and forces a choice | Police vans, barriers, crowds, closed gates |
| Mark | Shows the line without carrying it | Sign faces, paint, light colour, banners aligned with rails |

### 3.1 Rails and ledges — the guide backbone

- Run a guide through the centre of each main street, not only along edges. Centre lines are found faster and split traffic lanes into two recovery zones.
- Pair every rail with a parallel ledge or second rail within transfer distance on at least one side. A lone rail is a dead sentence.
- End rails with intent: a drop to a landing field, a ramp up, a transfer gap, or a curve into the next guide. Never end a rail at a wall.
- Keep rail tops visually distinct: brighter metal, a highlight edge, and spark feedback on contact.

### 3.2 Wires and cables — high guides

- Wires connect rooftops and cross streets where no structure can sit. Treat them as high-risk, high-payoff guides: thin target, long payoff line.
- Anchor wires to readable hardware: poles, building corners, sign frames. A wire that starts in mid-air reads as a bug.
- Sag wires slightly between anchors. The dip gives the player a speed cue and a natural exit point at the low spot.

### 3.3 Street lights and poles — vertical punctuation

- Pole tops and cross-arms work as balance points and transfer pivots, as in the pole-top moment at about 19:00 in the reference.
- Use light colour to mark layer: street lights warm at ground level, cooler light on high lines, so height reads at a glance.
- Keep pole collision thin and honest. A fat invisible cylinder around a thin pole destroys trust in every other thin surface.

### 3.4 Billboards and signs — faces that carry and mark

- Billboard frames grind. Billboard faces wallride. The back structure links to the roof behind it. One prop, three roles, each on a different face — tag faces, not whole props.
- Tilt large faces slightly toward the approach line. A face the player meets at a shallow angle wallrides; a face met head-on is a wall.
- Signs double as Marks: align sign rows with the guide below them, so signage teaches the route before the player reaches it.

### 3.5 Building sides — wallrides and roof systems

- Wallride panels need a run-up, a clear entry angle, and a visible exit: a ledge, a rail, or a drop to a plaza. A wallride to nowhere is cut.
- Rooftops are landing fields and route layers, not flat rest stops. Give each roof at least two exits on different layers.
- Fire escapes, awnings, air-conditioning units, and parapet edges form the small-print grammar of a roof. Keep their heights consistent so players learn the vocabulary once.

### 3.6 Vehicles — blockers first, surfaces second (extension)

- Verified role: blocker. Parked and moving vehicles break street lines and force a lift, a transfer, or a layer change.
- Extension role, to prototype: a flat vehicle roof as a short Land surface that preserves speed and adds a small bounce. Gate this behind a prototype test (Story US-6.3). If it feels like a trampoline or a trap, cut it and keep vehicles as blockers only.
- Moving vehicles need a predictable path and a clear audio cue. A random vehicle that kills a line reads as unfair, not dynamic.

### 3.7 Ground surfaces

| Surface | Behaviour |
| --- | --- |
| Smooth plaza / terminal floor | Full speed, full control. Teaching and recovery space |
| Road | Full speed, traffic risk. Main approaches live here |
| Sidewalk | Slightly slower, safe. The recovery lane beside every fast line |
| Underpass / pillar field | Slalom space. Pillars split lanes and hide short cuts |
| Rough / cluttered ground | Speed penalty. Use sparingly and never inside a landing field |

> **False-promise audit:** in each build, a tester skates every visible rail-height object in a district. Anything that looks grindable and is not must be reshaped, moved, or tagged before the district ships.

## 4. Vertical layering: height is a route choice

![Side-view diagram of stacked city layers connected by ramps, from street level at the bottom to rooftops at the top](.src/media/media-generation-vertical-layers-0-a76855f9-e4c1-4081-a13f-be267730087c.webp)

*Layer diagram (illustration). Ramps and drops connect every layer to the next. No layer is a dead end.*

| Layer | Contents | Payoff | Risk |
| --- | --- | --- | --- |
| L0 Street | Roads, median rails, sidewalks, vehicles | Speed, simple lines | Traffic, police contact |
| L1 Plaza | Terminal floors, ledges, wedge ramps | Recovery, teaching, regrouping | Low score rate |
| L2 Underpass | Pillars, low ceilings, short rails | Short cuts, hiding from pressure | Tight camera, hard turns |
| L3 Mid | Billboards, wires, pole tops, awnings, wallrides | Combo links, transfers | Thin targets, fall to L0 |
| L4 Rooftop | Roof fields, parapets, roof-to-roof gaps | Escape, best score lines, overview | Long falls, few exits if built badly |

### Layer rules

- **Two ways up, two ways down.** Every layer above L0 needs at least two entries and two exits on different sides. One-way height is a trap.
- **Falling is a route, not a failure.** A fall from L3 or L4 should land in a landing field that feeds a new approach at least 70 percent of the time (Target, measured in playtests).
- **Escape value scales with pressure.** When police pressure rises, high layers must stay reachable within one movement sentence from the main street line.
- **Layer changes are scored events.** A clean up-transfer and a clean down-transfer both extend the combo. Height play must pay, or players will never leave L0.

## 5. Skater physics: jump, float, and air control

The reference jump reads large: the skater rises well above rail height, holds inverted poses, and lands in broad fields that forgive small errors. Hang time was not measured from the footage, so the values below are greybox tuning targets.

| Parameter | Target (starting point) | Why |
| --- | --- | --- |
| Ground top speed | 12–14 m/s on smooth ground | Fast enough that rails feel like a gain, not a rescue |
| Jump vertical velocity | Set so flat jump apex is 1.6–2.0 m | Clears a rail and a ledge, not a bus |
| Gravity on rise | 0.85x base gravity | Snappy lift |
| Gravity at apex (float) | 0.55–0.65x base gravity within the top 25 percent of the jump | The float window where tricks read |
| Gravity on fall | 1.15x base gravity | Decisive landing, no balloon drift |
| Total flat jump hang time | 0.85–1.05 s | One full air trick, or two short ones at mastery |
| Air steering | Up to 25 percent change in horizontal velocity over a full jump | Lets a skilled player correct onto a rail |
| Coyote time | 0.10–0.12 s after leaving an edge | Late jumps off ramps and roofs feel fair |
| Jump input buffer | 0.12 s before landing | Back-to-back hops chain without dropped inputs |
| Ramp launch bonus | Launch velocity follows ramp exit angle; a wedge at speed beats a flat jump by at least 40 percent height | Ramps must be worth using |

### Air tricks

- Tricks trigger on input during airtime and play inside the float window. A trick started before the apex must finish before landing, or convert to a short landing recovery, never a hard fail state.
- Pose readability beats animation count. Inverted, extended, and tucked poses must read at gameplay camera distance. If a pose does not read in silhouette, cut it.
- Each air trick adds score and a small combo timer refresh. Air tricks never add speed; speed is earned on surfaces.
- Landing while a trick is still playing costs the trick points, not the combo, on first offence per line. Mastery play can raise this cost in challenge modes only.

### Boost and push

- Pushing restores speed slowly. Clean grinds and landings restore it faster: surfaces beat pushing.
- Optional boost, if included, is earned by tricks and spent for gap distance and escape. It is never required for a district main line.

## 6. Grind, transfer, and landing systems

### Grind state

- **Entry:** the skater snaps to a grind when the board crosses a Guide spline within the capture window while falling or level. Capture window target: 0.45 m lateral, 0.35 m vertical. Tune until rail entries feel generous at speed and precise at mastery angles.
- **Balance:** keep balance simple in the base game: a slow drift the player corrects with lateral input, with generous limits. Balance failure drops the skater to the nearest landing field at rolling speed, not to a crash, outside challenge modes.
- **Speed on grind:** grinding preserves entry speed and adds a small gain on downward slopes. Grinding uphill bleeds speed and can stall into a drop-off, which is a valid exit.
- **Grind tricks:** trick inputs on a grind switch the grind type (for example nose, tail, or lip variants in the fiction of the game) and add score without breaking the spline lock.
- **Exit:** jump off, drop off at spline end, or transfer. All three exits keep at least 90 percent of grind speed (Target).

### Transfers

- A transfer is a jump from one Guide to another without ground contact. Level tools must flag every intended transfer pair and show its gap distance and height difference in the editor.
- Transfer budget (Target): horizontal gap 2.5–5.5 m at district speed, height change between -1.5 m and +0.8 m. Gaps outside the budget need a ramp, a wire dip, or a redesign.
- Transfers are the highest-value scoring act in the base loop. The combo multiplier steps up on a transfer, not on a repeated grind.

### Landing

- Clean landing: aligned within 30 degrees of travel direction, on a Land surface. Keeps full speed, plays a short crouch, combo continues.
- Sketchy landing: 30–60 degrees off, or on a rough surface. Keeps 70 percent speed, longer crouch, combo timer shortens.
- Bail: over 60 degrees off, head-on into a Block surface, or landing in a hazard. Combo ends, skater recovers in place within 1.2 s, no life or health penalty in the base game.
- Landing fields are level design, not luck: every Guide end and every L3/L4 exit gets a checked landing field in the editor validation pass (Section 9).

### State machine (simplified)

```text
GROUND --jump--> AIR --contact Guide--> GRIND
GROUND --ramp exit--> AIR --contact Land--> LANDING --> GROUND
GRIND --jump--> AIR (transfer attempt)
GRIND --spline end--> AIR (drop) or LANDING
AIR --contact wallride face--> WALLRIDE --exit--> AIR
Any state --Block contact at speed--> BAIL --> GROUND
```

## 7. Tricks, combo, and feedback

### Scoring model

| Act | Score role |
| --- | --- |
| Grind (per metre, trick-modified) | Base accumulation |
| Air trick | Flat points per trick, variety bonus for no repeat in a line |
| Transfer | Multiplier step-up |
| Layer change (clean) | Multiplier step-up, smaller than a transfer |
| Full movement sentence without ground push | Sentence bonus, named on screen |
| Bail or police contact | Combo banks at 50 percent or ends, per mode |

### Feedback stack — every layer answers a question

- **Sparks and sound on grind:** am I on the line? Continuous while grinding, pitch rises slightly with speed.
- **Trick name pop-up:** what did I just do? Shows for air and grind tricks, fades fast, never covers the next guide.
- **Combo counter and timer bar:** what is at stake? Timer drains only on the ground without a guide in reach; it pauses on guides and in the air.
- **Line preview tint:** where is the next guide? The next Guide in the active line carries a subtle highlight when the player is on a guide or in the air toward it. This is an assist setting, on by default for the first district, optional after.
- **Speed lines and FOV:** how fast am I? Field of view widens by up to 8 degrees from cruise to top speed (Target). No camera shake at base speeds.
- **Audio:** wind rises with speed, grind loop is distinct per surface class (metal, concrete, wire hum), and a clean landing has a short, quiet confirmation so silence itself signals a sketchy landing.

### Pressure systems

- Police or rival pressure escalates on a visible timer and by player acts (tagging, score milestones), never randomly.
- Contact with pressure agents breaks the combo and cuts speed by half. It never teleports the player or ends a run in the base game.
- Height and underpass layers are the designed answers to pressure. If telemetry shows players only run in circles on L0 during pressure, the district fails review.

## 8. Camera and readability

- **Chase camera** sits behind and above the skater, looking slightly down the velocity vector, so the next guide enters the frame before the player must commit.
- **Look-ahead:** the camera aims at a point 6–10 m ahead of the skater at speed (Target, speed-scaled). At grind speed the aim point follows the spline, including around curves.
- **Foreground rule:** poles, sign posts, and pillars must not cross the centre of the frame during a transfer window. The reference footage shows tight fall framing and foreground poles weakening transfer reads; treat that as a defect to design out. Level review includes a camera pass along every main line.
- **Vertical play:** when the skater is on L3 or L4, the camera tilts to keep the landing field below in frame during a drop. The player must see the landing before leaving the edge.
- **Occlusion:** buildings between camera and skater fade or the camera repositions; the skater silhouette is never hidden for more than 0.3 s (Target).
- **Player controls:** free-look on the right stick pauses look-ahead blending, and the camera returns smoothly on movement input. No camera fight during grinds.

## 9. Level construction metrics and validation

Starting budgets for greybox. All values are Targets to confirm or revise in playtests, recorded in the tuning log.

| Metric | Target |
| --- | --- |
| Main line guide coverage | A guide, ramp, or landing field in view at all times on the main line |
| Distance between decision points on main line | 15–35 m |
| Transfer gap | 2.5–5.5 m horizontal |
| Landing field size at guide ends | At least 6 m x 6 m clear |
| Recovery lane width beside fast lines | At least 3 m |
| Ramp spacing on a climbing route | A lift at least every 40 m of horizontal travel |
| District loop time at cruise | 90–150 s for a full loop with no dead travel over 8 s |
| Tutorial beat spacing | One new verb per area: push, jump, ramp, grind, transfer, layer change |

### Editor validation checks (automated)

- Every Guide spline ends in a landing field, a transfer pair, or a loop back to a guide.
- Every L3/L4 surface has two exits. Every transfer pair sits inside the transfer budget.
- False-promise scan lists visible rail-height objects with no surface tag.
- Camera pass renders the main line from the chase camera and flags frames where the next guide is off-screen at the commit point.

## 10. Technical architecture

| System | Spec |
| --- | --- |
| Surface tagging | Per-face tags: class (rail, ledge, wire, wall, land, block, mark), role, material, layer. Stored in level data, editable in the level editor, validated on save |
| Grind splines | Each Guide generates a spline on its top edge or face centre. Spline carries direction, slope, layer, and next-guide links for transfers and line preview |
| Character controller | Custom kinematic controller with the state machine in Section 6. Physics engine handles Block and hazard contacts only; guides and landings are controller-resolved for consistent feel |
| Tuning data | All Section 5 values live in one tuning asset, versioned, with a playtest log. No magic numbers in code |
| Animation | Pose sets: push, cruise, crouch, jump rise, float tricks (inverted, extended, tucked families), grind variants, wallride, landing (clean, sketchy), bail, recovery. Blend by state, not by surface |
| Audio | Surface-class grind loops, wind by speed, trick and landing confirmations, pressure cues. Audio state follows the same state machine |
| Telemetry | Log per district: line completions, bail points, transfer success rate, layer usage during pressure, dead-travel time. Review weekly during production |
| Performance | Spline and tag queries use a spatial grid per district. Target frame cost for traversal queries: under 1 ms on target hardware (Target, confirm on dev kits) |

### Failure and recovery design

- A miss costs speed before it costs the run. Bails are local, fast, and keep the player facing the next approach.
- No traversal soft-locks: any reachable spot must have a ground route back to a main line within 20 m (validation check).
- Respawn is a last resort for out-of-world falls only, placed at the last landing field, with combo banked at 50 percent.

### Accessibility and difficulty

- Assists, each independently toggleable: wider grind capture, line preview tint, balance assist, longer combo timer, reduced pressure speed.
- Challenge modes raise cost (bail ends combo, balance tightens) instead of changing the city, so mastery is about the player, not a new map.
- Colour is never the only signal for a guide: guides also differ by shape, highlight edge, and sound.

## 11. User stories

Format: As a / I want / So that, with acceptance criteria (AC). Priority: M = must for MVP slice, S = should for first full district, C = could for later districts.

### Epic 1. Core movement — the skater

#### US-1.1 (M) — Player

As a player, I want to push, cruise, and jump with one responsive control set, so that I can learn the city by moving, not by reading menus.

- AC: Jump fires within 1 frame of input; input buffer and coyote time match Section 5 targets.
- AC: A new player completes the tutorial plaza (flat, ramp, rail) without a text prompt beyond one line per verb.

#### US-1.2 (M) — Player

As a player, I want my jump to float at the top, so that I have time to pick a trick and aim my landing.

- AC: Flat hang time inside the 0.85–1.05 s target band in the tuning test scene.
- AC: In user tests, at least 8 of 10 players land their intended trick on a marked rail within three attempts.

#### US-1.3 (S) — Player

As a player, I want air steering, so that a slightly wrong jump can still become a grind.

- AC: Air steering can correct a 1 m lateral error over a full jump at district speed.

### Epic 2. Grind and transfer

#### US-2.1 (M) — Player

As a player, I want rails to catch me generously when I jump onto them, so that trying a line feels brave, not fragile.

- AC: Capture window matches Section 6 targets; failed entries in telemetry are reviewed weekly.

#### US-2.2 (M) — Player

As a player, I want to jump from rail to rail without touching the ground, so that linking surfaces is the main skill I practise.

- AC: Every MVP district has at least three transfer pairs inside the transfer budget, flagged in the editor.

#### US-2.3 (S) — Player

As a player, I want grind tricks that do not break my line, so that style and flow grow together.

- AC: A grind trick input never exits the grind state by itself in any test case.

### Epic 3. The city as route hardware

#### US-3.1 (M) — Level designer

As a level designer, I want to tag any face as a guide, lift, link, land, block, or mark, so that street furniture becomes gameplay without code changes.

- AC: Tagging a face in the editor generates its spline and passes validation on save.

#### US-3.2 (M) — Level designer

As a level designer, I want the editor to flag rails that end nowhere and objects that look grindable but are not, so that players never meet a false promise.

- AC: Validation report lists both defects; a district cannot be marked shippable with either list non-empty.

#### US-3.3 (S) — Player

As a player, I want the centre of each main street to carry the fast line, so that I can find the route at a glance.

- AC: In first-look tests, at least 8 of 10 new players skate the median line within 10 seconds of entering a new district.

### Epic 4. Vertical city

#### US-4.1 (M) — Player

As a player, I want to climb from street to rooftop inside one flowing line, so that height feels like skill, not a loading door.

- AC: The MVP district has a street-to-rooftop line using only ramps, guides, and transfers, completable without pushing on the ground mid-line.

#### US-4.2 (M) — Player

As a player under police pressure, I want a high route within reach, so that escape is a skating decision.

- AC: From any point on the MVP main street line, a lift to L3 or L4 is reachable within one movement sentence.

#### US-4.3 (S) — Player

As a player, I want falling to drop me into a new approach, so that a failed high line restarts my flow instead of ending it.

- AC: Playtest measurement: at least 70 percent of falls from L3/L4 land in a landing field that feeds an approach.

### Epic 5. Score, feedback, and pressure

#### US-5.1 (M) — Player

As a player, I want sparks, trick names, and a combo timer that I can read at speed, so that I always know whether my line is alive.

- AC: No feedback element covers the next guide on screen in the camera pass review.

#### US-5.2 (S) — Player

As a player, I want transfers and layer changes to pay more than repeating one safe rail, so that the scoreboard rewards brave lines.

- AC: In scoring simulation, the best known line in the MVP district scores at least 2x the single-rail loop per minute.

#### US-5.3 (S) — Designer

As a designer, I want telemetry on bail points, transfer success, and layer use, so that I fix the city from evidence, not taste.

- AC: Telemetry dashboard shows all three per district, updated per build.

### Epic 6. Extensions and options

#### US-6.1 (C) — Player

As a player, I want overhead wires as high, thin, fast guides between rooftops, so that the sky has lines too.

- AC: Wires are anchored to visible hardware and pass the same validation as rails. Ships only after its own prototype feel test, since primary footage support is secondary.

#### US-6.2 (C) — Player

As a player, I want wallrides on billboard faces and building sides, so that vertical faces are routes, not walls.

- AC: Every wallride panel has a visible exit flagged in the editor.

#### US-6.3 (C) — Systems engineer

As a systems engineer, I want a time-boxed prototype of vehicle roofs as landing surfaces, so that the team decides from feel, not from assumption.

- AC: Prototype verdict recorded: keep as Land, or cut and keep vehicles as Block only. The reference footage verifies only the Block role.

#### US-6.4 (S) — Player

As a player, I want assists I can toggle one by one, so that the game meets my hands without changing the city for everyone.

- AC: Each assist in Section 10 toggles independently and persists per profile.

## 12. MVP slice, test plan, and definition of done

### The MVP slice — one district, complete sentences

- One terminal-style district: a plaza (tutorial), one main street with a median rail, one underpass, one billboard cluster, and two connected rooftops.
- All six movement-sentence words present on at least three distinct lines. At least three transfer pairs. One street-to-rooftop line. One pressure sequence with a high escape.
- Out of scope for the slice: wires, vehicle-roof landings, a second district, multiplayer, character customisation.

### Test plan

| Test | Pass bar |
| --- | --- |
| First-look test (10 new players) | 8 of 10 find and ride the median line in 10 s; 8 of 10 finish the tutorial without extra prompts |
| Line completion test | Median player completes the street-to-rooftop line within 5 attempts by session two |
| Transfer feel test | Transfer success rate on intended pairs reaches 60 percent or better after 15 minutes of play |
| Fall recovery audit | 70 percent of L3/L4 falls land in a feeding landing field |
| Camera pass | No main-line commit point has the next guide off-screen; skater occlusion never exceeds 0.3 s |
| False-promise audit | Zero visible grindable-looking objects without a tag in the shippable build |
| Pressure test | At least half of test players choose a high or underpass escape during pressure, unprompted |

### Definition of done for a district

1. Validation checks in Section 9 pass with empty defect lists.
2. All M-priority stories touching the district meet their acceptance criteria.
3. Telemetry from a 10-player test shows no dead travel over 8 s on the main loop.
4. Tuning changes from the test are logged in the tuning asset with a reason.

> **The one-sentence brief for every new district:** build each block as a sentence of movement — approach, launch, grind, transfer, land, recover — and give every object in it exactly one job in that sentence.

---

Sources: Jet Set Radio Future gameplay analysis from the two videos supplied for this project (cleaner gameplay video https://www.youtube.com/watch?v=0dtTGCzgIHw and soundtrack-mix video https://www.youtube.com/watch?v=j2UrW3nGjaM). Observed claims are listed in Section 2. All numeric tuning values in this spec are starting targets for playtesting, not measurements from the footage. Cover and layer illustrations are original artwork created for this spec.
