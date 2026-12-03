// The Threads of Our Pain, intro M01 -> M02 -> M03 (owner, 2026-12-03: "Threads, intro = M01-M03").
// Every spoken line is copied word for word from docs/game3d/threads-of-our-pain/M01.md, M02.md and M03.md.
// Nothing here is new story: choice buttons that are not spoken lines carry the script's own description
// of the choice ("Offer help", "Continue walking") and are marked `action: true`.
// The dialogue's recordings are made by tools/fallen-sky-story/record-story-voices.mjs (ElevenLabs).

export const STORY_SPEAKERS = Object.freeze({
  Hero: { label: null }, // the player's character name
  Merchant: { label: 'Aldren' }, // FS_NPC_001, the atlas merchant at the Opening Forest Road
  Goddess: { label: 'Woman in the Light' }, // M02: the UI calls her this until the authorized reveal
  Entity: { label: 'The creature' }, // M03: two layered voices
});

const L = (id, speaker, text, extra = {}) => Object.freeze({ id, speaker, text, ...extra });

/** Every voiced line of the intro, in script order. */
export const THREADS_INTRO_LINES = Object.freeze([
  // M01 — The Journey Home
  L('m01_still_light', 'Hero', 'Still a little light left.'),
  L('m01_animals_ridge', 'Merchant', "The animals won't go near the ridge."),
  L('m01_seen_anything', 'Hero', 'Have you seen anything?'),
  L('m01_not_a_thing', 'Merchant', "Not a thing. That's what bothers me. Usually there's a rabbit in every ditch up there."),
  L('m01_which_side', 'Hero', 'Which side?'),
  L('m01_beyond_trees', 'Merchant', "Beyond the trees. Keep to this road and you'll miss it."),
  L('m01_need_hand', 'Hero', 'Need a hand with that?'),
  L('m01_hold_strap', 'Merchant', 'Hold the strap there, would you?'),
  L('m01_thanks_home', 'Merchant', 'Thanks. Now get home before it gets dark.'),
  L('m01_keep_road_lad', 'Merchant', 'Keep to the road, lad.'),
  L('m01_birds_flew', 'Merchant', "Birds flew out of the trees this morning. Didn't settle again until the river."),
  L('m01_maybe_storm', 'Hero', 'Maybe a storm.'),
  L('m01_maybe', 'Merchant', 'Maybe.'),
  L('m01_something_fell', 'Hero', 'Something fell beyond it.'),
  L('m01_then_keep_road', 'Merchant', 'Then keep to the road.'),
  L('m01_see_where', 'Hero', 'Did you see where?'),
  L('m01_saw_enough', 'Merchant', 'I saw enough.'),
  L('m01_still_there', 'Merchant', 'Still there, is it? Be careful.'),
  L('m01_dont_like_sound', 'Hero', "I don't like that sound."),
  L('m01_dont_go_chasing', 'Merchant', "Then don't go chasing it."),
  L('m01_not_lightning', 'Hero', "That's not lightning."),
  // M02 — The Broken Seal
  L('m02_how_through', 'Goddess', 'Child, how did you get through?'),
  L('m02_through_what', 'Hero', 'Through what?'),
  L('m02_stay_behind', 'Goddess', 'Stay behind me.'),
  L('m02_are_you_hurt', 'Hero', 'Are you hurt?'),
  L('m02_not_yet', 'Goddess', 'Not yet. Please, move away from the light.'),
  L('m02_fall_from_moon', 'Hero', 'Did that fall from the moon?'),
  L('m02_should_have_remained', 'Goddess', 'Something that should have remained there.'),
  L('m02_wrong_light', 'Hero', "There's something wrong with the light."),
  L('m02_dont_touch', 'Goddess', "I know. Don't touch it."),
  L('m02_can_i_help', 'Hero', 'Can I help?'),
  L('m02_feet_ground', 'Goddess', 'Keep your feet on the ground. Tell me if anything moves.'),
  L('m02_easy', 'Hero', "Easy. I'm not going to hurt you."),
  L('m02_what_is_it', 'Goddess', 'What is it?'),
  L('m02_a_wolf', 'Hero', "A wolf. I think it's hurt."),
  L('m02_do_not_closer', 'Goddess', 'Do not go closer.'),
  L('m02_its_scared', 'Hero', "It's scared"),
  L('m02_shadow_moved', 'Hero', 'Its shadow moved'),
  L('m02_something_inside', 'Hero', "Something's inside it"),
  L('m02_come_behind', 'Goddess', 'Come behind me. Now.'),
  L('m02_what_about_you', 'Hero', 'What about you?'),
  L('m02_have_to_hold', 'Goddess', 'I have to hold this.'),
  L('m02_where_to_stand', 'Hero', 'Then tell me where to stand.'),
  L('m02_dont_know', 'Hero', "I don't know what to do."),
  L('m02_thats_all_right', 'Goddess', "That's all right. Stay where you can see me."),
  L('m02_path_behind', 'Goddess', 'The path is behind you. Keep to the trees.'),
  L('m02_stay_this_side', 'Goddess', 'Stay on this side.'),
  // M03 — The Fractured Beast
  L('m03_if_i_release', 'Goddess', 'If I release this, I cannot hold the seal.'),
  L('m03_then_dont', 'Hero', "Then don't."),
  L('m03_mustnt_reach', 'Goddess', "You mustn't let it reach the light."),
  L('m03_keep_looking', 'Hero', 'I can keep it looking at me.'),
  L('m03_never_fought', 'Hero', "I've never fought anything like that."),
  L('m03_neither_has', 'Goddess', 'Neither has anyone who first stood against it. Move when it moves.'),
  L('m03_see_from_there', 'Goddess', 'There. You can see it from there.'),
  L('m03_cannot_keep', 'Entity', 'You cannot keep them from us.'),
  L('m03_who_talking', 'Hero', 'Who are you talking about?'),
  L('m03_watch_hands', 'Goddess', 'Watch its hands.'),
  L('m03_turn_first', 'Goddess', 'It has to turn first. Watch where it looks.'),
  L('m03_is_it_over', 'Hero', 'Is it over?'),
  L('m03_this_one_is', 'Goddess', 'This one is.'),
  L('m03_speaking_through', 'Hero', 'It sounded like someone was speaking through it.'),
  L('m03_i_heard', 'Goddess', 'I heard.'),
  L('m03_what_mean', 'Hero', 'What did it mean?'),
  L('m03_stay_close', 'Goddess', 'Stay close.'),
  L('m03_still_alive', 'Hero', 'Was it still alive in there?'),
  L('m03_cannot_tell', 'Goddess', 'I cannot tell you that.'),
  L('m03_hands_shaking', 'Hero', 'Your hands are shaking.'),
  L('m03_give_moment', 'Goddess', 'I know. Give me a moment.'),
]);

