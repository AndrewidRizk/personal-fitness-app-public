// Exercise images from free-exercise-db (raw.githubusercontent.com — CORS-friendly, no API key)
const BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises'
const img = (folder) => `${BASE}/${folder}/0.jpg`

export const MUSCLE_GROUPS = [
  'All',
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Core',
  'Cardio',
]

export const DEFAULT_EXERCISES = [
  // ── CHEST ──────────────────────────────────────────────────────────────────
  { name: 'Bench Press',              muscle: 'Chest',      equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Bench_Press_-_Medium_Grip') },
  { name: 'Incline Bench Press',      muscle: 'Chest',      equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Incline_Bench_Press_-_Medium_Grip') },
  { name: 'Decline Bench Press',      muscle: 'Chest',      equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Decline_Barbell_Bench_Press') },
  { name: 'Dumbbell Fly',             muscle: 'Chest',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Dumbbell_Flyes') },
  { name: 'Incline Dumbbell Press',   muscle: 'Chest',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Incline_Dumbbell_Press') },
  { name: 'Cable Fly',                muscle: 'Chest',      equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Cable_Crossover'), presetLabels: ['High to Low', 'Low to High', 'Mid', 'Single Arm'] },
  { name: 'Chest Dip',                muscle: 'Chest',      equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Dips_-_Chest_Version') },
  { name: 'Push-ups',                 muscle: 'Chest',      equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Pushups') },
  { name: 'Machine Chest Press',      muscle: 'Chest',      equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Machine_Bench_Press') },
  { name: 'Dumbbell Bench Press',     muscle: 'Chest',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Dumbbell_Bench_Press') },
  { name: 'Incline Dumbbell Fly',     muscle: 'Chest',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Incline_Dumbbell_Flyes') },
  { name: 'Pec Deck',                 muscle: 'Chest',      equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Pec_Deck_Fly') },

  // ── BACK ───────────────────────────────────────────────────────────────────
  { name: 'Deadlift',                 muscle: 'Back',       equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Deadlift'), presetLabels: ['Conventional', 'Sumo', 'Trap Bar', 'Paused'] },
  { name: 'Barbell Row',              muscle: 'Back',       equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Bent_Over_Barbell_Row') },
  { name: 'T-Bar Row',                muscle: 'Back',       equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('T-Bar_Row_with_Handle') },
  { name: 'Cable Row',                muscle: 'Back',       equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Seated_Cable_Rows'), presetLabels: ['Wide Grip', 'Close Grip', 'Neutral Grip', 'V-Handle', 'Single Arm', 'Rope'] },
  { name: 'Lat Pulldown',             muscle: 'Back',       equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Wide-Grip_Lat_Pulldown'), presetLabels: ['Wide Grip', 'Close Grip', 'Neutral Grip', 'Reverse Grip', 'Single Arm', 'V-Bar'] },
  { name: 'Straight-Arm Pulldown',    muscle: 'Back',       equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Straight-Arm_Pulldown') },
  { name: 'Pull-ups',                 muscle: 'Back',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Pullups'), presetLabels: ['Wide Grip', 'Close Grip', 'Neutral Grip', 'Weighted'] },
  { name: 'Chin-ups',                 muscle: 'Back',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Chin-Up'), presetLabels: ['Weighted', 'Assisted', 'Close Grip'] },
  { name: 'Dumbbell Row',             muscle: 'Back',       equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('One-Arm_Dumbbell_Row') },
  { name: 'Machine Row',              muscle: 'Back',       equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Seated_Cable_Rows') },
  { name: 'Good Morning',             muscle: 'Back',       equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Good_Morning') },
  { name: 'Hyperextension',           muscle: 'Back',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Hyperextensions_with_No_Equipment') },
  { name: 'Rack Pull',                muscle: 'Back',       equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Rack_Pulls_with_Bands') },

  // ── SHOULDERS ──────────────────────────────────────────────────────────────
  { name: 'Overhead Press',           muscle: 'Shoulders',  equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Shoulder_Press') },
  { name: 'Dumbbell Shoulder Press',  muscle: 'Shoulders',  equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Dumbbell_Shoulder_Press') },
  { name: 'Arnold Press',             muscle: 'Shoulders',  equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Arnold_Dumbbell_Press') },
  { name: 'Lateral Raise',            muscle: 'Shoulders',  equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Side_Lateral_Raise') },
  { name: 'Front Raise',              muscle: 'Shoulders',  equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Front_Dumbbell_Raise') },
  { name: 'Face Pull',                muscle: 'Shoulders',  equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Face_Pull'), presetLabels: ['Rope', 'High Pulley', 'Mid Pulley'] },
  { name: 'Cable Lateral Raise',      muscle: 'Shoulders',  equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Side_Lateral_Raise') },
  { name: 'Reverse Fly',              muscle: 'Shoulders',  equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Reverse_Flyes') },
  { name: 'Machine Shoulder Press',   muscle: 'Shoulders',  equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Dumbbell_Shoulder_Press') },
  { name: 'Upright Row',              muscle: 'Shoulders',  equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Upright_Row') },
  { name: 'Seated Dumbbell Front Raise', muscle: 'Shoulders', equipment: 'dumbbell', defaultMode: 'direct',  gifUrl: img('Seated_Dumbbell_Palms_In_Alternate_Front_Raise') },
  // Rotator cuff — cable
  { name: 'Cable External Rotation',  muscle: 'Shoulders',  equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Face_Pull') },
  { name: 'Cable Internal Rotation',  muscle: 'Shoulders',  equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Face_Pull') },
  { name: 'Cable Low-to-High Rotation', muscle: 'Shoulders', equipment: 'cable',     defaultMode: 'machine', gifUrl: img('Face_Pull') },
  { name: 'Cable High-to-Low Rotation', muscle: 'Shoulders', equipment: 'cable',     defaultMode: 'machine', gifUrl: img('Face_Pull') },
  // Rotator cuff — band / VWT
  { name: 'Band External Rotation',   muscle: 'Shoulders',  equipment: 'other',      defaultMode: 'direct',  gifUrl: img('Reverse_Flyes') },
  { name: 'Band Internal Rotation',   muscle: 'Shoulders',  equipment: 'other',      defaultMode: 'direct',  gifUrl: img('Reverse_Flyes') },
  { name: 'Band Pull-Apart',          muscle: 'Shoulders',  equipment: 'other',      defaultMode: 'direct',  gifUrl: img('Reverse_Flyes') },
  { name: 'Band Dislocate',           muscle: 'Shoulders',  equipment: 'other',      defaultMode: 'direct',  gifUrl: img('Reverse_Flyes') },

  // ── BICEPS ─────────────────────────────────────────────────────────────────
  { name: 'Barbell Curl',             muscle: 'Biceps',     equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Curl'), presetLabels: ['Wide Grip', 'Close Grip', 'EZ-Bar', 'Reverse Grip'] },
  { name: 'Bicep Curl',               muscle: 'Biceps',     equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Dumbbell_Bicep_Curl') },
  { name: 'Hammer Curl',              muscle: 'Biceps',     equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Hammer_Curls') },
  { name: 'Incline Dumbbell Curl',    muscle: 'Biceps',     equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Incline_Dumbbell_Curl') },
  { name: 'Concentration Curl',       muscle: 'Biceps',     equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Concentration_Curls') },
  { name: 'Cable Curl',               muscle: 'Biceps',     equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Standing_Biceps_Cable_Curl'), presetLabels: ['Straight Bar', 'EZ-Bar', 'Rope', 'Single Arm'] },
  { name: 'Preacher Curl',            muscle: 'Biceps',     equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Preacher_Curl') },
  { name: 'EZ-Bar Curl',              muscle: 'Biceps',     equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('EZ-Bar_Curl') },
  { name: 'Zottman Curl',             muscle: 'Biceps',     equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Zottman_Curl') },
  { name: 'Spider Curl',              muscle: 'Biceps',     equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Dumbbell_Bicep_Curl') },

  // ── TRICEPS ────────────────────────────────────────────────────────────────
  { name: 'Close-Grip Bench Press',   muscle: 'Triceps',    equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Close-Grip_Barbell_Bench_Press') },
  { name: 'Skull Crusher',            muscle: 'Triceps',    equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('EZ-Bar_Skullcrusher') },
  { name: 'Tricep Pushdown',          muscle: 'Triceps',    equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Triceps_Pushdown'), presetLabels: ['Rope', 'Straight Bar', 'V-Bar', 'EZ-Bar', 'Single Arm', 'Reverse Grip'] },
  { name: 'Overhead Tricep Extension',muscle: 'Triceps',    equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Triceps_Overhead_Extension_with_Rope'), presetLabels: ['Rope', 'EZ-Bar', 'Dumbbell', 'Single Arm', 'Cable'] },
  { name: 'Dips',                     muscle: 'Triceps',    equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Dips_-_Triceps_Version'), presetLabels: ['Weighted', 'Assisted', 'Ring'] },
  { name: 'Tricep Kickback',          muscle: 'Triceps',    equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Tricep_Dumbbell_Kickback') },
  { name: 'Bench Dips',               muscle: 'Triceps',    equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Bench_Dips') },
  { name: 'Tricep Rope Pushdown',     muscle: 'Triceps',    equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Triceps_Pushdown_-_Rope_Attachment') },
  { name: 'Diamond Push-ups',         muscle: 'Triceps',    equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Push-Ups_-_Close_Triceps_Position') },

  // ── QUADS ──────────────────────────────────────────────────────────────────
  { name: 'Squat',                    muscle: 'Quads',      equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Squat'), presetLabels: ['High Bar', 'Low Bar', 'Paused', 'Wide Stance'] },
  { name: 'Front Squat',              muscle: 'Quads',      equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Front_Barbell_Squat') },
  { name: 'Hack Squat',               muscle: 'Quads',      equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Barbell_Hack_Squat') },
  { name: 'Leg Press',                muscle: 'Quads',      equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Leg_Press'), presetLabels: ['Narrow Stance', 'Wide Stance', 'High Feet', 'Low Feet', 'Single Leg'] },
  { name: 'Leg Extension',            muscle: 'Quads',      equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Leg_Extensions') },
  { name: 'Walking Lunge',            muscle: 'Quads',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Barbell_Walking_Lunge') },
  { name: 'Bulgarian Split Squat',    muscle: 'Quads',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Split_Squat_with_Dumbbells') },
  { name: 'Goblet Squat',             muscle: 'Quads',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Goblet_Squat') },
  { name: 'Dumbbell Lunge',           muscle: 'Quads',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Dumbbell_Lunge') },
  { name: 'Smith Machine Squat',      muscle: 'Quads',      equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Smith_Machine_Squat') },
  { name: 'Step-ups',                 muscle: 'Quads',      equipment: 'dumbbell',   defaultMode: 'direct',  gifUrl: img('Dumbbell_Step_Ups') },

  // ── HAMSTRINGS ─────────────────────────────────────────────────────────────
  { name: 'Romanian Deadlift',        muscle: 'Hamstrings', equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Romanian_Deadlift') },
  { name: 'Stiff-Leg Deadlift',       muscle: 'Hamstrings', equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Romanian_Deadlift') },
  { name: 'Leg Curl',                 muscle: 'Hamstrings', equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Lying_Leg_Curls'), presetLabels: ['Lying', 'Seated', 'Single Leg'] },
  { name: 'Seated Leg Curl',          muscle: 'Hamstrings', equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Seated_Leg_Curl') },
  { name: 'Nordic Hamstring Curl',    muscle: 'Hamstrings', equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Lying_Leg_Curls') },
  { name: 'Glute-Ham Raise',          muscle: 'Hamstrings', equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Lying_Leg_Curls') },

  // ── GLUTES ─────────────────────────────────────────────────────────────────
  { name: 'Hip Thrust',               muscle: 'Glutes',     equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Barbell_Hip_Thrust') },
  { name: 'Glute Bridge',             muscle: 'Glutes',     equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Barbell_Glute_Bridge') },
  { name: 'Cable Kickback',           muscle: 'Glutes',     equipment: 'cable',      defaultMode: 'machine', gifUrl: img('Cable_Hip_Adduction') },
  { name: 'Sumo Deadlift',            muscle: 'Glutes',     equipment: 'barbell',    defaultMode: 'barbell', gifUrl: img('Sumo_Deadlift') },
  { name: 'Donkey Kick',              muscle: 'Glutes',     equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Barbell_Glute_Bridge') },

  // ── CALVES ─────────────────────────────────────────────────────────────────
  { name: 'Calf Raise',               muscle: 'Calves',     equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Standing_Barbell_Calf_Raise'), presetLabels: ['Toes In', 'Toes Out', 'Toes Straight', 'Single Leg'] },
  { name: 'Seated Calf Raise',        muscle: 'Calves',     equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Seated_Calf_Raise') },
  { name: 'Donkey Calf Raise',        muscle: 'Calves',     equipment: 'machine',    defaultMode: 'machine', gifUrl: img('Standing_Barbell_Calf_Raise') },

  // ── CORE ───────────────────────────────────────────────────────────────────
  { name: 'Plank',                    muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Plank') },
  { name: 'Side Plank',               muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Plank') },
  { name: 'Crunch',                   muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Sit-Up') },
  { name: 'Reverse Crunch',           muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Sit-Up') },
  { name: 'Sit-ups',                  muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Sit-Up') },
  { name: 'Bicycle Crunch',           muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Air_Bike') },
  { name: 'Leg Raise',                muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Hanging_Leg_Raise') },
  { name: 'Hanging Leg Raise',        muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Hanging_Leg_Raise') },
  { name: 'Hanging Knee Raise',       muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Hanging_Leg_Raise') },
  { name: 'Flutter Kicks',            muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Sit-Up') },
  { name: 'Scissor Kicks',            muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Sit-Up') },
  { name: 'Toe Touches',              muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Sit-Up') },
  { name: 'Mountain Climbers',        muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Plank') },
  { name: 'V-Up',                     muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Sit-Up') },
  { name: 'Hollow Body Hold',         muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Plank') },
  { name: 'Dead Bug',                 muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Plank') },
  { name: 'Ab Wheel',                 muscle: 'Core',       equipment: 'other',      defaultMode: 'bodyweight', gifUrl: img('Ab_Roller') },
  { name: 'Cable Crunch',             muscle: 'Core',       equipment: 'cable',      defaultMode: 'machine',    gifUrl: img('Cable_Crunch') },
  { name: 'Cable Woodchop',           muscle: 'Core',       equipment: 'cable',      defaultMode: 'machine',    gifUrl: img('Cable_Crunch') },
  { name: 'Pallof Press',             muscle: 'Core',       equipment: 'cable',      defaultMode: 'machine',    gifUrl: img('Cable_Crunch') },
  { name: 'Dumbbell Side Bend',       muscle: 'Core',       equipment: 'dumbbell',   defaultMode: 'direct',     gifUrl: img('Russian_Twist') },
  { name: 'Russian Twist',            muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Russian_Twist') },
  { name: 'Weighted Russian Twist',   muscle: 'Core',       equipment: 'dumbbell',   defaultMode: 'direct',     gifUrl: img('Russian_Twist') },
  { name: 'Landmine Rotation',        muscle: 'Core',       equipment: 'barbell',    defaultMode: 'barbell',    gifUrl: img('Barbell_Ab_Rollout') },
  { name: 'Dragon Flag',              muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Hanging_Leg_Raise') },
  { name: 'L-Sit',                    muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Plank') },
  { name: 'Toes to Bar',              muscle: 'Core',       equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Hanging_Leg_Raise') },
  { name: 'Decline Crunch',           muscle: 'Core',       equipment: 'machine',    defaultMode: 'bodyweight', gifUrl: img('Decline_Crunch') },
  { name: 'Weighted Crunch',          muscle: 'Core',       equipment: 'dumbbell',   defaultMode: 'direct',     gifUrl: img('Weighted_Crunches') },
  { name: 'Ab Machine Crunch',        muscle: 'Core',       equipment: 'machine',    defaultMode: 'machine',    gifUrl: img('Cable_Crunch') },

  // ── CARDIO / PLYOMETRICS ───────────────────────────────────────────────────
  { name: 'Jump Rope Intervals',      muscle: 'Cardio',     equipment: 'other',      defaultMode: 'bodyweight', gifUrl: img('Jump_Rope') },
  { name: 'Box Jump',                 muscle: 'Cardio',     equipment: 'other',      defaultMode: 'bodyweight', gifUrl: img('Box_Jump_(Multiple_Response)') },
  { name: 'Jump Squat',               muscle: 'Quads',      equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Squat_Jerk') },
  { name: 'Broad Jump',               muscle: 'Quads',      equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Squat_Jerk') },
  { name: 'Depth Drop to Vertical Jump', muscle: 'Quads',   equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Box_Jump_(Multiple_Response)') },
  { name: 'Med Ball Slam',            muscle: 'Core',       equipment: 'other',      defaultMode: 'direct',     gifUrl: img('Dumbbell_Power_Clean') },
  { name: 'Sprint Drills',            muscle: 'Cardio',     equipment: 'bodyweight', defaultMode: 'bodyweight', gifUrl: img('Run') },
  { name: 'Agility Ladder',           muscle: 'Cardio',     equipment: 'other',      defaultMode: 'bodyweight', gifUrl: img('Run') },
  { name: 'Rotational Med Ball Throw',muscle: 'Core',       equipment: 'other',      defaultMode: 'direct',     gifUrl: img('Russian_Twist') },
  { name: 'Med Ball Chest Pass',      muscle: 'Chest',      equipment: 'other',      defaultMode: 'direct',     gifUrl: img('Dumbbell_Power_Clean') },
]

// Default templates — editable via localStorage key 'workout_templates'
export const DEFAULT_WORKOUT_TEMPLATES = [
  {
    id: 'full-body-a',
    name: 'Full Body A',
    exercises: ['Squat', 'Bench Press', 'Barbell Row', 'Overhead Press', 'Romanian Deadlift'],
  },
  {
    id: 'full-body-b',
    name: 'Full Body B',
    exercises: ['Deadlift', 'Incline Bench Press', 'Pull-ups', 'Dumbbell Shoulder Press', 'Leg Press'],
  },
  {
    id: 'push-day',
    name: 'Push Day',
    exercises: ['Bench Press', 'Incline Bench Press', 'Overhead Press', 'Tricep Pushdown', 'Lateral Raise'],
  },
  {
    id: 'pull-day',
    name: 'Pull Day',
    exercises: ['Barbell Row', 'Lat Pulldown', 'Face Pull', 'Bicep Curl', 'Hammer Curl'],
  },
  {
    id: 'leg-day',
    name: 'Leg Day',
    exercises: ['Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Hip Thrust', 'Calf Raise'],
  },
  {
    id: 'upper-body',
    name: 'Upper Body',
    exercises: ['Bench Press', 'Barbell Row', 'Overhead Press', 'Lat Pulldown', 'Barbell Curl', 'Tricep Pushdown'],
  },
  {
    id: 'ppl-push',
    name: 'PPL Push',
    exercises: ['Bench Press', 'Overhead Press', 'Incline Dumbbell Press', 'Cable Fly', 'Lateral Raise', 'Skull Crusher'],
  },
  {
    id: 'ppl-pull',
    name: 'PPL Pull',
    exercises: ['Deadlift', 'Barbell Row', 'Lat Pulldown', 'Cable Row', 'Barbell Curl', 'Face Pull'],
  },
  {
    id: 'saturday-plyometrics',
    name: 'Saturday Plyometrics',
    exercises: [
      'Jump Rope Intervals',
      'Box Jump',
      'Jump Squat',
      'Broad Jump',
      'Depth Drop to Vertical Jump',
      'Med Ball Slam',
      'Sprint Drills',
      'Agility Ladder',
      'Rotational Med Ball Throw',
      'Med Ball Chest Pass',
    ],
  },
]

const TEMPLATES_KEY = 'workout_templates'

export function getWorkoutTemplates() {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  return DEFAULT_WORKOUT_TEMPLATES
}

export function saveWorkoutTemplates(templates) {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates))
}

// Keep old export for any legacy imports
export const WORKOUT_TEMPLATES = DEFAULT_WORKOUT_TEMPLATES
