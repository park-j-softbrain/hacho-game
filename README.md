# 波長あわせゲーム

A Wavelength-style party game for a company event, in Japanese. Each table shares
one phone, and the table answers together by turning a needle on a half-circle
dial. A projector shows the question and the scores, and staff run the game from
an admin page.

| Page | Who | URL |
| --- | --- | --- |
| Table | one phone per table, opened from the printed QR card | `/t/<table>/<token>` |
| Projector | the big screen | `/screen3d` (in 2D, as a spare: `/screen`) |
| Admin | staff (password) | `/admin` |
| QR cards | staff, for printing | `/admin/qr` |

## Opening: あそびかた, then a practice question

Before Q1, the admin presses **あそびかたを始める**. Four slides walk through a fixed example
(富士山, 0–5,000m) on the projector, and each phone gets a needle to try that sends nothing.
**次へ** moves the projector and every phone together.
On the projector each slide acts out its step with sound: the dial draws itself, a table turns the
needle and sends it (回答済み), the 正解 sweeps in and the points count up, and a 10-second clock
runs out to 時間切れ！ while the slide's rules light one by one.

The last slide starts the practice question: any question whose カテゴリ is 「練習問題」 on
import, or whose 練習問題 box is ticked on the admin page. It plays like any other question and
each table sees its miss and place, but it never counts: it is left out of the totals, the
healthbars, the score chart, the question numbers (Q1 is the first counted question) and the
final ranking. After its reveal, **本番をはじめる** shows a 「ここから本番！」 card, then Q1.
Without a practice question, the slides lead straight to that card.

## How a round goes

1. The admin presses **▶ Qn を出題**. The question and the timer appear on the projector and on every phone.
2. Tables turn the needle and press **この位置で回答する**. They can press **修正する** until time runs out. If a table never presses it, the needle's last position counts. A table that never touched the needle has no answer, and scores the worst miss possible for that question (the farther of 0 and 100 from the answer), so skipping never beats guessing.
3. When time is up (or the admin presses **締め切る**), the projector shows every table's needle, but not the answer.
4. **正解を発表** shows the answer, and each table's miss: the distance between its answer and the answer, on the 0–100 scale. The projector lists the three closest places; each phone shows its own miss and its place for the question. The rule is `pointsFor` in `shared/game.ts`.
5. **スコアを表示** shows the ranking on each phone and, on the projector, a bar graph of every table's total miss. **The lowest total wins.**
   - one block per question
   - the latest question's miss in pink
   - ▲/▼ for how far each table moved since the previous question

The answer is never sent to a phone or to the projector before the reveal. The
server builds a separate view for each kind of page.

## 表彰式 (the final results)

The admin page reveals 3位, 2位, then 1位, two presses each. The first press dims the projector and starts
a drumroll, with spotlights swinging over the podium; it keeps going until **ドラムロールを止める**, so the
host can stretch it as long as the room wants. Then the lights land on the step and the table is named.
The lights stay there until the next place, which first brings the room back up for a moment. 1位's roll
stops into the dark, then the fanfare. The phones show their place only once 1位 is named.

## 特別賞 (one question, its own prize)

One question can be the 特別賞 question: ☆ 特別賞の問題にする on its card in 問題一覧 (any dial
question, not the practice one; it can be moved to another question or dropped at any time, even after
it was played). It counts like any other question. After 1位 in the finale, the admin page shows
**特別賞を発表**, pressed three times: the 特別賞 title with the prize, the question and its 正解, then a
drumroll that runs until ドラムロールを止める, and the closest table. The prize line is 特別賞の賞品 in 設定.

