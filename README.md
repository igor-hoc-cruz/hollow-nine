# Hollow Nine

A first-person horror shooter for the browser, with two ways to play and three difficulty levels:

- **Horde**: thousands of slow, melee-only zombies per run, up to 800 alive at once (400 on Low graphics, 1,200 on
  High), in fifteen kinds (armoured, burning, acid-leaking, screamers that raise more, and so on) plus six bosses over
  the eight waves. They close in as a pack: they head for where you are going, come from more than one street, and
  lunge when you are nearly in reach. You pick one of five agents, each with an ultimate and a choice of two
  abilities for Q and two for E (title screen). From wave 2 each wave brings an event (supply drop, hold the
  zone, defend the generator, rescue a survivor); points buy crowd weapons, barricades, turrets and turret
  upgrades between waves; the last wave ends with a run to the extraction point.
  Bosses never shoot: each has an attack it warns you of on the ground. The Gravemaw charges down a lane it marks
  and later leaps onto a ring; the Rotbloom roots itself and swells spore pools under anyone within sixteen metres of it.
  Shooting the dead in the legs makes them stumble and limp, a headshot snaps them back, and a heavy hit floors
  them; a crowd holding on to you slows you down.
  Maps: The Depot, The Open City, The Forest and The Harbour are 438 m a side (the dead rise all around you
  there; the harbour has container lanes, bare quays and a water side they cannot come from);
  The Rail Yard and The Old Depot are the smaller ones.
- **Defend the Wall**: a long open field. The dead start far to the north and walk straight at a low wall. Shoot
  them down before they tear it apart; once a segment falls they pour through the gap.
- **Classic (Containment, Deep Storage)**: eight waves of mixed enemies with a mid-run boss and a final one;
  Deep Storage adds sealed doors and power switches.

- **Skill levels**: every ability has five levels. Skill points (one to start, one per wave survived, one per
  event won) are spent between waves; each level is stronger and recharges faster, levels 3 and 4 add an effect,
  and level 5 is mastery: an instant ability casts a second time on its own, a lasting one is bigger and lasts
  longer. The armoury sells training that starts an ability at level 2 in every run.
- **Vehicles and heavy guns**: the huge maps have a truck, a fast fragile motorbike and a slow armoured car whose
  roof gun fires on its own (E to get in: W S drive, A D steer). They run the dead over, take the blows meant
  for you, and burn fuel; the shop and supply drops refuel and repair them. Two mounted guns stand in the base;
  the wall has three. The guns overheat.
- **Base and survivors**: the huge maps start inside a fenced base with a gate on each side. The dead tear the
  fence down, the shop rebuilds it, and standing inside it between waves mends you. Survivors rescued in an
  event (up to three) follow you and shoot.
- **Weather**: Clear, Night, Fog, Rain or Storm, chosen on the title screen. It changes light and how far you
  see, how fast the dead walk, how near they rise on the huge maps, and how long fire lasts in the rain.

## How a run works

- **Operators**: ten of them (PYRO, VOLT, MECH, FROST, MEDIC, SHADE, BREAKER, WARDEN, HUNTER, ORACLE), each with three
  subclasses, each subclass with four skills on keys 1 to 4: a light quick one, a heavy one, a support one and an
  ultimate that 200 kills charge. All 120 are rows of one table at the top of `js/abilities.js`.
- **XP and the skill tree**: every kill gives XP. The first skill point takes 10 XP, and each one after takes 1.2
  times as much. L opens the tree: 51 nodes in three branches (Survival, Tactics, Assault) that start at one root and
  meet at the top, different for every subclass. A node needs the node it grows from. Each skill has a power node,
  a mastery node and four modifiers that change what it does (more bolts, a wider blast, an extra drone, a second
  dash). You start with no skills: the first unlocks with 10 points spent,
  then 20, 30 and 40. The last node takes points for ever: each adds 1% health, armour and ammunition and 0.5% weapon
  and skill power.
