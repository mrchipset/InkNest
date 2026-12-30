import { guard } from "../access";
import { siteSettings } from "@/modules/themes/site";
import Appearance from "./appearance";
export default async function Page() {
  await guard();
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <section>
        <h1>站点外观</h1>
        <Appearance initial={siteSettings()} />
      </section>
    </main>
  );
}
