export type AnimCharacterType = 'attack' | 'female' | 'armored' | 'human';

export type BoneTrackKey =
  | 'body'
  | 'torso'
  | 'head'
  | 'jaw'
  | 'lShoulder'
  | 'rShoulder'
  | 'lElbow'
  | 'rElbow'
  | 'lHip'
  | 'rHip'
  | 'lKnee'
  | 'rKnee';

export interface BoneTransform {
  rx: number; // degrees
  ry: number; // degrees
  rz: number; // degrees
  px?: number; // local position offset X
  py?: number; // local position Y (or offset)
  pz?: number; // local position offset Z
}

export interface AnimKeyframe {
  time: number; // seconds
  bones: Partial<Record<BoneTrackKey, BoneTransform>>;
}

export type AnimCategory = 'move' | 'combat' | 'grab' | 'ability' | 'crawl' | 'state';

export interface CustomAnimClip {
  id: string;
  character: AnimCharacterType;
  actionId: string;
  name: string;
  category: AnimCategory;
  duration: number;
  loop: boolean;
  keyframes: AnimKeyframe[];
  isUserEdited?: boolean;
  updatedAt?: number;
}

export interface BoneMeta {
  key: BoneTrackKey;
  label: string;
  mirrorKey?: BoneTrackKey;
}

export const TITAN_BONES: BoneMeta[] = [
  { key: 'body', label: 'الجسم الكامل (الحوض)' },
  { key: 'torso', label: 'الصدر والعمود الفقري' },
  { key: 'head', label: 'الرأس' },
  { key: 'jaw', label: 'الفك' },
  { key: 'lShoulder', label: 'الكتف الأيسر', mirrorKey: 'rShoulder' },
  { key: 'rShoulder', label: 'الكتف الأيمن', mirrorKey: 'lShoulder' },
  { key: 'lElbow', label: 'المرفق الأيسر', mirrorKey: 'rElbow' },
  { key: 'rElbow', label: 'المرفق الأيمن', mirrorKey: 'lElbow' },
  { key: 'lHip', label: 'الورك الأيسر', mirrorKey: 'rHip' },
  { key: 'rHip', label: 'الورك الأيمن', mirrorKey: 'lHip' },
  { key: 'lKnee', label: 'الركبة اليسرى', mirrorKey: 'rKnee' },
  { key: 'rKnee', label: 'الركبة اليمنى', mirrorKey: 'lKnee' },
];

export const HUMAN_BONES: BoneMeta[] = [
  { key: 'body', label: 'الجسم الكامل' },
  { key: 'torso', label: 'الصدر والجذع' },
  { key: 'head', label: 'الرأس' },
  { key: 'lShoulder', label: 'الذراع اليسرى', mirrorKey: 'rShoulder' },
  { key: 'rShoulder', label: 'الذراع اليمنى', mirrorKey: 'lShoulder' },
  { key: 'lHip', label: 'الرجل اليسرى', mirrorKey: 'rHip' },
  { key: 'rHip', label: 'الرجل اليمنى', mirrorKey: 'lHip' },
];

export function getBonesForCharacter(char: AnimCharacterType): BoneMeta[] {
  return char === 'human' ? HUMAN_BONES : TITAN_BONES;
}

export const ZERO_BONE: BoneTransform = { rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 };

function makeClip(
  character: AnimCharacterType,
  actionId: string,
  name: string,
  category: AnimCategory,
  duration: number,
  loop: boolean
): CustomAnimClip {
  return {
    id: `${character}_${actionId}`,
    character,
    actionId,
    name,
    category,
    duration,
    loop,
    keyframes: [],
    isUserEdited: false,
  };
}