export const THREADS_LINE_BY_ID = Object.freeze(Object.fromEntries(THREADS_INTRO_LINES.map((l) => [l.id, l])));

/** Written words that are shown, not spoken: objectives, the journal and the accessible caption. */
export const THREADS_INTRO_TEXT = Object.freeze({
  m01Journal: 'Find where the light fell, when ready.', // M01 scene 3
  m01Note: 'The animals avoid the ridge.', // M01: "A small journal note records that the animals avoid the ridge"
  m02Objective: 'Find the source of the light.', // M01 scene 5
  m02ShadowCaption: "The wolf's shadow moved first.", // M02 scene 3, accessible observation
  m03Objective: 'Keep the creature away from the woman.', // M03 scene 2
  m03Journal: 'The creature spoke; the woman kept the fragment suspended.', // M03 state, as written
});

/**
 * The beats. `lines` play in order; `choices` are offered after them and never required (M01: "No mandatory
 * dialogue menu to progress"; M02: "Never require dialogue selection to advance").
 */
export const THREADS_INTRO_BEATS = Object.freeze({
  m01_open: { lines: ['m01_still_light'] },
  m01_merchant: {
    lines: ['m01_animals_ridge', 'm01_seen_anything', 'm01_not_a_thing'],
    choices: [
      { id: 'ask_ridge', label: 'Which side?', lines: ['m01_which_side', 'm01_beyond_trees'] },
      { id: 'offer_help', label: 'Need a hand with that?', lines: ['m01_need_hand', 'm01_hold_strap', 'm01_thanks_home'], flag: 'helpedMerchant' },
      { id: 'ask_strange', label: 'Ask if he has heard anything strange', action: true, lines: ['m01_birds_flew', 'm01_maybe_storm', 'm01_maybe'] },
      { id: 'walk_on', label: 'Continue walking', action: true, lines: ['m01_keep_road_lad'] },
    ],
    walkAwayChoice: 'walk_on',
  },
  m01_sky: {
    lines: ['m01_something_fell', 'm01_then_keep_road', 'm01_see_where', 'm01_saw_enough'],
    choices: [{ id: 'fear', label: "I don't like that sound.", lines: ['m01_dont_like_sound', 'm01_dont_go_chasing'] }],
  },
  m01_return: { lines: ['m01_still_there'] },
  m01_glow: { lines: ['m01_not_lightning'] },
  m02_meet: {
    lines: ['m02_how_through', 'm02_through_what', 'm02_stay_behind'],
    choices: [
      { id: 'hurt', label: 'Are you hurt?', lines: ['m02_are_you_hurt', 'm02_not_yet'] },
      { id: 'moon', label: 'Did that fall from the moon?', lines: ['m02_fall_from_moon', 'm02_should_have_remained'] },
    ],
  },
  m02_twig: { lines: ['m02_wrong_light', 'm02_dont_touch', 'm02_can_i_help', 'm02_feet_ground'] },
  m02_wolf: {
    lines: ['m02_easy', 'm02_what_is_it', 'm02_a_wolf', 'm02_do_not_closer'],
    caption: 'm02ShadowCaption',
    choices: [
      { id: 'scared', label: "It's scared", lines: ['m02_its_scared'], flag: 'concern' },
      { id: 'shadow', label: 'Its shadow moved', lines: ['m02_shadow_moved'], flag: 'caution' },
      { id: 'inside', label: "Something's inside it", lines: ['m02_something_inside'], flag: 'curiosity' },
    ],
  },
  m02_ready: {
    lines: ['m02_come_behind', 'm02_what_about_you', 'm02_have_to_hold'],
    choices: [
      { id: 'stand', label: 'Then tell me where to stand.', lines: ['m02_where_to_stand'] },
      { id: 'hesitate', label: "I don't know what to do.", lines: ['m02_dont_know', 'm02_thats_all_right'] },
      { id: 'retreat', label: 'Retreat', action: true, lines: ['m02_path_behind'] },
    ],
  },
  m02_leaving: { lines: ['m02_stay_this_side'] },
  m03_rise: {
    lines: ['m03_if_i_release', 'm03_then_dont', 'm03_mustnt_reach', 'm03_keep_looking'],
    choices: [
      { id: 'hesitate', label: "I've never fought anything like that.", lines: ['m03_never_fought', 'm03_neither_has'] },
      { id: 'retreat', label: 'Retreat', action: true, lines: ['m03_see_from_there'] },
    ],
  },
  m03_speaks: { lines: ['m03_cannot_keep', 'm03_who_talking', 'm03_watch_hands'] },
  m03_phase_b: { lines: ['m03_turn_first'] },
  m03_after: {
    lines: ['m03_is_it_over', 'm03_this_one_is', 'm03_speaking_through', 'm03_i_heard', 'm03_what_mean', 'm03_stay_close'],
    choices: [
      { id: 'wolf', label: 'Was it still alive in there?', lines: ['m03_still_alive', 'm03_cannot_tell'] },
      { id: 'help', label: 'Your hands are shaking.', lines: ['m03_hands_shaking', 'm03_give_moment'] },
    ],
  },
});

/** The order of the quests and what completes each (the scripts' "Required progression"). */
export const THREADS_INTRO_QUESTS = Object.freeze([
  { id: 'M01', title: 'The Journey Home', site: 'MAP02' },
  { id: 'M02', title: 'The Broken Seal', site: 'MAP03' },
  { id: 'M03', title: 'The Fractured Beast', site: 'MAP03' },
]);
