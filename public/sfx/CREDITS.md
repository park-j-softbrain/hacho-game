# Sound effects

All files are CC0 (public domain), found through Openverse and hosted on Freesound.
They were trimmed, loudness-normalized and converted to mono MP3. No attribution
is required; the sources are listed here so they can be found again.

| File | Original | Creator | Source |
|---|---|---|---|
| question_start.mp3 | jingle1 | soneproject | https://freesound.org/people/soneproject/sounds/255100 |
| tick.mp3 | clock-tick-01.flac | pbimal | https://freesound.org/people/pbimal/sounds/534094 |
| time_up.mp3 | Desk Bell 1.wav | NicholasJudy567 | https://freesound.org/people/NicholasJudy567/sounds/672186 |
| submit.mp3 | UI Button Click | benzix2 | https://freesound.org/people/benzix2/sounds/467951 |
| join.mp3 | [UI Sound] Approval - High Pitched Bell Synth | GabFitzgerald | https://freesound.org/people/GabFitzgerald/sounds/625174 |
| needle_sweep.mp3 | Wheel Spin Click Slow Down.wav | pooky1 | https://freesound.org/people/pooky1/sounds/398235 |
| correct.mp3 | Correct.wav | bwg2020 | https://freesound.org/people/bwg2020/sounds/456161 |
| hp_low.mp3 | Bleeper 1 | magnuswaker | https://freesound.org/people/magnuswaker/sounds/522162 |
| hp_down.mp3 | High Score Fill - Descending Fastest | TheAtomicBrain | https://freesound.org/people/TheAtomicBrain/sounds/194181 |

## Made for this game

These are synthesized by `scripts/sfx/synth.js` (marimba, bell, swish and whistle
voices from plain oscillators and noise) and rendered to MP3 by
`node scripts/sfx/make-sfx.mjs`, which needs Google Chrome and ffmpeg. Change a
sound there and run the script again rather than editing the MP3.

| File | When it plays |
|---|---|
| howto_start.mp3 | あそびかた 1 appears |
| slide.mp3 | an あそびかた slide turns |
| howto_points.mp3 | あそびかた 3 shows its example points |
| kickoff.mp3 | 「ここから本番！」 appears |
| pittari_a.mp3 | EXCELLENT (the closest table within 1 point, not on the 正解): 「ジャ、ジャーン！」, sparkles, applause |
| pittari_b.mp3 | ぴったり (a needle on the 正解): a snare roll into 「ジャーン！」, sparkles, applause |
| gap_show.mp3 | 途中経過: a swish as the axis grows, a marimba patter as the dots land, a timpani roll into a gong and chord as the top band comes up |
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
| podium_up.mp3 | 表彰式: the lights coming back up before the next place |
| podium_roll.mp3 | 表彰式 3位・2位: a two-handed snare roll swelling over 2.5 s; loops 4–10 s until the admin stops it |
| podium_roll1.mp3 | 表彰式 1位: a closer, louder roll over a low chord with timpani thumps; loops 4.5–13.5 s |
| podium_hit3.mp3 | 3位 named: a hit and chord as the light lands, a celesta as the name comes up |
| podium_hit2.mp3 | 2位 named: 「タ・ターン」, bells |
| podium_hit1.mp3 | 1位 named: the dark, two heartbeats, a triplet as the lights return, the fanfare and applause |
| bot_fly.mp3 | 1位's mascot flies down: a whoosh and a harp run, a springy pop on landing, a celesta wand chime |
| miss.mp3 | a reveal where no table came within 5 points (replaced incorrect.mp3) |
| opening.mp3 | the opening film into あそびかた (stereo; made by `scripts/opening/score.js`, not synth.js) |
