# Sound effects

These files are CC0 (public domain), found through Openverse and hosted on Freesound.
They were trimmed, loudness-normalized and converted to mono MP3. No attribution
is required; the sources are listed here so they can be found again.

| File | Original | Creator | Source |
|---|---|---|---|
| submit.mp3 | UI Button Click | benzix2 | https://freesound.org/people/benzix2/sounds/467951 |
| join.mp3 | [UI Sound] Approval - High Pitched Bell Synth | GabFitzgerald | https://freesound.org/people/GabFitzgerald/sounds/625174 |
| needle_sweep.mp3 | Wheel Spin Click Slow Down.wav | pooky1 | https://freesound.org/people/pooky1/sounds/398235 |

## Made for this game

These are synthesized by `scripts/sfx/synth.js` (marimba, bell, wood block,
xylophone, horn and other voices from plain oscillators and noise) and rendered to MP3 by
`node scripts/sfx/make-sfx.mjs`, which needs Google Chrome and ffmpeg. Change a
sound there and run the script again rather than editing the MP3.

| File | When it plays |
|---|---|
| howto_start.mp3 | あそびかた 1 appears |
| slide.mp3 | an あそびかた slide turns |
| howto_points.mp3 | あそびかた 3 shows its example points |
| question_start.mp3 | a question goes up: a wind-up toy into the number, again into the question |
| tick.mp3 | each of the last ten seconds: a finger snap |
| time_up.mp3 | time is up: a slap and sleigh bells dying away |
| correct.mp3 | the closest table came within 5 points: wood blocks, a horn call, sleigh bells |
| hp_down.mp3 | the healthbars drop: a xylophone running down |
| hp_low.mp3 | a table is nearly out of HP: a low toy horn, twice |
| kickoff.mp3 | 「ここから本番！」: a wood block climbs with the letters, then horns and sleigh bells |
| pittari_a.mp3 | EXCELLENT (the closest table within 1 point, not on the 正解): 「パ、パーン！」 on toy horns, a xylophone run, applause |
| pittari_b.mp3 | ぴったり (a needle on the 正解): galloping wood blocks into a horn call, sleigh bells, applause |
| gap_show.mp3 | 途中経過: a wind-up toy as the axis grows, a xylophone as the dots land, a longer wind-up into toy horns as the top band comes up |
| sp_lead.mp3 | 特別賞 0: a hush under 「…ですが、」, then timpani, cymbal and a brass sting with 「まだ終わりません！」 |
| sp_title.mp3 | 特別賞 1: a harp glissando, a celesta note per letter, a bell, a harp pair with the prize |
| sp_question.mp3 | 特別賞 2: a swish and harp chord for the card, bells for the 正解 |
| sp_win.mp3 | 特別賞, the winner: timpani, cymbal and brass, then bells and a celesta run under the name |
| shima_title.mp3 | 島耕作特別賞, the title: a whip and taiko into 「ドンッ!!」 on a dark orchestral stab, then a low rumble |
| shima_answer.mp3 | 島耕作特別賞, the question: taiko, then a stab as the 正解 lands |
| shima_roll.mp3 | 島耕作特別賞, the drumroll: a low rumble and a taiko figure; loops |
| shima_call.mp3 | 島耕作特別賞, the call-up: a sour stab, a clapper under his line, a big chord on the table's name |
| shima_baban.mp3 | 島耕作特別賞, 「ババーン！」: taiko pickups, a big chord and a gong |
| sp_roll.mp3 | 特別賞 3: a timpani roll and climbing celesta over 3.9 s, then a steady roll with a shimmer that loops (3.936–8.856 s) until the admin stops it |
| podium_down.mp3 | 表彰式: the room's lights going down |
| podium_roll.mp3 | 表彰式 3位・2位: a two-handed snare roll swelling over 2.5 s; loops 4–10 s until the admin stops it |
| podium_roll1.mp3 | 表彰式 1位: a closer, louder roll over a low chord with timpani thumps; loops 4.5–13.5 s |
| podium_hit3.mp3 | 3位 named: a hit and chord as the light lands, a celesta as the name comes up |
| podium_hit2.mp3 | 2位 named: 「タ・ターン」, bells |
| podium_hit1.mp3 | 1位 named: the dark, two heartbeats, a triplet as the lights return, the fanfare and applause |
| bot_fly.mp3 | 1位's mascot flies down: a whoosh and a harp run, a springy pop on landing, a celesta wand chime |
| miss.mp3 | a reveal where no table came within 5 points: slipping hooves, a slide, a thump into the snow |
| opening.mp3 | the opening film into あそびかた (stereo; made by `scripts/opening/score.js`, not synth.js) |
| r3_opening.mp3 | /screen3d, from the cabin through the forest to the lake (stereo). All r3_* files but r3_santa are made by `scripts/sfx/make-reveal3d.mjs`, not synth.js |
| r3_answer.mp3 | /screen3d, a table's answer comes in: a hop and a bell, played higher the more tables have answered |
| r3_tree.mp3 | /screen3d, 全問終了: the friends fly from the ice to the tree, a chime for each that hangs itself up |
| r3_home.mp3 | /screen3d, the friends fly back from the tree to the ice |
| r3_last | /screen3d and /screen: the last question goes up, in place of question_start, with 「最終問題」 |
| r3_go, r3_land, r3_trick, r3_spin, r3_down, r3_hello, r3_name, r3_name_b–e, r3_cheer, r3_aww, r3_grow, r3_wait, r3_pop, r3_crown, r3_hup, r3_snow, r3_skate | /screen3d, cued in `src/moves3d.ts` and `Screen3D.tsx`: see `Sfx` in `src/sound.ts` |

needle_sweep.mp3 is rebuilt from the clicks of the recording above (`scripts/sfx/needle_clicks.mp3`) by
`node scripts/sfx/make-needle.mjs`, which places them where the answer line passes equal angles
(`.target-sweep` in `src/style.css`), so changing one means changing the other.

## From soundeffectsfactory.com

r3_santa.mp3 (Santa's sleigh going by) is cut from "Sleigh Bells 90 BPM" by SoundEffectsFactory
(https://soundeffectsfactory.com/sounds/sound_1758402623355_sviewmbn6), free to use and change in games and at
events, without attribution. The original file may not be handed on, so only the finished sound is here;
`node scripts/sfx/make-santa.mjs <the recording>` makes it again.
