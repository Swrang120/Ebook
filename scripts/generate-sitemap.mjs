const endpoint = "https://qlavjubddlihifeenhyw.supabase.co/functions/v1/public-sitemap";
const response = await fetch(endpoint, { headers: { Accept: "application/xml" } });
if (!response.ok) throw new Error("Public sitemap endpoint failed: HTTP " + response.status);
const xml = await response.text();
if (!xml.startsWith('<?xml') || !xml.includes("<urlset") || !xml.includes("ebooklearn.us.cc")) {
  throw new Error("Sitemap endpoint returned an invalid XML document.");
}
const { readFile, writeFile } = await import("node:fs/promises");
const existing = await readFile("sitemap.xml", "utf8").catch(() => "");
if (existing !== xml) await writeFile("sitemap.xml", xml, "utf8");
console.log("Updated sitemap from public book metadata.");
