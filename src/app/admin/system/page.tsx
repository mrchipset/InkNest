import { guard } from "../access";
import { config } from "@/core/config";
import System from "./system";
import "./style.css";
export const metadata = { title: "系统设置与诊断 · InkNest" };
export default async function Page() {
  await guard();
  const { options, maxBytes, defaultTimezone, state } = config();
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <section>
        <h1>系统设置与诊断</h1>
        <System
          maintenance={state.maintenance}
          initial={options}
          maxBytes={maxBytes}
          defaultTimezone={defaultTimezone}
        />
      </section>
    </main>
  );
}
