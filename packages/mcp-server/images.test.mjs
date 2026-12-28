import { it, expect } from "vitest";
import { rewriteImages, imageFile } from "./images.mjs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
it("restricts local images and excludes examples in fenced and inline code", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "ink-assets-"));
  try {
    await writeFile(path.join(root, "demo.png"), "fixture");
    for (const p of [
      "../x.png",
      "https://example.org/x.png",
      "/tmp/x.png",
      "C:\\image.jpg",
      "secret.txt",
    ])
      await expect(imageFile(root, p)).rejects.toThrow();
    expect((await imageFile(root, "demo.png")).type).toBe("image/png");
    let calls = 0;
    const sample =
      "![a](demo.png) ![b](demo.png)\n\n~~~\n![code](demo.png)\n~~~\n\n`![inline](demo.png)`";
    const result = await rewriteImages(sample, async () => {
      calls++;
      return { url: "/picture" };
    });
    expect(result).toBe(
      sample.replace(
        "![a](demo.png) ![b](demo.png)",
        "![a](/picture) ![b](/picture)",
      ),
    );
    expect(calls).toBe(1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