export function clipMatchesCategory(
  clip: CustomAnimClip,
  filter: AnimCategory | 'all'
): boolean {
  if (filter === 'all') return true;
  if (clip.category === filter) return true;
  // Let locomotion tab ("حركة") also surface both Grab & Combat idle/walk/sprint cycles!
  if (filter === 'move') {
    const a = clip.actionId;
    return (
      a === 'idle' ||
      a === 'idle_combat' ||
      a === 'walk' ||
      a === 'walk_combat' ||
      a === 'sprint' ||
      a === 'sprint_grab' ||
      a.startsWith('hold_idle') ||
      a.startsWith('hold_walk') ||
      a.startsWith('limp') ||
      a === 'tripping' ||
      a.startsWith('freefall') ||
      a === 'walk' ||
      a === 'run' ||
      a === 'jump' ||
      a === 'odmFly' ||
      a === 'megadash' ||
      a === 'slide' ||
      a === 'hop'
    );
  }
  return false;
}

function buildCommonTitanCatalog(char: 'attack' | 'female' | 'armored'): CustomAnimClip[] {
  // Exact 2*PI / rate periods matching each rig's live updatePose() cycle frequencies!
  const idleDur = char === 'armored' ? 3.59 : 2.99;
  const walkDur = char === 'female' ? 1.31 : char === 'armored' ? 1.75 : 1.55;
  const runDur = char === 'female' ? 0.79 : char === 'armored' ? 0.78 : 0.83;
  const limpDur = char === 'female' ? 1.4 : char === 'armored' ? 1.75 : 1.55;
  return [
    // Grab Mode (R -> Grab): complete idle, walk, sprint, hold, grab, eat, throw
    makeClip(char, 'idle', 'الوقوف — إمساك (Grab)', 'grab', idleDur, true),
    makeClip(char, 'walk', 'المشي — إمساك (Grab)', 'grab', walkDur, true),
    makeClip(char, 'sprint_grab', char === 'armored' ? 'الركض — إمساك (بعد كسر الدرع)' : 'الركض — إمساك (Grab)', 'grab', runDur, true),
    makeClip(char, 'hold_idleR', 'وقوف ممسكاً ببشري (يمين)', 'grab', idleDur, true),
    makeClip(char, 'hold_idleL', 'وقوف ممسكاً ببشري (يسار)', 'grab', idleDur, true),
    makeClip(char, 'hold_walkR', 'مشي ممسكاً ببشري (يمين)', 'grab', walkDur, true),
    makeClip(char, 'hold_walkL', 'مشي ممسكاً ببشري (يسار)', 'grab', walkDur, true),
    makeClip(char, 'grab', 'الإمساك السريع / المزدوج', 'grab', 0.86, false),
    makeClip(char, 'grabR', 'الإمساك باليمين', 'grab', 0.86, false),
    makeClip(char, 'grabL', 'الإمساك باليسار', 'grab', 0.86, false),
    makeClip(char, 'eatR', 'الأكل باليمين', 'grab', 1.65, false),
    makeClip(char, 'eatL', 'الأكل باليسار', 'grab', 1.65, false),
    makeClip(char, 'throwR', 'الرمي باليمين', 'grab', 0.96, false),
    makeClip(char, 'throwL', 'الرمي باليسار', 'grab', 0.96, false),

    // Combat Mode (R -> Combat): complete idle, walk, sprint, punches, kicks, block
    makeClip(char, 'idle_combat', 'الوقوف — قتال (Combat)', 'combat', idleDur, true),
    makeClip(char, 'walk_combat', 'المشي — قتال (Combat)', 'combat', walkDur, true),
    makeClip(char, 'sprint', char === 'armored' ? 'الركض — قتال (بعد كسر الدرع)' : 'الركض — قتال (Combat)', 'combat', runDur, true),
    makeClip(char, 'punchR', 'لكمة يمنى', 'combat', 0.74, false),
    makeClip(char, 'punchL', 'لكمة يسرى', 'combat', 0.74, false),
    makeClip(char, 'kickR', 'ركلة يمنى', 'combat', 0.88, false),
    makeClip(char, 'kickL', 'ركلة يسرى', 'combat', 0.88, false),
    makeClip(char, 'block', 'الدفاع والصد (F)', 'combat', idleDur, true),

    // Locomotion Injuries & Airborne
    makeClip(char, 'limpL', 'العرج (إصابة الساق اليسرى)', 'move', limpDur, true),
    makeClip(char, 'limpR', 'العرج (إصابة الساق اليمنى)', 'move', limpDur, true),
    makeClip(char, 'tripping', 'التعثر والسقوط (بلا ذراعين)', 'move', 1.85, false),
    makeClip(char, 'freefall', 'السقوط الحر', 'move', 1.5, true),
    makeClip(char, 'freefall_dive', 'السقوط الحر السريع (انقضاض)', 'move', 1.4, true),

    // Abilities
    makeClip(char, 'roar', char === 'female' ? 'الصرخة' : 'الزئير', 'ability', 3.45, false),

    // Limb-loss Crawl (complete hierarchy with exact 2*PI / rate periods)
    makeClip(char, 'crawl_normal', 'الزحف العادي (فقدان الساقين)', 'crawl', 1.45, true),
    makeClip(char, 'crawl_oneArm', 'الزحف بذراع واحدة', 'crawl', 2.33, true),
    makeClip(char, 'crawl_stumpWalk', 'الزحف على المرفقين (فقدان الساعدين)', 'crawl', 2.91, true),
    makeClip(char, 'crawl_inchworm', 'زحف الدودة (بلا ذراعين — الفخذ فقط)', 'crawl', 3.49, true),
    makeClip(char, 'crawl_chest', 'الزحف على الصدر (فقدان أسفل الجذع)', 'crawl', 3.49, true),
    makeClip(char, 'crawl_immobile', 'السقوط بلا حراك (فقدان الأطراف)', 'crawl', idleDur, true),

    // States & Lifecycle
    makeClip(char, 'formation', 'التشكل (عظم ← عضل ← جلد)', 'state', 2.6, false),
    makeClip(char, 'kneel_exit', 'الركوع وفتح القفا (G)', 'state', 1.8, false),
    makeClip(char, 'stand_hold', 'الوقوف ممسكاً بعد الخروج', 'state', 2.4, true),
    makeClip(char, 'legCaught', 'إمساك الساق', 'state', 1.2, false),
    makeClip(char, 'legBuckle', 'تحطم الساقين عند الهبوط', 'state', 1.4, false),
    makeClip(char, 'death', 'الموت والركوع', 'state', 2.4, false),
    makeClip(char, 'decompose', 'التحلل إلى عظام', 'state', 3.2, false),
  ];
}

