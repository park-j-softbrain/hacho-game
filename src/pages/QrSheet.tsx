import { useEffect, useState } from "preact/hooks";
import { renderSVG } from "uqr";
import { storage, useGame } from "../net";
import { Center } from "../ui";
import { CardArt } from "../CardArt";
import { QrArt, inkOf } from "../QrArt";
import "../cards.css";
import { ADMIN_KEY } from "./Admin";

// Printable cards, one per table, with the friend the 3D projector shows for it (public/cards, scripts/make-friends.mjs)
// in the lobby's forest. Each QR opens that table's page with its token.
export function QrSheetPage() {
  const key = storage.get(ADMIN_KEY);
  if (!key) {
    return (
      <Center>
        <p>
          先に <a href="/admin">管理画面</a> でログインしてください
        </p>
      </Center>
    );
  }
  return <Sheet k={key} />;
}

type Layout = "portrait" | "tent";
const LAYOUT_KEY = "qr-layout";
const LOOKS = { frame: "もみの枝の外枠", window: "森の窓", snow: "雪景色", white: "白のみ", night: "夜の森（全面・インク多め）" };
type Look = keyof typeof LOOKS;
const LOOK_KEY = "qr-look";
const CODES = { team: "紺＋チームの色", color: "全部チームの色", plain: "ふつうの白黒" };
type Code = keyof typeof CODES;
const CODE_KEY = "qr-code";
// A4 width in CSS px (210mm), used to shrink the on-screen pages on narrow screens
const SHEET_PX = (210 * 96) / 25.4;

