import { render } from "preact";
import "./style.css";
import "./night.css";
import { Center } from "./ui";

// Each page is its own chunk, so a phone downloads only the table page.
//   /t/<table>/<token>  phones (from the table's QR code)
//   /screen             projector
//   /screen3d           projector, in 3D
//   /admin, /admin/qr   staff
// The look of the projector and the phones: "night" is 聖夜 (night.css), "" the plain paper look.
// The admin pages always keep the paper look.
const THEME: string = "night";

async function main() {
  const root = document.getElementById("app")!;
  const path = location.pathname.replace(/\/+$/, "");
  const table = path.match(/^\/t\/(\d+)\/([\w-]+)$/);

  if (table) {
    document.body.dataset.page = "table";
    if (THEME) document.documentElement.classList.add(THEME);
    const { TablePage } = await import("./pages/Table");
    render(<TablePage n={Number(table[1])} k={table[2]} />, root);
  } else if (path === "/screen") {
    document.body.dataset.page = "screen";
    if (THEME) document.documentElement.classList.add(THEME);
    const { ScreenPage } = await import("./pages/Screen");
    render(<ScreenPage />, root);
  } else if (path === "/screen3d") {
    // the 3D projector: the same game as /screen, which stays as it is; either can be opened at any moment
    document.body.dataset.page = "screen";
    document.documentElement.classList.add("night");
    const { Screen3DPage } = await import("./pages/Screen3D");
    render(<Screen3DPage />, root);
  } else if (path === "/lab3d") {
    const { startLab } = await import("./three/lab");
    await startLab(root);
  } else if (path === "/admin") {
    document.body.dataset.page = "admin";
    const { AdminPage } = await import("./pages/Admin");
    render(<AdminPage />, root);
  } else if (path === "/admin/qr") {
    document.body.dataset.page = "qr";
    const { QrSheetPage } = await import("./pages/QrSheet");
    render(<QrSheetPage />, root);
  } else {
    render(
      <Center>
        <p class="big">テーブルに置いてあるQRコードを、スマホのカメラで読み取ってください</p>
      </Center>,
      root,
    );
  }
}

main();
