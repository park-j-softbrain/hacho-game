# The opening film

`public/opening/opening.mp4` (silent, 7.6 s), `public/opening/lobby.jpg` (its first frame, the projector
lobby's background) and `public/sfx/opening.mp3` (its sound) are made here, offline. Screen.tsx `Opening`
plays them when the host starts あそびかた from the lobby.

Picture: `scene.html` is a three.js scene with `renderAt(t)`. `shoot.mjs` serves this folder and renders frames
in headless Chrome on the GPU. It needs three.js next to it: `npm i --no-save three@0.170` here.

    node shoot.mjs 1920 frames --video 30
    ffmpeg -framerate 30 -i frames/f%04d.jpg -an -c:v libx264 -preset slow -b:v 11M -maxrate 14M -bufsize 22M \
      -pix_fmt yuv420p -movflags +faststart ../../public/opening/opening.mp4
    ffmpeg -i frames/f0000.jpg -q:v 3 ../../public/opening/lobby.jpg

Sound: `score.js` synthesizes it in an OfflineAudioContext (stereo, 11 s with the ring-out). It keeps away from
the game's own palette (no brass, timpani, cymbal, celesta or harp); the music box plays Shchedryk (Carol of
the Bells, Leontovych 1914, public domain), which is not in the BGM list.

    node render-score.mjs score.wav
    # bring it to −16 LUFS (measure with ffmpeg's ebur128), then
    ffmpeg -i score.wav -af "volume=<gain>dB,alimiter=limit=0.89:level=false" -ac 2 -ar 44100 -b:a 160k ../../public/sfx/opening.mp3