- **Summons**: a skill's mastery node makes its drones, turrets, androids and hounds stay for good; casting again
  retires the oldest. The drone subclass keeps at most two scouts (long range, slow shots) and two shotgun drones
  (area damage); its ultimate sends three flame drones off to hunt.
- **Models**: each of the 24 weapons has its own model, the special dead and the bosses wear bigger bodies, the
  android is a walking mech, and the title screen shows the chosen operator in its colours.
- **Loading and frame rate**: the big models a run can start without arrive after the title screen is ready. If a
  run stays under 40 frames a second the picture is drawn at a lower resolution until there is room again.
- **Money and the trader**: every kill pays. Between waves the trader (marked `$$$` on the radar; a walk away on the
  huge maps) sells weapons, ammunition, medkits, armour, mines, barricades and turrets for 50 seconds; Enter calls
  the next wave sooner.
- **24 weapons**: eight lines (knife, axe, pistol, machine gun, shotgun, sniper rifle, tesla coil, launcher), each with
  two evolutions that replace the weapon you hold: knife to machete to katana, machine gun to belt-fed to minigun,
  and so on (`TIERS` in `js/weapons.js`). You start with the knife and the pistol.
- **Waves**: each has 1.2 times as many of the dead as the one before, and they grow from 1 to 5 times as strong
  over the first twenty waves. Endless is the default rule.
- **The dead**: twelve base kinds (hounds included, in packs) crossed with thirteen mutations (armoured, burning,
  toxic, frostbitten, giant, volatile, rabid, regenerating, shrieking, plate-headed, leeching, berserk, elite):
  168 kinds, the nastier ones from later waves (`MUTS` in `js/enemies.js`).

Runs pay credits for permanent unlocks in the armoury; records are kept per map and difficulty; a daily
challenge adds two modifiers for double credits.
- **Rules** (title screen, horde maps): Standard (8 waves), Endless (the horde keeps growing and every wave past
  the eighth brings a boss), Boss rush (the six bosses in a row), and four missions on the huge maps: hold the
  base for four minutes, clear a sleeping nest at a beacon, drive the pickup to a beacon across the map, or light
  three beacons, each further out, by standing twenty seconds beside each.
- **Controller and touch**: a standard controller plays the whole game (left stick move, right stick look with a
  light aim assist, triggers aim and fire, A jump, B crouch or slide, X reload, Y use, LB ability Q, RB grenade,
  d-pad weapons, ultimate and mine, Start pause). On a touch screen a stick and round buttons appear.
- **Music**: a synthesised track that adds a layer as the waves go by, with its own volume slider.
- **Slide**: press crouch (C) while sprinting to slide: a burst of speed, low to the ground, that knocks the dead
  aside. Jump out of it to keep the speed.

- **Online co-op**: two to four players in one horde, joined by a room code. See "Co-op" below.

Plain HTML and JavaScript, no build step. Three.js r159 is the only library (`vendor/`, loaded locally).
Models, icons, effect sprites and a few sounds are by Quaternius and Kenney (CC0, see `assets/CREDITS.txt`); the rest of the sound is
synthesised and the level textures are drawn on canvases at start-up. If the asset files cannot load, the game
falls back to its built-in box shapes.

## Play

- **Online**: https://igor-hoc-cruz.github.io/hollow-nine/
- **Locally: double-click `Play Hollow Nine.bat`.** It serves this folder on this PC only (Python's built-in
  threaded server, port 5737) and opens the game in your default browser, where the mouse is locked to the game and the
  game goes fullscreen (both can be turned off in the pause menu). Close the black window to stop it.
  Opening `index.html` directly still works, but without the models: browsers do not load them from a plain file.
- Or serve the folder with any static web server.

Where the browser refuses mouse lock (an embedded preview, for example), the game switches to free-mouse mode on
its own: move the mouse to look; at a screen edge, or outside the window, the view keeps turning; the arrow
keys turn as well.

