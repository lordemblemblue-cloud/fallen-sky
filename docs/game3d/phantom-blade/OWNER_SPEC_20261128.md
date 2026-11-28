# Phantom Blade: the owner's spec (2026-11-28)

The owner sent this as a pasted spec with no other words, through the coordinating session. It is kept here verbatim
as the source of every rule in `src/components/game3d/combat/phantomBlade/`. "Devil May Cry" names the feel only: no
names, moves, art, animations or camera shots from that game are used. The open points are in
[OWNER_REQUESTS.md](OWNER_REQUESTS.md).

---

Fallen Sky — Phantom Blade: Advanced Basic Dagger Combat

1. Primary objective

Redesign the basic dual-dagger combat system to deliver fast-paced, supernatural, cinematic melee combat inspired by Devil May Cry.

Combine modular animation montages, spiritual projections, enemy pass-through movement, multidirectional cuts, aerial attacks, circular spinning attacks, dodge cancellation, and hybrid Sumi-e visual effects.

All these mechanics belong to basic dagger attacks. They must not require special abilities, ultimate abilities, or separate skill activation.

2. Permanent positional movement

Unlike the spiritual manifestation bow system, dagger combat must never automatically return the player to the original combo position.

Every successfully completed and validated phantom displacement establishes the player's new physical position.

If the player stops attacking, materialize the physical character at the current active phantom location.

If the player dodge-cancels, perform the dodge from that location.

If the player completes the entire combination, retain the final position.

Do not implement an automatic return-to-origin mechanic for daggers.

3. Opening frontal combination

Begin the basic attack combination with four to five rapid dagger cuts from the front of the enemy.

Create different directional animations for:

* Horizontal left-to-right cuts.
* Horizontal right-to-left cuts.
* Upward diagonal cuts.
* Downward diagonal cuts.
* Crossing dual-dagger strikes.
* Rapid alternating thrusts.

Each dagger should generate an independent cutting trail.

The player should appear to strike extremely rapidly, with previous slash effects briefly remaining visible while subsequent attacks occur.

Avoid repetitive animations that simply alternate the same two movements.

Use different body rotations, foot placement, shoulder movement, attack angles, and dagger trajectories.

4. Phantom passage through the enemy

Following the frontal attack sequence, allow the next attack input to initiate a spiritual passage through the enemy.

The player's physical appearance rapidly dissolves into black ink, white cutting wind, and luminous spiritual energy.

A phantom embodiment of the character travels through the enemy's position.

The phantom should resemble the actual equipped character, including clothing, weapons, proportions, and recognizable silhouette.

The phantom emerges immediately behind the enemy.

Position the phantom as close behind the enemy as safely possible, with only a few centimeters of clearance between collision boundaries.

Do not place the player inside the enemy's collision capsule.

The phantom may pass through eligible enemy collision bodies during this attack, but must not pass through walls, terrain, locked gates, or restricted world geometry.

Once the transition is completed, establish the rear location as the player's new combat position.

5. Rear attack combination

After the phantom emerges behind the enemy, allow the player to immediately continue attacking.

Use rapid alternating dagger cuts, crossing strikes, upward slashes, and diagonal attacks.

The transition between frontal and rear attacks must feel like one uninterrupted supernatural movement.

Allow the player to stop, change direction, or dodge-cancel without finishing the rear attack combination.

Do not forcibly lock the player onto the enemy.

6. Aerial downward attack

Allow the player to transition into an aerial spiritual manifestation.

The character rapidly dissolves upward through a curved combination of Sumi-e brushstrokes and spiritual wind.

The aerial manifestation forms above or diagonally above the enemy.

Perform a downward dagger slash using an animated body rotation and a distinctive aerial attack pose.

Generate a sharp diagonal cutting effect that follows the dagger trajectories.

The aerial manifestation must have natural animation movement rather than remaining suspended in a rigid position.

If the player cancels while airborne, materialize the physical character at the current validated position, restore gravity, and allow natural falling or a permitted aerial dodge.

7. Phantom circular spin attack

Develop a spinning attack that combines character rotation with short circular displacement around the enemy.

The spiritual manifestation travels around the target in a controlled arc while delivering a spinning dual-dagger attack.

Create the visual impression that multiple spiritual versions of the player are cutting from different angles.

Use residual afterimages at previous points along the circular trajectory.

Generate:

* Circular black ink brushstrokes.
* White cutting-wind crescents.
* Crimson dagger trails.
* Blue spiritual outlines.
* Suspended diagonal cuts.
* Organic paint splashes.
* Brief luminous shockwaves.

The character should finish at the last validated point along the circular trajectory.

Do not automatically return the player to the position where the spinning attack began.

8. Directional freedom

Support attacks and phantom transitions toward:

* The current position.
* Left and right.
* Forward and backward.
* Diagonal directions.
* Behind the enemy.
* Above the enemy.
* Circular movement around the enemy.