export function createDefaultAnimationLibrary(): CustomAnimClip[] {
  const attackClips: CustomAnimClip[] = [
    ...buildCommonTitanCatalog('attack'),
    makeClip('attack', 'hardening', 'التصلب الماسي (T)', 'ability', 1.6, false),
    makeClip('attack', 'bullRush', 'الاندفاع العنيف (Bull Rush)', 'ability', 3.0, false),
    makeClip('attack', 'tackleMount', 'الإسقاط والتثبيت', 'ability', 1.6, false),
    makeClip('attack', 'pinnedDown', 'مثبت على الأرض', 'state', 1.5, true),
    makeClip('attack', 'shoveOff', 'دفع الخصم من الأسفل', 'ability', 1.1, false),
    makeClip('attack', 'shovedOff', 'مدفوع للخلف', 'state', 0.9, false),
    makeClip('attack', 'freeze', 'التجميد الكامل (Z)', 'ability', 2.2, false),
  ];

  const femaleClips: CustomAnimClip[] = [
    ...buildCommonTitanCatalog('female'),
    makeClip('female', 'hardening', 'التصلب الماسي (T)', 'ability', 1.6, false),
    makeClip('female', 'roarIntense', 'الصرخة القصوى (تمزق الفم)', 'ability', 3.45, false),
    makeClip('female', 'highKick', 'ركلة مواي تاي الدوارة', 'ability', 2.05, false),
    makeClip('female', 'freeze', 'التجميد الكامل (Z)', 'ability', 2.2, false),
  ];

  const armoredClips: CustomAnimClip[] = [
    ...buildCommonTitanCatalog('armored'),
    makeClip('armored', 'armoredCharge', 'هجوم المدرّع (Z)', 'ability', 0.56, true),
    makeClip('armored', 'armoredSlam', 'ضربة الأرض المزدوجة', 'combat', 1.45, false),
    makeClip('armored', 'armoredArmSlamR', 'سحق الذراع اليمنى', 'combat', 1.35, false),
    makeClip('armored', 'armoredArmSlamL', 'سحق الذراع اليسرى', 'combat', 1.35, false),
  ];

  const humanClips: CustomAnimClip[] = [
    makeClip('human', 'idle', 'الوقوف (Idle)', 'move', 2.86, true),
    makeClip('human', 'walk', 'المشي', 'move', 0.92, true),
    makeClip('human', 'run', 'الركض', 'move', 0.53, true),
    makeClip('human', 'jump', 'القفز', 'move', 0.9, false),
    makeClip('human', 'odmFly', 'الطيران بالخطاف (ODM)', 'move', 1.2, true),
    makeClip('human', 'megadash', 'الاندفاع الفائق (Mega Dash)', 'move', 1.0, true),
    makeClip('human', 'hop', 'القفز بساق واحدة', 'move', 0.77, true),
    makeClip('human', 'freefall', 'السقوط الحر', 'move', 1.4, true),
    makeClip('human', 'freefall_dive', 'السقوط الحر السريع (انقضاض)', 'move', 1.4, true),
    makeClip('human', 'slide', 'التزحلق الأرضي', 'move', 1.0, true),
    makeClip('human', 'ground1', 'الضربة الأولى', 'combat', 0.45, false),
    makeClip('human', 'ground2', 'الضربة الثانية', 'combat', 0.45, false),
    makeClip('human', 'ground3', 'الضربة الثالثة (المزدوجة)', 'combat', 0.85, false),
    makeClip('human', 'airHorizLR', 'ضربة هوائية (يسار ← يمين)', 'combat', 1.0, false),
    makeClip('human', 'airHorizRL', 'ضربة هوائية (يمين ← يسار)', 'combat', 1.0, false),
    makeClip('human', 'airVert', 'ضربة هوائية عمودية', 'combat', 1.0, false),
    makeClip('human', 'slideSpinLR', 'ضربة دائرية بالانزلاق (L)', 'combat', 1.0, false),
    makeClip('human', 'slideSpinRL', 'ضربة دائرية بالانزلاق (R)', 'combat', 1.0, false),
    makeClip('human', 'reload', 'إعادة تعبئة الشفرات', 'ability', 0.9, false),
    makeClip('human', 'ejectBlade', 'رمي الشفرة المستهلكة', 'ability', 0.65, false),
    makeClip('human', 'spearAim', 'التصويب برمح الرعد', 'ability', 1.2, true),
    makeClip('human', 'spearFire', 'إطلاق رمح الرعد (ارتداد)', 'ability', 0.7, false),
    makeClip('human', 'bite', 'عض اليد (التحول)', 'ability', 1.2, false),
    makeClip('human', 'pilotPeek', 'الاطلالة من قفا العملاق (G)', 'state', 1.6, true),
    makeClip('human', 'pilotEmerge', 'الخروج من قفا العملاق', 'state', 1.4, false),
    makeClip('human', 'crawl', 'الزحف (مصاب)', 'crawl', 1.21, true),
    makeClip('human', 'crawl_fatal', 'الزحف الحرج (فقدان أسفل الجذع)', 'crawl', 1.21, true),
    makeClip('human', 'death', 'الموت', 'state', 1.6, false),
  ];

  return [...attackClips, ...femaleClips, ...armoredClips, ...humanClips];
}
