import { type AdminMsg, AWARD_NAME, type Award, HOWTO_STEPS, SPECIAL_STEPS, type View } from "./game";

// The one next step of the whole show, for the demo's 「次へ」: every scene once, in the order of the day (the 途中経過 once,
// halfway). null: the ending is running, there is nothing after it.
export function nextStep(view: View): { label: string; msgs: AdminMsg[]; ending?: boolean } | null {
  const admin = view.admin!, qs = admin.questions, at = qs.findIndex((q) => q.id === view.qid), cur = qs[at];
  const next = qs.slice(at + 1).find((q) => !q.done) ?? qs.find((q) => !q.done && q.id !== view.qid), practice = qs.find((q) => q.practice && !q.done);
  const ask = (q: (typeof qs)[number]) => ({ label: q.practice ? "練習問題を出題" : `「${q.prompt.slice(0, 14)}${q.prompt.length > 14 ? "…" : ""}」を出題`, msgs: [{ t: "start", qid: q.id }] as AdminMsg[] });
  const onward = () => (next ? ask(next) : { label: "全問終了画面へ", msgs: [{ t: "finale" }] as AdminMsg[] });
  switch (view.phase) {
    case "lobby":
      return qs.some((q) => q.done) ? onward() : { label: "あそびかたを始める", msgs: [{ t: "howto", step: 1 }] };
    case "howto": {
      const step = view.howto ?? 1;
      if (step < HOWTO_STEPS) return { label: `あそびかた ${step + 1} / ${HOWTO_STEPS}`, msgs: [{ t: "howto", step: step + 1 }] };
      return practice ? ask(practice) : { label: "本番をはじめる", msgs: [{ t: "kickoff" }] };
    }
    case "open":
      return { label: "締め切る", msgs: [{ t: "close" }] };
    case "closed":
      return { label: "正解を発表", msgs: [{ t: "reveal" }] };
    case "reveal": {
      if (cur?.practice) return { label: "本番をはじめる", msgs: [{ t: "kickoff" }] };
      const real = qs.filter((q) => !q.practice), done = real.filter((q) => q.done).length;
      return next && done === Math.ceil(real.length / 2) ? { label: "途中経過を表示", msgs: [{ t: "scores" }] } : onward();
    }
    case "finale": {
      const f = view.finale!, left = f.places.length - f.shown;
      if (view.credits) return null;
      if (f.drumming) return { label: "ドラムロールを止めて発表", msgs: [{ t: "drumStop" }] };
      if (admin.gift && !admin.gift.shown) return { label: admin.gift.kind === "place" ? `${admin.gift.rank}位の賞品` : `${AWARD_NAME[admin.gift.kind]}の賞品`, msgs: [{ t: "gift" }] };
      const award = (kind: Award) => {
        const a = admin[kind];
        if (!a || !a.rows.length || a.step >= SPECIAL_STEPS) return null;
        // two tables equally close: the first of them gets it, the others are moved one step away (for this award only)
        const untie = a.step === SPECIAL_STEPS - 1 ? (a.tie ?? []).slice(1).map((n): AdminMsg => ({ t: "specialAdjust", n, delta: a.step1, kind })) : [];
        return { label: [`${AWARD_NAME[kind]}を発表`, `${AWARD_NAME[kind]}の問題と正解`, `${AWARD_NAME[kind]}のドラムロール`][a.step], msgs: [...untie, { t: "specialNext", kind } as AdminMsg] };
      };
      return (
        (left === 1 ? award("shima") : left === 0 ? award("special") : null) ??
        (left > 0 ? { label: `${f.places[f.shown].rank}位のドラムロール`, msgs: [{ t: "finaleNext" }] } : { label: "エンディングを流す", msgs: [{ t: "credits", on: true }], ending: true })
      );
    }
    default:
      return onward(); // 途中経過, 本番！
  }
}
