const endpoint = "https://qlavjubddlihifeenhyw.supabase.co/functions/v1/public-sitemap?format=json";
const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
if (!response.ok) throw new Error("Public sitemap endpoint failed: HTTP " + response.status);
const payload = await response.json();
if (typeof payload.sitemap !== "string" || !payload.sitemap.startsWith('<?xml') || !Array.isArray(payload.books)) {
  throw new Error("Sitemap endpoint returned invalid metadata.");
}
const { readFile, writeFile } = await import("node:fs/promises");
const existingSitemap = await readFile("sitemap.xml", "utf8").catch(() => "");
if (existingSitemap !== payload.sitemap) await writeFile("sitemap.xml", payload.sitemap, "utf8");

const escapeJson = value => String(value ?? "");
const itemList = payload.books.map((book, index) => {
  const item = {
    "@type": ["Book", "Product"],
    "@id": book.url + "#book",
    "name": escapeJson(book.title),
    "url": book.url,
    "author": { "@type": "Person", "name": escapeJson(book.author || "EBOOK LEARN") },
    "inLanguage": escapeJson(book.language || "English"),
    "offers": {
      "@type": "Offer",
      "url": book.url,
      "priceCurrency": "INR",
      "price": Number(book.price || 0).toFixed(2),
      "availability": book.status === "sold" ? "https://schema.org/OutOfStock" : "https://schema.org/InStock"
    }
  };
  if (book.image) item.image = book.image;
  return { "@type": "ListItem", "position": index + 1, "item": item };
});
const schema = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": "https://ebooklearn.us.cc/#website", "name": "EBOOK LEARN", "url": "https://ebooklearn.us.cc/", "inLanguage": ["en", "hi", "as"] },
    { "@type": "Organization", "@id": "https://ebooklearn.us.cc/#organization", "name": "EBOOK LEARN", "url": "https://ebooklearn.us.cc/", "logo": "https://ebooklearn.us.cc/ebook-marketplace-logo.png" },
    { "@type": "ItemList", "@id": "https://ebooklearn.us.cc/#published-books", "name": "Published eBooks on EBOOK LEARN", "numberOfItems": itemList.length, "itemListElement": itemList }
  ]
};
const indexPath = "index.html";
let html = await readFile(indexPath, "utf8");
const tag = '<script id="ebook-catalog-schema" type="application/ld+json">\\n' + JSON.stringify(schema, null, 2) + '\\n</script>';
const pattern = /<script id="ebook-catalog-schema" type="application\\/ld\\+json">[\\s\\S]*?<\\/script>/;
if (!pattern.test(html)) throw new Error("Static Book/Product JSON-LD block not found in index.html");
html = html.replace(pattern, tag);
const oldHtml = await readFile(indexPath, "utf8");
if (oldHtml !== html) await writeFile(indexPath, html, "utf8");
console.log("Updated sitemap and JSON-LD for " + payload.books.length + " published books.");
