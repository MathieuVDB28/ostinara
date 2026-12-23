-- Migration: parcours guides de niveau 2 et 3
--
-- Le contenu des parcours vit dans le code (src/lib/paths/catalog.ts). Ils
-- s'appuient sur des exercices systeme, retrouves par `system_key`
-- (migration 20261211) :
--   1. une cle pour 19 exercices systeme deja en base ;
--   2. 15 exercices systeme en plus, en francais, avec leur traduction
--      anglaise (migration 20261029).
-- Rejouable : une cle deja posee ou un exercice deja cree ne bouge pas.

-- 1. Les cles des exercices existants
UPDATE exercises e SET system_key = k.key
FROM (VALUES
  ('Changements accords ouverts', 'guitar-open-chords'),
  ('Changements barrés', 'guitar-barre-chords'),
  ('Strumming patterns', 'guitar-strumming'),
  ('Syncopes et ghost notes', 'guitar-funk-ghost'),
  ('Gamme majeure - 3 octaves', 'guitar-major-3-octaves'),
  ('Economy picking', 'guitar-economy-picking'),
  ('Arpèges sweep picking', 'guitar-sweep'),
  ('Gamme majeure sur deux octaves', 'bass-major-2-octaves'),
  ('Arpèges de triades et de septièmes', 'bass-arpeggios'),
  ('Walking bass sur un blues', 'bass-walking-blues'),
  ('Slap : pouce et pop', 'bass-slap'),
  ('Breaks d''un temps sur les toms', 'drums-tom-fills'),
  ('Indépendance : grosse caisse libre', 'drums-free-kick'),
  ('Flam et flam tap', 'drums-flam'),
  ('Groove shuffle', 'drums-shuffle'),
  ('Gammes majeures en cycle des quintes', 'keys-circle-of-fifths'),
  ('Renversements d''accords', 'keys-inversions'),
  ('II – V – I avec voicings sans fondamentale', 'keys-two-five-one'),
  ('Polyrythmie 3 contre 2', 'keys-three-two')
) AS k(name, key)
WHERE e.id = (
  SELECT id FROM exercises WHERE is_system AND name = k.name ORDER BY created_at LIMIT 1
)
AND e.system_key IS NULL;

-- 2. Les nouveaux exercices
INSERT INTO exercises (
  system_key, name, description, category, difficulty,
  starting_bpm, target_bpm, bpm_increment, time_signature,
  instructions, tips, duration_minutes, is_system, instruments, translations
)
SELECT v.system_key, v.name, v.description, v.category::exercise_category, v.difficulty::exercise_difficulty,
       v.starting_bpm, v.target_bpm, 5, '4/4',
       v.instructions, v.tips, 10, TRUE, v.instruments::instrument[], jsonb_build_object('en', v.en::jsonb)