Use movement input and aiming direction to influence supported directional variations.

Do not force the player to complete the same attack sequence every time.

The player must be able to create different combinations using attacks, movement, aerial transitions, and dodges.

9. Animation montage and dodge cancellation

Implement the equivalent of a modular animation montage using the existing game animation architecture.

Each attack must be an independently controllable animation segment.

Allow the player to dodge-cancel during every legally interruptible attack phase, including frontal cuts, phantom passage, rear attacks, aerial strikes, and circular spin attacks.

When dodge input is accepted:

1. Cancel the remaining attack animation.
2. Resolve the player's current validated phantom position.
3. Materialize the physical character.
4. Execute the requested directional dodge immediately.
5. Allow another attack when the permitted dodge-to-attack transition becomes available.

If a valid hit event has already occurred, preserve its damage.

If the attack is canceled before its hit event, do not generate damage.

Preserve existing dodge charges, cooldowns, and resource requirements.

Allow eligible dodges through enemy bodies while in phantom mode without allowing movement through solid world geometry.

10. Combo continuation timing

Maintain a configurable 700-millisecond continuation window following each basic attack's hit or release event, including missed attacks.

This is the maximum decision window, not a mandatory delay between attacks.

Suggested initial timing targets:

* Frontal cuts: 160–220 milliseconds each.
* Phantom disappearance: 60–80 milliseconds.
* Phantom passage: 100–150 milliseconds.
* Rear attacks: 180–220 milliseconds.
* Aerial downward slash: 250–350 milliseconds.
* Circular spin: 300–450 milliseconds.
* Physical materialization: 80–120 milliseconds.
* Dodge cancellation: next available simulation update.

If the player stops attacking for 700 milliseconds, dissolve the remaining spiritual effects and materialize the character at the current position.

Never return the player to the original combo location.

11. Cinematic camera

Unlike the bow's anchored cinematic camera, the dagger camera should smoothly follow the player's changing authoritative combat position.

Pull the camera back approximately 10–15% during extended combinations.

Maintain enemy visibility and spatial awareness.

Do not rapidly orbit the enemy every time a phantom attack changes direction.

When the player passes through an enemy, smoothly translate the camera without forcing an immediate 180-degree rotation.

During aerial attacks, gently adjust elevation.

During circular spin attacks, maintain stable framing so the player can appreciate the complete circular visual effect.

Preserve manual camera control and aiming.

12. Hybrid Sumi-e visual effects

Combine traditional Japanese ink-painting aesthetics with modern fantasy combat effects.

The dagger visual identity should emphasize:

* Deep black and charcoal ink.
* Vibrant crimson cutting effects.
* White wind pressure.
* Celestial blue spiritual energy.
* Sharp silver dagger trails.
* Irregular brushstroke edges.
* Organic ink fragmentation.
* Translucent spiritual embodiments.

The phantom should appear to be a living ink painting constructed from spiritual energy.

Each disappearance should stretch into directional brushstrokes.

Each cut should leave a brief suspended painted trail that dissolves naturally.

Avoid generic smoke effects or excessive screen-filling particles.

13. Combat balance and security

Maintain one authoritative player combat entity and hitbox.

Residual spiritual manifestations are cosmetic and must not independently duplicate damage.

Validate attack reach, movement distance, target clearance, collision geometry, attack timing, and projectile or hit events through the existing combat authority.

Phantom passage must not automatically grant invulnerability.

Prevent unlimited aerial movement, enemy-body clipping upon materialization, uncontrolled teleportation, and dodge-resource exploitation.

Account for enemies moving during the phantom transition.

If a destination becomes obstructed, resolve to the closest valid combat position rather than automatically returning to the combo origin.

14. Performance and integration

Inspect the current Fallen Sky repository before implementation.

Extend existing dagger combat, movement, animation, camera, collision, and damage systems.

Maintain compatibility with WebGPU and supported rendering fallbacks.

Use shared geometry, reusable character assets, pooled spiritual manifestations, optimized ribbon effects, cached animation clips, and lightweight residual afterimages.

Preserve existing user interfaces, equipment progression, weapon statistics, and unrelated gameplay features.

15. Acceptance requirements

Verify that players can:

* Perform four or five rapid directional frontal cuts.
* Pass spiritually through eligible enemies.
* Materialize immediately behind enemies.
* Continue attacking from the rear.
* Perform aerial downward attacks.
* Execute circular phantom spinning attacks.
* Stop attacking and remain at their current location.
* Dodge-cancel during every supported combat stage.
* Transition directly from dodging into another attack.
* Maintain control while moving and fighting.
* Complete combos without returning to the starting position.

The final result must feel like an interactive supernatural combat montage, with the player controlling every movement and transition rather than watching a predetermined cinematic.
