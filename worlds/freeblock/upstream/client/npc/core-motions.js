export const CORE_MOTION_IDS = Object.freeze([
  'idle_neutral', 'walk', 'walk_brisk', 'jog', 'flee_run', 'sit_down', 'sit_idle', 'stand_up',
  'talk_casual', 'wave_greet', 'point_at', 'nod_agree', 'confront_argue',
]);

export const EXTENDED_STREET_GESTURES = Object.freeze([
  'shove_stagger', 'glare_turn', 'idle_chat', 'hands_up_cower',
]);

const motions = {
  confront: { base: 'confront_argue', mood: 'angry' },
  flee: { base: 'flee_run', mood: 'scared' },
  dodge_annoyed: { upper: 'point_at', mood: 'angry' },
  gawk_record: { upper: 'point_at', mood: 'alert' },
  mediate: { upper: 'talk_casual', mood: 'calm' },
  greet_warm: { upper: 'wave_greet', mood: 'happy' },
  emote: { upper: 'nod_agree' },
  phone_scroll: { upper: 'nod_agree', mood: 'calm' },
  coffee_sip: { upper: 'nod_agree', mood: 'happy' },
  lean_wall: { base: 'idle_neutral', mood: 'calm' },
  tend_counter: { upper: 'point_at', mood: 'calm' },
  queue_wait: { base: 'idle_neutral', mood: 'calm' },
  guard_patrol: { upper: 'nod_agree', mood: 'alert' },
  ambient_idle: { base: 'idle_neutral', mood: 'calm' },
  shove_stagger: { base: 'idle_neutral', pose: 'shove_stagger', mood: 'angry', duration: .72, forceFocus: true },
  glare_turn: { base: 'idle_neutral', pose: 'glare_turn', mood: 'angry', duration: .78, forceFocus: true },
  idle_chat: { base: 'idle_neutral', upper: 'talk_casual', pose: 'idle_chat', mood: 'happy', duration: 2.6, forceFocus: true },
  hands_up_cower: { base: 'idle_neutral', pose: 'hands_up_cower', mood: 'scared', duration: 2.6, forceFocus: true },
};
for (const name of CORE_MOTION_IDS) {
  const upper = ['talk_casual', 'wave_greet', 'point_at', 'nod_agree'].includes(name);
  motions[name] = upper ? { upper: name } : { base: name };
}
export const STREET_MOTIONS = Object.freeze(Object.fromEntries(
  Object.entries(motions).map(([key, value]) => [key, Object.freeze(value)]),
));