| Key | Action | Key | Action |
|---|---|---|---|
| W A S D | move | Mouse left | fire, or swing a blade |
| Shift | sprint | Mouse right | aim down sights |
| C | crouch; while sprinting: slide | R | reload |
| Space | jump | G | grenade |
| 1 2 3 4 | your four skills (4 is the ultimate) | L | skill tree |
| 5 6 7 8 9 0 - = | the eight weapon lines | Q, wheel | last weapon, next weapon |
| E | trade at the $$$ stall, throw a switch, drive, take a gun | Enter | call the next wave |
| V | shove | B, mouse middle | alternate fire (pistol burst, shotgun double blast) |
| T | place a mine | H, Y | build a barricade, place a turret |
| F | flashlight | Esc, P | pause and settings |

## Co-op

Two to four players fight the same horde. There is no game server: the browsers connect straight to each other
(WebRTC), and PeerJS's free public server only carries the handshake.

- **Host**: type any room code under the start button and press HOST. The title screen then shows an invite link
  (`…?room=code`). DESCEND starts the run for everyone in the room; so do TRY AGAIN and RESTART RUN.
- **Guests**: open the invite link, or type the same code and press JOIN. A guest who joins in the middle of a run
  drops straight into it.
- The host's map, difficulty and weather rule the run. Co-op plays the horde maps (The Depot, The Open City, The
  Forest, The Harbour, The Rail Yard, The Old Depot) with the standard eight waves; any other choice becomes The Depot.
- The dead go for the nearest living player. A player who falls watches through a team mate's eyes and gets up
  beside them 30 seconds later with half health. The run is lost when everyone is down at the same moment.
- After each wave the trader opens for everyone for 50 seconds; the host can call the next wave sooner with Enter.
  Each player has their own operator, skill tree, money and weapons. Score, money, experience and kills belong
  to whoever made the kill.
- From wave 2 a horde event may start (supply drop, hold the zone, defend the generator). Everyone sees it; any
  player can reach the crate or stand in the zone, and when it is won every player gets the reward.
- Pickups are the same for everyone: what one player takes is gone for the others, and loot dropped by a kill
  lies there for whoever gets to it first.
- The run does not stop for one player's pause menu.

How it works: the host runs the whole simulation. Each guest sends where it stands, where it looks and which
zombies it hit; the host applies those hits and sends back the horde ten times a second, the wave, and the
damage each guest takes. Guests draw the horde and run none of its brains (`js/net.js`, and the co-op part of
`js/enemies.js`).

**Shared by everyone**: players (position, view, health, shots), zombies (kind, mutation, position, death,
frozen, boss health), waves and their timer, win and loss, explosions, acid and fire on the ground, the Titan's
stomp, a guest's stuns and freezes, horde events and pickups.

**Not shared yet**: missions, endless, boss rush, Defend the Wall and the classic maps cannot be played in co-op.
The survivor rescue event and the final run to the extraction point are switched off in co-op. Each player has
their own barrels, vehicles, barricades, turrets, drones, mines and base fence: the others do not see them, and
a guest's barricades do not stop the horde. A guest's decoy, vanish, singularity and knock-backs do not move the
horde (their damage, stuns and freezes do). There is no friendly fire. Players show as P1 to P4 with the
survivors' bodies (no names, no operator skins). Two players who step on the same pickup in the same instant
both get it, and a player who joins in the middle of a wave sees every fixed pickup until the next wave.

**Limits**: if the host leaves, each guest carries on alone with the horde as it was. If the host's tab is
hidden, the horde stands still for everyone. There is no relay server, so two players on strict networks (some
company or mobile networks) may fail to connect. A full horde (1,300 alive) costs the host about 130 kB per second per guest.

## Files

