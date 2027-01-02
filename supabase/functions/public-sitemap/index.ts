import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://ebooklearn.us.cc";
const COVER_BUCKET = "ebook-seller-covers";
const platformCovers: Record<string,string> = {
  "har-jhagda-rishte": "/assets/jeet-ya-rishta.svg",
  "har-jhagda-rishte-as": "/assets/jeet-ya-rishta-assamese.svg",
  "har-jhagda-rishte-en": "/assets/winning-or-relationship-english.svg"
};
const xmlEscape = (value: string) => value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");
const dateOnly = (value: unknown) => {
  const date = value ? new Date(String(value)) : new Date();
  return Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0,10) : date.toISOString().slice(0,10);
};
const headers = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=900",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type"
};
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "GET") return new Response("Method not allowed", { status:405, headers });
  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SERVICE_ROLE_KEY") || "";
    if (!url || !key) throw new Error("Sitemap service credentials are not configured.");
    const db = createClient(url, key, { auth:{ autoRefreshToken:false, persistSession:false } });
    const [platformResult, bookResult] = await Promise.all([
      db.from("ebook_platform_books").select("book_id,active").eq("active",true),
      db.from("ebook_seller_books").select("id,seller_id,cover_path,published_at,status").in("status",["approved","sold"]).is("archived_at",null).order("published_at",{ascending:false})
    ]);
    if (platformResult.error) throw platformResult.error;
    if (bookResult.error) throw bookResult.error;
    const sellerIds = [...new Set((bookResult.data||[]).map(book=>book.seller_id).filter(Boolean))];
    let activeSellerIds = new Set<string>();
    if (sellerIds.length) {
      const sellers = await db.from("ebook_seller_profiles").select("id,status").in("id",sellerIds);
      if (sellers.error) throw sellers.error;
      activeSellerIds = new Set((sellers.data||[]).filter(s=>["active","approved","verified"].includes(String(s.status||"").toLowerCase())).map(s=>String(s.id)));
    }
    const urls: Array<{loc:string;lastmod:string;image?:string}> = [
      {loc:SITE+"/",lastmod:new Date().toISOString().slice(0,10)}
    ];
    for (const row of platformResult.data||[]) {
      const id=String(row.book_id||"");
      if (!id) continue;
      const image=platformCovers[id] ? SITE+platformCovers[id] : SITE+"/ebook-marketplace-logo.png";
      urls.push({loc:SITE+"/?book="+encodeURIComponent(id),lastmod:new Date().toISOString().slice(0,10),image});
    }
    for (const book of bookResult.data||[]) {
      if (!activeSellerIds.has(String(book.seller_id))) continue;
      const id=String(book.id||"");
      if (!id) continue;
      const image=book.cover_path ? url+"/storage/v1/object/public/"+COVER_BUCKET+"/"+String(book.cover_path).split("/").map(encodeURIComponent).join("/") : undefined;
      urls.push({loc:SITE+"/?book="+encodeURIComponent(id),lastmod:dateOnly(book.published_at),image});
    }
    const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'+
      urls.map(item=>'  <url><loc>'+xmlEscape(item.loc)+'</loc><lastmod>'+item.lastmod+'</lastmod>'+(item.image?'<image:image><image:loc>'+xmlEscape(item.image)+'</image:loc></image:image>':'')+'</url>').join("\n")+
      '\n</urlset>\n';
    return new Response(xml,{status:200,headers});
  } catch (error) {
    console.error("Public sitemap generation failed:",error);
    return new Response("Sitemap generation failed.",{status:500,headers});
  }
});
