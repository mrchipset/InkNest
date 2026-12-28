import "server-only";
import { createHash } from "node:crypto";
import { eq, and } from "drizzle-orm";
import { database } from "@/core/database";
import { agentImages } from "@/core/database/schema";
import { active, requireUpload, charge, type Agent } from "./identity";
import { details, upload } from "../media/service";
import { Failure } from "@/core/http";

export function ownsImage(a: Agent, id: string) {
  return !!database()
    .select({ id: agentImages.mediaId })
    .from(agentImages)
    .where(and(eq(agentImages.mediaId, id), eq(agentImages.agentId, a.id)))
    .get();
}
export async function uploadImage(a: Agent, file: File) {
  requireUpload(active(a));
  const checksum = createHash("sha256")
    .update(Buffer.from(await file.arrayBuffer()))
    .digest("hex");
  function existing() {
    requireUpload(active(a));
    return database()
      .select()
      .from(agentImages)
      .where(
        and(eq(agentImages.agentId, a.id), eq(agentImages.checksum, checksum)),
      )
      .get()?.mediaId;
  }
  const id = existing();
  if (id) return details(id);
  try {
    return await upload(file, (mediaId) => {
      charge(a, file.size);
      database()
        .insert(agentImages)
        .values({ mediaId, checksum, agentId: a.id })
        .run();
    });
  } catch (e) {
    if (e instanceof Failure) throw e;
    // A concurrent upload of the same bytes may have committed first.
    const duplicate = existing();
    if (duplicate) return details(duplicate);
    throw e;
  }
}
