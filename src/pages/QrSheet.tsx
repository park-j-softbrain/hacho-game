import { useEffect, useState } from "preact/hooks";
import { renderSVG } from "uqr";
import { storage, useGame } from "../net";
import { Center } from "../ui";
import { ADMIN_KEY } from "./Admin";

// Printable cards, one per table. Each QR opens that table's page with its token.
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
// A4 width in CSS px (210mm), used to shrink the on-screen pages on narrow screens
const SHEET_PX = { portrait: (210 * 96) / 25.4, tent: (297 * 96) / 25.4 };

function Sheet({ k }: { k: string }) {
  const { view, fatal } = useGame(`role=admin&k=${encodeURIComponent(k)}`);
  const [layout, setLayoutState] = useState<Layout>(() => (storage.get(LAYOUT_KEY) === "tent" ? "tent" : "portrait"));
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
  if (fatal) return <Center>{fatal}</Center>;
  if (!view?.admin) return <Center>接続中…</Center>;
  const { tableCount, tokens } = view.admin;
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  // On screen only: scale pages down to fit narrow windows (print ignores it)
  const zoom = Math.min(1, (width - 32) / SHEET_PX[layout]);

  const brand = (
    <div class="qr-brand">
      <span class="qr-dots">
        <i />
        <i />
      </span>
      {view.title}
    </div>
  );

  return (
    <div class="qr-page">
      <style>{`@page { size: A4 ${layout === "tent" ? "landscape" : "portrait"}; margin: 0 }`}</style>
      <div class="no-print qr-intro">
        <h1>テーブル用QRコード（{tableCount}枚）</h1>
        <p>
          1テーブルにつき1ページ、{tableCount}枚なら{tableCount}ページ印刷されます。QRコードはテーブル番号ごとに固定で、リセットしても変わりません。
        </p>
        <div class="qr-layouts" role="radiogroup" aria-label="印刷のレイアウト">
          <label class={layout === "portrait" ? "on" : ""}>
            <input type="radio" name="qr-layout" checked={layout === "portrait"} onChange={() => setLayout("portrait")} />
            たて・1枚置き
          </label>
          <label class={layout === "tent" ? "on" : ""}>
            <input type="radio" name="qr-layout" checked={layout === "tent"} onChange={() => setLayout("tent")} />
            よこ・二つ折りテント
          </label>
        </div>
        <p class="qr-layout-note">
          {layout === "portrait"
            ? "A4たて。テーブルに平置き、またはカードスタンドに立てて使います。"
            : "A4よこ。真ん中の点線で山折りにして立てると、両側の席から読み取れます。上半分はさかさまに印刷されます。"}
        </p>
        {local && (
          <p class="banner-error">
            このページは localhost で開いているため、スマホからは読み取れません。公開後のURL（または同じWi-FiのPCのIPアドレス）で開き直して印刷してください。
          </p>
        )}
        <button class="primary" onClick={() => print()}>
          印刷する
        </button>
      </div>
      <div class="qr-sheets" style={{ zoom }}>
        {Array.from({ length: tableCount }, (_, i) => i + 1).map((n) => {
          const url = `${location.origin}/t/${n}/${tokens[n]}`;
          const qr = <div class="qr-code" dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 1 }) }} />;
          if (layout === "portrait") {
            return (
              <div class="qr-page-sheet qr-portrait" key={n}>
                {brand}
                <div class="qr-mid">
                  <div class="qr-lbl">テーブル</div>
                  <div class="qr-num">{n}</div>
                </div>
                {qr}
                <div class="qr-hint">
                  スマホのカメラで読み取って
                  <br />
                  参加してください
                </div>
              </div>
            );
          }
          const half = (flip: boolean) => (
            <div class={`qr-half${flip ? " flip" : ""}`}>
              <div>
                {brand}
                <div class="qr-lbl">テーブル</div>
                <div class="qr-num">{n}</div>
                <div class="qr-hint">スマホのカメラで読み取って参加してください</div>
              </div>
              {qr}
            </div>
          );
          return (
            <div class="qr-page-sheet qr-tent" key={n}>
              {half(true)}
              {half(false)}
              <div class="qr-fold">
                <span>山折り</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
