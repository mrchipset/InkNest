import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { current } from "@/modules/auth/service";
import { adminPost } from "@/modules/content/service";
import { Failure } from "@/core/http";
export async function guard() {
  if (!current((await cookies()).get("cms_session")?.value)) redirect("/admin");
}
export function loadPost(id: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  try {
    return adminPost(id);
  } catch (error) {
    if (error instanceof Failure && error.status === 404) notFound();
    throw error;
  }
}