The closest table is decided by its needle's miss in the question's units (not the rounded points). The
特別賞 goes to one table only: when the closest are tied, the admin page says so and won't announce the
winner until a ± next to a tied table moves its miss for the 特別賞 (the totals don't change).
A new spreadsheet import clears the mark, so set it again after importing.

## BGM

Put the songs in `public/bgm`; the admin page lists them in the order of their file names (`01 …`, `02 …`),
and **再生** plays them one after another, round and round. The folder is kept out of git, because this
repository is public, and the server gives the songs only to a browser logged in as the admin. After
changing the songs, run `npm run deploy` again (25 MB per file at most).

## 島耕作特別賞's pictures

`public/shima/title.jpeg` (16:9, him on the right) and `public/shima/call.jpeg` (3:4, him at the lower left)
are kept out of git, because this repository is public. Put them there before `npm run deploy`. The server
gives them only to a browser logged in as the admin, so open the projector in that same browser.

## Run it locally

```sh
npm install
npm run dev          # http://localhost:5173  (admin password: "dev", from .dev.vars)
npm test             # game-rule tests
npm run typecheck
npm run check:screen # projector layout at 8 window sizes (resets the local game; needs dev running and Chrome)
npm run check:phone  # phone layout at 8 phone sizes (same)
```

`npm run dev` also prints a `Network:` URL. Open the admin page and the QR page
through that URL to test with real phones on the same Wi-Fi.

## Deploy (Cloudflare, free plan)

```sh
npx wrangler login
npm run deploy                      # → https://hacho-game.<your-subdomain>.workers.dev
npx wrangler secret put ADMIN_KEY   # the admin password
```

To use a different URL, change `name` in `wrangler.jsonc` before the first deploy.
The free plan is plenty for one event.

Cloudflare waits up to 5 minutes, or until the game is idle, before the running
game picks up new server code. Pages that are open keep the old server until then.
To switch over right away (safe: the game state is saved), deploy with:

```sh
npm run build && npx wrangler deploy --durable-objects-code-update-mode immediate
```

## Before the event

1. Admin → 設定: set the title, the number of tables (23 by default; − / + until the first question starts, then locked until ゲームをリセット) and the answer time.
2. Admin → 問題一覧: add, edit and delete questions one at a time (＋問題を追加, 編集, 削除). The question on screen can't be changed while it is open. Changing the answer of a question that was already revealed scores it again. For many at once, use 問題の読み込み: paste your questions from a spreadsheet. With a header row (お題, 左, 右, 正解, 解説, 所要時間(秒), 配点, 針の刻み) the columns can come in any order and other columns (カテゴリ, ＃) are skipped; without one, use that order. Only お題, 左, 右 and 正解 are required.

   What kind of dial a question gets depends on its ends:
   - **Numbers** (`0m` / `5,000m`): the dial runs in that unit, and 正解 is written in it (`3776`). Years show without a comma (`2019年`). 針の刻み can be as fine as 1/1,000,000 of the range (`0日` / `50,000日` one day at a time). On the phone, tapping the number opens the keypad to type an exact value, and on a dial of more than 200 steps a ruler under the dial (one mark per step) is swiped left and right to fine-tune: slow swipes move a step per mark, fast ones go further, a flick coasts. ‹ › move one step per tap; held, they repeat and speed up (1 → 10 → 100 → 1,000 steps at a time, never more than 1/50 of the range per repeat). The dial sets it roughly, the ruler brings it close, ‹ › finish it.
   - **Dates** (`1950年1月1日` / `2000年12月31日`): the dial runs day by day, and 正解 is a date (`1983年4月15日`). Tapping the date on the phone opens its calendar. With ends like `1990年1月`, or 針の刻み `1月単位`, it runs month by month (正解 `2019年10月`); `1年単位` makes it a year dial.
   - **Colour codes** (`明るい赤 #FF9A9A` / `暗い赤 #4A0012`): a colour band, and 正解 is a colour (`#BC002D`).
   - **Words** (`甘口` / `激辛`): 0–100, and 正解 is a number on that scale. A survey average or the CEO's own answer makes a good target.
   - **Blank or `x`**: a free-input question. Tables type an answer; it is right if it contains 正解's word (`ホットケーキ`; several words with `/`). Width, case and katakana/hiragana don't matter. A right answer takes points off the table's total; a wrong or missing one changes nothing. With 配点 blank or `平均`, it takes off the average of every table's total at the moment of the reveal (never below 0); with a number, it takes off that number. The admin's question form has the same choice.

   A カテゴリ column is ignored except for one thing: a row whose カテゴリ contains 練習 (「練習問題」) becomes the practice question.

   配点 is a whole number of 1 or more (blank: 100). The miss scores `|正解 − 回答| × 配点 ÷ 範囲の幅`.
3. Open `/admin/qr` **on the deployed URL** and print one card per table.
   - The cards stay valid across resets.
   - They change only if the game's storage is wiped (for example, if you delete the Worker).
4. Rehearse with a few phones on the venue Wi-Fi, then press **ゲームをリセット**. This clears scores and team names, and keeps the questions, the settings and the QR cards. It also clears the send order (below), so save that first if you want it.

## Who sent first

While answers are open, the projector lines up the tables that have pressed 回答 in the order they sent (1着, 2着, …), with the rest below. A table that presses 修正する and sends again goes to the back. The server keeps each table's last send time with every revealed question:

- 回答状況 on the admin page shows each table's place and the seconds since the question opened.
- In 問題一覧, a played (済) question has 送信順を見る: every table that sent, in order, with its seconds, the clock time, its answer and its points.
- **全問の送信記録をCSVで保存** (under 問題一覧) saves all of that for every played question as one CSV file that opens in Excel.

Playing a question again replaces its send order, like its points.

## Sounds and ぴったり

The projector plays every sound (through the admin window until the projector is clicked; see "No sound" below). At a reveal, the sound depends on the closest table:

- a needle on the 正解: **ぴったり**, a banner across the screen, confetti and its own sound. When the 正解 falls between two steps of the dial, the nearest step either side counts.
- within 1 point but not on it: **EXCELLENT**, a stamp on the dial with rays, confetti and its own sound. A projector page opened after the reveal shows only the stamp, without the effect.
- within 5 points: a short horn call with sleigh bells.
- otherwise: slipping hooves and a thump into the snow, a joke for the room rather than a failure sound.

Free-input questions use the horn call when someone got it right and the slip when nobody did.

While 合計と順位を最後の結果発表まで隠す is on, 途中経過 shows how far the tables are behind the top (the lowest total) without saying which table is where: anonymous dots drop onto a line, then a wind-up toy brings up the top band, 「トップからXX点以内にYYチーム」. Bands are about a fifth of the top-to-last gap wide, rounded to 1/2/5/10/20/50/100 points, and a band with fewer than 3 tables joins the next, so no band singles out a table. Each phone shows the same chart with its own band marked instead (「あなたのテーブルはこの中」), so a table knows roughly where it stands but not its rank. あそびかた and 「ここから本番！」 have their own sounds; 「ここから本番！」 stamps in letter by letter with rays behind it. Each question opens with a big Qn (練習 for the practice question) before the dial draws itself; a projector page opened more than 2 seconds into a question skips that. In the lobby, a table that joins gets a 「〇〇 参加！」 line for a moment. The sounds made for this game are generated by `scripts/sfx/synth.js`; see `public/sfx/CREDITS.md`.

## If something goes wrong on the day

- **A phone sleeps or drops off Wi-Fi:** it reconnects by itself and gets back its table's answer, score and timer.
- **A network blocks the live connection** (some company web filters break WebSockets): the page notices and asks the server about once a second over normal HTTPS instead. Everything works; updates on that device can lag by up to a second. Other devices are not affected.
- **A phone dies:** scan the same table card with another phone.
- **Time runs out too early:** use **+15秒** while answers are open, or start the question again from 問題一覧. Playing a question again replaces its earlier points.
- **A page says アクセスが多すぎます:** the server's rate limits were hit (20 wrong passwords or QR codes from one address in a minute, or far more requests than the app sends). Wait a minute and reload. The limits are at the top of `worker/game.ts`.
- **No sound:** browsers keep a page silent until it has been clicked. The projector and the admin page can run as two windows of the same browser on one PC: once the admin window has been clicked, the projector's sounds play through it (the admin header shows a pink 「音を出すには、この画面を一度クリック」 until then). Clicking the projector window makes it play by itself instead. A projector on a different PC from the admin page needs its own click. 音オフ on the projector stays off in that browser until it is pressed again.
- **A score needs fixing:** use the **+1 / −1** buttons in スコア, or click the score and type the new total (Enter saves, Esc cancels). Team names can be changed there too.

## Look

The design is a two-ink risograph print: warm paper, pink and blue inks that blend to
purple, and dot-pattern shading. The colours are the variables at the top of
`src/style.css`. The fonts (Dela Gothic One, Zen Maru Gothic) come from Google Fonts
and load without blocking the page, so if Google is slow or blocked the system fonts are used.

The projector lays out on a 16:9 stage scaled to the window, so every window shape shows
the same layout. Text whose length depends on the questions or team names (the answer,
the prompt, names, numbers) shrinks to fit its box (`src/fit.ts`) instead of pushing the
layout apart. `npm run check:screen` drives every phase with long content and reports
anything that leaves the stage or overlaps.

On a phone, numbers and short labels never break across lines, and while answering
the question, the dial and the 回答 button fit on one screen: the prompt shrinks first,
the dial keeps at least a quarter of the screen. `npm run check:phone` checks this.

## Layout

- `shared/game.ts`: state, rules, scoring and the per-role views (pure functions, unit-tested)
- `shared/questions.ts`: the sample questions and the spreadsheet import/export
- `worker/game.ts`: a Durable Object that holds the event
  - keeps the game state in storage
  - holds the WebSocket connections, and answers `POST /api`, the HTTPS fallback for networks that break WebSockets
  - runs the answer timer as an alarm
  - signs the QR tokens
- `src/`: the Preact pages; each page loads as its own small chunk