function Sheet({ k }: { k: string }) {
  const { view, fatal } = useGame(`role=admin&k=${encodeURIComponent(k)}`);
  const [layout, setLayoutState] = useState<Layout>(() => (storage.get(LAYOUT_KEY) === "tent" ? "tent" : "portrait"));
  const [look, setLookState] = useState<Look>(() => {
    const l = storage.get(LOOK_KEY);
    return l && l in LOOKS ? (l as Look) : "frame";
  });
  const [code, setCodeState] = useState<Code>(() => {
    const c = storage.get(CODE_KEY);
    return c && c in CODES ? (c as Code) : "team";
  });
  const setCode = (c: Code) => {
    setCodeState(c);
    storage.set(CODE_KEY, c);
  };
  const [getting, setGetting] = useState(false);
  const [width, setWidth] = useState(() => innerWidth);
  useEffect(() => {
    const on = () => setWidth(innerWidth);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  const setLayout = (l: Layout) => {
    setLayoutState(l);
    storage.set(LAYOUT_KEY, l);
  };
  const setLook = (l: Look) => {
    setLookState(l);
    storage.set(LOOK_KEY, l);
  };
  // the browser prints pictures that are still loading as blanks
  const printAll = async () => {
    setGetting(true);
    await Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]);
    setGetting(false);
    print();
  };
  if (fatal) return <Center>{fatal}</Center>;
  if (!view?.admin) return <Center>接続中…</Center>;
  const { tableCount, tokens } = view.admin;
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  // On screen only: scale pages down to fit narrow windows (print ignores it)
  const zoom = Math.min(1, (width - 32) / SHEET_PX);

  const brand = <div class="qc-brand">{view.title}</div>;
  const label = (n: number) => (
    <div class="qc-label">
      テーブル<b>{n}</b>
    </div>
  );
  const friend = (n: number) => <img class="qc-friend" src={`/cards/${n}.webp`} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />;
  const [w, h] = layout === "tent" ? [210, 100] : [210, 296.5];
  const back =
    look === "night" || look === "window" ? <img class="qc-forest" src="/opening/lobby.jpg" alt="" /> : look === "white" ? null : <CardArt look={look} w={w} h={h} />;

  return (
    <div class="qr-page">
      <style>{"@page { size: A4 portrait; margin: 0 }"}</style>
      <div class="no-print qr-intro">
        <h1>テーブル用QRコード（{tableCount}枚）</h1>
        <p>
          1テーブルにつき1ページ、{tableCount}枚なら{tableCount}ページ印刷されます。QRコードはテーブル番号ごとに固定で、リセットしても変わりません。
        </p>
        <div class="qr-layouts" role="radiogroup" aria-label="印刷のレイアウト">
          <label class={layout === "portrait" ? "on" : ""}>
            <input type="radio" name="qr-layout" checked={layout === "portrait"} onChange={() => setLayout("portrait")} />
            1枚置き
          </label>
          <label class={layout === "tent" ? "on" : ""}>
            <input type="radio" name="qr-layout" checked={layout === "tent"} onChange={() => setLayout("tent")} />
            3回折って立てる（三角）
          </label>
        </div>
        <div class="qr-layouts" role="radiogroup" aria-label="カードの背景">
          {(Object.keys(LOOKS) as Look[]).map((l) => (
            <label class={look === l ? "on" : ""}>
              <input type="radio" name="qr-look" checked={look === l} onChange={() => setLook(l)} />
              {LOOKS[l]}
            </label>
          ))}
        </div>
        <div class="qr-layouts" role="radiogroup" aria-label="QRコードのデザイン">
          {(Object.keys(CODES) as Code[]).map((c) => (
            <label class={code === c ? "on" : ""}>
              <input type="radio" name="qr-code" checked={code === c} onChange={() => setCode(c)} />
              QR：{CODES[c]}
            </label>
          ))}
        </div>
        <p class="qr-layout-note">
          {layout === "portrait"
            ? "A4たて。テーブルに平置き、またはカードスタンドに立てて使います。"
            : "A4たて。3本の点線で山折りにし、上下の白い面を底で重ねて貼ると三角に立ちます。両側の席から読み取れます。上の面はさかさまに印刷されます。"}
        </p>
        {local && (
          <p class="banner-error">
            このページは localhost で開いているため、スマホからは読み取れません。公開後のURL（または同じWi-FiのPCのIPアドレス）で開き直して印刷してください。
          </p>
        )}
        <button class="primary" disabled={getting} onClick={printAll}>
          {getting ? "画像を準備中…" : "印刷する"}
        </button>
      </div>
      <div class="qr-sheets" style={{ zoom }}>
        {Array.from({ length: tableCount }, (_, i) => i + 1).map((n) => {
          const url = `${location.origin}/t/${n}/${tokens[n]}`;
          const art = code !== "plain";
          const qr = art ? (
            <div class="qr-code qr-art">
              <div>
                <QrArt url={url} ink={inkOf(n)} all={code === "color"} />
              </div>
              <p>スマホで読み取って参加！</p>
            </div>
          ) : (
            <div class="qr-code" dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 1 }) }} />
          );
          const team = { "--team": inkOf(n) };
          if (layout === "portrait") {
            return (
              <div class={`qr-page-sheet qr-portrait qc qc-${look}${look === "night" ? "" : " qc-paper"}${art ? " qc-art-code" : ""}`} style={team} key={n}>
                {back}
                {brand}
                {label(n)}
                {friend(n)}
                {qr}
                {!art && (
                  <div class="qc-hint">
                    スマホのカメラで読み取って
                    <br />
                    参加してください
                  </div>
                )}
              </div>
            );
          }
          const half = (flip: boolean) => (
            <div class={`qc-half${flip ? " flip" : ""}`}>
              {back}
              {friend(n)}
              <div class="qc-text">
                {brand}
                {label(n)}
                {!art && (
                  <div class="qc-hint">
                    スマホのカメラで
                    <br />
                    読み取って参加！
                  </div>
                )}
              </div>
              {qr}
            </div>
          );
          return (
            <div class={`qr-page-sheet qr-tent qc qc-${look}${look === "night" ? "" : " qc-paper"}${art ? " qc-art-code" : ""}`} style={team} key={n}>
              <div class="qc-foot">
                <span>のりしろ（両面テープ・のり）</span>
              </div>
              {half(true)}
              {half(false)}
              <div class="qc-base">
                <svg viewBox="0 0 44 40" aria-hidden="true">
                  <path d="M27 32H9L22 4L35 32H17M17 36H35" />
                </svg>
                <p>
                  ① 3本の点線で山折りにする
                  <br />② この面の内側を「のりしろ」に重ねて貼る（はしを線に合わせる）
                </p>
              </div>
              {[48, 148, 248].map((y) => (
                <div class="qr-fold" style={{ top: `${y}mm` }}>
                  <span>山折り</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
