import { guard } from "../access";
import { dashboard } from "@/modules/agent/identity";
import Manager from "./manager";
import "./style.css";
export const metadata = { title: "Agent 管理 · InkNest" };
export default async function Agents() {
  const owner = await guard();
  return (
    <main className="desk">
      <Manager data={dashboard(owner)} />
    </main>
  );
}