| File | What it holds |
|---|---|
| `js/ctx.js` | shared state `G` and small helpers |
| `js/audio.js` | every sound: synthesised, plus recorded samples from the pack |
| `js/assets.js` | loads the models, effect sprites and sounds of `assets/`, with fallbacks |
| `js/level.js` | tile map, world geometry, colliders, navigation, ray casts |
| `js/fx.js` | particles, decals, tracers, casings, flash lights, dust |
| `js/player.js` | movement, collision, camera, health, flashlight |
| `js/enemies.js` | classic enemies (models, senses, behaviour, bosses) and the instanced zombie horde |
| `js/weapons.js` | weapon data, view models, firing, grenades, explosions |
| `js/abilities.js` | the ten operators, their 120 skills, XP and the skill tree |
| `js/events.js` | horde events: supply drop, hold the zone, defend the generator, extraction |
| `js/vehicle.js` | the truck, motorbike and armoured car, and the mounted heavy guns |
| `js/allies.js` | rescued survivors who follow and shoot |
| `js/net.js` | online co-op: room code, handshake, what host and guests send each other |
| `js/pickups.js` | health, armour, ammo, grenades, weapon pickups |
| `js/hud.js` | HUD, minimap, menus |
| `js/pad.js` | controller and touch controls |
| `js/main.js` | renderer, input, waves, upgrades, credits and armoury, daily challenge, settings, test hook |

The maps are at the top of `js/level.js` (`ROWS` for Containment, the `grid(...)` call for Deep Storage); the
tile legend is in the comment above them. Waves and upgrade cards are at the top of `js/main.js`, enemy stats
at the top of `js/enemies.js`, weapon stats at the top of `js/weapons.js`.

## Test hook

`window.FPS` drives the game without pointer lock or real time:

```js
await FPS.ready;             // the model pack has loaded (or failed)
FPS.start();                 // new run in test mode
FPS.step(2);                 // simulate 2 seconds, then draw one frame
FPS.sim();                   // one 1/60 s step without drawing (long scripted runs)
FPS.key('KeyW', true);       // hold a key
FPS.aimAt(null, true);       // aim at the nearest enemy's weak spot
FPS.fire(true);              // hold the trigger
FPS.info();                  // state, wave, health, ammo, score
FPS.G.god = true;            // ignore damage
FPS.use();                   // throw the objective's switch when next to it
FPS.G.settings.map = 'deepstore'; FPS.start();   // maps: 'depot', 'city', 'forest', 'harbour', 'wall', 'yard', 'depotOld' (horde), 'containment', 'deepstore'
FPS.cast(1);                 // a skill: 1, 2, 3 or 4 (the ultimate)
FPS.buy('smg');              // the trader: a weapon line's next tier, or 'ammo', 'med', 'armor', 'mines', 'bars', 'turret'
FPS.spend(0);                // a skill point on a tree node, by id (0 is the root; FPS.abilities.TREE lists them)
FPS.G.settings.op = 'volt'; FPS.G.settings.subs = { volt: 'rail' }; FPS.start();   // operator and subclass
FPS.build('bar');            // or 'turret': place what was bought
FPS.vehicle.use();           // get in or out of a vehicle, or on or off a gun, when one is in reach
FPS.G.settings.weather = 'storm'; FPS.start();   // 'clear', 'night', 'fog', 'rain', 'storm'
FPS.G.settings.rules = 'endless'; FPS.start();    // 'standard', 'endless', 'bossrush', 'hold', 'clear', 'escort', 'beacons'
FPS.events.start('supply');  // or 'hold', 'generator', 'rescue', 'escape'
await FPS.net.join('code', true);   // co-op: host a room (false = join it); then FPS.start() on the host starts everyone
FPS.net.players;             // the other players, by seat; FPS.net.leave() leaves the room
```

To test co-op on one PC, open the game in two tabs, host in one and join in the other, and step both with
`FPS.sim()` in turn: a hidden tab does not run on its own. On a guest tab set `FPS.G.testing = true` by hand
(the guest's run is started by the host, not by `FPS.start()`), or it saves credits and records.

Runs started with `FPS.start()` never save credits or records.

