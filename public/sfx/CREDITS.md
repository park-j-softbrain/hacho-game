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
| drumroll.mp3 | buzz roll.wav | bigjoedrummer | https://freesound.org/people/bigjoedrummer/sounds/77305 |
| needle_sweep.mp3 | Wheel Spin Click Slow Down.wav | pooky1 | https://freesound.org/people/pooky1/sounds/398235 |
| correct.mp3 | Correct.wav | bwg2020 | https://freesound.org/people/bwg2020/sounds/456161 |
| hp_low.mp3 | Bleeper 1 | magnuswaker | https://freesound.org/people/magnuswaker/sounds/522162 |
| fanfare.mp3 | Tada Fanfare A | plasterbrain | https://freesound.org/people/plasterbrain/sounds/397355 |
| hp_down.mp3 | High Score Fill - Descending Fastest | TheAtomicBrain | https://freesound.org/people/TheAtomicBrain/sounds/194181 |
| fanfare_first.mp3 | Tada Fanfare A, played twice and pitched up (+4, then +9 semitones) with an echo | plasterbrain | https://freesound.org/people/plasterbrain/sounds/397355 |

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
| sp_title.mp3 | 特別賞 1: a harp glissando, a celesta note per letter, a bell, a harp pair with the prize |
| sp_question.mp3 | 特別賞 2: a swish and harp chord for the card, bells for the 正解 |
| sp_drum.mp3 | 特別賞 3: a timpani roll and climbing celesta over 3.8 s |
| sp_win.mp3 | 特別賞, the winner: timpani, cymbal and brass, then bells and a celesta run under the name |
| miss.mp3 | a reveal where no table came within 5 points (replaced incorrect.mp3) |