FROM (VALUES
  -- Guitare
  ('guitar-palm-mute', 'Power chords en palm mute', 'Des croches serrées et étouffées : la rythmique rock de base.', 'rhythm', 'beginner', 60, 140,
   ARRAY['Power chord de La : index sur la corde de Mi grave en case 5, annulaire sur la corde de La en case 7', 'Pose la tranche de la main droite juste devant le chevalet', 'Croches régulières, tout en coups vers le bas', 'Enchaîne La, Do, Ré, La, une mesure chacun, puis relâche l''étouffement sur le temps 1'],
   ARRAY['Trop loin du chevalet, la note s''éteint complètement : avance ou recule jusqu''à garder la hauteur du son', 'Si l''avant-bras durcit, ralentis'],
   '{guitar}',
   '{"name": "Palm-muted power chords", "description": "Tight, muted eighth notes: the foundation of rock rhythm guitar.", "instructions": ["A power chord: index on the low E string at the 5th fret, ring finger on the A string at the 7th fret", "Rest the edge of your picking hand just in front of the bridge", "Steady eighth notes, all downstrokes", "Move through A, C, D, A, one bar each, then lift the mute on beat 1"], "tips": ["Too far from the bridge and the note dies completely: move until you can still hear the pitch", "If your forearm tightens up, slow down"]}'),

  ('guitar-penta-positions', 'Relier les cinq positions de la pentatonique', 'Parcourir tout le manche avec la gamme que tu connais déjà.', 'scales', 'intermediate', 60, 120,
   ARRAY['Pentatonique de La mineur : monte la position 1 (case 5) en croches', 'Sur la corde de Mi aiguë, glisse jusqu''à la position suivante', 'Redescends dans cette nouvelle position, puis glisse encore', 'Continue jusqu''à la cinquième, puis reviens en sens inverse'],
   ARRAY['Repère les La dans chaque position : ce sont tes points d''appui', 'Ajoute une position à la fois, quand les précédentes sont sûres'],
   '{guitar}',
   '{"name": "Connecting the five pentatonic positions", "description": "Cover the whole neck with the scale you already know.", "instructions": ["A minor pentatonic: go up position 1 (5th fret) in eighth notes", "On the high E string, slide into the next position", "Come back down in that new position, then slide again", "Carry on to the fifth one, then go back the other way"], "tips": ["Find the A notes in each position: they are your landmarks", "Add one position at a time, once the previous ones feel safe"]}'),

  ('guitar-chord-tones', 'Viser les notes de l''accord', 'Un solo qui suit la grille : la bonne note tombe sur le temps 1.', 'arpeggios', 'advanced', 60, 110,
   ARRAY['Grille La mineur, Fa, Do, Sol, une mesure par accord', 'Joue la fondamentale de chaque accord sur le temps 1', 'Puis la tierce : Do, La, Mi, Si', 'Remplis le reste de la mesure en croches avec la gamme, et vise la tierce suivante'],
   ARRAY['Chante la note visée avant de la jouer', 'Enregistre la grille ou lance-la en boucle pour entendre l''effet'],
   '{guitar}',
   '{"name": "Aiming for chord tones", "description": "A solo that follows the changes: the right note lands on beat 1.", "instructions": ["Progression: A minor, F, C, G, one bar per chord", "Play the root of each chord on beat 1", "Then the third: C, A, E, B", "Fill the rest of the bar with eighth notes from the scale, aiming for the next third"], "tips": ["Sing the target note before you play it", "Record the progression or loop it so you can hear the effect"]}'),

  -- Basse
  ('bass-chromatic-approach', 'Approches chromatiques', 'Arriver sur l''accord suivant par un demi-ton.', 'walking_bass', 'intermediate', 60, 120,
   ARRAY['Grille Do, La mineur, Ré mineur, Sol, une mesure par accord', 'En noires : la fondamentale sur les temps 1 à 3, et sur le 4 la note un demi-ton sous la fondamentale suivante', 'Recommence en arrivant par le demi-ton du dessus', 'Puis deux notes d''approche, sur les temps 3 et 4'],
   ARRAY['La note d''approche frotte, c''est voulu : ce qui compte, c''est d''arriver sur le 1', 'Garde la même longueur pour les quatre noires'],
   '{bass}',
   '{"name": "Chromatic approach notes", "description": "Reach the next chord from a half step away.", "instructions": ["Progression: C, A minor, D minor, G, one bar per chord", "In quarter notes: the root on beats 1 to 3, and on 4 the note a half step below the next root", "Do it again, coming from a half step above", "Then two approach notes, on beats 3 and 4"], "tips": ["The approach note clashes, and that is the point: what matters is landing on the 1", "Keep all four quarter notes the same length"]}'),

  ('bass-funk-syncopation', 'Lignes funk syncopées', 'Des doubles croches qui tombent à côté du temps, et un 1 bien posé.', 'grooves', 'advanced', 60, 110,
   ARRAY['Sur un seul accord de Mi 7, pose la fondamentale sur le temps 1', 'Compte les doubles croches et ajoute une note sur la dernière du temps 2', 'Ajoute ensuite une octave sur la deuxième double croche du temps 3', 'Boucle quatre mesures, puis invente une variante sur la quatrième'],
   ARRAY['Les silences font le groove : coupe les notes au lieu de les laisser traîner', 'La main droite garde le mouvement même quand elle ne joue pas'],
   '{bass}',
   '{"name": "Syncopated funk lines", "description": "Sixteenth notes that fall off the beat, and a solid 1.", "instructions": ["On a single E7 chord, plant the root on beat 1", "Count the sixteenth notes and add a note on the last one of beat 2", "Then add an octave on the second sixteenth note of beat 3", "Loop four bars, then make up a variation on the fourth"], "tips": ["The rests make the groove: cut the notes instead of letting them drag", "Keep your plucking hand moving even when it isn''t playing"]}'),

  ('bass-slap-sixteenths', 'Slap en doubles croches', 'Pouce, note étouffée et pop dans le même temps.', 'slap', 'advanced', 50, 100,
   ARRAY['Quatre doubles croches par temps : pouce, étouffé au pouce, pop sur l''octave, étouffé au pouce', 'Joue un temps, puis repose-toi un temps', 'Enchaîne deux temps, puis la mesure entière', 'Déplace le motif sur Mi, Sol et La'],
   ARRAY['Le mouvement vient du poignet qui tourne, pas du bras', 'Arrête-toi dès que le pouce se crispe ou fait mal'],
   '{bass}',
   '{"name": "Sixteenth-note slap", "description": "Thumb, muted note and pop within the same beat.", "instructions": ["Four sixteenth notes per beat: thumb, muted thumb, pop on the octave, muted thumb", "Play one beat, then rest for one beat", "String two beats together, then the whole bar", "Move the pattern to E, G and A"], "tips": ["The motion comes from the wrist turning, not the arm", "Stop as soon as your thumb tenses up or hurts"]}'),

  -- Batterie
  ('drums-ghost-notes', 'Ghost notes à la caisse claire', 'Des petites notes presque inaudibles entre les coups forts.', 'grooves', 'intermediate', 55, 110,
   ARRAY['Pars du groove rock de base : charleston en croches, caisse claire forte sur 2 et 4', 'Ajoute une note très douce à la main gauche juste après le temps 2', 'Puis une autre juste avant le temps 4', 'Boucle quatre mesures en gardant un gros écart entre notes fortes et notes douces'],
   ARRAY['Baguette à deux ou trois centimètres de la peau pour les notes douces', 'Si les coups sur 2 et 4 faiblissent, retire une note fantôme'],
   '{drums}',
   '{"name": "Snare ghost notes", "description": "Tiny, barely audible notes between the loud strokes.", "instructions": ["Start from the basic rock groove: eighth notes on the hi-hat, loud snare on 2 and 4", "Add a very soft left-hand note right after beat 2", "Then another one right before beat 4", "Loop four bars, keeping a wide gap between loud and soft notes"], "tips": ["Keep the stick about an inch from the head for the soft notes", "If your 2 and 4 get weaker, take a ghost note out"]}'),

  ('drums-sixteenth-hats', 'Charleston en doubles croches', 'Une main qui tient quatre notes par temps sans se crisper.', 'grooves', 'advanced', 55, 100,
   ARRAY['Main droite seule : quatre doubles croches par temps au charleston fermé', 'Accentue légèrement la première de chaque temps', 'Ajoute la caisse claire sur 2 et 4, puis la grosse caisse sur 1 et 3', 'Boucle quatre mesures, puis repose la main autant de temps'],
   ARRAY['Laisse rebondir la baguette, les doigts font le plus petit travail', 'Si le bras durcit, reviens dix BPM plus bas'],
   '{drums}',
   '{"name": "Sixteenth-note hi-hat", "description": "One hand holding four notes per beat without tensing up.", "instructions": ["Right hand alone: four sixteenth notes per beat on the closed hi-hat", "Lightly accent the first one of each beat", "Add the snare on 2 and 4, then the kick on 1 and 3", "Loop four bars, then rest the hand for just as long"], "tips": ["Let the stick bounce, with the fingers doing the small work", "If your arm stiffens, drop back ten BPM"]}'),

  ('drums-linear', 'Groove linéaire', 'Mains et pied à tour de rôle : jamais deux coups ensemble.', 'independence', 'advanced', 50, 100,
   ARRAY['Trois notes à la suite : main droite, main gauche, grosse caisse', 'En doubles croches sur deux temps : D G pied, D G pied, D pied', 'Main droite au charleston, main gauche à la caisse claire', 'Joue la première note de chaque groupe plus fort, puis boucle quatre mesures'],
   ARRAY['Écoute l''espacement : toutes les notes sont à égale distance', 'Chante le motif avant de le jouer'],
   '{drums}',
   '{"name": "Linear groove", "description": "Hands and foot take turns: never two strokes together.", "instructions": ["Three notes in a row: right hand, left hand, kick", "As sixteenth notes over two beats: R L kick, R L kick, R kick", "Right hand on the hi-hat, left hand on the snare", "Play the first note of each group louder, then loop four bars"], "tips": ["Listen to the spacing: every note is the same distance apart", "Sing the pattern before you play it"]}'),

  ('drums-triplet-fills', 'Breaks en triolets', 'Trois notes par temps, réparties entre les mains et le pied.', 'fills', 'advanced', 55, 110,
   ARRAY['Un triolet par temps : main droite, main gauche, grosse caisse', 'Joue trois mesures de groove, puis le break sur les deux derniers temps de la quatrième', 'Déplace la main droite sur le tom basse et la gauche sur le tom aigu', 'Allonge le break à la mesure entière et retombe sur le 1'],
   ARRAY['Passer des croches aux triolets sans bouger le tempo est le vrai exercice', 'Compte « 1 trip let » pendant le break'],
   '{drums}',
   '{"name": "Triplet fills", "description": "Three notes per beat, shared between the hands and the foot.", "instructions": ["One triplet per beat: right hand, left hand, kick", "Play three bars of groove, then the fill on the last two beats of the fourth", "Move the right hand to the floor tom and the left to the high tom", "Stretch the fill to the whole bar and land on the 1"], "tips": ["Going from eighth notes to triplets without shifting the tempo is the real exercise", "Count \"1 trip let\" during the fill"]}'),

  -- Clavier
  ('keys-broken-chords', 'Accords brisés à la main gauche', 'La basse d''Alberti : trois notes qui font vivre un accord.', 'independence', 'intermediate', 50, 110,
   ARRAY['Main gauche, accord de Do : Do, Sol, Mi, Sol en croches, doigts 5-1-3-1', 'Enchaîne Do, Fa, Sol, Do, une mesure par accord', 'Ajoute à droite une note tenue par mesure', 'Puis une mélodie simple en noires'],
   ARRAY['La main gauche reste plus douce que la mélodie', 'Le poignet tourne légèrement, les doigts ne frappent pas'],
   '{keys}',
   '{"name": "Left-hand broken chords", "description": "The Alberti bass: three notes that bring a chord to life.", "instructions": ["Left hand, C chord: C, G, E, G in eighth notes, fingers 5-1-3-1", "Move through C, F, G, C, one bar per chord", "Add one held note per bar in the right hand", "Then a simple melody in quarter notes"], "tips": ["Keep the left hand softer than the melody", "The wrist rocks slightly, the fingers don''t strike"]}'),

  ('keys-swing-comping', 'Accompagnement swing', 'Deux accords par mesure, placés là où ça balance.', 'rhythm', 'intermediate', 60, 130,
   ARRAY['Grille Ré m7, Sol 7, Do maj7, une mesure par accord (deux pour le dernier)', 'Main gauche : la fondamentale sur le temps 1', 'Main droite : l''accord sur le 1, puis sur le « et » du 2', 'Décale ensuite le motif : sur le « et » du 1 et sur le 3'],
   ARRAY['En swing, le « et » arrive un peu tard, comme la troisième note d''un triolet', 'Le deuxième accord est court : relâche tout de suite'],
   '{keys}',
   '{"name": "Swing comping", "description": "Two chords per bar, placed where it swings.", "instructions": ["Progression: Dm7, G7, Cmaj7, one bar per chord (two for the last one)", "Left hand: the root on beat 1", "Right hand: the chord on 1, then on the \"and\" of 2", "Then shift the pattern: on the \"and\" of 1 and on 3"], "tips": ["In swing, the \"and\" comes a little late, like the third note of a triplet", "The second chord is short: let go right away"]}'),

  ('keys-blues-scale', 'Gamme blues sur main gauche régulière', 'La main gauche tourne toute seule, la droite raconte.', 'scales', 'intermediate', 60, 120,
   ARRAY['Gamme blues de La à la main droite : La, Do, Ré, Mi bémol, Mi, Sol', 'Main gauche en noires : La et Mi ensemble, puis La et Fa dièse, en alternant', 'Mains ensemble : monte et descends la gamme en croches', 'Improvise deux mesures, laisse deux mesures de silence, recommence'],
   ARRAY['Le Mi bémol est une note de passage : ne t''y arrête pas', 'Peu de notes et des silences sonnent mieux qu''une gamme entière'],
   '{keys}',
   '{"name": "Blues scale over a steady left hand", "description": "The left hand runs by itself while the right one tells the story.", "instructions": ["A blues scale in the right hand: A, C, D, E flat, E, G", "Left hand in quarter notes: A and E together, then A and F sharp, alternating", "Hands together: go up and down the scale in eighth notes", "Improvise for two bars, leave two bars of silence, start again"], "tips": ["The E flat is a passing note: don''t stop on it", "A few notes and some silence sound better than a whole scale"]}'),

  -- Pour tous les instruments
  ('all-offbeats', 'Contretemps', 'Jouer uniquement entre les clics, sans se faire aspirer par eux.', 'rhythm', 'intermediate', 50, 120,
   ARRAY['Métronome à la noire, compte « 1 et 2 et 3 et 4 et »', 'Joue une seule note, uniquement sur les « et »', 'Tiens quatre mesures, puis reviens sur les temps pendant quatre mesures', 'Remplace la note seule par un accord, une gamme ou un groove'],
   ARRAY['Tape le temps du pied : la note tombe quand le pied est en haut', 'Si tu te retrouves sur le clic, arrête-toi et recompte'],
   '{}',
   '{"name": "Offbeats", "description": "Play only between the clicks, without getting pulled onto them.", "instructions": ["Metronome on quarter notes, count \"1 and 2 and 3 and 4 and\"", "Play a single note, only on the \"and\"", "Hold it for four bars, then go back to the beats for four bars", "Swap the single note for a chord, a scale or a groove"], "tips": ["Tap your foot on the beat: the note falls when your foot is up", "If you end up on the click, stop and count again"]}'),

  ('all-moving-accents', 'Accents déplacés', 'Quatre doubles croches par temps, et un accent qui change de place.', 'rhythm', 'advanced', 50, 110,
   ARRAY['Doubles croches régulières sur une seule note', 'Une mesure en accentuant la première de chaque temps', 'Puis une mesure sur la deuxième, une sur la troisième, une sur la quatrième', 'Boucle les quatre mesures sans t''arrêter'],
   ARRAY['Les notes non accentuées restent douces et égales', 'La deuxième et la quatrième font perdre le temps : garde le pied sur la noire'],
   '{}',
   '{"name": "Moving accents", "description": "Four sixteenth notes per beat, and an accent that keeps moving.", "instructions": ["Steady sixteenth notes on a single note", "One bar accenting the first of each beat", "Then one bar on the second, one on the third, one on the fourth", "Loop the four bars without stopping"], "tips": ["Keep the unaccented notes soft and even", "The second and fourth make you lose the beat: keep your foot on the quarter note"]}')
) AS v(system_key, name, description, category, difficulty, starting_bpm, target_bpm, instructions, tips, instruments, en)
WHERE NOT EXISTS (SELECT 1 FROM exercises e WHERE e.system_key = v.system_key);
