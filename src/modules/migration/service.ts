import type { Options, Report } from "./model";
export async function run(options: Options): Promise<Report> {
  throw Error("Unsupported migration action: " + options.action);
}
