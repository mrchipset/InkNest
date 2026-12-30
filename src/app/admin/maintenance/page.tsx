import { guard } from "../access";
import { overview } from "@/modules/backup/control";
import Console from "./console";
import "./style.css";
export const metadata = { title: "系统维护 · InkNest" };
export default async function Page() {
  await guard();
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <section>
        <h1>系统维护</h1>
        <Console initial={await overview()} />
      </section>
    </main>
  );
}
