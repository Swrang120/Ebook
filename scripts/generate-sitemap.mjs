import { readFile, writeFile } from "node:fs/promises";

const site = "https://ebooklearn.us.cc";
const supabase = "https://qlavjubddlihifeenhyw.supabase.co";
const publishableKey = "sb_publishable_cIyLlR7QDFk7pc6DeRWkjg_m6BlCK-Q";

const platformBooks = [
  { id: "har-jhagda-rishte", image: "/assets/jeet-ya-rishta.svg" },
  { id: "har-jhagda-rishte-as", image: "/assets/jeet-ya-rishta-assamese.svg" },
  { id: "har-jhagda-rishte-en", image: "/assets/winning-or-relationship-english.svg" }
];

const response = await fetch(
  supabase + "/rest/v1/ebook_seller_books?select=id,cover_path,published_at,status&status=in.(approved,sold)&archived_at=is.null&order=published_at.desc",
  { headers: { apikey: publishableKey, Authorization: "Bearer " + publishableKey } }
);
if (!response.ok) throw new Error("Public catalogue request failed: HTTP " + response.status);
const sellerBooks = await response.json();

const escapeXml = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
const today = new Date().toISOString().slice(0, 10);
const entries = [{ loc: site + "/", lastmod: today }];
for (const book of platformBooks) {
  entries.push({ loc: site + "/?book=" + encodeURIComponent(book.id), lastmod: today, image: site + book.image });
}
for (const book of sellerBooks) {
  const loc = site + "/?book=" + encodeURIComponent(book.id);
  const image = book.cover_path
    ? supabase + "/storage/v1/object/public/ebook-seller-covers/" + String(book.cover_path).split("/").map(encodeURIComponent).join("/")
    : null;
  entries.push({ loc, lastmod: book.published_at ? String(book.published_at).slice(0, 10) : today, image });
}
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
  entries.map(entry => '  <url><loc>' + escapeXml(entry.loc) + '</loc><lastmod>' + entry.lastmod + '</lastmod>' +
    (entry.image ? '<image:image><image:loc>' + escapeXml(entry.image) + '</image:loc></image:image>' : '') +
    '</url>').join("\n") +
  '\n</urlset>\n';
const existing = await readFile("sitemap.xml", "utf8").catch(() => "");
if (existing !== xml) await writeFile("sitemap.xml", xml, "utf8");
console.log("Sitemap generated for " + entries.length + " public URLs.");
