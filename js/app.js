window.__EBOOK_APP_SOURCE_LOADED__=true;
const books=(window.EBOOK_BOOKS||[]).filter(book=>book&&book.id);let activeCategory="All",activeLanguage="All",categories=["All",...new Set(books.map(b=>b.category))],selectedBook=null,pageFlip=null,toastTimer,lastPageSoundAt=0,readerSoundEnabled=localStorage.getItem("ebook-page-sound")!=="off";const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* Reliable delegated catalogue actions: card body opens details; every Buy CTA enters authenticated checkout. */
let pendingCheckoutBookId=null;
document.addEventListener("click",event=>{
 const target=event.target instanceof Element?event.target:null;if(!target)return;
 const buy=target.closest("[data-buy-book]");
 if(buy){
  event.preventDefault();event.stopImmediatePropagation();
  if(window.EbookAuth?.requireLogin&&!window.EbookAuth.requireLogin())return;
  if(buy.disabled)return;
  const book=books.find(item=>String(item.id)===String(buy.dataset.buyBook));
  if(!book){notify("This book is not ready for checkout. Please reopen the catalogue.","error");return;}
  if(book.comingSoon||book.soldOut){notify("This book is not available for purchase yet.");return;}
  selectedBook=book;openManualPayment();return;
 }
 const card=target.closest("[data-open-book]");
 if(card&&!target.closest("[data-book-like],[data-preview-book],[data-buy-book],[data-open-seller-shop],[data-store-filter]")){
  event.preventDefault();event.stopImmediatePropagation();showBook(card.dataset.openBook);
 }
},true);

function updateBookStructuredData(selected=null){
 const published=books.filter(book=>book&&book.id&&Number.isFinite(Number(book.price))&&Number(book.price)>=0);
 const items=published.map((book,index)=>{
  const url="https://ebooklearn.us.cc/?book="+encodeURIComponent(String(book.id));
  const item={"@type":["Book","Product"],"@id":url+"#book","name":String(book.title||"Digital Book"),"url":url,"author":{"@type":"Person","name":String(book.author||"EBOOK LEARN")},"inLanguage":String(book.languageLabel||book.language||"English"),"category":String(book.category||"Digital Books"),"offers":{"@type":"Offer","url":url,"priceCurrency":"INR","price":Number(book.price).toFixed(2),"availability":book.soldOut?"https://schema.org/OutOfStock":"https://schema.org/InStock","itemCondition":"https://schema.org/NewCondition"}};
  if(book.coverImage)item.image=String(book.coverImage);
  if(book.description)item.description=String(book.description).slice(0,500);
  return {"@type":"ListItem","position":index+1,"item":item};
 });
 const graph=[{"@type":"WebSite","@id":"https://ebooklearn.us.cc/#website","name":"EBOOK LEARN","url":"https://ebooklearn.us.cc/","inLanguage":["en","hi","as"]},{"@type":"Organization","@id":"https://ebooklearn.us.cc/#organization","name":"EBOOK LEARN","url":"https://ebooklearn.us.cc/","logo":"https://ebooklearn.us.cc/ebook-marketplace-logo.png"},{"@type":"ItemList","@id":"https://ebooklearn.us.cc/#published-books","name":"Published eBooks on EBOOK LEARN","numberOfItems":items.length,"itemListElement":items}];
 const script=document.getElementById("ebook-catalog-schema")||document.createElement("script");
 script.id="ebook-catalog-schema";script.type="application/ld+json";script.textContent=JSON.stringify({"@context":"https://schema.org","@graph":graph});
 if(!script.isConnected)document.head.appendChild(script);
 const canonical=document.querySelector('link[rel="canonical"]');
 if(selected){const url="https://ebooklearn.us.cc/?book="+encodeURIComponent(String(selected.id));document.title=(selected.title||"Digital Book")+" · EBOOK LEARN";if(canonical)canonical.href=url;const og=document.querySelector('meta[property="og:url"]');if(og)og.content=url;}
 else{document.title="EBOOK LEARN — Digital Books in Hindi, Assamese & English";if(canonical)canonical.href="https://ebooklearn.us.cc/";const og=document.querySelector('meta[property="og:url"]');if(og)og.content="https://ebooklearn.us.cc/";}
}
updateBookStructuredData();
function lyricsContactViolation(value){const text=String(value||"");return /(?:^|[^0-9])\+?[0-9](?:[\s().-]*[0-9]){8,}(?:$|[^0-9])/.test(text)||/instagram(?:\.com)?|instagr\.am|(?:^|[\s])@[a-z0-9._]{2,30}\b/i.test(text);}
/* Withdrawal history cards stay compact until the user opens a record. */
document.addEventListener("click",event=>{
 const toggle=event.target instanceof Element?event.target.closest("#sellerWithdrawals .withdrawal-summary-toggle"):null;
 if(!toggle)return;
 const card=toggle.closest(".withdrawal-history-item"),details=card?.querySelector(".withdrawal-details");
 if(!details)return;
 const opening=details.hidden;
 details.hidden=!opening;
 toggle.setAttribute("aria-expanded",String(opening));
 card.classList.toggle("is-expanded",opening);
});
/* Keep the book-details close control active even if a later page initializer fails. */
document.addEventListener("click",async event=>{const button=event.target instanceof Element?event.target.closest("[data-copy-withdrawal-id]"):null;if(!button)return;const value=button.dataset.copyWithdrawalId||"";try{await navigator.clipboard.writeText(value);notify("Withdrawal ID copied.");}catch(error){notify("Copy unavailable. Please select the ID manually.","error");}});
document.addEventListener("click",event=>{
 const closeButton=event.target instanceof Element?event.target.closest("#bookModal [data-close]"):null;
 if(closeButton){event.preventDefault();event.stopImmediatePropagation();closeModal();return;}
 if(event.target===document.getElementById("bookModal")){closeModal();}
},true);
document.addEventListener("keydown",event=>{
 if(event.key==="Escape"&&document.getElementById("bookModal")?.classList.contains("open"))closeModal();
});

/* Unified, delegated Seller Shop entry points across Home, Details and Storefront. */
document.addEventListener("click",event=>{
 const trigger=event.target instanceof Element?event.target.closest("[data-open-seller-shop],#bookDetailsViewShop"):null;
 if(!trigger)return;
 event.preventDefault();event.stopImmediatePropagation();
 const sellerId=trigger.dataset.openSellerShop||selectedBook?.sellerId||"";
 if(!sellerId){notify("This book is not linked to a seller shop yet.","error");return;}
 if(document.getElementById("bookModal")?.classList.contains("open"))closeModal();
 openSellerStore(sellerId);
},true);
/* Seller storefront Buy buttons use the same authenticated checkout and server verification. */
document.addEventListener("click",event=>{
 const button=event.target instanceof Element?event.target.closest("[data-buy-book]"):null;
 if(!button)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(button.disabled)return;
 const book=books.find(item=>String(item.id)===String(button.dataset.buyBook));
 if(!book){notify("This book is not ready for checkout. Please reopen the shop.","error");return;}
 if(book.comingSoon||book.soldOut){notify("This book is not available for purchase yet.");return;}
 selectedBook=book;
 try{openManualPayment();}catch(error){console.error("Seller shop checkout failed:",error);notify("Checkout could not be opened. Please try again.","error");}
},true);
/* Register checkout handling before the rest of the app initializes. */
document.addEventListener("click",event=>{
 const button=event.target instanceof Element?event.target.closest("#buyBook"):null;
 if(!button)return;
 event.preventDefault();
 event.stopPropagation();
 if(button.disabled||!selectedBook)return;
 if(selectedBook.comingSoon){notify("This language edition is still being translated.");return;}
 try{openManualPayment();}catch(error){console.error("Buy button failed:",error);notify("Checkout open nahi hua. Please refresh and try again.","error");}
},true);


window.EbookDialog=window.EbookDialog||(()=>{
 let busy=false;
 function show(o={}){
  const kind=o.kind||"alert",prompt=kind==="prompt",confirm=kind==="confirm";
  if(busy)return Promise.resolve(prompt?null:false);busy=true;
  return new Promise(resolve=>{
   const root=document.createElement("div");root.className="ebook-dialog-backdrop";
   const safe=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
   root.innerHTML='<section class="ebook-dialog-card" role="dialog" aria-modal="true"><div class="ebook-dialog-icon">'+(confirm?"?":prompt?"✎":"✓")+'</div><div class="ebook-dialog-brand">EBOOK LEARN · NOTICE</div><h2></h2><p></p>'+(prompt?'<label class="ebook-dialog-field"><span>Your response</span><textarea rows="3" maxlength="500" placeholder="Type here…"></textarea></label>':'')+'<div class="ebook-dialog-actions">'+(confirm||prompt?'<button type="button" class="ebook-dialog-cancel">Cancel</button>':'')+'<button type="button" class="ebook-dialog-ok">'+(confirm?"Yes, continue":prompt?"Save":"OK")+'</button></div></section>';
   const field=root.querySelector("textarea"),ok=root.querySelector(".ebook-dialog-ok"),cancel=root.querySelector(".ebook-dialog-cancel");
   root.querySelector("h2").textContent=confirm?"Please confirm":prompt?"Add details":"Notice";root.querySelector("p").textContent=o.message||"";
   if(field)field.value=o.value||"";
   const finish=value=>{root.classList.remove("ebook-dialog-visible");setTimeout(()=>{root.remove();busy=false;resolve(value);},150);};
   ok.onclick=()=>finish(prompt?field.value:true);if(cancel)cancel.onclick=()=>finish(prompt?null:false);
   root.onclick=e=>{if(e.target===root)finish(prompt?null:false);};
   root.onkeydown=e=>{if(e.key==="Escape")finish(prompt?null:false);if(e.key==="Enter"&&!e.shiftKey&&prompt){e.preventDefault();finish(field.value);}};
   document.body.appendChild(root);requestAnimationFrame(()=>{root.classList.add("ebook-dialog-visible");(field||ok).focus();});
  });
 }
 return {alert:message=>show({kind:"alert",message}),confirm:message=>show({kind:"confirm",message}),prompt:(message,value="")=>show({kind:"prompt",message,value})};
})();

function bookSupportsFreePreview(book){if(!book)return false;if(book.sellerBook)return book.previewEnabled===true&&Array.isArray(book.previewPages)&&book.previewPages.some(page=>String(page||"").trim().length>0);return (Array.isArray(book.previewPages)&&book.previewPages.some(page=>String(page||"").trim().length>0))||(Array.isArray(book.chapters)&&book.chapters.length>0);}
function coverFrameClass(category){
 const value=String(category||"").trim().toLowerCase();
 return value==="lyrics"?"frame-lyrics":value==="poetry"?"frame-poetry":"frame-ebook";
}
function coverMarkup(b){return b.coverImage?'<img class="book-cover-image" src="'+esc(b.coverImage)+'" alt="'+esc(b.title)+' book cover" loading="lazy">':`<div class="cover-kicker">EBOOK LEARN</div><div class="cover-art">${b.icon||"✦"}</div><div><div class="cover-name">${esc(b.title)}</div><div class="cover-author">DIGITAL EDITION</div></div>`;}
function renderChips(){const host=$("categoryChips");if(!host)return;host.innerHTML=categories.map(c=>`<option value="${esc(c)}">${c==="All"?"All Categories":esc(c)}</option>`).join("");host.value=activeCategory;}
const SHOP_LOGO_SHAPES={1:'<path d="M5 5.5h10.5A3.5 3.5 0 0 1 19 9v10H8.5A3.5 3.5 0 0 1 5 15.5z"/><path d="M5 8h10a3 3 0 0 1 3 3M9 11h6M9 14h6"/>',2:'<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="m8 12 2.5 2.5L16 9"/>',3:'<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="M8 9h8M8 12h8M8 15h5"/>',4:'<path d="M5 19V5h14v14z"/><path d="m8 15 4-7 4 7M9.5 12.5h5"/>',5:'<path d="M12 3 14.5 9.5 21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',6:'<path d="M4 7h16v12H4zM7 7V4h10v3"/><path d="M8 11h8M8 15h5"/>',7:'<circle cx="12" cy="12" r="9"/><path d="M8 15.5 12 7l4 8.5M9.5 13h5"/>',8:'<path d="M5 18 18 5l2 2L7 20H5z"/><path d="m14 6 4 4M4 21h16"/>',9:'<path d="M4 18.5 12 4l8 14.5z"/><path d="M8 15h8M10 11h4"/>',10:'<path d="M4 6h16v12H4z"/><path d="M8 10h8M8 14h5M7 3h10"/>',11:'<path d="m12 3 2.4 5.3 5.8.8-4.2 4.1 1 5.8-5-2.7-5 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',12:'<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 11h6M9 14h4M9 17h6"/>'};
const SHOP_AVATAR_PHOTOS=["https://images.unsplash.com/photo-1651684215020-f7a5b6610f23?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1534339480783-6816b68be29c?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1694871420298-52ce0615ab1a?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1694871420593-40692c333a78?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1694871420367-609ef5f3653b?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1694871420680-88c06ab9cc49?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1723356264400-63105b7823a9?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1769275061356-a038b498c4a7?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1663576139885-7e50517c75d3?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1769275061786-c33ab1a284c8?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1772544797306-42ffcda5c63b?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720","https://images.unsplash.com/photo-1552113125-81af17f36b57?auto=format&fit=crop&crop=faces&fm=jpg&q=85&w=720&h=720"];function shopLogoSvg(id){const n=Math.max(1,Math.min(12,Number(id)||1));const src=SHOP_AVATAR_PHOTOS[n-1];return '<img class="seller-avatar-photo" src="'+src+'" alt="'+(n<=6?'Male':'Female')+' creator portrait '+n+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display=\'none\';this.parentElement.classList.add(\'avatar-photo-failed\')">';}function bookCreatorHeader(book){const logoId=Number(book.sellerLogoId)||1,shopName=book.sellerBook?(book.storeName||"Creator Store"):"EBOOK LEARN";return '<button type="button" class="book-creator-header" data-open-seller-shop="'+esc(book.sellerId||"")+'" aria-label="View '+esc(shopName)+' shop"><span class="book-shop-avatar shop-logo-'+logoId+'">'+shopLogoSvg(logoId)+'</span><span class="book-shop-name" title="'+esc(shopName)+'">'+esc(shopName)+'</span></button>';}
function renderShopLogoPicker(selectedId=1){const host=$("sellerShopLogoGrid");if(!host)return;const labels=["The Visionary","The Storyteller","The Mentor","The Music Maker","The Innovator","The Dreamer","The Scholar","The Artist","The Founder","The Explorer","The Creator","The Curator"];host.innerHTML=labels.map((label,index)=>{const id=index+1,active=id===Number(selectedId),group=id<=6?"BOY CREATOR":"GIRL CREATOR";return '<button type="button" class="seller-shop-logo-option shop-logo-'+id+(active?' selected':'')+'" data-shop-logo="'+id+'" aria-label="Choose '+group+' '+label+'" aria-pressed="'+active+'"><span class="seller-shop-logo-preview">'+shopLogoSvg(id)+'</span><span class="seller-avatar-label">'+label+'</span><small>'+group+'</small></button>';}).join("");}
let customShopAvatarData="";try{customShopAvatarData=localStorage.getItem("ebook-shop-custom-avatar")||"";}catch(_e){}function updateShopIdentityPreview(){const form=$("sellerProfileForm");if(!form)return;const name=(form.elements.displayName?.value||"").trim()||"Your Shop",logoId=Number(form.elements.shopLogoId?.value)||1,logo=$("sellerIdentityPreviewLogo"),label=$("sellerIdentityPreviewName");if(logo){logo.innerHTML=customShopAvatarData?'<img class="seller-custom-avatar-image" src="'+customShopAvatarData+'" alt="Custom shop avatar">':shopLogoSvg(logoId);}if(label)label.textContent=name;}

let bookLikeCounts={},myBookLikes=new Set();
const catalogueFilterState={languages:[],categories:[],formats:[]};
let draftCatalogueFilters={languages:[],categories:[],formats:[]};
const FILTER_LANGUAGES=["Assamese","Bengali","Bodo","English","Hindi","Nepali","Spanish","Korean","French","Arabic","Chinese","Japanese","German","Italian","Portuguese","Russian","Urdu","Sanskrit","Tamil","Telugu","Marathi","Punjabi","Gujarati","Odia","Malayalam","Kannada","Manipuri","Meitei","Mizo","Khasi","Garo","Tibetan","Thai","Vietnamese","Indonesian","Turkish","Persian","Swahili","Afrikaans","Albanian","Amharic","Armenian","Azerbaijani","Basque","Belarusian","Bosnian","Bulgarian","Burmese","Catalan","Croatian","Czech","Danish","Dutch","Estonian","Filipino","Finnish","Georgian","Greek","Hausa","Hebrew","Hungarian","Icelandic","Irish","Javanese","Kazakh","Kinyarwanda","Kurdish","Lao","Latvian","Lithuanian","Luxembourgish","Macedonian","Malagasy","Maltese","Mongolian","Norwegian","Pashto","Polish","Romanian","Serbian","Sinhala","Slovak","Slovenian","Somali","Sundanese","Swedish","Ukrainian","Uzbek","Welsh","Yoruba","Zulu"];
let catalogueLanguagesExpanded=false;
const FILTER_CATEGORIES=["E-Book","Lyrics","Poetry"];
const FILTER_FORMATS=["E-Book","Audiobook","PDF Guide","Paperback"];
function normalizeCatalogueCategory(book){const raw=String(book.category||book.subcategory||"").toLowerCase();if(/lyric/.test(raw))return "Lyrics";if(/poet|poem|shayari|কবিতা/.test(raw))return "Poetry";return "E-Book";}
function normalizeCatalogueFormat(book){const raw=String(book.format||book.contentFormat||book.manuscriptType||book.sellerFileType||book.type||"").toLowerCase();if(/audio/.test(raw))return "Audiobook";if(/paperback|print|physical/.test(raw))return "Paperback";if(/pdf/.test(raw))return "PDF Guide";return "E-Book";}
function catalogueLanguage(book){return String(book.languageLabel||book.language||"English").trim()||"English";}
function activeFilterCount(state=catalogueFilterState){return state.languages.length+state.categories.length;}
function cloneCatalogueFilters(state){return {languages:[...state.languages],categories:[...state.categories],formats:[]};}
function updateFilterOptions(){
 const languages=[...new Set([...FILTER_LANGUAGES,...books.map(catalogueLanguage)])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
 const languageQuery=String($("filterLanguageSearch")?.value||"").trim().toLowerCase();
 const languageList=catalogueLanguagesExpanded||languageQuery?languages:languages.slice(0,12);
 const languageHost=$("filterLanguageOptions");
 if(languageHost){const visible=languageList.filter(value=>value.toLowerCase().includes(languageQuery)||draftCatalogueFilters.languages.includes(value));languageHost.innerHTML=visible.map(value=>'<label class="catalog-filter-option"><input type="checkbox" data-filter-group="languages" value="'+esc(value)+'" '+(draftCatalogueFilters.languages.includes(value)?"checked":"")+'><span>'+esc(value)+'</span></label>').join("")||'<p class="catalog-filter-no-results">No matching languages</p>';}
 const categoryHost=$("filterCategoryOptions"),icons={"E-Book":"▤","Lyrics":"♫","Poetry":"✦"};
 if(categoryHost)categoryHost.innerHTML=FILTER_CATEGORIES.map(value=>'<label class="catalog-category-card '+(draftCatalogueFilters.categories.includes(value)?"selected":"")+'"><input type="checkbox" data-filter-group="categories" value="'+value+'" '+(draftCatalogueFilters.categories.includes(value)?"checked":"")+'><span class="catalog-category-icon" aria-hidden="true">'+icons[value]+'</span><strong>'+value+'</strong><span class="catalog-category-check" aria-hidden="true">✓</span></label>').join("");
 const lc=$("filterLanguageSelected"),cc=$("filterCategorySelected");if(lc)lc.textContent=draftCatalogueFilters.languages.length+" selected";if(cc)cc.textContent=draftCatalogueFilters.categories.length+" selected";
 const more=$("catalogLanguageMore");if(more){more.hidden=!!languageQuery||languages.length<=12;more.textContent=catalogueLanguagesExpanded?"Show fewer languages":"＋ More languages";more.setAttribute("aria-expanded",String(catalogueLanguagesExpanded));}
}
function updateFilterDrawerCount(){const button=$("catalogApplyFilters");if(button){button.textContent="Apply Filters";button.setAttribute("aria-label","Apply filters, "+activeFilterCount(draftCatalogueFilters)+" active");}}
function updateCatalogueFilterBar(){const count=activeFilterCount(),badge=$("catalogFilterCount"),chips=$("catalogActiveChips"),reset=$("catalogResetAll");if(badge)badge.textContent=String(count);if(reset)reset.hidden=count===0;if(!chips)return;const items=[...catalogueFilterState.languages.map(v=>["languages",v]),...catalogueFilterState.categories.map(v=>["categories",v])];chips.innerHTML=items.length?items.map(([group,value])=>'<button type="button" class="catalog-active-chip" data-remove-filter="'+group+'" data-filter-value="'+esc(value)+'" aria-label="Remove '+esc(value)+' filter">'+esc(value)+' <span aria-hidden="true">×</span></button>').join(""):'<span class="catalog-filter-hint">Filter by language or category</span>';}
function syncCatalogueFiltersToUrl(){const url=new URL(location.href);const set=(key,values)=>{if(values.length)url.searchParams.set(key,values.join(","));else url.searchParams.delete(key);};set("lang",catalogueFilterState.languages);set("kind",catalogueFilterState.categories);url.searchParams.delete("format");history.replaceState(history.state||{},"",url.pathname+url.search+url.hash);}
function readCatalogueFiltersFromUrl(){const p=new URLSearchParams(location.search),read=k=>(p.get(k)||"").split(",").map(x=>x.trim()).filter(Boolean);catalogueFilterState.languages=read("lang");catalogueFilterState.categories=read("kind").map(v=>v==="Books"?"E-Book":v);catalogueFilterState.formats=[];draftCatalogueFilters=cloneCatalogueFilters(catalogueFilterState);}
function clearCatalogueFilters(){catalogueFilterState.languages=[];catalogueFilterState.categories=[];catalogueFilterState.formats=[];draftCatalogueFilters=cloneCatalogueFilters(catalogueFilterState);updateFilterOptions();updateCatalogueFilterBar();syncCatalogueFiltersToUrl();renderBooks();}
function clearCatalogueEmptyState(){clearCatalogueFilters();const input=$("bookSearch");if(input)input.value="";const clear=$("clearBookSearch");if(clear)clear.hidden=true;const url=new URL(location.href);url.searchParams.delete("q");history.replaceState(history.state||{},"",url.pathname+url.search+url.hash);renderBooks();}
function openCatalogueFilterDrawer(){draftCatalogueFilters=cloneCatalogueFilters(catalogueFilterState);updateFilterOptions();updateFilterDrawerCount();const backdrop=$("catalogFilterBackdrop");if(backdrop){backdrop.hidden=false;document.body.classList.add("catalog-filter-open");$("closeCatalogFilters")?.focus();}}
function closeCatalogueFilterDrawer(){const backdrop=$("catalogFilterBackdrop");if(backdrop)backdrop.hidden=true;document.body.classList.remove("catalog-filter-open");$("openCatalogFilters")?.focus();}
function renderChips(){const host=$("categoryChips");if(!host)return;host.innerHTML=categories.map(c=>'<option value="'+esc(c)+'">'+(c==="All"?"All Categories":esc(c))+'</option>').join("");host.value=activeCategory;}
function renderBooks(){const q=($("bookSearch")?.value||"").trim().toLowerCase();const matches=books.filter(b=>{const language=catalogueLanguage(b),category=normalizeCatalogueCategory(b),group=(values,value)=>!values.length||values.includes(value);return group(catalogueFilterState.languages,language)&&group(catalogueFilterState.categories,category)&&([b.title,b.category,b.subcategory,b.description,language,b.author,b.storeName].join(" ").toLowerCase().includes(q));});const grid=$("bookGrid");if(!grid)return;grid.innerHTML=matches.map(b=>{const isCreator=!!b.sellerBook,liked=myBookLikes.has(String(b.id)),count=bookLikeCounts[String(b.id)]||0,language=catalogueLanguage(b),category=normalizeCatalogueCategory(b),previewReady=bookSupportsFreePreview(b);const previewButton='<button class="sample-btn book-sample-btn" type="button" data-preview-book="'+esc(b.id)+'" '+(b.comingSoon||!previewReady?"disabled":"")+' title="'+(!previewReady&&isCreator?"Seller has not enabled a preview yet":!previewReady?"Preview content is not available yet":"")+'">Preview</button>';return '<article class="book-card '+(b.soldOut?"book-card-sold":"")+'" data-open-book="'+esc(b.id)+'" tabindex="0" role="button" aria-label="View details for '+esc(b.title)+'">'+bookCreatorHeader(b)+'<div class="book-cover '+coverFrameClass(b.category)+'" style="background:linear-gradient(145deg,'+(b.colors?.[0]||"#c6b8df")+','+(b.colors?.[1]||"#65528d")+')" data-open-book="'+esc(b.id)+'"><span class="book-language-badge">'+esc(language)+'</span>'+coverMarkup(b)+'</div><div class="book-card-info"><div class="book-card-top-meta"><small class="book-taxonomy-badge">'+esc(language)+' <i aria-hidden="true">•</i> '+esc(category)+'</small><button type="button" class="book-like-btn '+(liked?"liked":"")+'" data-book-like="'+esc(b.id)+'" aria-pressed="'+liked+'" aria-label="'+(liked?"Unlike":"Like")+' '+esc(b.title)+'"><svg class="heart-icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M20.8 4.9a5.5 5.5 0 0 0-7.8 0L12 5.9l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.3 1-1a5.5 5.5 0 0 0 0-7.8Z"/></svg><span class="book-like-count">'+count+'</span></button></div><h3>'+esc(b.title)+'</h3><strong class="book-card-price">₹'+Number(b.price||0)+'</strong><div class="book-buy-row">'+(b.soldOut?'<span class="sold-out-badge">SOLD OUT</span>':previewButton)+'<button class="buy-btn" data-buy-book="'+esc(b.id)+'" '+(b.comingSoon||b.soldOut?"disabled":"")+'>'+(b.soldOut?"Sold Out":b.comingSoon?"Coming soon":"Buy ₹"+b.price+" →")+'</button></div></div></article>';}).join("");const empty=$("emptyState");if(empty){empty.hidden=matches.length>0;const clear=$("catalogEmptyClear");if(clear)clear.hidden=activeFilterCount()===0&&!q;}updateCatalogueFilterBar();}

let pageAudioCtx=null;
function getPageAudioContext(){
 if(pageAudioCtx)return pageAudioCtx;
 const AudioContextClass=window.AudioContext||window.webkitAudioContext;
 if(!AudioContextClass)return null;
 pageAudioCtx=new AudioContextClass();
 return pageAudioCtx;
}
function resumePageAudio(){
 try{const ctx=getPageAudioContext();if(ctx&&ctx.state==="suspended")ctx.resume().catch(error=>console.warn("Page audio resume skipped:",error));}
 catch(error){console.warn("Page audio initialization skipped:",error);}
}
function playRealisticPageFlipSound(isSoundEnabled=readerSoundEnabled){
 if(!isSoundEnabled)return;
 const now=performance.now();if(now-lastPageSoundAt<180)return;lastPageSoundAt=now;
 try{
  const ctx=getPageAudioContext();if(!ctx)return;
  if(ctx.state==="suspended")ctx.resume().catch(error=>console.warn("Page audio resume skipped:",error));
  const duration=0.26,sampleRate=ctx.sampleRate,bufferSize=Math.floor(sampleRate*duration);
  const buffer=ctx.createBuffer(1,bufferSize,sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<bufferSize;i++){
   const progress=i/bufferSize;
   const envelope=Math.sin(progress*Math.PI)*Math.pow(1-progress,0.8);
   data[i]=(Math.random()*2-1)*envelope;
  }
  const source=ctx.createBufferSource();source.buffer=buffer;
  const filter=ctx.createBiquadFilter();filter.type="bandpass";
  filter.frequency.setValueAtTime(950,ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2100,ctx.currentTime+duration);
  filter.Q.value=1.4;
  const gain=ctx.createGain();
  gain.gain.setValueAtTime(0.01,ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.32,ctx.currentTime+0.06);
  gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+duration);
  source.connect(filter);filter.connect(gain);gain.connect(ctx.destination);
  source.start();source.stop(ctx.currentTime+duration);
 }catch(error){console.warn("Page flip sound skipped:",error);}
}
function playPageTurnSound(force=false){playRealisticPageFlipSound(readerSoundEnabled||force);}
function updateReaderSoundButton(){
 const btn=$("readerSoundToggle");if(!btn)return;
 btn.textContent=readerSoundEnabled?"🔊 Sound on":"🔇 Sound off";
 btn.setAttribute("aria-pressed",String(readerSoundEnabled));
}

let annotationBook=null,annotationAllowed=false,annotationRows=[],selectionRange=null;
function getAnnotationClient(){return window.EbookAuth?.getClient?.();}
async function currentAuthUser(){const c=getAnnotationClient();if(!c)throw new Error("Supabase client is unavailable.");const result=await Promise.race([c.auth.getSession(),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Supabase login check timed out. Check your connection and retry.")),8000))]);if(result.error)throw result.error;return result.data?.session?.user||null;}
async function checkAnnotationAccess(book){
 const c=getAnnotationClient(),u=await currentAuthUser();if(!c||!u)return false;
 const {data:entitlements,error:entitlementError}=await c.from("ebook_book_entitlements").select("id,status,expires_at").eq("user_id",u.id).eq("book_id",book.id).eq("status","active").limit(1);
 if(!entitlementError&&entitlements?.some(x=>!x.expires_at||new Date(x.expires_at)>new Date()))return true;
 // A creator can annotate their own approved book without purchasing it from themselves.
 if(book.sellerBook){
  const {data:bookRow,error:bookError}=await c.from("ebook_seller_books").select("seller_id").eq("id",book.id).maybeSingle();
  if(!bookError&&bookRow?.seller_id){
   const {data:profile,error:profileError}=await c.from("ebook_seller_profiles").select("user_id").eq("id",bookRow.seller_id).maybeSingle();
   if(!profileError&&profile?.user_id===u.id)return true;
  }
 }
 return false;
}
function selectionToolbar(show){const el=$("annotationToolbar");if(!el)return;el.hidden=!show;if(show){const width=Math.min(520,window.innerWidth-16);el.style.left="50%";el.style.top="calc(env(safe-area-inset-top, 0px) + 96px)";el.style.bottom="auto";el.style.width="max-content";el.style.maxWidth=width+"px";el.style.transform="translateX(-50%)";}}
function selectedPageElement(range){let n=range?.commonAncestorContainer;return (n?.nodeType===1?n:n?.parentElement)?.closest(".page");}
function wrapSelectedRange(range,color,annotationId=""){
 try{const span=document.createElement("mark");span.className="ebook-highlight highlight-"+color;span.dataset.highlightColor=color;if(annotationId)span.dataset.annotationId=annotationId;span.title="Tap to remove this saved line";span.appendChild(range.extractContents());range.insertNode(span);}catch(e){console.warn("Could not display highlight locally",e);}
}
async function saveSelectedHighlight(color="yellow",note=""){
 const c=getAnnotationClient(),u=await currentAuthUser(),sel=window.getSelection();
 const range=selectionRange?.cloneRange()||(sel?.rangeCount?sel.getRangeAt(0).cloneRange():null);
 if(!annotationAllowed||!c||!u||!range)return notify("Line saving is available only while you own this active book.");
 const quote=range.toString().trim(),page=selectedPageElement(range);
 if(!page||!quote)return notify("Book ke andar pehle koi line select karein.");
 const pageNodes=[...$("flipBook").querySelectorAll(".page")],pageNumber=pageNodes.indexOf(page)+1;
 const para=range.startContainer.parentElement?.closest("p")||page,full=para.textContent||"",start=full.indexOf(quote);
 const prefix=start>=0?full.slice(Math.max(0,start-45),start):"",suffix=start>=0?full.slice(start+quote.length,start+quote.length+45):"";
 const {data,error}=await c.from("ebook_annotations").insert({user_id:u.id,book_id:annotationBook.id,kind:"highlight",page_number:pageNumber,quote,prefix,suffix,color,note}).select("id").single();
 if(error){console.error("Could not save line:",error);return notify("Line save nahi hui. Internet connection check karke dobara try karein.","error");}
 wrapSelectedRange(range,color,data.id);sel?.removeAllRanges();selectionRange=null;selectionToolbar(false);notify("✓ Line saved. Tap the marked line to remove it.");
}
async function saveCurrentBookmark(){
 const c=getAnnotationClient(),u=await currentAuthUser();if(!annotationAllowed||!c||!u)return notify("Bookmark ke liye book ka active access zaroori hai.");
 const pageNumber=(pageFlip?.getCurrentPageIndex?.()??0)+1;
 const {error}=await c.from("ebook_annotations").insert({user_id:u.id,book_id:annotationBook.id,kind:"bookmark",page_number:pageNumber,quote:""});
 if(error)return notify("Bookmark save nahi hua. Dobara try karein.");
 notify("Page bookmarked.");
}
function locateQuote(page,quote,prefix="",suffix="",color="yellow",annotationId=""){
 if(!page||!quote)return false;
 const walker=document.createTreeWalker(page,NodeFilter.SHOW_TEXT);let nodes=[],text="",n;
 while((n=walker.nextNode())){nodes.push({node:n,start:text.length,end:text.length+n.nodeValue.length});text+=n.nodeValue;}
 let at=-1;
 if(prefix){const candidate=text.indexOf(prefix+quote);if(candidate>=0)at=candidate+prefix.length;}
 if(at<0)at=text.indexOf(quote);
 if(at<0||(suffix&&text.slice(at+quote.length,at+quote.length+suffix.length)!==suffix))return false;
 const end=at+quote.length,first=nodes.find(x=>x.start<=at&&x.end>at),last=nodes.find(x=>x.start<end&&x.end>=end);
 if(!first||!last)return false;
 const range=document.createRange();range.setStart(first.node,at-first.start);range.setEnd(last.node,end-last.start);
 const mark=document.createElement("mark");mark.className="ebook-highlight highlight-"+(color||"yellow");mark.dataset.highlightColor=color||"yellow";if(annotationId)mark.dataset.annotationId=annotationId;mark.title="Tap to remove this saved line";mark.appendChild(range.extractContents());range.insertNode(mark);return true;
}
async function loadBookAnnotations(book){
 const c=getAnnotationClient(),u=await currentAuthUser();if(!c||!u)return [];
 const {data,error}=await c.from("ebook_annotations").select("*").eq("book_id",book.id).order("created_at",{ascending:false});
 if(error){console.warn("Could not load annotations",error);return [];}
 return data||[];
}
async function restoreBookHighlights(book){
 annotationRows=await loadBookAnnotations(book);
 const pages=[...$("flipBook").querySelectorAll(".page")];
 annotationRows.filter(x=>x.kind==="highlight").forEach(x=>{const page=pages[x.page_number-1];if(page)locateQuote(page,x.quote,x.prefix,x.suffix,x.color,x.id);});
}
async function clearCurrentBookHighlights(){
 const c=getAnnotationClient(),u=await currentAuthUser().catch(()=>null);
 if(!annotationAllowed||!c||!u||!annotationBook?.id)return notify("Highlight clearing is available only for an active book.","error");
 if(!window.confirm("Clear all saved highlights for this book? This cannot be undone."))return;
 const {data,error}=await c.from("ebook_annotations").delete().eq("user_id",u.id).eq("book_id",annotationBook.id).eq("kind","highlight").select("id");
 if(error){console.error("Could not clear highlights:",error);return notify("Highlights could not be cleared. Please try again.","error");}
 $("flipBook").querySelectorAll("mark.ebook-highlight").forEach(mark=>{const parent=mark.parentNode;if(!parent)return;while(mark.firstChild)parent.insertBefore(mark.firstChild,mark);mark.remove();});
 annotationRows=annotationRows.filter(row=>row.kind!=="highlight");
 await refreshMyMarks();
 notify("All highlights for this book have been cleared.");
}
function renderMyMarks(rows){
 const summary=$("dashboardMarksSummary"),count=$("dashboardMarksCount"),sectionCount=$("marksCount");
 if(count)count.textContent=String(rows.length);
 if(sectionCount)sectionCount.textContent=rows.length+" saved";
 if(summary){const latest=rows.find(x=>x.quote||x.note);summary.textContent=latest?(latest.quote||latest.note).replace(/\s+/g," ").slice(0,58):rows.length?"Your saved pages and highlights":"No saved lines yet";}
 const host=$("myMarksList");if(!host)return;
 if(!rows.length){host.innerHTML='<div class="marks-empty"><strong>No highlights or bookmarks yet</strong><p>Open an active book, select a line, and save it here.</p></div>';return;}
 host.innerHTML=rows.map(x=>{const b=books.find(v=>v.id===x.book_id);return '<article class="mark-card"><div class="mark-card-head"><span class="mark-kind">'+(x.kind==="bookmark"?"🔖 Bookmark":"✦ Highlight")+'</span><span>Page '+x.page_number+'</span></div><strong>'+esc(b?.title||x.book_id)+'</strong>'+(x.quote?'<p class="mark-quote">'+esc(x.quote)+'</p>':'')+(x.note?'<p class="mark-note">'+esc(x.note)+'</p>':'')+'<div class="mark-actions"><button type="button" data-mark-open="'+esc(x.book_id)+'" data-mark-page="'+x.page_number+'">Open page</button>'+(x.kind==="highlight"?'<button type="button" data-mark-edit="'+x.id+'">Edit note</button>':'')+'<button type="button" data-mark-delete="'+x.id+'">Remove</button></div></article>';}).join("");
}
async function refreshMyMarks(){
 const c=getAnnotationClient(),u=await currentAuthUser();if(!c||!u)return renderMyMarks([]);
 const {data,error}=await c.from("ebook_annotations").select("*").order("created_at",{ascending:false});
 if(error){renderMyMarks([]);return;}
 renderMyMarks(data||[]);
}
async function deleteSavedAnnotation(id){
 const c=getAnnotationClient(),u=await currentAuthUser();
 if(!c||!u)return {error:new Error("Please sign in again.")};
 const {data,error}=await c.from("ebook_annotations").delete().eq("id",id).eq("user_id",u.id).select("id");
 if(error)return {error};
 if(!data||!data.length)return {error:new Error("Saved item was not found or could not be deleted.")};
 document.querySelectorAll("mark.ebook-highlight[data-annotation-id]").forEach(mark=>{
  if(mark.dataset.annotationId!==String(id))return;
  const parent=mark.parentNode;mark.replaceWith(...mark.childNodes);parent&&parent.normalize();
 });
 annotationRows=annotationRows.filter(row=>String(row.id)!==String(id));
 await refreshMyMarks();
 return {error:null};
}

function withdrawalDisplayId(id){const raw=String(id||"").replace(/[^a-f0-9]/gi,"").toUpperCase();return "#WD-"+(raw.length===32?raw.slice(0,8)+"-"+raw.slice(8,12)+"-"+raw.slice(12,16)+"-"+raw.slice(16,20)+"-"+raw.slice(20):raw||"REFERENCE-PENDING");}
function cleanWithdrawalNote(value){return String(value||"").replace(/\b[\w.-]+\.(?:html|js|css|sql)\b/gi,"").replace(/\s+/g," ").trim();}
function notify(t,type){const el=$("toast");if(!el)return;const message=String(t||"");const isError=type==="error"||/error|failed|invalid|could not|unable|not found|check /i.test(message);el.dataset.kind=isError?"error":"success";el.innerHTML=`<span class="toast-mark" aria-hidden="true">${isError?"!":"✓"}</span><span class="toast-message"></span>`;el.querySelector(".toast-message").textContent=message;el.setAttribute("role",isError?"alert":"status");el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3600);}
function showBook(id){selectedBook=books.find(b=>String(b.id)===String(id));if(!selectedBook)return;updateBookStructuredData(selectedBook);
 const book=selectedBook,shopName=book.sellerBook?(book.storeName||"Creator Store"):"EBOOK LEARN",logoId=Number(book.sellerLogoId)||1,verified=book.sellerBook?(book.sellerVerified===true||["approved","active","verified"].includes(String(book.sellerStatus||"").toLowerCase())):true;
 $("modalCover").className="modal-cover "+coverFrameClass(book.category);
 $("modalCover").style.background=`linear-gradient(145deg,${book.colors?.[0]||"#d8d1eb"},${book.colors?.[1]||"#76659e"})`;
 $("modalCover").innerHTML=coverMarkup(book);
 $("modalCategory").textContent="";
 $("modalTitle").textContent=book.title||"Book Details";
 $("bookDetailAuthor").textContent=book.author||"Not specified";
 $("bookDetailAuthorVerified").hidden=!verified;
 const language=book.languageLabel||book.language||"Not specified",pages=Number(book.pageCount||book.page_count||book.pages_count||0),category=book.subcategory||book.category||"Not specified";
 $("modalMeta").innerHTML=[language,pages>0?pages+" Pages":"Page count not provided",category].map((value,index)=>'<span class="book-details-pill pill-'+index+'">'+esc(value)+'</span>').join("");
 const logo=$("bookDetailsShopLogo");if(logo){logo.className="book-details-shop-logo shop-logo-"+logoId;logo.innerHTML=shopLogoSvg(logoId);}
 $("bookDetailsShopName").textContent=shopName;
 $("bookDetailsShopMeta").textContent=book.sellerBook?"Creator Store":"Official EBOOK LEARN Store";
 $("bookDetailsShopVerified").hidden=!verified;
 $("bookDetailsShopCard").dataset.sellerId=book.sellerId||"";
 $("modalDescription").textContent=book.description||"Description not available.";
 $("bookDetailsReadMore").hidden=String(book.description||"").length<190;
 const like=$("bookDetailWishlist"),liked=myBookLikes.has(String(book.id));if(like){like.dataset.bookLike=String(book.id);like.classList.toggle("liked",liked);like.setAttribute("aria-pressed",String(liked));like.setAttribute("aria-label",liked?"Remove from wishlist":"Add to wishlist");}
 const price="₹"+Number(book.price||0).toLocaleString("en-IN");$("modalPrice").textContent=price;
 const previewBtn=$("previewBook"),categoryAllowsPreview=bookSupportsFreePreview(book);
 if(previewBtn){previewBtn.hidden=!categoryAllowsPreview||!Array.isArray(book.previewPages)||!book.previewPages.length;previewBtn.disabled=!categoryAllowsPreview||!!book.comingSoon;previewBtn.textContent="Free Preview";previewBtn.title=!categoryAllowsPreview?"Free preview is not available":book.sellerBook&&!book.previewEnabled?"Seller has disabled free preview":"";}
 const buy=$("buyBook");buy.disabled=!!book.comingSoon||!!book.soldOut;buy.innerHTML=(book.soldOut?"Sold Out":book.comingSoon?"Coming soon":"Buy Now · "+price)+' <span>→</span>';
 $("bookModal").classList.add("open");$("bookModal").setAttribute("aria-hidden","false");document.body.classList.add("book-details-open");
 const scroller=document.querySelector(".book-details-scroll");if(scroller)scroller.scrollTop=0;
}
function closeModal(){$("bookModal").classList.remove("open");$("bookModal").setAttribute("aria-hidden","true");document.body.classList.remove("book-details-open");updateBookStructuredData();}

function openReaderGuide(mode="all"){
 const panel=$("readerGuide");if(!panel)return;
 const title=$("readerGuideTitle"),pages=$("readerGuidePages");
 if(mode==="lines"){
  title.textContent="How to select and save highlights";
  pages.innerHTML='<article class="reader-guide-step"><div class="reader-guide-icon">🖍️</div><h3>1. Turn on selection</h3><p>Press and hold any line in the book. The Highlight and Note tools appear automatically.</p></article><article class="reader-guide-step"><div class="reader-guide-icon">👆</div><h3>2. Select a line</h3><p>Press and hold the book text, then drag to select it. Tap <b>Save highlight</b>.</p></article><article class="reader-guide-step"><div class="reader-guide-icon">↩️</div><h3>3. Remove a highlight</h3><p>Tap a saved highlighted line and confirm if you want to remove it.</p></article>';
 }else{
  title.textContent="How to read a book";
  pages.innerHTML='<article class="reader-guide-step"><div class="reader-guide-icon">📖</div><h3>Turn to the next page</h3><p>Swipe left or tap the right edge to turn the page. Tap the centre to hide or show the reader controls.</p><div class="reader-guide-demo"><span>Right page</span><b>←</b><span>Next</span></div></article><article class="reader-guide-step"><div class="reader-guide-icon">↩️</div><h3>Return to the previous page</h3><p>Swipe right or tap the left edge to return to the previous page.</p><div class="reader-guide-demo"><span>Previous</span><b>→</b><span>Back</span></div></article><article class="reader-guide-step"><div class="reader-guide-icon">🖍️</div><h3>Highlight a line</h3><p>Press and hold the text to select it. The Highlight and Note tools appear automatically; tap a saved highlight to remove it.</p></article>';
 }
 panel.hidden=false;
}
function closeReaderGuide(){
 const panel=$("readerGuide");if(panel)panel.hidden=true;
 try{localStorage.setItem("ebook_reader_guide_seen","1");}catch(e){}
}
let readerOpenToken=0,readerHistoryState=false,readerPageIndex=0,readerPreviewMode=false;
let readerTheme=localStorage.getItem("ebook-reader-theme")||"light",readerFontScale=Math.max(.85,Math.min(1.35,Number(localStorage.getItem("ebook-reader-font-scale")||1)));
function applyReaderAppearance(){const overlay=$("readerOverlay");if(!overlay)return;overlay.classList.remove("reader-theme-light","reader-theme-sepia","reader-theme-dark");overlay.classList.add("reader-theme-"+readerTheme);overlay.style.setProperty("--reader-font-scale",String(readerFontScale));overlay.style.setProperty("--reader-font-size",(16*readerFontScale)+"px");$("readerFontSize").textContent=Math.round(readerFontScale*100)+"%";document.querySelectorAll("[data-reader-theme]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.readerTheme===readerTheme)));}
function updateReaderProgress(page,total){const fill=$("readerProgressFill"),track=$("readerProgressTrack");const percent=total>0?Math.max(0,Math.min(100,Math.round(page/total*100))):0;if(fill)fill.style.width=percent+"%";if(track)track.setAttribute("aria-valuenow",String(percent));}
function updatePreviewEndCard(isPreview,page,total){const card=$("previewEndCard");if(!card)return;const visible=!!isPreview&&page>=total;card.hidden=!visible;if(visible&&selectedBook){const title=$("previewEndTitle"),bookTitle=$("previewEndBookTitle"),price=$("previewEndPrice"),cover=$("previewEndCover");if(title)title.textContent="Your free sample is complete";if(bookTitle)bookTitle.textContent=selectedBook.title||"Unlock the complete book";if(price)price.textContent="₹"+Number(selectedBook.price||0).toLocaleString("en-IN");if(cover){cover.src=selectedBook.coverImage||"assets/ebook-marketplace-logo.jpg";cover.alt=(selectedBook.title||"Book")+" cover";cover.onerror=()=>{cover.onerror=null;cover.src="assets/ebook-marketplace-logo.jpg";};}}}
function getReaderProgress(bookId){try{const all=JSON.parse(localStorage.getItem("ebook_reading_progress_v1")||"{}");return all[String(bookId)]||null;}catch(e){return null;}}
function saveReaderProgress(bookId,page,total){if(!bookId||!Number.isFinite(page)||!Number.isFinite(total)||total<1)return;try{const all=JSON.parse(localStorage.getItem("ebook_reading_progress_v1")||"{}");all[String(bookId)]={page:Math.max(1,Math.min(total,page)),total,updatedAt:Date.now()};localStorage.setItem("ebook_reading_progress_v1",JSON.stringify(all));}catch(e){}}
function readerProgressMarkup(bookId){const p=getReaderProgress(bookId);if(!p||!p.total)return "";const percent=Math.max(0,Math.min(100,Math.round(p.page/p.total*100)));const readDate=p.updatedAt?new Date(p.updatedAt):null;const validDate=readDate&&!Number.isNaN(readDate.getTime());const today=validDate&&readDate.toDateString()===new Date().toDateString();const lastRead=validDate?(today?"Last read today":"Last read "+readDate.toLocaleDateString(undefined,{day:"numeric",month:"short",year:readDate.getFullYear()===new Date().getFullYear()?undefined:"numeric"})):"";return '<div class="owned-reading-progress"><div><span>Page '+p.page+' of '+p.total+'</span><b>'+percent+'% completed</b></div><i><span style="width:'+percent+'%"></span></i>'+(lastRead?'<small class="owned-last-read">'+lastRead+'</small>':"")+'</div>';}

/* Clean seller TXT manuscripts and repaginate them at read time.
   This deliberately runs for every seller book, including older approved uploads. */
function paginateSellerManuscript(raw){
 const source=String(raw||"").replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").replace(/[\u00a0\u2007\u202f]/g," ");
 const lines=source.split("\n").map(line=>line.replace(/[\t ]+/g," ").trim());
 const cleaned=[];
 for(const line of lines){
  if(!line||/^[-_=~*·•.]{3,}$/.test(line)) { if(cleaned.length&&cleaned[cleaned.length-1]!=="")cleaned.push(""); continue; }
  cleaned.push(line);
 }
 const isHeading=line=>{
  if(!line||line.length>110)return false;
  if(/^(?:adhyay(?:a)?|अध्याय|अध्यायः|chapter|part|भाग|खंड|खण्ड)\s*(?:no\.?\s*)?[0-9०-९ivxlcdm]*\s*[:.\-–—]?\s*.*$/i.test(line))return true;
  if(/^(?:प्रस्तावना|भूमिका|परिचय|निष्कर्ष|उपसंहार|समापन|introduction|conclusion|preface|foreword|epilogue|contents|अनुक्रमणिका)$/i.test(line))return true;
  return line.length>=4&&line.length<=78&&/[A-Z]/.test(line)&&line===line.toLocaleUpperCase()&&!/[.!?।]$/.test(line)&&line.split(/\s+/).length<=10;
 };
 const blocks=[];let paragraph=[],pendingHeading="";
 const flushParagraph=()=>{const text=paragraph.join(" ").replace(/\s+/g," ").trim();if(text){blocks.push({heading:pendingHeading, text});pendingHeading="";}paragraph=[];};
 for(const line of cleaned){
  if(!line){flushParagraph();continue;}
  if(isHeading(line)){flushParagraph();if(pendingHeading)blocks.push({heading:pendingHeading,text:""});pendingHeading=line.replace(/\s*[:\-–—]+$/,"").trim();continue;}
  paragraph.push(line);
 }
 flushParagraph();if(pendingHeading)blocks.push({heading:pendingHeading,text:""});
 const maxChars=1200,maxWords=160,pages=[];let current={title:"",paragraphs:[],chars:0,words:0};
 const flushPage=()=>{if(current.paragraphs.length){pages.push({title:current.title,paragraphs:current.paragraphs});current={title:"",paragraphs:[],chars:0,words:0};}};
 const countWords=s=>(s.match(/\S+/g)||[]).length;
 const addText=text=>{
  let rest=String(text||"").trim();if(!rest)return;
  const sentences=rest.match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g)||[rest];let chunk="";
  const pushChunk=part=>{
   const words=countWords(part);
   if(current.paragraphs.length&&(current.chars+part.length+1>maxChars||current.words+words>maxWords))flushPage();
   current.paragraphs.push(part.trim());current.chars+=part.length;current.words+=words;
  };
  for(const sentence of sentences){
   const s=sentence.trim();if(!s)continue;
   if(s.length>maxChars){
    if(chunk){pushChunk(chunk);chunk="";}
    const words=s.split(/\s+/);let piece="";
    for(const word of words){if(piece&&(piece.length+word.length+1>maxChars||countWords(piece)>=maxWords)){pushChunk(piece);piece="";}piece+=(piece?" ":"")+word;}
    if(piece)chunk=piece;
   }else if(chunk&&(chunk.length+s.length+1>maxChars||countWords(chunk)+countWords(s)>maxWords)){pushChunk(chunk);chunk=s;}
   else chunk+=(chunk?" ":"")+s;
  }
  if(chunk)pushChunk(chunk);
 };
 for(const block of blocks){
  if(block.heading){if(current.paragraphs.length)flushPage();current.title=block.heading;}
  if(block.text)addText(block.text);
 }
 flushPage();
 return pages;
}


async function loadReaderLibrary(src,globalName){if(window[globalName])return window[globalName];if(!window.__ebookReaderLibraries)window.__ebookReaderLibraries={};if(window.__ebookReaderLibraries[src])return window.__ebookReaderLibraries[src];window.__ebookReaderLibraries[src]=new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=src;script.async=true;script.onload=()=>window[globalName]?resolve(window[globalName]):reject(new Error("Reader library did not initialize."));script.onerror=()=>reject(new Error("Could not load the document reader. Check your internet connection and retry."));document.head.appendChild(script);});try{return await window.__ebookReaderLibraries[src];}catch(error){delete window.__ebookReaderLibraries[src];throw error;}}
function paginateExtractedDocument(text,label){const source=String(text||"").replace(/\r/g,"\n").replace(/[\t ]+/g," ").replace(/\n{3,}/g,"\n\n").trim();if(!source)throw new Error("This document contains no selectable text. Scanned-image PDFs are not supported yet.");const pages=paginateSellerManuscript(source);if(!pages.length)throw new Error("No readable text was found in this document.");return pages.map((page,index)=>({...page,title:page.title||label+" · Section "+(index+1)}));}
async function extractPdfPages(buffer){const pdfjs=await loadReaderLibrary("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js","pdfjsLib");pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";const doc=await pdfjs.getDocument({data:new Uint8Array(buffer)}).promise;if(doc.numPages>500)throw new Error("PDFs are limited to 500 pages for smooth mobile reading.");const sections=[];for(let n=1;n<=doc.numPages;n++){const page=await doc.getPage(n),content=await page.getTextContent(),text=content.items.map(x=>x.str||"").join(" ").replace(/\s+/g," ").trim();if(text)sections.push({title:"Page "+n,body:text});}if(!sections.length)throw new Error("No selectable text found. Image-only/scanned PDFs are not supported yet.");return sections.flatMap(x=>paginateExtractedDocument(x.body,x.title));}
async function extractEpubPages(buffer){const ePub=await loadReaderLibrary("https://cdn.jsdelivr.net/npm/epubjs@0.3.93/dist/epub.min.js","ePub"),book=ePub(buffer);try{await book.ready;const items=book.spine?.spineItems||[];if(!items.length)throw new Error("EPUB table of contents is empty or invalid.");if(items.length>500)throw new Error("EPUB books are limited to 500 reading sections.");const sections=[];for(let i=0;i<items.length;i++){const item=items[i],doc=await book.load(item.href),body=doc?.body?.innerText||doc?.documentElement?.textContent||"",clean=body.replace(/\s+/g," ").trim();if(clean)sections.push({title:"EPUB · "+(i+1),body:clean});}if(!sections.length)throw new Error("No readable text was found in this EPUB.");return sections.flatMap(x=>paginateExtractedDocument(x.body,x.title));}finally{try{book.destroy();}catch(e){}}}
/* Offline ink-art library and page insight generator. */
const READER_INK_ART=[
{id:"book",keys:/book|read|page|ज्ञान|किताब|पुस्तक|पढ़|अध्ययन/i,label:"ज्ञान",svg:'<path d="M12 6C9 3 5 3 2 5v14c4-2 7-1 10 2 3-3 6-4 10-2V5c-3-2-7-2-10 1Z"/><path d="M12 6v15"/>'
},{id:"peace",keys:/peace|calm|शांति|सुकून|मन|ध्यान|चिंता/i,label:"शांति",svg:'<path d="M12 21s-8-4.5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6.5-8 11-8 11Z"/><path d="M3 4c2 0 3 1 4 3"/>'
},{id:"time",keys:/time|समय|वक्त|क्षण|घड़ी|clock/i,label:"समय",svg:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2M5 3 3 5M19 3l2 2"/>'
},{id:"lamp",keys:/light|lamp|दीप|दीया|रोशनी|अंधेरा|उम्मीद/i,label:"प्रकाश",svg:'<path d="M12 3c-4 4-5 7-5 10a5 5 0 0 0 10 0c0-3-1-6-5-10Z"/><path d="M5 19h14M8 22h8"/>'
},{id:"idea",keys:/idea|thought|विचार|सोच|कल्पना|mind|मनन/i,label:"विचार",svg:'<path d="M8 17c0-2-3-3-3-7a7 7 0 1 1 14 0c0 4-3 5-3 7Z"/><path d="M9 20h6M10 23h4M12 1v2"/>'
},{id:"tree",keys:/nature|tree|पेड़|वृक्ष|प्रकृति|जड़|पत्ता/i,label:"प्रकृति",svg:'<path d="M12 21V9M12 13c-7 0-9-4-8-8 5 0 8 2 8 8ZM12 10c0-6 3-9 8-8 1 5-2 8-8 8Z"/>'
},{id:"heart",keys:/love|प्रेम|प्यार|दिल|हृदय|रिश्ता|परिवार/i,label:"भावना",svg:'<path d="M12 21S3 15 3 8a4 4 0 0 1 9-2 4 4 0 0 1 9 2c0 7-9 13-9 13Z"/>'
},{id:"mountain",keys:/journey|सफर|यात्रा|रास्ता|मंजिल|पहाड़|संघर्ष/i,label:"यात्रा",svg:'<path d="m2 20 7-13 4 7 3-5 6 11H2Z"/><path d="m15 4 1-2 1 2 2 1-2 1-1 2-1-2-2-1Z"/>'
},{id:"seed",keys:/growth|बीज|विकास|सीख|शुरुआत|बदलाव|परिवर्तन/i,label:"विकास",svg:'<path d="M12 21V10M12 14C5 14 3 9 4 5c5 0 8 3 8 9ZM12 11c0-6 4-9 8-8 1 5-2 8-8 8Z"/>'
},{id:"feather",keys:/write|लेखन|शब्द|कहानी|लेख|कलम|कविता/i,label:"लेखन",svg:'<path d="M20 3C10 2 4 7 4 14c0 3 2 5 5 5 7 0 12-6 11-16Z"/><path d="M3 22 14 10M8 17l-1-5"/>'
},{id:"sun",keys:/hope|सूरज|सूर्य|सुबह|आशा|प्रकाश/i,label:"आशा",svg:'<circle cx="12" cy="12" r="4"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3"/>'
},{id:"bridge",keys:/trust|विश्वास|भरोसा|सेतु|संबंध|साथ/i,label:"विश्वास",svg:'<path d="M2 19h20M4 19V9c4-5 12-5 16 0v10M4 12h16M8 9v10M16 9v10"/>'
},{id:"compass",keys:/goal|लक्ष्य|दिशा|निर्णय|चुनाव|मकसद/i,label:"दिशा",svg:'<circle cx="12" cy="12" r="10"/><path d="m15.5 8.5-2.5 7-4.5 1 2-5.5 5-2.5Z"/>'
},{id:"rain",keys:/rain|बारिश|वर्षा|आंसू|दुख|कठिन/i,label:"धैर्य",svg:'<path d="M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 1 6Z"/><path d="m8 17-2 4m8-4-2 4m8-4-2 4"/>'
},{id:"flower",keys:/beauty|फूल|खुशी|सुंदर|मुस्कान|जीवन/i,label:"जीवन",svg:'<circle cx="12" cy="12" r="2.5"/><path d="M12 9C5 8 7 2 12 4c5-2 7 4 0 5ZM15 12c1-7 7-5 5 0 2 5-4 7-5 0ZM12 15c7 1 5 7 0 5-5 2-7-4 0-5ZM9 12c-1 7-7 5-5 0-2-5 4-7 5 0Z"/>'
},{id:"candle",keys:/truth|सच|सत्य|ईमान|नैतिक|चरित्र/i,label:"सत्य",svg:'<path d="M8 21h8l-1-12H9L8 21ZM12 9c-3-3 1-5 0-8 4 3 3 6 0 8Z"/><path d="M6 22h12"/>'
},{id:"birds",keys:/freedom|स्वतंत्र|आज़ादी|उड़ान|सपना|आकाश/i,label:"उड़ान",svg:'<path d="M2 14c4-7 8-7 10-1 2-6 6-6 10 1M5 18c3-3 5-3 7 0 2-3 4-3 7 0"/>'
},{id:"hands",keys:/help|सेवा|मदद|करुणा|दयालु|दान/i,label:"करुणा",svg:'<path d="m3 13 5-5 4 2 4-2 5 5-7 7-4-3-3 2-4-6Z"/><path d="m8 8 2-3 3 2 3-2 2 3"/>'
},{id:"balance",keys:/balance|संतुलन|न्याय|समानता|सही|गलत/i,label:"संतुलन",svg:'<path d="M12 3v18M5 7h14M5 7l-4 8h8L5 7ZM19 7l-4 8h8l-4-8ZM7 22h10"/>'
}];
function readerSmartMeaning(paragraphs){
 const text=paragraphs.join(" ").replace(/\\s+/g," ").trim();
 const sentences=text.match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g)||[];
 const candidates=sentences.map(s=>s.trim()).filter(s=>s.length>=34&&s.length<=190);
 if(!candidates.length)return text.length>190?text.slice(0,187).trim()+"…":text;
 const score=s=>Math.min(s.length,130)/12+(/[—,:;]/.test(s)?1:0)+(/(?:क्योंकि|इसलिए|लेकिन|यही|अर्थ|मतलब|सीख|याद|जरूरी|महत्व|because|therefore|however|means|remember|important|learn)/i.test(s)?2:0);
 return candidates.sort((a,b)=>score(b)-score(a))[0];
}
function applyReaderSmartFill(host){
 if(!host)return;
 host.querySelectorAll(".page:not(.cover-page)").forEach(page=>{
  const slot=page.querySelector(".reader-smart-fill"),body=page.querySelector(".reader-page-body");
  if(!slot||!body)return;
  const paragraphs=[...body.querySelectorAll("p")].map(p=>p.textContent.trim()).filter(Boolean);
  if(!paragraphs.length)return;
  const gap=page.clientHeight-(body.offsetTop+body.offsetHeight)-54;
  if(gap<126){slot.hidden=true;return;}
  const allText=paragraphs.join(" "),art=READER_INK_ART.find(item=>item.keys.test(allText))||READER_INK_ART[0];
  const meaning=readerSmartMeaning(paragraphs);
  slot.innerHTML='<div class="reader-smart-art"><svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round">'+art.svg+'</g></svg><span>INK NOTE · '+esc(art.label)+'</span></div><div class="reader-smart-meaning"><small>मुख्य विचार</small><p>'+esc(meaning)+'</p></div>';
  slot.hidden=false;if(slot.offsetHeight>gap-8)slot.hidden=true;
 });
}

function resetReaderHost(){
 setReaderLoading(selectedBook,false);const overlay=$("readerOverlay");
 const stage=overlay?.querySelector(".reader-stage");
 const current=$("flipBook");
 // PageFlip may detach or wrap its mount while cleaning up. Always put
 // exactly one fresh #flipBook node back inside the reader stage.
 const clean=document.createElement("div");
 clean.id="flipBook";
 clean.className="flip-book";
 if(current?.parentNode)current.replaceWith(clean);
 else if(stage)stage.appendChild(clean);
 else throw new Error("Reader stage is unavailable. Please reload the page.");
 
 return clean;
}
function setReaderLoading(book,visible){
 const panel=$("readerLoading");if(!panel)return;
 if(visible){
  const cover=$("readerLoadingCover"),title=$("readerLoadingTitle");
  if(title)title.textContent=book?.title||"Your book";
  if(cover)cover.innerHTML=book?.coverImage?'<img src="'+esc(book.coverImage)+'" alt="" loading="eager">':coverMarkup(book||{title:"EBOOK LEARN",icon:"▤"});
  panel.hidden=false;
 }else panel.hidden=true;
}
async function openReader(book,options={}){
 if(!book)return;
 if(options.preview&&!bookSupportsFreePreview(book)){notify("Free preview is available for eBooks only.","error");return;}
  if(options.preview&&book.sellerBook&&(!book.previewEnabled||!Array.isArray(book.previewPages)||!book.previewPages.length)){notify("The seller has not enabled a free preview for this book.","error");return;}
 const token=++readerOpenToken;
 if(pageFlip){const oldFlip=pageFlip;pageFlip=null;try{oldFlip.destroy()}catch(e){console.warn("Previous reader cleanup:",e)}}
 // Recreate the empty reader mount for every session. PageFlip attaches
 // pointer/touch/resize handlers to its DOM; a fresh node prevents handlers
 // or generated wrappers from a closed session affecting the next open.
 const host=resetReaderHost();
 const readerCategory=String(book.category||"E-Book").trim().toLowerCase();
 const readerMode=readerCategory==="poetry"?"poetry":readerCategory==="lyrics"?"lyrics":"ebook";
 host.classList.remove("mode-ebook","mode-poetry","mode-lyrics");
 host.classList.add("mode-"+readerMode);
 readerPageIndex=0;readerPreviewMode=!!options.preview;applyReaderAppearance();updateReaderProgress(0,1);$("readerOverlay").classList.remove("reader-chrome-hidden");$("readerAppearancePanel").hidden=true;$("readerAppearanceToggle").setAttribute("aria-expanded","false");
 const previewEndCard=$("previewEndCard");if(previewEndCard)previewEndCard.hidden=true;
 selectedBook=book;annotationBook=book;annotationAllowed=false;selectionRange=null;selectionToolbar(false);
 $("readerAnnotationActions").hidden=true;$("readerTitle").textContent=book.title;
 $("readerOverlay").classList.add("open");document.body.classList.add("reader-open");$("readerOverlay").setAttribute("aria-hidden","false");
 document.body.style.overflow="hidden";document.documentElement.style.overflow="hidden";
 $("pageCounter").textContent="Loading book…";setReaderLoading(book,true);
 const accessCheck=checkAnnotationAccess(book).catch(error=>{console.warn("Book annotation access check failed:",error);return false;});
 let pages=[];
 if(book.sellerBook&&options.preview){
  const previewPages=Array.isArray(book.previewPages)?book.previewPages.slice(0,2):[];
  if(!book.previewEnabled||!previewPages.length){notify("Free preview is not available for this book.","error");closeReader();return;}
  pages=previewPages.map((body,i)=>({title:"Free Preview · Page "+(i+1),body:String(body||"")}));
 }else if(book.sellerBook){
  try{
   const c=getAnnotationClient();if(!c)throw new Error("Login service unavailable.");
   const {data:fileRow,error:fileError}=await c.from("ebook_seller_books").select("manuscript_path,manuscript_type,status").eq("id",book.id).in("status",["approved","sold"]).maybeSingle();
   if(fileError||!fileRow?.manuscript_path)throw fileError||new Error("Protected manuscript path is unavailable.");
   const result=await c.storage.from("ebook-seller-files").createSignedUrl(fileRow.manuscript_path,180);
   if(result.error||!result.data?.signedUrl)throw result.error||new Error("A verified purchase is required to sign this file.");
   const res=await fetch(result.data.signedUrl);if(!res.ok)throw new Error("Book file unavailable");
   const fileType=String(fileRow.manuscript_type||"txt").toLowerCase();
   if(fileType==="pdf")pages=await extractPdfPages(await res.arrayBuffer());
   else if(fileType==="epub")pages=await extractEpubPages(await res.arrayBuffer());
   else pages=paginateSellerManuscript(await res.text());
   if(!pages.length)throw new Error("Empty manuscript");
  }catch(error){if(token!==readerOpenToken)return;console.error(error);notify("This eBook could not be opened. Check your purchase access.","error");closeReader();return;}
 }else if(book.manuscriptId&&options.preview){
  const previews=Array.isArray(book.previewPages)&&book.previewPages.length?book.previewPages:(book.chapters||[]).map(chapter=>chapter[1]);
  pages=previews.slice(0,2).map((body,i)=>({title:"Free Preview · Page "+(i+1),body:String(body||"")}));
  if(!pages.length){notify("A public preview is not available for this book.","error");closeReader();return;}
 }else if(book.manuscriptId){
  try{
   const c=getAnnotationClient(),user=await currentAuthUser();
   if(!c||!user)throw new Error("Please sign in to read your purchased book.");
   const result=await c.rpc("ebook_read_book_manuscript",{p_book_id:String(book.manuscriptId)});
   if(result.error)throw result.error;
   const raw=String(result.data||"");
   if(!raw.trim())throw new Error("Book manuscript is empty.");
   const parts=raw.split(/\n[-=]{10,}\n(?=(?:PART \d+ \(PAGES|অংশ [০-৯]+ \(পৃষ্ঠা))/).slice(1);
   let expectedSection=1;
   for(let i=0;i<parts.length;i++){
    const part=parts[i].trim();if(!part)continue;
    const blocks=part.split(/\n{2,}(?=[0-9০-৯]{1,2}\. [^\n]+\n)/);
    for(const block of blocks){
     const lines=block.trim().split("\n"),headingMatch=lines[0]?.match(/^([0-9০-৯]{1,2})\. /);
     const sectionNumber=headingMatch?Number(headingMatch[1].replace(/[০-৯]/g,d=>String("০১২৩৪৫৬৭৮৯".indexOf(d)))):0;
     if(!headingMatch||sectionNumber!==expectedSection)continue;
     expectedSection++;pages.push({title:lines[0].replace(/^[0-9০-৯]{1,2}\. /,""),body:lines.slice(1).join("\n").trim(),part:i+1});
    }
   }
   if(!pages.length){pages=parts.map((part,i)=>part.trim()?{title:"Part "+(i+1),body:part.trim()}:null).filter(Boolean);}
   if(!pages.length)throw new Error("The manuscript file contains no readable sections.");
  }catch(error){if(token!==readerOpenToken)return;console.error("Protected manuscript access failed:",error);notify("Full book access requires a verified purchase. Please sign in and check your payment status.","error");closeReader();return;}

 }else{
  pages=(book.chapters||[]).map(chapter=>({title:chapter[0],body:chapter[1]}));
  if(!pages.length){notify("This book has no readable content yet.","error");closeReader();return;}
 }
 if(token!==readerOpenToken)return;
 if(options.preview)pages=pages.slice(0,2);
 pages=[{cover:true,title:book.title},...pages];
 pages.forEach((p,i)=>{
  const el=document.createElement("div");el.className="page"+(p.cover?" cover-page":"")+" mode-"+readerMode;
  const pageParagraphs=Array.isArray(p.paragraphs)?p.paragraphs:(p.body?[String(p.body)]:[]);
  el.innerHTML=p.cover?'<div>EBOOK LEARN</div><div style="font-size:42px;margin:20px">❝</div><h2>'+esc(p.title)+'</h2><small>100-PAGE DIGITAL EDITION</small>':(readerMode==="lyrics"?'<div class="reader-lyrics-mark" aria-hidden="true">♫</div>':"")+(p.title?'<h3 class="reader-chapter-heading">'+esc(p.title)+'</h3>':"")+'<div class="reader-page-body">'+pageParagraphs.map(text=>'<p>'+esc(text).replace(/\n/g,"<br>")+'</p>').join("")+'</div><aside class="reader-smart-fill" hidden aria-label="Page insight and illustration"></aside><div class="reader-page-number">'+(i+1)+'</div>';
  host.appendChild(el);
 });
 // Initialise the reader immediately. Annotation permission is checked in the background;
 // a slow Supabase session check must never leave the book stuck on "Loading book…".
 $("readerAnnotationActions").hidden=true;
 $("highlightSelection").textContent="✎ Select lines";
 let readerFallback=false;
 const stage=$("readerOverlay").querySelector(".reader-stage");
 const stageRect=stage.getBoundingClientRect();
 const stageWidth=Math.max(260,Math.floor(stageRect.width-24));
 const stageHeight=Math.max(360,Math.floor(stageRect.height-24));
 const mobileReader=window.matchMedia("(max-width: 900px)").matches ||
   (navigator.maxTouchPoints>0 && window.innerWidth<=1100);
 if(mobileReader){
  // Keep the real PageFlip engine on phones, but force portrait single-page mode.
  // Width/height are the dimensions of ONE page, not a two-page spread.
  try{
   if(!window.St?.PageFlip)throw new Error("PageFlip library unavailable");
   const visualWidth=Math.floor(window.visualViewport?.width||window.innerWidth||stageWidth);
   const visualHeight=Math.floor(window.visualViewport?.height||window.innerHeight||stageHeight);
   const pageWidth=Math.max(240,Math.min(visualWidth-32,520));
   const pageHeight=Math.max(340,Math.min(visualHeight-158,740));
   host.classList.add("mobile-pageflip");
   host.style.width=pageWidth+"px";host.style.height=pageHeight+"px";
   host.style.maxWidth="calc(100vw - 32px)";host.style.margin="0 auto";
   host.querySelectorAll(".page").forEach(page=>{
    page.style.position="";page.style.inset="";page.style.width="";
    page.style.height="";page.style.display="";page.style.maxWidth="";
    page.style.minWidth="";page.style.boxSizing="";
   });
   pageFlip=new St.PageFlip(host,{
    width:pageWidth,height:pageHeight,size:"fixed",
    minWidth:pageWidth,maxWidth:pageWidth,
    minHeight:pageHeight,maxHeight:pageHeight,
    showCover:true,drawShadow:true,maxShadowOpacity:.5,
    flippingTime:680,usePortrait:true,autoSize:false,
    mobileScrollSupport:false,useMouseEvents:true,
    swipeDistance:24,clickEventForward:true,
    showPageCorners:true,disableFlipByClick:true
   });
   pageFlip.loadFromHTML(host.querySelectorAll(".page"));if(!options.preview){const saved=getReaderProgress(book.id);if(saved?.page>1&&saved.page<=pages.length){readerPageIndex=saved.page;pageFlip.turnToPage(saved.page-1);}}
   pageFlip.on("flip",e=>{if(token!==readerOpenToken||!$("readerOverlay").classList.contains("open"))return;playPageTurnSound();readerPageIndex=e.data+1;$("pageCounter").textContent=readerPageIndex+" / "+pages.length;updateReaderProgress(readerPageIndex,pages.length);updatePreviewEndCard(!!options.preview,readerPageIndex,pages.length);if(!options.preview)saveReaderProgress(book.id,readerPageIndex,pages.length);});
  }catch(error){
   console.error("Mobile PageFlip initialization failed:",error);
   if(pageFlip){try{pageFlip.destroy()}catch(e){}pageFlip=null;}
   readerFallback=true;host.classList.add("reader-fallback");
   host.style.width="min(520px, calc(100vw - 32px))";
   host.style.height="min(740px, calc(100dvh - 158px))";
   host.scrollTop=0;host.dataset.readerPage="1";
   notify("Page-turn animation could not start. Showing readable fallback.","error");
  }
 }else{
  try{
   if(!window.St?.PageFlip)throw new Error("Page-turn library unavailable");
   const pageWidth=Math.min(410,Math.max(300,Math.floor(stageWidth/2)));
   const pageHeight=Math.min(540,Math.max(400,Math.floor(stageHeight)));
   pageFlip=new St.PageFlip(host,{width:pageWidth,height:pageHeight,size:"stretch",minWidth:260,maxWidth:560,minHeight:340,maxHeight:740,showCover:true,drawShadow:true,maxShadowOpacity:.42,flippingTime:720,usePortrait:true,autoSize:true,mobileScrollSupport:true,useMouseEvents:true,swipeDistance:18,clickEventForward:true,showPageCorners:true,disableFlipByClick:false});
   pageFlip.loadFromHTML(host.querySelectorAll(".page"));if(!options.preview){const saved=getReaderProgress(book.id);if(saved?.page>1&&saved.page<=pages.length){readerPageIndex=saved.page;pageFlip.turnToPage(saved.page-1);}}
   
   pageFlip.on("flip",e=>{if(token!==readerOpenToken||!$("readerOverlay").classList.contains("open"))return;playPageTurnSound();readerPageIndex=e.data+1;$("pageCounter").textContent=readerPageIndex+" / "+pages.length;updatePreviewEndCard(!!options.preview,readerPageIndex,pages.length);if(!options.preview)saveReaderProgress(book.id,readerPageIndex,pages.length);});
  }catch(error){
   console.error("PageFlip initialization failed; using accessible reader:",error);
   if(pageFlip){try{pageFlip.destroy()}catch(e){}pageFlip=null;}
   readerFallback=true;host.classList.add("reader-fallback");
   host.scrollTop=0;host.dataset.readerPage="1";
   notify("Page-turn mode unavailable. Opening the readable book view instead.");
  }
 } requestAnimationFrame(()=>requestAnimationFrame(()=>applyReaderSmartFill(host))); $("pageCounter").textContent=(readerPageIndex||1)+" / "+pages.length;updateReaderProgress(readerPageIndex||1,pages.length);updatePreviewEndCard(!!options.preview,readerPageIndex||1,pages.length);setReaderLoading(book,false);
 if(readerFallback){host.scrollTop=0;host.dataset.readerPage="1";}
 if(readerFallback){host.addEventListener("scroll",()=>{const max=Math.max(1,host.scrollHeight-host.clientHeight),percent=host.scrollTop/max;const page=Math.min(pages.length,Math.max(1,Math.round(percent*(pages.length-1))+1));readerPageIndex=page;updateReaderProgress(page,pages.length);updatePreviewEndCard(!!options.preview,page,pages.length);},{passive:true});}
 if(!readerHistoryState){history.pushState({...(history.state||{}),ebookReader:true},"","#reader");readerHistoryState=true;}
 try{if(localStorage.getItem("ebook_reader_guide_seen")!=="1")setTimeout(()=>{if(token===readerOpenToken&&$("readerOverlay").classList.contains("open"))openReaderGuide("all");},650);}catch(e){}
 accessCheck.then(async allowed=>{
  if(token!==readerOpenToken||!$("readerOverlay").classList.contains("open"))return;
  annotationAllowed=!!allowed;
  $("readerAnnotationActions").hidden=!annotationAllowed;
  if(annotationAllowed){
   try{await restoreBookHighlights(book);}
   catch(error){console.warn("Could not restore saved lines:",error);notify("Saved lines could not be restored right now.","error");}
  }
 }).catch(error=>console.warn("Reader annotation access check failed:",error));
}function closeReader(){
 const shouldRestoreHistory=readerHistoryState&&history.state?.ebookReader===true;
 readerHistoryState=false;readerPreviewMode=false;readerOpenToken++;selectionRange=null;selectionToolbar(false);
 const overlay=$("readerOverlay");
 // Hide first, then destroy the flip engine and discard its entire DOM mount.
 overlay.classList.remove("open","selection-mode","reader-chrome-hidden");document.body.classList.remove("reader-open");closeReaderGuide();overlay.setAttribute("aria-hidden","true");
 $("readerAnnotationActions").hidden=true;$("highlightSelection").textContent="✎ Select lines";
 document.body.style.overflow="";document.documentElement.style.overflow="";
 const oldFlip=pageFlip;pageFlip=null;
 if(oldFlip){try{oldFlip.destroy()}catch(e){console.warn("Reader cleanup:",e);}}
 // A clean mount guarantees that the next OPEN starts with no stale
 // PageFlip wrappers, touch handlers, inline sizing, or hidden page state.
 resetReaderHost();
 if(typeof refreshMyPurchases==="function")refreshMyPurchases();
 if(document.fullscreenElement){document.exitFullscreen?.().catch?.(e=>console.warn("Could not exit fullscreen:",e));}
 if(shouldRestoreHistory){
  // Do not call history.back(): its delayed popstate can arrive after a rapid
  // reopen and close the newly opened reader by mistake.
  const cleanState={...(history.state||{})};delete cleanState.ebookReader;
  const cleanUrl=location.pathname+location.search;
  history.replaceState(cleanState,"",cleanUrl);
 }
}
$("categoryChips").addEventListener("change",e=>{const next=e.target.value;if(!categories.includes(next))return;activeCategory=next;renderBooks();});$("topSearchButton")?.addEventListener("click",()=>{$("bookSearch")?.focus({preventScroll:true});$("catalogTools")?.scrollIntoView({behavior:"smooth",block:"start"});});
document.addEventListener("click",async e=>{const like=e.target.closest("[data-book-like]");if(!like)return;e.preventDefault();e.stopPropagation();const id=String(like.dataset.bookLike),c=getAnnotationClient(),u=await currentAuthUser().catch(()=>null);if(!u){notify("Please sign in to like a book.","error");return;}like.disabled=true;const wasLiked=myBookLikes.has(id);const result=wasLiked?await c.from("ebook_book_likes").delete().eq("book_id",id).eq("user_id",u.id):await c.from("ebook_book_likes").insert({book_id:id,user_id:u.id});like.disabled=false;if(result.error){console.error("Book like update failed:",result.error);notify("Like update nahi hua. Dobara try karein.","error");return;}if(wasLiked){myBookLikes.delete(id);bookLikeCounts[id]=Math.max(0,(bookLikeCounts[id]||0)-1);}else{myBookLikes.add(id);bookLikeCounts[id]=(bookLikeCounts[id]||0)+1;}if(like.id==="bookDetailWishlist"){like.classList.toggle("liked",!wasLiked);like.setAttribute("aria-pressed",String(!wasLiked));like.setAttribute("aria-label",wasLiked?"Add to wishlist":"Remove from wishlist");}renderBooks();const refreshedLike=[...document.querySelectorAll("[data-book-like]")].find(button=>button.dataset.bookLike===id);if(refreshedLike){refreshedLike.classList.add("pop-like");setTimeout(()=>refreshedLike.classList.remove("pop-like"),380);}});
document.addEventListener("click",e=>{const preview=e.target.closest("[data-preview-book]");if(preview){e.preventDefault();e.stopPropagation();const book=books.find(b=>String(b.id)===String(preview.dataset.previewBook));if(book&&bookSupportsFreePreview(book)){closeModal();openReader(book,{preview:true});}return;}const card=e.target.closest("[data-open-book]");if(card&&!e.target.closest("[data-book-like],[data-buy-book],[data-open-seller-shop]"))showBook(card.dataset.openBook);if(e.target.closest("[data-close]"))closeModal();});$("previewBook")?.addEventListener("click",()=>{if(!selectedBook||!bookSupportsFreePreview(selectedBook))return;if(selectedBook.sellerBook&&(!selectedBook.previewEnabled||!selectedBook.previewPages?.length))return;const book=selectedBook;closeModal();openReader(book,{preview:true});});
$("bookDetailShare")?.addEventListener("click",async()=>{if(!selectedBook)return;const url=new URL(location.href);url.hash="book-"+encodeURIComponent(selectedBook.id);const shareData={title:selectedBook.title,text:"Discover "+selectedBook.title+" on EBOOK LEARN.",url:url.href};try{if(navigator.share)await navigator.share(shareData);else{await navigator.clipboard.writeText(url.href);notify("Book link copied.");}}catch(error){if(error?.name!=="AbortError")notify("Sharing is unavailable on this device.","error");}});

/* Dedicated public seller storefront */
let activeSellerStore=null,storeCategory="All",storeLanguage="All",storeBooks=[];
function sellerStoreUrl(id){return location.origin+"/shop/"+encodeURIComponent(String(id));}
function closeSellerStore(restore=true){const host=$("sellerStorefront");if(!host)return;host.hidden=true;document.body.classList.remove("seller-store-open");activeSellerStore=null;if(restore){history.pushState({...(history.state||{}),sellerStore:false},"",location.pathname.startsWith("/shop/")?"/":location.pathname+location.search);}}
function sellerStoreBookCard(book){const lang=book.languageLabel||book.language||"English",preview=bookSupportsFreePreview(book);return '<article class="seller-store-book-card" data-open-book="'+esc(book.id)+'"><div class="seller-store-book-cover" data-open-book="'+esc(book.id)+'"><span class="seller-store-language">'+esc(lang)+'</span>'+coverMarkup(book)+'</div><div class="seller-store-book-info"><strong>'+esc(book.title)+'</strong><small>'+esc(book.author||"Creator Edition")+'</small><b>'+moneyINR(book.price)+'</b><div class="seller-store-book-actions"><button type="button" class="seller-store-view-book" data-open-book="'+esc(book.id)+'">View Book</button><button type="button" class="seller-store-buy-book" data-buy-book="'+esc(book.id)+'">Buy →</button></div></div></article>';}
function renderSellerStoreGrid(){const host=$("sellerStoreBookGrid");if(!host)return;const filtered=storeBooks.filter(b=>(storeCategory==="All"||String(b.category||"")===storeCategory)&&(storeLanguage==="All"||String(b.languageLabel||b.language||"English").toLowerCase()===storeLanguage.toLowerCase()));host.innerHTML=filtered.map(sellerStoreBookCard).join("")||'<div class="seller-store-empty">No published books are available in this shop yet.</div>';host.dataset.count=String(filtered.length);const count=$("sellerStoreBooksCount");if(count)count.textContent=String(filtered.length);}
function renderSellerStoreFilters(){const host=$("sellerStoreFilters");if(!host)return;const cats=[...new Set(storeBooks.map(b=>b.category).filter(Boolean))],langs=[...new Set(storeBooks.map(b=>b.languageLabel||b.language).filter(Boolean))];const items=[["category","All","All"],...cats.map(x=>["category",x,x]),...langs.map(x=>["language",x,x])];host.innerHTML=items.map(([type,value,label])=>'<button type="button" class="seller-store-filter '+((type==="category"&&storeCategory===value||type==="language"&&storeLanguage===value)?"active":"")+'" data-store-filter="'+type+'" data-store-value="'+esc(value)+'" aria-pressed="'+(type==="category"&&storeCategory===value||type==="language"&&storeLanguage===value)+'">'+esc(label)+'</button>').join("");}
function setSellerFollowSummary(summary){const count=$("sellerStoreFollowersCount"),button=$("sellerStoreFollow");const followers=Math.max(0,Number(summary?.followers)||0),following=summary?.following===true;if(count)count.textContent=String(followers);if(button){button.disabled=false;button.classList.toggle("is-following",following);button.textContent=following?"Following ✓":"＋ Follow Shop";button.setAttribute("aria-pressed",String(following));}}
async function openSellerStore(sellerRef,{push=true}={}){
 if(!sellerRef){notify("This book is not linked to a seller shop yet.","error");return;}
 const c=getAnnotationClient();if(!c){notify("Store service is unavailable. Please retry.","error");return;}
 let host=$("sellerStorefront");
 if(!host){
  host=document.createElement("section");host.id="sellerStorefront";host.className="seller-storefront";host.hidden=true;
  host.innerHTML='<header class="seller-store-banner"><button type="button" class="seller-store-back" id="sellerStoreBack" aria-label="Back">←</button><div><span>EBOOK LEARN · CREATOR STORE</span><h1>Seller Shop</h1></div><button type="button" class="seller-store-share" id="sellerStoreShare" aria-label="Share shop">↗</button></header><div class="seller-store-content"><section class="seller-store-profile"><div class="seller-store-avatar" id="sellerStoreAvatar" aria-hidden="true">S</div><h2><span id="sellerStoreName"></span><span id="sellerStoreVerified" class="seller-store-verified" hidden aria-label="Verified seller">✓</span></h2><div class="seller-store-id"><span id="sellerStoreSellerId">Seller ID · —</span><button type="button" id="sellerStoreCopyId" aria-label="Copy Seller ID">▢</button></div><div class="seller-store-stats"><div><b id="sellerStoreBooksCount">0</b><small>Total Books</small></div><div><b id="sellerStoreFollowersCount">0</b><small>Followers</small></div><div><b id="sellerStoreRating">New</b><small>Rating</small></div></div><button type="button" class="seller-store-follow" id="sellerStoreFollow" disabled>＋ Follow Shop</button></section><nav class="seller-store-filters" id="sellerStoreFilters" aria-label="Filter seller books"></nav><div class="seller-store-grid" id="sellerStoreBookGrid" aria-live="polite"></div></div>';
  document.body.appendChild(host);
  host.querySelector("#sellerStoreBack").addEventListener("click",()=>{if(location.pathname.startsWith("/shop/"))history.back();else closeSellerStore(false);});
  host.querySelector("#sellerStoreShare").addEventListener("click",async()=>{if(!activeSellerStore)return;const url=sellerStoreUrl(activeSellerStore.id),data={title:(activeSellerStore.display_name||"Creator Store")+" · EBOOK LEARN",text:"Explore books from "+(activeSellerStore.display_name||"this creator")+" on EBOOK LEARN.",url};const copyFallback=()=>{const field=document.createElement("textarea");field.value=url;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";field.style.pointerEvents="none";document.body.appendChild(field);field.select();field.setSelectionRange(0,field.value.length);let copied=false;try{copied=document.execCommand("copy");}catch(_e){}field.remove();return copied;};try{if(typeof navigator.share==="function"){await navigator.share(data);return;}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);notify("Shop link copied. Share it anywhere.");return;}if(copyFallback()){notify("Shop link copied. Share it anywhere.");return;}throw new Error("Copy is not available");}catch(e){if(e?.name==="AbortError")return;try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);notify("Shop link copied. Share it anywhere.");return;}if(copyFallback()){notify("Shop link copied. Share it anywhere.");return;}}catch(_copyError){}notify("Could not copy the shop link. Please try again.","error");}});
  host.querySelector("#sellerStoreCopyId").addEventListener("click",async()=>{const value=activeSellerStore?.seller_code||"";if(!value)return;try{await navigator.clipboard.writeText(value);notify("Seller ID copied.");}catch(e){notify("Copy unavailable. Please select the Seller ID manually.","error");}});
  host.querySelector("#sellerStoreFilters").addEventListener("click",e=>{const b=e.target.closest("[data-store-filter]");if(!b)return;if(b.dataset.storeFilter==="category")storeCategory=b.dataset.storeValue;else storeLanguage=b.dataset.storeValue;renderSellerStoreFilters();renderSellerStoreGrid();});
  host.querySelector("#sellerStoreFollow").addEventListener("click",async event=>{const button=event.currentTarget;if(!activeSellerStore||button.disabled)return;const user=await currentAuthUser().catch(()=>null);if(!user){window.EbookAuth?.requireLogin?.();return;}button.disabled=true;button.textContent="Updating…";try{const existing=await c.from("ebook_seller_follows").select("seller_id").eq("seller_id",activeSellerStore.id).eq("follower_user_id",user.id).maybeSingle();if(existing.error)throw existing.error;let following;if(existing.data){const removed=await c.from("ebook_seller_follows").delete().eq("seller_id",activeSellerStore.id).eq("follower_user_id",user.id);if(removed.error)throw removed.error;following=false;}else{const added=await c.from("ebook_seller_follows").insert({seller_id:activeSellerStore.id,follower_user_id:user.id});if(added.error)throw added.error;following=true;}const fresh=await c.from("ebook_seller_profiles").select("followers_count").eq("id",activeSellerStore.id).maybeSingle();if(fresh.error)throw fresh.error;setSellerFollowSummary({followers:fresh.data?.followers_count||0,following});}catch(error){console.error("Seller follow update:",error);button.disabled=false;button.textContent=button.getAttribute("aria-pressed")==="true"?"Following ✓":"＋ Follow Shop";notify(error.message||"Follow update failed. Please try again.","error");}});
 }
 host.hidden=false;document.body.classList.add("seller-store-open");activeSellerStore={id:sellerRef};storeCategory="All";storeLanguage="All";$("sellerStoreBookGrid").innerHTML='<p class="seller-store-loading">Loading creator shop…</p>';
 if(push&&!location.pathname.startsWith("/shop/"))history.pushState({...(history.state||{}),sellerStore:true},"",sellerStoreUrl(sellerRef));else if(push&&location.pathname!==sellerStoreUrl(sellerRef))history.pushState({...(history.state||{}),sellerStore:true},"",sellerStoreUrl(sellerRef));
 try{
  const [profileResult,bookResult,user]=await Promise.all([
   c.from("ebook_seller_profiles").select("id,seller_code,display_name,shop_logo_id,status,created_at,followers_count").eq("id",sellerRef).maybeSingle(),
   c.from("ebook_seller_books").select("id,seller_id,title,author_name,category,subcategory,language,description,price,cover_path,preview_enabled,status,published_at").eq("seller_id",sellerRef).in("status",["approved","sold"]).order("published_at",{ascending:false}).limit(100),
   currentAuthUser().catch(()=>null)
  ]);
  const {data:profile,error:profileError}=profileResult;
  if(profileError)throw profileError;
  if(!profile){$("sellerStoreBookGrid").innerHTML='<p class="seller-store-empty">This creator shop is not available or is no longer active.</p>';return;}
  const {data:rows,error:bookError}=bookResult;
  if(bookError)throw bookError;
  activeSellerStore=profile;
  if(location.pathname.startsWith("/shop/")&&location.pathname!==sellerStoreUrl(profile.id))history.replaceState({...history.state,sellerStore:true},"",sellerStoreUrl(profile.id));
  const name=profile.display_name||"Creator Store",avatar=$("sellerStoreAvatar");if(avatar)avatar.innerHTML=shopLogoSvg(Number(profile.shop_logo_id)||1);
  $("sellerStoreName").textContent=name;const verified=["active","approved","verified"].includes(String(profile.status||"").toLowerCase());$("sellerStoreVerified").hidden=!verified;
  $("sellerStoreSellerId").textContent="Seller ID · "+(profile.seller_code||"—");
  storeBooks=(rows||[]).map(b=>({id:b.id,title:b.title,author:b.author_name,category:b.category,subcategory:b.subcategory,language:b.language||"English",languageLabel:b.language||"English",description:b.description||"Creator-published digital book.",price:Number(b.price||0),coverImage:b.cover_path?c.storage.from("ebook-seller-covers").getPublicUrl(b.cover_path).data.publicUrl:"",sellerBook:true,sellerId:b.seller_id,storeName:name,sellerLogoId:Number(profile.shop_logo_id)||1,sellerVerified:verified,sellerStatus:b.status,previewEnabled:b.preview_enabled===true,colors:["#c6b8df","#65528d"],learn:[]}));
  for(const storeBook of storeBooks){const existing=books.findIndex(x=>String(x.id)===String(storeBook.id));if(existing>=0)books[existing]={...books[existing],...storeBook};else books.push(storeBook);}
  $("sellerStoreBooksCount").textContent=String(storeBooks.length);$("sellerStoreRating").textContent="New";setSellerFollowSummary({followers:profile.followers_count||0,following:false});renderSellerStoreFilters();renderSellerStoreGrid();
  if(user)c.from("ebook_seller_follows").select("seller_id").eq("seller_id",profile.id).eq("follower_user_id",user.id).maybeSingle().then(({data,error})=>{
   if(error){console.warn("Seller follow state unavailable:",error.message);return;}
   if(activeSellerStore?.id===profile.id)setSellerFollowSummary({followers:profile.followers_count||0,following:!!data});
  }).catch(error=>console.warn("Seller follow state unavailable:",error));
 }catch(error){console.error("Seller storefront:",error);$("sellerStoreBookGrid").innerHTML='<p class="seller-store-empty">This shop could not be loaded right now. Please refresh and try again.</p>';notify(error.message||"Could not load seller shop.","error");}
}
window.addEventListener("popstate",()=>{const match=location.pathname.match(/^\/shop\/([^/]+)\/?$/);if(match){openSellerStore(decodeURIComponent(match[1]),{push:false});}else if(activeSellerStore){const host=$("sellerStorefront");if(host)host.hidden=true;document.body.classList.remove("seller-store-open");activeSellerStore=null;}});
const initialShopMatch=location.pathname.match(/^\/shop\/([^/]+)\/?$/),redirectedShopPath=new URLSearchParams(location.search).get("shop-route"),redirectedShopMatch=redirectedShopPath?.match(/^\/shop\/([^/]+)\/?$/);if(initialShopMatch||redirectedShopMatch){const match=initialShopMatch||redirectedShopMatch;if(redirectedShopMatch)history.replaceState(history.state||{},"",sellerStoreUrl(decodeURIComponent(match[1])));openSellerStore(decodeURIComponent(match[1]),{push:false});}

$("bookDetailsViewShop")?.addEventListener("click",()=>{if(!selectedBook)return;const sellerId=selectedBook.sellerId;if(!sellerId){notify("This is the official EBOOK LEARN store.");return;}closeModal();openSellerStore(sellerId);});
$("bookDetailsReadMore")?.addEventListener("click",()=>{const description=$("modalDescription"),button=$("bookDetailsReadMore");if(!description||!button)return;description.classList.toggle("expanded");button.textContent=description.classList.contains("expanded")?"Read less":"Read more";});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches(".book-card[data-open-book]")){e.preventDefault();showBook(e.target.dataset.openBook);}});
$("bookSearch")?.addEventListener("input",()=>{const clear=$("clearBookSearch");if(clear)clear.hidden=!$("bookSearch").value;renderBooks();});$("clearBookSearch")?.addEventListener("click",()=>{const input=$("bookSearch");if(input){input.value="";input.focus();}const clear=$("clearBookSearch");if(clear)clear.hidden=true;renderBooks();});
$("openCatalogFilters")?.addEventListener("click",openCatalogueFilterDrawer);$("closeCatalogFilters")?.addEventListener("click",closeCatalogueFilterDrawer);$("catalogFilterBackdrop")?.addEventListener("click",e=>{if(e.target.id==="catalogFilterBackdrop")closeCatalogueFilterDrawer();});
$("catalogFilterDrawer")?.addEventListener("change",e=>{const input=e.target.closest("input[data-filter-group]");if(!input)return;const group=input.dataset.filterGroup;if(!["languages","categories"].includes(group))return;const set=new Set(draftCatalogueFilters[group]);if(input.checked)set.add(input.value);else set.delete(input.value);draftCatalogueFilters[group]=[...set];updateFilterOptions();updateFilterDrawerCount();});
$("filterLanguageSearch")?.addEventListener("input",()=>{catalogueLanguagesExpanded=false;updateFilterOptions();});$("catalogLanguageMore")?.addEventListener("click",()=>{catalogueLanguagesExpanded=!catalogueLanguagesExpanded;updateFilterOptions();});
$("catalogApplyFilters")?.addEventListener("click",()=>{catalogueFilterState.languages=[...draftCatalogueFilters.languages];catalogueFilterState.categories=[...draftCatalogueFilters.categories];catalogueFilterState.formats=[];syncCatalogueFiltersToUrl();updateCatalogueFilterBar();renderBooks();closeCatalogueFilterDrawer();});
$("catalogDrawerReset")?.addEventListener("click",()=>{draftCatalogueFilters={languages:[],categories:[],formats:[]};if($("filterLanguageSearch"))$("filterLanguageSearch").value="";catalogueLanguagesExpanded=false;updateFilterOptions();updateFilterDrawerCount();});$("catalogResetAll")?.addEventListener("click",clearCatalogueFilters);$("catalogEmptyClear")?.addEventListener("click",clearCatalogueEmptyState);
$("catalogActiveChips")?.addEventListener("click",e=>{const chip=e.target.closest("[data-remove-filter]");if(!chip)return;const group=chip.dataset.removeFilter;catalogueFilterState[group]=catalogueFilterState[group].filter(v=>v!==chip.dataset.filterValue);draftCatalogueFilters=cloneCatalogueFilters(catalogueFilterState);syncCatalogueFiltersToUrl();updateFilterOptions();updateCatalogueFilterBar();renderBooks();});
window.addEventListener("popstate",()=>{readCatalogueFiltersFromUrl();updateFilterOptions();updateCatalogueFilterBar();renderBooks();});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("catalogFilterBackdrop")?.hidden)closeCatalogueFilterDrawer();});
$("bookSearch")?.addEventListener("change",()=>{const url=new URL(location.href),value=$("bookSearch").value.trim();if(value)url.searchParams.set("q",value);else url.searchParams.delete("q");history.replaceState(history.state||{},"",url.pathname+url.search+url.hash);});
const EBOOK_UPI_METHODS={
 "Super Money":{upiId:"smartmoney7@nyes"},
 "PhonePe":{upiId:"smartmoney7@nyes"},
 "Google Pay":{upiId:"andw7642-4@okhdfcbank"},
 "BharatPe":{upiId:"BHARATPE2U0V0S7G2D90659@unitype"}
};
function ebookQrImageUrl(payload,size=320){
 return "https://api.qrserver.com/v1/create-qr-code/?size="+size+"x"+size+"&format=png&data="+encodeURIComponent(payload);
}
let selectedUpiMethod="Super Money";
function getEbookUpiConfig(){return EBOOK_UPI_METHODS[selectedUpiMethod];}
function loadRazorpaySdk(){return window.EbookRazorpayPayment.loadSdk();}
async function startRazorpayCheckout(purpose,details,feedback,button,onPaid){
 window.EbookRazorpayPayment.configure({getClient:getAnnotationClient,getUser:currentAuthUser});
 return window.EbookRazorpayPayment.start(purpose,details,feedback,button,onPaid);
}

function updatePaymentMerchant(modal){
 const cfg=getEbookUpiConfig(),book=selectedBook,amount=Number(book?.price);
 if(!cfg)throw new Error("The selected UPI payment method is not configured.");
 if(!book||!Number.isFinite(amount)||amount<=0)throw new Error("This book has an invalid price. Please refresh and try again.");
 const payee=modal.querySelector("#paymentPayee"),upi=modal.querySelector("#paymentUpi"),qr=modal.querySelector("#paymentQrWrap"),payLink=modal.querySelector("#paymentOpenUpi"),configNote=modal.querySelector("#paymentConfigNote");
 if(!payee||!upi||!qr||!payLink)throw new Error("The checkout payment details could not be prepared.");
 payee.textContent="Secure UPI Payment";upi.textContent=cfg.upiId;
 const params=new URLSearchParams({pa:cfg.upiId,am:amount.toFixed(2),cu:"INR",tn:"EBOOK LEARN - "+String(book.title||"Book").slice(0,60)});
 const upiPayload="upi://pay?"+params.toString();
 payLink.href=upiPayload;
 const image=document.createElement("img");image.src=ebookQrImageUrl(upiPayload);image.alt="EBOOK LEARN UPI payment QR code";image.loading="eager";image.referrerPolicy="no-referrer";
 image.addEventListener("error",()=>{qr.textContent="QR image unavailable. You can still use the UPI ID or Pay Now link.";},{once:true});
 qr.replaceChildren(image);
 payLink.setAttribute("aria-label","Pay ₹"+amount+" using UPI");
 if(configNote)configNote.textContent="";
 return true;
}
function ensurePaymentModal(){
 let modal=document.getElementById("manualPaymentModal");if(modal)return modal;
 modal=document.createElement("div");modal.id="manualPaymentModal";modal.className="payment-backdrop";modal.classList.add("razorpay-only-checkout");modal.setAttribute("aria-hidden","true");
 modal.innerHTML=`<section class="payment-card payment-card-premium ebook-payment-sheet" role="dialog" aria-modal="true" aria-labelledby="paymentHeading">
 <header class="ebook-pay-header">
  <div class="ebook-pay-brand"><img src="https://ebooklearn.us.cc/assets/ebook-marketplace-logo.jpg" alt="EBOOK LEARN" width="42" height="42"><span><b>EBOOK LEARN</b><small>Digital book store</small></span></div>
  <span class="ebook-pay-secure"><i aria-hidden="true">✓</i> 100% Secure Payment</span>
  <button class="close-btn" id="paymentClose" aria-label="Close checkout">×</button>
 </header>
 <div class="ebook-pay-scroll">
  <section class="ebook-pay-order">
   <div><span class="ebook-pay-kicker">ORDER SUMMARY</span><h2 id="paymentHeading">Complete your purchase</h2><p id="paymentBookDescription">Instant library access after successful payment.</p></div>
   <div class="ebook-pay-item"><img id="paymentBookCover" src="assets/ebook-marketplace-logo.jpg" alt="Selected eBook cover" width="64" height="86"><div><span class="ebook-pay-kicker">DIGITAL EDITION</span><strong id="paymentBookTitle"></strong><b class="ebook-pay-price" id="paymentBookPrice"></b></div></div><button type="button" class="ebook-pay-seller" id="paymentSellerShop" hidden><span class="ebook-pay-seller-logo" id="paymentSellerLogo"></span><span><b id="paymentSellerName"></b><small>Verified seller shop · View shop</small></span><span class="ebook-pay-seller-tick">✓</span></button>
   <div class="ebook-pay-total"><span>Total payable</span><strong id="paymentTotal"></strong></div>
   <div class="ebook-pay-fees"><span>Book price</span><b id="paymentItemPrice"></b><span>Platform fee</span><b id="paymentPlatformFee">₹0</b></div>
  </section>
  <nav class="ebook-payment-region-tabs" aria-label="Payment region">
    <button type="button" class="ebook-payment-region-tab is-active" data-checkout-region="INDIA" aria-pressed="true">India · INR ₹</button>
    <button type="button" class="ebook-payment-region-tab" data-checkout-region="INTERNATIONAL" aria-pressed="false">International · Fiat</button>
   </nav>
   ${window.EbookInternationalPayment.panelMarkup()}

  <section class="ebook-pay-methods">
   <span class="ebook-pay-kicker">PAYMENT METHODS</span>
   <h3>Choose how you want to pay</h3>
   <p class="ebook-pay-accepted"><b>Accepted:</b> UPI · Debit / Credit Cards · Netbanking · Wallets</p>
  </section>
  <div class="checkout-trust-row ebook-pay-trust"><span class="checkout-lock" aria-hidden="true">🔒</span><div><strong>Secure checkout powered by Razorpay</strong><small>Your payment is verified securely before the book is unlocked.</small></div><span class="checkout-razorpay-wordmark">Razorpay</span></div>
  <p class="payment-feedback checkout-payment-feedback" id="paymentFeedback" role="status" aria-live="polite"></p>
  <div class="legacy-payment-fields" hidden>
   <label class="payment-method-label">Choose UPI app<select id="paymentMethodSelect"><option>Super Money</option><option>PhonePe</option><option>Google Pay</option><option>BharatPe</option></select></label>
   <div class="payment-merchant"><div id="paymentQrWrap" class="payment-qr-wrap"></div><div><small>PAY TO</small><strong id="paymentPayee"></strong><div class="payment-upi-row"><code id="paymentUpi"></code><button type="button" id="copyPaymentUpi">Copy</button></div><button type="button" class="payment-qr-download" id="downloadPaymentQr">↓ Download QR</button></div></div>
   <a id="paymentOpenUpi" class="payment-open-upi" href="upi://pay">Pay Now ↗</a><button type="button" class="payment-help-icon" id="paymentHelpToggle" aria-label="Payment help" title="Payment help">?</button>
   <section class="payment-howto" aria-labelledby="paymentHowtoTitle" hidden><button type="button" class="payment-guide-toggle" id="paymentGuideToggle" aria-expanded="false" aria-controls="paymentGuideContent"><span><small>PAYMENT GUIDE</small><b id="paymentHowtoTitle">How to Submit Your Payment</b></span><i aria-hidden="true">⌄</i></button><div class="payment-guide-content" id="paymentGuideContent" hidden><p class="payment-guide-intro">Follow these steps carefully before sending your payment request.</p></div></section>
   <form id="manualPaymentForm" class="payment-form"><label>Your name as shown in UPI<input name="payerName" maxlength="90" required placeholder="Full name"></label><label>UPI UTR / Transaction ID<input name="utr" type="text" maxlength="12" inputmode="numeric" pattern="[0-9]{12}" required autocomplete="off" spellcheck="false" placeholder="Enter 12-digit UTR"></label><input name="transactionAt" type="hidden" aria-label="Payment date and time captured automatically"><label class="payment-upload-label">Payment screenshot<span class="payment-upload-box"><span class="payment-upload-icon">↑</span><strong class="payment-upload-title">Upload payment screenshot</strong><small class="payment-upload-meta">JPG, PNG or WebP · Max 5 MB</small><input name="receipt" type="file" accept="image/jpeg,image/png,image/webp" required></span></label><p class="payment-verification-note">Need help? Open Help &amp; Support from the sidebar.</p><button class="auth-submit" type="submit">Submit payment for verification <span>→</span></button></form>
   <div class="payment-submit-overlay" id="paymentSubmitOverlay" role="dialog" aria-modal="true" aria-labelledby="paymentSubmitTitle" aria-live="polite" aria-hidden="true"><div class="payment-submit-panel"><div class="payment-submit-spinner" id="paymentSubmitSpinner"></div><div class="payment-submit-check" id="paymentSubmitCheck">✓</div><h3 id="paymentSubmitTitle">Submitting your request</h3><p id="paymentSubmitText">Please wait while we securely upload your receipt.</p></div></div>
  </div>
 </div>
 <div class="ebook-pay-footer" role="group" aria-label="Secure payment action"><button type="button" class="auth-submit" id="razorpayBookPay">Pay via Razorpay →</button><small class="ebook-pay-secure-caption"><span aria-hidden="true">🔒</span> Secured by Razorpay · 100% Safe</small><small class="ebook-pay-verification-caption">Your book unlocks only after payment verification succeeds.</small></div>
</section>`;
 document.body.appendChild(modal);
 // Keep the verification dialog outside the transformed checkout modal so fixed positioning is viewport-relative on mobile.
 const paymentVerificationOverlay=modal.querySelector("#paymentSubmitOverlay");
 if(paymentVerificationOverlay)document.body.appendChild(paymentVerificationOverlay);
 modal.querySelector("#paymentMethodSelect").addEventListener("change",e=>{selectedUpiMethod=e.target.value;try{if(getEbookUpiConfig()?.upiId)updatePaymentMerchant(modal);}catch(error){console.warn("Legacy UPI details are unavailable; Razorpay checkout remains available.",error);}});
 modal.querySelector("#paymentHelpToggle").addEventListener("click",()=>{const guide=modal.querySelector(".payment-howto"),content=modal.querySelector("#paymentGuideContent");guide.hidden=!guide.hidden;content.hidden=guide.hidden;});
 modal.querySelector("#paymentClose").addEventListener("click",()=>{modal.classList.remove("open");modal.setAttribute("aria-hidden","true");});
  window.EbookInternationalPayment.mount(modal,()=>selectedBook);
 modal.addEventListener("click",e=>{if(e.target===modal){modal.classList.remove("open");modal.setAttribute("aria-hidden","true");}});
 modal.querySelector("#copyPaymentUpi").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(getEbookUpiConfig().upiId);notify("UPI ID copied.");}catch{notify("UPI ID copy nahi hua.");}});
 modal.querySelector("#downloadPaymentQr").addEventListener("click",async()=>{
  const src=getEbookUpiConfig()?.qrImage;if(!src)return;
  const btn=modal.querySelector("#downloadPaymentQr");btn.disabled=true;
  try{const response=await fetch(src);if(!response.ok)throw new Error("QR download unavailable");const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="EBOOK-LEARN-UPI-QR."+((blob.type.split("/")[1]||"png").replace("jpeg","jpg"));document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);notify("QR image downloaded.");}
  catch{window.open(src,"_blank","noopener");notify("QR opened separately. Use your browser's image save option.");}
  finally{btn.disabled=false;}
 });
 modal.querySelector("#manualPaymentForm").elements.receipt.addEventListener("change",event=>{const box=event.target.closest(".payment-upload-box");if(box){const title=box.querySelector(".payment-upload-title"),meta=box.querySelector(".payment-upload-meta"),file=event.target.files?.[0];if(title)title.textContent=file?file.name:"Upload payment screenshot";if(meta)meta.textContent=file?"Screenshot selected · "+(file.size/1024/1024).toFixed(2)+" MB":"JPG, PNG or WebP · Max 5 MB";}
  const file=event.target.files?.[0],panel=document.querySelector("#paymentSubmitOverlay .payment-submit-panel");if(!file||!panel)return;
  let preview=panel.querySelector("#receiptScanPreview");
  if(!preview){preview=document.createElement("div");preview.id="receiptScanPreview";preview.className="receipt-scan-wrapper";preview.innerHTML='<img alt="Uploaded receipt preview"><span class="scan-laser"></span>';panel.insertBefore(preview,panel.firstChild);}
  const img=preview.querySelector("img");if(img.dataset.objectUrl)URL.revokeObjectURL(img.dataset.objectUrl);const url=URL.createObjectURL(file);img.src=url;img.dataset.objectUrl=url;
 });

 const razorpayBookButton=modal.querySelector("#razorpayBookPay");
 const paymentSellerShop=modal.querySelector("#paymentSellerShop");paymentSellerShop?.addEventListener("click",()=>{if(selectedBook?.sellerId){modal.classList.remove("open");modal.setAttribute("aria-hidden","true");openSellerStore(selectedBook.sellerId);}});
 razorpayBookButton?.addEventListener("click",async()=>{
  if(!selectedBook)return;
  try{await startRazorpayCheckout("book",{bookId:String(selectedBook.id)},modal.querySelector("#paymentFeedback"),razorpayBookButton,async()=>{
   modal.classList.remove("open");modal.setAttribute("aria-hidden","true");notify("Payment verified · Book activated.");await refreshMyPurchases();selectedBook=null;
  });}catch(error){console.error("Razorpay book checkout:",error);}
 });
 const checkoutForm=modal.querySelector("#manualPaymentForm");
 checkoutForm.addEventListener("submit",submitManualPayment);modal.querySelector("#paymentOpenUpi").addEventListener("click",()=>{modal.querySelector("#manualPaymentForm").elements.transactionAt.value=localDateTimeValue();});document.addEventListener("visibilitychange",()=>{if(!document.hidden&&modal.classList.contains("open"))modal.querySelector("#manualPaymentForm").elements.transactionAt.value=localDateTimeValue();});return modal;
}
const PURCHASE_DRAFT_KEY="ebook-purchase-payment-draft-v1";try{localStorage.removeItem(PURCHASE_DRAFT_KEY);}catch(e){}
function localDateTimeValue(){const now=new Date(Date.now()-new Date().getTimezoneOffset()*60000);return now.toISOString().slice(0,16);}
function openManualPayment(){
 if(!selectedBook)return;const modal=ensurePaymentModal(),bookAtOpen=selectedBook;const payButton=modal.querySelector("#razorpayBookPay");if(payButton)payButton.textContent="Pay "+moneyINR(bookAtOpen.price)+" Now →";const sellerButton=modal.querySelector("#paymentSellerShop"),sellerLogo=modal.querySelector("#paymentSellerLogo"),sellerName=modal.querySelector("#paymentSellerName");if(bookAtOpen.sellerBook&&bookAtOpen.sellerId){sellerButton.hidden=false;sellerButton.dataset.sellerId=bookAtOpen.sellerId;sellerLogo.className="ebook-pay-seller-logo shop-logo-"+(Number(bookAtOpen.sellerLogoId)||1);sellerLogo.innerHTML=shopLogoSvg(bookAtOpen.sellerLogoId);sellerName.textContent=bookAtOpen.storeName||"Creator Store";}else{sellerButton.hidden=true;}
 currentAuthUser().then(async user=>{
  if(!user){pendingCheckoutBookId=String(bookAtOpen.id);notify("Please login to continue with your purchase.");window.EbookAuth?.open();return;}
  const client=getAnnotationClient();if(!client){notify("Payment service is unavailable. Please refresh and try again.","error");return;}
  try{
   const {data:ownedRows,error:ownedError}=await client.from("ebook_book_entitlements").select("id,expires_at").eq("user_id",user.id).eq("book_id",bookAtOpen.id).eq("status","active");
   if(ownedError)throw ownedError;
   if((ownedRows||[]).some(row=>!row.expires_at||new Date(row.expires_at).getTime()>Date.now())){notify("You already own this book. Find it in My Account → Active Books.");return;}
  }catch(error){console.error("Could not verify existing book access:",error);notify("We couldn't verify your library access. Please retry before paying.","error");return;}
  if(selectedBook?.id!==bookAtOpen.id)return;
  modal.querySelector("#paymentBookTitle").textContent=bookAtOpen.title;window.EbookInternationalPayment.updateEstimate(modal,bookAtOpen);const displayAmount="₹"+Number(bookAtOpen.price).toLocaleString("en-IN",{maximumFractionDigits:2});modal.querySelector("#paymentBookPrice").textContent=displayAmount;modal.querySelector("#paymentItemPrice").textContent=displayAmount;modal.querySelector("#paymentTotal").textContent=displayAmount;const cover=modal.querySelector("#paymentBookCover");cover.src=bookAtOpen.coverImage||"assets/ebook-marketplace-logo.jpg";cover.alt=bookAtOpen.title+" eBook cover";cover.onerror=()=>{cover.onerror=null;cover.src="assets/ebook-marketplace-logo.jpg";};modal.querySelector("#paymentBookDescription").textContent="Instant library access after successful payment · Read online in your account.";const razorpayButton=modal.querySelector("#razorpayBookPay");if(razorpayButton){razorpayButton.disabled=false;razorpayButton.textContent="Pay "+moneyINR(bookAtOpen.price)+" via Razorpay →";}if(window.EbookInternationalPayment.getRegion()==="INTERNATIONAL")modal.querySelector('[data-checkout-region="INTERNATIONAL"]').click();
  modal.querySelector("#paymentMethodSelect").value=selectedUpiMethod;try{if(getEbookUpiConfig()?.upiId){updatePaymentMerchant(modal);}else{const note=modal.querySelector("#paymentConfigNote");if(note)note.textContent="Razorpay secure checkout is available. Legacy manual UPI is not configured.";}}catch(error){console.warn("Optional manual UPI setup skipped; Razorpay checkout can continue.",error);const note=modal.querySelector("#paymentConfigNote");if(note)note.textContent="Razorpay secure checkout is available. Manual UPI details could not be loaded."; }
  const form=modal.querySelector("#manualPaymentForm");form.reset();form.elements.transactionAt.value=localDateTimeValue();
  
  modal.querySelector("#paymentFeedback").textContent="";modal.querySelector("#manualPaymentForm button[type=submit]").disabled=!getEbookUpiConfig()?.upiId;
  const guide=modal.querySelector(".payment-howto"),guideBody=modal.querySelector("#paymentGuideContent");guide.hidden=true;guideBody.hidden=true;
  closeModal();modal.classList.add("open");modal.setAttribute("aria-hidden","false");
 }).catch(error=>{console.error("Could not open checkout:",error);notify("Checkout could not be opened. Please try again.","error");});
}
let ebookOcrWorkerPromise=null;
function loadEbookOcr(){
 if(window.Tesseract)return Promise.resolve(window.Tesseract);
 if(ebookOcrWorkerPromise)return ebookOcrWorkerPromise;
 ebookOcrWorkerPromise=new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";s.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(new Error("Receipt scanner could not start."));s.onerror=()=>reject(new Error("Receipt scanner could not load. Check your internet connection and retry."));document.head.appendChild(s);});
 return ebookOcrWorkerPromise;
}
function ebookTextKey(value){return String(value||"").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g,"");}
function ebookDateMatches(text,value){
 const d=new Date(value);if(Number.isNaN(d.getTime()))return false;
 const day=String(d.getDate()),year=String(d.getFullYear()),month=d.toLocaleString("en",{month:"short"}).toLowerCase();
 const key=ebookTextKey(text),monthLong=d.toLocaleString("en",{month:"long"}).toLowerCase();
 return key.includes(ebookTextKey(day+month+year))||key.includes(ebookTextKey(day+monthLong+year))||key.includes(ebookTextKey(month+day+year))||key.includes(ebookTextKey(monthLong+day+year));
}
function ebookAmountMatches(text,amount){
 const expected=Number(amount).toFixed(2),plain=String(Number(amount));
 const normalized=String(text).replace(/,/g,"").replace(/₹/g," ").replace(/\bINR\b/gi," ");
 const vals=[...normalized.matchAll(/(?:^|[^0-9])([0-9]{1,7}(?:\.[0-9]{1,2})?)(?=$|[^0-9])/g)].map(x=>Number(x[1]));
 return vals.some(v=>Math.abs(v-Number(expected))<0.005||Math.abs(v-Number(plain))<0.005);
}
function ebookExtractSenderUpi(text){
 const matches=String(text).match(/[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9.-]{2,}/g)||[];
 const receiverHandles=Object.values(EBOOK_UPI_METHODS).map(x=>x.upiId.toLowerCase());
 return matches.find(x=>!receiverHandles.includes(x.toLowerCase()))||"";
}
async function scanEbookReceipt(file,details,cfg){
 let utrMatch=false;
 const T=await loadEbookOcr(),worker=await T.createWorker("eng");
 try{
  const result=await worker.recognize(file),raw=String(result.data.text||""),confidence=Number(result.data.confidence||0);
  const key=ebookTextKey(raw),utrKey=ebookTextKey(details.utr),payerKey=ebookTextKey(details.payerName);
  // Declare UTR result at function scope for every verification path.
  utrMatch=!!utrKey&&key.includes(utrKey);
  const receiverName=key.includes(ebookTextKey(cfg.payeeName)),receiverUpi=key.includes(ebookTextKey(cfg.upiId));
  const receiverMatch=receiverName||receiverUpi,amountMatch=ebookAmountMatches(raw,details.amount);
  const payerMatch=!!payerKey&&key.includes(payerKey),dateMatch=ebookDateMatches(raw,details.transactionAt);
  const successMatch=/transaction\s*(successful|success|completed)|payment\s*(successful|success|completed)|paid\s*successfully/i.test(raw);
  const checks={receiver:receiverMatch,amount:amountMatch,utr:utrMatch,payer:payerMatch,date:dateMatch,success:successMatch,confidence:confidence};
  const matched=receiverMatch&&amountMatch&&utrMatch&&payerMatch&&dateMatch&&successMatch&&confidence>=40;
  return {raw:raw.slice(0,12000),confidence,matched,checks,senderUpi:ebookExtractSenderUpi(raw)};
 }finally{await worker.terminate();}
}
function paymentCheckSummary(details){
 const labels={receiver:"Receiver name / UPI ID",amount:"Book amount",utr:"Transaction reference (UTR)",payer:"Payer name",date:"Payment date & time",success:"Successful payment status"};
 return Object.entries(labels).filter(([key])=>details?.[key]!==true).map(([,label])=>label);
}
function setPaymentProgress(root,active,done,message){
 [...root.querySelectorAll("[data-payment-step]")].forEach((node,index)=>{node.classList.toggle("is-done",index<done);node.classList.toggle("is-active",index===active);});
 const note=root.querySelector("#paymentProgressNote");if(note&&message)note.textContent=message;
}
async function submitTokenCheckout(event){
 const form=event.currentTarget,feedback=document.getElementById("paymentFeedback"),button=form.querySelector('button[type="submit"]');
 const user=await currentAuthUser(),client=getAnnotationClient(),tokens=Number(form.elements.tokenAmount.value)||0,price=Number(selectedBook?.price||0),cash=Math.round((price-tokens)*100)/100;
 if(!user||!client||!selectedBook){feedback.textContent="Please sign in and select a book again.";return;}
 if(!Number.isFinite(tokens)||tokens<=0||tokens>price){feedback.textContent="Enter a valid token amount up to the book price.";return;}
 const payerName=form.elements.payerName.value.trim(),utr=form.elements.utr.value.trim(),transactionAt=form.elements.transactionAt.value,file=form.elements.receipt.files?.[0],cfg=getEbookUpiConfig();
 if(cash>0){
  if(!cfg||!file||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){feedback.textContent="For the remaining UPI amount, upload a JPG, PNG or WebP receipt up to 5 MB.";return;}
  if(!/^[0-9]{12}$/.test(utr)){feedback.textContent="Enter the 12-digit UPI UTR.";return;}
  if(!transactionAt||new Date(transactionAt)>new Date(Date.now()+5*60*1000)||!payerName){feedback.textContent="Complete payer name and payment date/time.";return;}
 }
 button.disabled=true;button.textContent="Reserving tokens…";feedback.textContent="";
 try{
  let ocr={raw:"",confidence:0,matched:false,senderUpi:"",checks:{receiver:false,amount:false,utr:false,payer:false,date:false,success:false,confidence:0}};
  let path=null;
  if(cash>0){
   try{ocr=await scanEbookReceipt(file,{payerName,utr,transactionAt,amount:cash},cfg);}
   catch(err){ocr={...ocr,ocrError:String(err?.message||err)};}
   const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
   path=user.id+"/"+crypto.randomUUID()+"."+ext;
   const {error:uploadError}=await client.storage.from("ebook-payment-receipts").upload(path,file,{contentType:file.type,upsert:false});
   if(uploadError)throw uploadError;
  }
  const args={p_book_id:selectedBook.id,p_token_amount:tokens,p_payer_name:cash>0?payerName:null,p_utr:cash>0?utr:null,p_transaction_at:cash>0?new Date(transactionAt).toISOString():null,p_receiver_name:cfg?.payeeName||"Santiram Swargiary",p_screenshot_path:path,p_ocr_text:ocr.raw||"",p_ocr_match:!!ocr.matched,p_upi_app:selectedUpiMethod,p_receiver_upi_id:cfg?.upiId||"",p_sender_upi_id:ocr.senderUpi||null,p_ocr_confidence:ocr.confidence||0,p_verification_details:{...(ocr.checks||{}),ocr_error:ocr.ocrError||null,ocr_route:ocr.matched?"all_visible_fields_matched":"manual_admin_review_required"}};
  const {data,error}=await client.rpc("ebook_create_token_checkout",args);if(error)throw error;
  if(cash>0&&ocr.matched&&data?.status==="pending"){
   const {data:auto,error:autoError}=await client.rpc("ebook_auto_verify_payment_from_ocr",{p_payment_id:data.id});
   if(!autoError&&auto?.status==="verified")data.status="verified";
  }
  form.reset();form.elements.tokenAmount.value="0";
  if(data.status==="verified"){feedback.textContent="Book activated using Earning Tokens.";notify("Book activated. Tokens redeemed successfully.");}
  else{feedback.textContent="Tokens reserved: "+tokens.toFixed(2)+". Cash due: ₹"+cash.toFixed(2)+". UPI order is pending owner verification.";notify("Token reservation and UPI request saved.");}
  document.getElementById("manualPaymentModal")?.classList.remove("open");
  document.getElementById("manualPaymentModal")?.setAttribute("aria-hidden","true");
  await refreshMyPurchases();selectedBook=null;
 }catch(error){console.error("Token checkout failed:",error);feedback.textContent=String(error?.message||"Token checkout failed. Please retry.");}
 finally{button.disabled=false;button.textContent=cash<=0?'Redeem Tokens & Activate Book':'Reserve Tokens & Submit UPI';}
}
async function submitManualPayment(event){
 event.preventDefault();const form=event.currentTarget,feedback=document.getElementById("paymentFeedback"),button=form.querySelector('button[type="submit"]'),user=await currentAuthUser();
 if(!user){feedback.textContent="Please login again.";return;}
 const file=form.elements.receipt.files?.[0],payerName=form.elements.payerName.value.trim(),utr=form.elements.utr.value.trim().replace(/\s+/g,""),transactionAt=(form.elements.transactionAt.value=localDateTimeValue()),cfg=getEbookUpiConfig();
 if(!file||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){feedback.textContent="Upload a JPG, PNG or WebP image up to 5 MB.";return;}
 if(!/^\d{12}$/.test(utr)){feedback.textContent="Enter exactly 12 digits from the UPI UTR on your receipt.";return;}
 if(!transactionAt||new Date(transactionAt)>new Date(Date.now()+5*60*1000)){feedback.textContent="Check the payment date and time.";return;}
 if(!selectedBook||!cfg){feedback.textContent="Select a book and UPI payment option again.";return;}
 button.disabled=true;button.textContent="Checking receipt…";feedback.textContent="";
 const overlay=document.getElementById("paymentSubmitOverlay"),spinner=document.getElementById("paymentSubmitSpinner"),check=document.getElementById("paymentSubmitCheck"),title=document.getElementById("paymentSubmitTitle"),message=document.getElementById("paymentSubmitText"),panel=overlay.querySelector(".payment-submit-panel");
 // Rebuild the thumbnail at submit time as well, so it is present even if the file-change preview event was missed.
 let receiptPreview=panel.querySelector("#receiptScanPreview");
 if(!receiptPreview){receiptPreview=document.createElement("div");receiptPreview.id="receiptScanPreview";receiptPreview.className="receipt-scan-wrapper";receiptPreview.innerHTML='<img alt="Uploaded receipt preview"><span class="scan-laser"></span>';panel.insertBefore(receiptPreview,panel.firstChild);}
 const receiptPreviewImage=receiptPreview.querySelector("img");
 if(receiptPreviewImage.dataset.objectUrl)URL.revokeObjectURL(receiptPreviewImage.dataset.objectUrl);
 const receiptPreviewUrl=URL.createObjectURL(file);receiptPreviewImage.src=receiptPreviewUrl;receiptPreviewImage.dataset.objectUrl=receiptPreviewUrl;
 const previousBodyOverflow=document.body.style.overflow;
 const restorePaymentScroll=()=>{document.body.style.overflow=previousBodyOverflow;};
 const showFailureCard=(heading,reason,items=[])=>{
  spinner.hidden=true;check.classList.remove("show");title.textContent=heading;message.textContent=reason;
  let card=panel.querySelector("#paymentFailureCard");
  if(!card){card=document.createElement("section");card.id="paymentFailureCard";card.className="payment-failure-card";panel.appendChild(card);}
  card.replaceChildren();
  const list=document.createElement("ul");list.className="payment-failure-list";
  items.forEach(item=>{const li=document.createElement("li");li.textContent=item;list.appendChild(li);});
  if(items.length)card.appendChild(list);
  const retry=document.createElement("button");retry.type="button";retry.className="payment-failure-retry";retry.textContent="← Edit Details / Try Again";
  retry.addEventListener("click",()=>{overlay.classList.remove("visible");overlay.setAttribute("aria-hidden","true");restorePaymentScroll();card.remove();button.disabled=false;button.innerHTML='Submit payment for verification <span>→</span>';feedback.textContent="Correct the details or choose a clearer receipt, then try again.";form.scrollIntoView({behavior:"smooth",block:"center"});});
  card.appendChild(retry);
 };
 if(!panel.querySelector("#paymentProgressTrack"))panel.insertAdjacentHTML("beforeend",'<div class="payment-progress-track" id="paymentProgressTrack"><div data-payment-step><i>1</i><span><b>Reading receipt</b><small>Extracting receipt text</small></span></div><div data-payment-step><i>2</i><span><b>Matching amount &amp; UTR</b><small>Checking the entered payment details</small></span></div><div data-payment-step><i>3</i><span><b>Auto activation / Admin review</b><small>Matched receipt auto-activates; unclear receipts go to Admin</small></span></div><p id="paymentProgressNote" role="status">Starting secure receipt check…</p></div>');
 document.body.style.overflow="hidden";overlay.classList.add("visible");overlay.setAttribute("aria-hidden","false");spinner.hidden=true;check.classList.remove("show");title.textContent="Tracking your payment";message.textContent="Your receipt is being checked securely.";setPaymentProgress(panel,0,0,"Reading the receipt image…");
 try{
  let ocr;
  try{
   ocr=await scanEbookReceipt(file,{payerName,utr,transactionAt,amount:selectedBook.price},cfg);
  }catch(ocrError){
   console.warn("Receipt OCR unavailable; routing payment to admin review:",ocrError);
   ocr={raw:"",confidence:0,matched:false,senderUpi:"",checks:{receiver:false,amount:false,utr:false,payer:false,date:false,success:false,confidence:0},ocrError:String(ocrError?.message||ocrError)};
  }
  const failed=paymentCheckSummary(ocr.checks);
  const exactReceiptMatch=!!ocr.matched;
  setPaymentProgress(panel,2,1,exactReceiptMatch?"Receipt fields match. Saving and auto-activating your book.":"Some receipt fields could not be read or matched. Your request will still be sent to Admin for review.");

  const client=getAnnotationClient();if(!client)throw new Error("Payment service unavailable.");
  const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg",path=user.id+"/"+crypto.randomUUID()+"."+ext;
  setPaymentProgress(panel,2,1,"Saving receipt and submitting the request for owner review…");
  const {error:uploadError}=await client.storage.from("ebook-payment-receipts").upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw uploadError;
  const payload={user_id:user.id,book_id:selectedBook.id,seller_id:selectedBook.sellerId||null,amount:selectedBook.price,token_amount:0,cash_amount:selectedBook.price,payment_method:"upi_manual",payer_name:payerName,utr,transaction_at:new Date(transactionAt).toISOString(),receiver_name:cfg.payeeName,screenshot_path:path,status:"pending",ocr_text:ocr.raw,ocr_match:ocr.matched,upi_app:selectedUpiMethod,receiver_upi_id:cfg.upiId,sender_upi_id:ocr.senderUpi||null,ocr_confidence:ocr.confidence,verification_details:{...ocr.checks,ocr_error:ocr.ocrError||null,ocr_route:exactReceiptMatch?"all_visible_fields_matched_admin_confirmation":"manual_admin_review_required"}};
  const {data:payment,error}=await client.from("ebook_payments").insert(payload).select("id,status,review_note,verification_details,reviewed_at").single();if(error)throw error;
  let autoActivated=payment.status==="verified";
  if(exactReceiptMatch&&payment.status==="pending"){
   setPaymentProgress(panel,2,2,"All receipt fields matched. Activating your book…");
   try{
    const {data:autoResult,error:autoError}=await client.rpc("ebook_auto_verify_payment_from_ocr",{p_payment_id:payment.id});
    if(autoError)throw autoError;
    if(autoResult?.status==="verified"){payment.status="verified";autoActivated=true;}
   }catch(autoError){
    console.warn("OCR auto-activation checks did not pass; keeping request pending for Admin review:",autoError);
    payment.review_note="OCR appeared to match, but the final database checks did not pass. Admin review is required.";
   }
  }
  try{localStorage.removeItem(PURCHASE_DRAFT_KEY);}catch(e){}form.reset();spinner.hidden=true;check.classList.remove("show");
  const state=String(payment.status||"pending").toLowerCase();
  if(state==="verified"){title.textContent=autoActivated?"Payment matched · Book activated":"Payment approved";message.textContent=autoActivated?"All required receipt details matched. Your book has been activated automatically.":"Your payment was approved. Book access is active.";setPaymentProgress(panel,3,3,autoActivated?"OCR match confirmed. Your book is now in Active Books.":"Payment approval complete. Your book is now in Active Books.");check.classList.add("show");feedback.textContent="Payment approved. Book access activated.";notify("Payment approved. Book access activated.");}
  else if(state==="rejected"){title.textContent="Payment could not be verified";message.textContent=payment.review_note||"One or more receipt details did not match.";setPaymentProgress(panel,3,3,failed.length?"Check these details: "+failed.join(", "):"See the reason in Account → Purchases → Payment History.");feedback.textContent="Payment was not verified. The reason is saved in your Account payment history.";}
  else{title.textContent="Pending Admin Review";message.textContent=exactReceiptMatch?"Receipt looked matched, but the final activation check did not pass. Your request is saved for Admin review.":"We couldn't reliably read or match every receipt field. Your order is saved and sent to Admin for manual review; it has not been cancelled.";setPaymentProgress(panel,3,2,exactReceiptMatch?"Final activation check did not pass. Status: Pending Admin Review.":"Order saved. Status: Pending Admin Review.");feedback.textContent="Your order is saved. Admin will review the receipt; the book unlocks after approval.";notify("Payment request saved for Admin review.");}
  await new Promise(resolve=>setTimeout(resolve,1800));overlay.classList.remove("visible");overlay.setAttribute("aria-hidden","true");restorePaymentScroll();const m=document.getElementById("manualPaymentModal");m?.classList.remove("open");m?.setAttribute("aria-hidden","true");closeModal();await refreshMyPurchases();selectedBook=null;
 }catch(error){console.error("EBOOK payment submission error:",error);const reason=String(error?.message||error||"Unknown payment error");setPaymentProgress(panel,2,0,"Payment process stopped. No successful submission was confirmed.");showFailureCard("Payment could not be submitted",reason.includes("utrMatch is not defined")?"Receipt verification encountered a technical error while reading the UTR. Please retry with the latest page; if it repeats, open Help &amp; Support and share this error code.":reason,["Technical detail: "+reason]);feedback.textContent="Payment failed. Read the reason card below and try again.";}
 finally{button.disabled=false;button.textContent="Submit payment for verification →";}
}
async function hydrateOwnedSellerBooks(ids){
 const c=getAnnotationClient(),missing=[...new Set((ids||[]).map(String))].filter(id=>!books.some(b=>String(b.id)===id));
 if(!c||!missing.length)return;
 const {data,error}=await c.from("ebook_seller_books").select("id,seller_id,title,author_name,category,subcategory,language,description,price,cover_path,manuscript_path,manuscript_type,status").in("id",missing);
 if(error){console.warn("Owned creator books could not load:",error);return;}
 const sellerIds=[...new Set((data||[]).map(b=>b.seller_id).filter(Boolean))];let sellers=[];if(sellerIds.length){const sr=await c.from("ebook_seller_profiles").select("id,display_name,shop_logo_id,status").in("id",sellerIds);if(!sr.error)sellers=sr.data||[];}
 for(const b of data||[]){
  if(books.some(x=>String(x.id)===String(b.id)))continue;
  const seller=sellers.find(s=>s.id===b.seller_id)||{};
  const cover=b.cover_path?c.storage.from("ebook-seller-covers").getPublicUrl(b.cover_path).data.publicUrl:"";
  books.push({id:b.id,title:b.title,author:b.author_name,category:b.category,subcategory:b.subcategory,language:b.language,storeName:seller.display_name||"Not specified",sellerId:b.seller_id,sellerLogoId:Number(seller.shop_logo_id)||1,sellerVerified:["active","approved","verified"].includes(String(seller.status||"").toLowerCase()),price:Number(b.price),level:"Creator Edition",icon:"▤",colors:["#c6b8df","#65528d"],description:b.description||"Creator-published digital book.",learn:["Creator-published digital book"],coverImage:cover,sellerBook:true,sellerFilePath:b.manuscript_path,sellerFileType:b.manuscript_type||"txt"});
 }
}
let libraryRefreshPromise=null;
async function refreshMyPurchases(){
 if(libraryRefreshPromise)return libraryRefreshPromise;
 libraryRefreshPromise=(async()=>{
  const activeHost=$("activeBooksList"),removedHost=$("removedBooksList"),overviewShelf=$("dashboardBookshelf");
  const refreshButtons=[...document.querySelectorAll("[data-retry-library]")];
  const skeleton='<div class="library-skeleton-grid" aria-label="Loading your library"><span class="library-skeleton-card"></span><span class="library-skeleton-card"></span></div>';
  const setBusy=busy=>{
   [activeHost,overviewShelf].filter(Boolean).forEach(host=>host.setAttribute("aria-busy",String(busy)));
   refreshButtons.forEach(button=>{button.disabled=busy;button.classList.toggle("is-loading",busy);button.setAttribute("aria-busy",String(busy));});
  };
  const showLibraryError=message=>{
   const markup='<div class="marks-empty library-load-error" role="alert"><strong>Library could not load</strong><p>'+esc(message)+'</p><button type="button" data-retry-library>↻ Retry / Refresh</button></div>';
   if(activeHost)activeHost.innerHTML=markup;
   if(overviewShelf)overviewShelf.innerHTML=markup;
   const count=$("purchaseCount"),dashboardCount=$("dashboardBooksCount");
   if(count&&count.textContent.includes("—"))count.textContent="Unavailable";
   if(dashboardCount&&dashboardCount.textContent==="0")dashboardCount.textContent="—";
  };
  setBusy(true);
  if(activeHost)activeHost.innerHTML=skeleton;
  if(overviewShelf)overviewShelf.innerHTML=skeleton;
  try{
   const client=getAnnotationClient();
   if(!client)throw new Error("Login service is not ready. Refresh the page and sign in again.");
   const user=await Promise.race([currentAuthUser(),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Login check timed out. Please retry.")),7000))]);
   if(!user)throw new Error("Your login session has expired. Please sign in again.");
   if(!activeHost||!removedHost)throw new Error("Library screen is unavailable. Reload the page.");
   const controller=new AbortController(),requestTimer=setTimeout(()=>controller.abort(),7000);
   let entitlementResult;
   try{
    entitlementResult=await client.from("ebook_book_entitlements").select("id,book_id,status,expires_at,granted_at,archived_at,purge_after").eq("user_id",user.id).order("granted_at",{ascending:false}).abortSignal(controller.signal);
   }finally{clearTimeout(requestTimer);}
   const {data:rows,error}=entitlementResult;
   if(error)throw error;
   const allRows=rows||[];
   await Promise.race([hydrateOwnedSellerBooks(allRows.filter(x=>x.status==="active").map(x=>x.book_id)),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Book details are taking longer than expected.")),7000))]).catch(error=>console.warn("Seller book details were not fully hydrated:",error));
   const now=Date.now();
   const active=allRows.filter(x=>x.status==="active"&&(!x.expires_at||new Date(x.expires_at).getTime()>now));
   const removed=allRows.filter(x=>x.status==="revoked"&&x.archived_at&&x.purge_after&&new Date(x.purge_after).getTime()>now);
   const count=$("purchaseCount"),removedCount=$("removedCount"),dashboardCount=$("dashboardBooksCount"),sideCount=$("sidebarActiveBooksCount");
   if(count)count.textContent=active.length+" books";
   if(removedCount)removedCount.textContent=removed.length+" books";
   if(dashboardCount)dashboardCount.textContent=active.length;
   if(sideCount)sideCount.textContent=active.length;
   const activeBooksMarkup=active.length?active.map(x=>{
    const b=books.find(v=>String(v.id)===String(x.book_id))||{id:x.book_id,title:"E-book",author:"EBOOK LEARN Edition",category:"Digital edition",colors:["#c6b8df","#65528d"],icon:"▤"};
    const cover=coverMarkup(b);
    return '<article class="owned-book-card owned-book-card-compact"><button type="button" class="owned-book-cover" data-read-owned="'+esc(x.book_id)+'" aria-label="Read '+esc(b.title)+'" style="background:linear-gradient(145deg,'+(b.colors?.[0]||"#c6b8df")+","+(b.colors?.[1]||"#65528d")+ ')">'+cover+'</button><div class="owned-book-info"><h4>'+esc(b.title)+'</h4><p>'+esc(b.author||"EBOOK LEARN Edition")+'</p>'+readerProgressMarkup(b.id)+'<div class="owned-book-actions"><button type="button" class="owned-read-btn" data-read-owned="'+esc(x.book_id)+'">Continue Reading <span>→</span></button></div></div><details class="owned-book-menu"><summary aria-label="Book options" title="Book options">⋮</summary><div class="owned-book-menu-pop"><button type="button" data-archive-book="'+esc(x.id)+'">Remove from library</button></div></details></article>';
   }).join(""):'<div class="library-empty-state"><span>▤</span><strong>Your bookshelf is waiting</strong><p>Active books you own will appear here.</p><a href="#books" id="browseBooksLink">Explore books →</a></div>';
   activeHost.innerHTML=activeBooksMarkup;
   if(overviewShelf)overviewShelf.innerHTML=activeBooksMarkup;
   if(removedHost)removedHost.innerHTML=removed.length?removed.map(x=>{
    const b=books.find(v=>String(v.id)===String(x.book_id))||{title:"E-book",colors:["#c6b8df","#65528d"],icon:"▤"};
    const days=Math.max(0,Math.ceil((new Date(x.purge_after).getTime()-now)/86400000));
    return '<article class="removed-book-card"><div class="removed-cover-mini" style="background:linear-gradient(145deg,'+(b.colors?.[0]||"#c6b8df")+","+(b.colors?.[1]||"#65528d")+ ')">'+coverMarkup(b)+'</div><div class="removed-book-info"><strong>'+esc(b.title||x.book_id)+'</strong><small class="permanent-note">Auto-delete in '+days+' day'+(days===1?"":"s")+'</small><button type="button" class="restore-book" data-restore-book="'+esc(x.id)+'">Restore to library</button></div></article>';
   }).join(""):'<div class="marks-empty"><strong>No recently removed books</strong><p>Books you remove will stay here for 30 days.</p></div>';
   try{
    const paymentController=new AbortController(),paymentTimer=setTimeout(()=>paymentController.abort(),7000);
    let paymentResult;
    try{
     paymentResult=await client.from("ebook_payments")
      .select("id,book_id,amount,token_amount,cash_amount,payment_method,status,review_note,verification_details,ocr_confidence,ocr_match,utr,upi_app,created_at,reviewed_at")
      .eq("user_id",user.id).order("created_at",{ascending:false}).abortSignal(paymentController.signal);
    }finally{clearTimeout(paymentTimer);}
    const {data:payments,error:paymentError}=paymentResult;
    if(paymentError)throw paymentError;
    let history=document.getElementById("paymentHistory");
    if(!history){history=document.createElement("div");history.id="paymentHistory";history.className="payment-history";document.getElementById("paymentSection")?.appendChild(history);}
    if(history)history.innerHTML=payments?.length?'<h4>Payment tracking</h4>'+payments.map(p=>{
     const state=String(p.status||"pending").toLowerCase(),checks=p.verification_details||{},failed=paymentCheckSummary(checks),labels={receiver:"Receiver name / UPI ID",amount:"Book amount",utr:"Transaction reference",payer:"Payer name",date:"Payment date & time",success:"Successful transaction status"},title=books.find(b=>b.id===p.book_id)?.title||p.book_id,submitted=new Date(p.created_at).toLocaleString(),reviewed=p.reviewed_at?new Date(p.reviewed_at).toLocaleString():"";
     const detail=state==="rejected"?(p.review_note||("Receipt checks did not pass: "+(failed.join(", ")||"Review required."))):["verified","completed"].includes(state)?(p.review_note||(state==="completed"?"Order marked completed. Chat is read-only after the 48-hour support window.":"Payment verified and book access activated.")):"Your receipt is saved and awaiting review.";
     const stages=[["Request submitted",submitted,true],["Receipt checks",p.ocr_match?"All automatic checks matched":failed.length?"Some receipt details did not match":"Receipt check recorded",!!p.ocr_match||failed.length>0],["Final decision",state==="pending"?"Waiting for review":state==="verified"?"Payment verified":state==="completed"?"Order completed":"Payment rejected",state!=="pending"]];
     return '<article class="payment-track-card state-'+esc(state)+'"><div class="payment-track-head"><div><small>BOOK PURCHASE</small><strong>'+esc(title)+'</strong><span>₹'+Number(p.amount||0).toFixed(2)+' · Tokens ₹'+Number(p.token_amount||0).toFixed(2)+' + Cash ₹'+Number(p.cash_amount??p.amount??0).toFixed(2)+' · '+esc(p.payment_method==="token_wallet"?"Earning Tokens":p.upi_app||"UPI")+'</span></div><b class="payment-track-badge">'+esc(state.toUpperCase())+'</b></div><div class="payment-track-steps">'+stages.map((s,i)=>'<div class="payment-track-step '+(s[2]?"complete":i===2?"waiting":"")+'"><i>'+(s[2]?"✓":i+1)+'</i><span><b>'+s[0]+'</b><small>'+esc(s[1])+'</small></span></div>').join("")+'</div><div class="payment-track-reason '+(state==="rejected"?"is-problem":"")+'"><b>'+(state==="rejected"?"Why it was rejected":state==="verified"?"Verification result":"Current update")+'</b><p>'+esc(detail)+'</p>'+(state==="rejected"&&failed.length?'<small>Details to correct: '+esc(failed.map(k=>labels[k]||k).join(", "))+'</small>':'')+(reviewed?'<small>Reviewed: '+esc(reviewed)+'</small>':'')+'</div></article>';
    }).join(""):'<div class="marks-empty"><strong>No payment records yet</strong></div>';
   }catch(paymentError){console.warn("Payment history could not load:",paymentError);const history=document.getElementById("paymentHistory");if(history)history.innerHTML='<div class="marks-empty"><strong>Payment history is temporarily unavailable.</strong></div>';}
  }catch(error){
   console.error("Library refresh failed:",error);
   showLibraryError(error?.name==="AbortError"?"The library request took too long. Check your connection and retry.":(error?.message||"Please check your connection and try again."));
   notify("Library load nahi hui. Try Again par tap karein.","error");
  }finally{
   setBusy(false);
  }
 })();
 try{return await libraryRefreshPromise;}finally{libraryRefreshPromise=null;}
}
document.addEventListener("click",async e=>{
 if(e.target.closest("[data-retry-library]")){await refreshMyPurchases();return;}
 const read=e.target.closest("[data-read-owned]");if(read){const id=read.dataset.readOwned;try{let b=books.find(v=>String(v.id)===String(id));if(!b){await hydrateOwnedSellerBooks([id]);b=books.find(v=>String(v.id)===String(id));}if(!b){notify("This book file is not available yet. Please open Help &amp; Support to report the missing book file.");return;}await openReader(b,{requireAccess:true});}catch(err){console.error("Could not open owned book:",err);notify("Book open nahi hui: "+(err?.message||"Please try again."),"error");}return;}
 const archive=e.target.closest("[data-archive-book]");if(archive){archive.closest("details")?.removeAttribute("open");if(!await EbookDialog.confirm("Remove this book from Active Books? You can restore it for 30 days."))return;const c=getAnnotationClient(),{error}=await c.rpc("ebook_archive_entitlement",{p_entitlement_id:archive.dataset.archiveBook});if(error)notify(error.message);else{notify("Book moved to Recently Removed for 30 days.");await refreshMyPurchases();}return;}
 const restore=e.target.closest("[data-restore-book]");if(restore){const c=getAnnotationClient(),{error}=await c.rpc("ebook_restore_entitlement",{p_entitlement_id:restore.dataset.restoreBook});if(error)notify(error.message);else{notify("Book restored to Active Books.");await refreshMyPurchases();}}
});

let sellerProfile=null,sellerPayout=null;
let sellerCertificateData=null;
function sellerCertificateText(id,value){const el=$(id);if(el)el.textContent=value||"—";}
async function loadSellerCertificate(){
 const notice=$("certificateNotice"),badge=$("certificateStatus"),card=$("sellerCertificateCard"),download=$("downloadSellerCertificate"),share=$("shareSellerCertificate");
 if(!notice||!badge||!card||!download)return;
 notice.hidden=false;card.hidden=true;download.disabled=true;if(share)share.disabled=true;badge.textContent="Checking status…";notice.textContent="Loading your verified seller details…";
 try{
  const c=getAnnotationClient(),u=await currentAuthUser();if(!c||!u)throw new Error("Please sign in again to view your certificate.");
  const [{data:profile,error:profileError},{data:application,error:applicationError}]=await Promise.all([
   c.from("ebook_seller_profiles").select("id,seller_code,display_name,status,created_at,contact_email").eq("user_id",u.id).maybeSingle(),
   c.from("ebook_seller_applications").select("full_name,market_name,whatsapp_number,category,email,registration_fee,payment_status,application_status,submitted_at").eq("user_id",u.id).maybeSingle()
  ]);
  if(profileError)throw profileError;if(applicationError)throw applicationError;
  if(!profile||!application||profile.status!=="active"||application.application_status!=="approved"||application.payment_status!=="verified"){
   badge.textContent="Not available";notice.textContent="Your Seller Certificate becomes available after your registration payment is verified and your seller application is approved with an active Seller ID.";return;
  }
  const category=({ebook:"eBook Creator",poetry:"Poetry Creator","music lyrics":"Music Lyrics Creator"})[application.category]||application.category;
  const fee=moneyINR(application.registration_fee);
  const date=new Date(application.submitted_at||profile.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"long",year:"numeric"});
  sellerCertificateText("certificateName",application.full_name||u.user_metadata?.full_name||"Seller");
  sellerCertificateText("certificateSellerId",profile.seller_code);
  sellerCertificateText("certificateStore",profile.display_name||application.market_name||"Creator Store");
  sellerCertificateText("certificateEmail",application.email||u.email);
  sellerCertificateText("certificatePhone",application.whatsapp_number?("••••••"+String(application.whatsapp_number).replace(/\D/g,"").slice(-4)):"Not provided");
  sellerCertificateText("certificateCategory",category);
  sellerCertificateText("certificateDate",date);
  sellerCertificateText("certificateFee",fee+" · PAID");
  sellerCertificateText("certificatePayment","VERIFIED");
  sellerCertificateText("certificateValidity","VALID WHILE SELLER STATUS IS ACTIVE");
  sellerCertificateData={sellerCode:profile.seller_code};if(share)share.disabled=false;badge.textContent="Active · Verified";notice.hidden=true;card.hidden=false;download.disabled=false;
 }catch(error){badge.textContent="Unable to load";notice.textContent=error?.message||"Could not load certificate details. Please retry.";console.error("Seller certificate load failed:",error);}
}
async function downloadSellerCertificate(){
 const button=$("downloadSellerCertificate"),card=$("sellerCertificateCard");if(!sellerCertificateData||!card||card.hidden)return;
 button.disabled=true;button.textContent="Preparing certificate…";
 try{
  if(!window.html2canvas)await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";s.onload=resolve;s.onerror=()=>reject(new Error("Certificate image library could not load. Check your connection and retry."));document.head.appendChild(s);});
  const canvas=await html2canvas(card,{scale:2,backgroundColor:"#121629",useCORS:true,logging:false});
  const baseName="EBOOK-LEARN-Seller-Certificate-"+sellerCertificateData.sellerCode;const pngLink=document.createElement("a");pngLink.download=baseName+".png";pngLink.href=canvas.toDataURL("image/png");pngLink.click();if(!window.jspdf?.jsPDF)await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";script.onload=resolve;script.onerror=()=>reject(new Error("PDF library could not load. PNG was downloaded; please retry for PDF."));document.head.appendChild(script);});const PDF=window.jspdf.jsPDF;const pdf=new PDF({orientation:canvas.width>=canvas.height?"landscape":"portrait",unit:"px",format:[canvas.width,canvas.height]});pdf.addImage(canvas.toDataURL("image/png"),"PNG",0,0,canvas.width,canvas.height);pdf.save(baseName+".pdf");notify("Certificate downloaded as PNG and PDF.");
 }catch(error){console.error(error);notify(error.message||"Could not download certificate.","error");}
 finally{button.disabled=false;button.textContent="↓ Download Certificate (PNG / PDF)";}
}
$("downloadSellerCertificate")?.addEventListener("click",downloadSellerCertificate);
$("shareSellerCertificate")?.addEventListener("click",async()=>{if(!sellerCertificateData?.sellerCode)return;const url=location.origin+"/shop/"+encodeURIComponent(sellerCertificateData.sellerCode);try{if(navigator.share)await navigator.share({title:"EBOOK LEARN Seller Verification",text:"Verify this EBOOK LEARN seller profile.",url});else{await navigator.clipboard.writeText(url);notify("Verification link copied.");}}catch(error){if(error?.name!=="AbortError")notify("Could not share the verification link.","error");}});

function moneyINR(n){return "₹"+Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});}
function sellerFeedback(message,error=false){const el=$("sellerBookFeedback");if(el){el.textContent=message;el.classList.toggle("error",error);}}
async function loadSellerAudience(){
 const host=$("sellerAudienceBookList");if(!sellerProfile?.id||!host)return;
 const refresh=$("sellerAudienceRefresh");if(refresh){refresh.disabled=true;refresh.textContent="↻ Loading…";}
 host.innerHTML='<div class="seller-empty">Loading your book engagement…</div>';
 try{
  const {data,error}=await getAnnotationClient().rpc("ebook_seller_audience_summary");
  if(error)throw error;
  const summary=data||{},rows=Array.isArray(summary.books)?summary.books:[];
  const number=value=>Math.max(0,Number(value)||0).toLocaleString("en-IN");
  $("sellerAudienceFollowers").textContent=number(summary.total_followers);
  $("sellerAudienceNewFollowers").textContent="+"+number(summary.new_followers_7d)+" this week";
  $("sellerAudienceLikes").textContent=number(summary.total_book_likes);
  $("sellerAudienceLiveBooks").textContent=number(summary.live_books);
  $("sellerAudienceBookCount").textContent=rows.length+" books";
  if(!rows.length){host.innerHTML='<div class="seller-empty">You have not submitted any books yet. Your book engagement will appear here after publishing.</div>';return;}
  host.innerHTML=rows.map(book=>{
   const id=String(book.id||""),title=book.title||"Untitled book",cover=book.cover_path?getAnnotationClient().storage.from("ebook-seller-covers").getPublicUrl(book.cover_path).data.publicUrl:"",status=String(book.status||"").toLowerCase(),live=["approved","sold"].includes(status),sales=number(book.sales),likes=number(book.likes);
   return '<article class="seller-audience-book-row"><img class="seller-audience-book-cover" src="'+esc(cover)+'" alt="'+esc(title)+' cover" loading="lazy" onerror="this.hidden=true"><div class="seller-audience-book-copy"><strong>'+esc(title)+'</strong><span class="seller-audience-book-meta">'+esc(book.language||"Language not set")+' · '+(live?"Live":esc(status||"Submitted"))+'</span><div class="seller-audience-book-metrics"><span class="seller-audience-likes">♥ '+likes+' Likes</span><span>↗ '+sales+' Sales</span></div></div><button type="button" class="seller-audience-manage" data-audience-manage="'+esc(id)+'" data-audience-status="'+esc(status)+'">Manage</button></article>';
  }).join("");
 }catch(error){console.error("Seller audience analytics:",error);host.innerHTML='<div class="seller-empty seller-audience-error">Could not load your audience analytics. Please refresh and try again.</div>';notify(error.message||"Could not load Store & Audience.","error");}
 finally{if(refresh){refresh.disabled=false;refresh.textContent="↻ Refresh";}}
}
async function loadSellerStudioData(){
 const c=getAnnotationClient(),u=await currentAuthUser();if(!c||!u)throw new Error("Supabase client or signed-in user is unavailable. Please sign in again.");
 const {data:profile,error}=await c.from("ebook_seller_profiles").select("*").eq("user_id",u.id).maybeSingle();if(error)throw new Error("Supabase seller profile query failed: "+error.message);if(window.currentEbookUser?.id&&window.currentEbookUser.id!==u.id)return;
 const earlySellerId=$("sellerOverviewSellerId");if(earlySellerId)earlySellerId.textContent=String(profile?.seller_code||"").trim()||"Seller ID unavailable";
 sellerProfile=profile||null;const sellerPanelNode=$("sellerPanel");sellerPanelNode?.classList.toggle("seller-onboarding-only",!profile);const overviewStatusRow=$("sellerStatus")?.closest(".seller-overview-status");if(overviewStatusRow)overviewStatusRow.hidden=!profile;$("sellerWorkspace").hidden=!profile;const sellerTitle=document.querySelector("#sellerSection .seller-title-row");if(sellerTitle)sellerTitle.hidden=!profile;
 if(!profile){
  const {data:application, error:applicationError}=await c.from("ebook_seller_applications").select("id,full_name,market_name,category,email,payment_status,application_status,payment_method,review_note,submitted_at").eq("user_id",u.id).maybeSingle();
  if(applicationError)console.warn("Seller application lookup failed",applicationError);
  $("sellerWelcomePanel").hidden=!!application;
  const welcomeApplyButton=$("sellerWelcomeApply");if(welcomeApplyButton){welcomeApplyButton.disabled=false;welcomeApplyButton.setAttribute("aria-disabled","false");}
  $("sellerJoinPanel").hidden=true;
  $("sellerApplicationStatus").hidden=!application;
  if(application){
   const rejected=application.application_status==="rejected";
   const paymentChecked=application.payment_status==="verified";
   const intlPending=application.payment_method==="international_qr";
   $("sellerApplicationBadge").textContent=rejected?"Application not approved":intlPending?"International payment · Pending Admin review":"Payment pending";
   $("sellerApplicationStatus").dataset.reviewState=rejected?"rejected":"pending";
   $("sellerApplicationStatusText").textContent=rejected?(application.review_note||"Your application was not approved. Please contact Help & Support for details."):intlPending?"Your International payment reference and receipt are waiting for Admin verification. Your Seller Account, Seller ID and dashboard activate after Admin approval.":"Your registration payment is being checked. Please complete the selected payment route.";
   const progress=$("sellerReviewProgress");
   if(progress){progress.innerHTML='<span class="done"><i>✓</i><small>Application submitted</small></span><b></b><span class="'+(paymentChecked?"done":"active")+'"><i>'+(paymentChecked?"✓":"2")+'</i><small>Payment review</small></span><b></b><span><i>3</i><small>Owner approval</small></span>';}
  }else{
   const userEmail=u.email||"";
   $("sellerApplicationEmail").value=userEmail;
   const form=$("sellerJoinForm");if(form.elements.fullName&&!form.elements.fullName.value)form.elements.fullName.value=u.user_metadata?.full_name||"";
  }
  const sellAction=$("sellerPrimaryAction");if(sellAction){sellAction.disabled=true;sellAction.textContent="Seller setup coming soon";sellAction.setAttribute("data-seller-jump","sellerSubmit");} $("sellerStatus").textContent="";$("sellerShopName").textContent="Your Creator Space";$("sellerCode").textContent="Pending setup";$("sellerGreeting").textContent="Your creator dashboard preview. Seller setup details will be added later.";$("sellerSalesCount").textContent="0";$("sellerNet").textContent=moneyINR(0);$("sellerAvailable").textContent=moneyINR(0);$("sellerBooksList").innerHTML='<div class="seller-empty">Your published and pending books will appear here.</div>';$("sellerWithdrawals").innerHTML='<div class="seller-empty">Wallet activity will appear here after seller setup.</div>';$("sellerBookForm").hidden=true;$("sellerPayoutForm").hidden=true;$("sellerPayoutLocked").hidden=true;$("sellerWithdrawForm").hidden=true;return;}
 $("sellerBookForm").hidden=profile.status!=="active";const sellAction=$("sellerPrimaryAction");if(sellAction){sellAction.disabled=profile.status!=="active";sellAction.textContent=profile.status==="active"?"＋ Sell a Book":"Seller access paused";if(profile.status==="active")sellAction.setAttribute("data-seller-jump","sellerSubmit");else sellAction.removeAttribute("data-seller-jump");}$("sellerStatus").textContent=profile.status==="active"?"Active seller":"Seller suspended";$("sellerCode").textContent=profile.seller_code;$("sellerShopName").textContent=profile.display_name||"Your Shop";const profileNameInput=$("sellerProfileForm")?.elements.displayName;if(profileNameInput)profileNameInput.value=profile.display_name||"";const profileLogoInput=$("sellerProfileForm")?.elements.shopLogoId;if(profileLogoInput)profileLogoInput.value=String(Number(profile.shop_logo_id)||1);renderShopLogoPicker(Number(profile.shop_logo_id)||1);updateShopIdentityPreview();$("sellerGreeting").textContent="Welcome, "+(u.user_metadata?.full_name||"Creator")+". Track your books, sales and wallet here.";
 const [br,lr,wr,pr]=await Promise.all([c.from("ebook_seller_books").select("id,title,author_name,category,subcategory,language,description,price,status,review_note,created_at,cover_path,preview_enabled").eq("seller_id",profile.id).order("created_at",{ascending:false}),c.from("ebook_seller_ledger").select("id,book_id,payment_id,gross_amount,platform_commission,seller_earning,is_reversed,reversal_note,created_at").eq("seller_id",profile.id),c.from("ebook_seller_withdrawals").select("id,amount,status,admin_note,created_at,reviewed_at").eq("seller_id",profile.id).order("created_at",{ascending:false}),c.from("ebook_seller_payout_profiles").select("id,account_holder_name,bank_name,account_number,ifsc_code,created_at").eq("seller_id",profile.id).maybeSingle()]);
 if(window.currentEbookUser?.id&&window.currentEbookUser.id!==u.id)return;const failedWalletQuery=[br,lr,wr,pr].find(result=>result.error);if(failedWalletQuery)throw new Error("Could not load wallet details: "+failedWalletQuery.error.message);
 let affiliateRows=[],affiliateTokenDebits=[],affiliateTokenReservations=[];try{const [affiliateResult,tokenDebitResult,tokenReservationResult]=await Promise.all([c.from("ebook_earning_token_ledger").select("id,amount,entry_type,reason,source_payment_id,created_at").eq("user_id",u.id).eq("entry_type","credit").order("created_at",{ascending:false}),c.from("ebook_earning_token_ledger").select("id,amount,entry_type,reason,created_at").eq("user_id",u.id).eq("entry_type","debit").ilike("reason","%redeemed%"),c.from("ebook_token_reservations").select("amount").eq("user_id",u.id).eq("state","reserved")]);if(affiliateResult.error)throw affiliateResult.error;if(tokenDebitResult.error)throw tokenDebitResult.error;if(tokenReservationResult.error)throw tokenReservationResult.error;affiliateRows=affiliateResult.data||[];affiliateTokenDebits=tokenDebitResult.data||[];affiliateTokenReservations=tokenReservationResult.data||[];}catch(affiliateTableError){console.error("Seller affiliate commission ledger could not be loaded:",affiliateTableError.message);if($("sellerEarningHistory"))$("sellerEarningHistory").innerHTML='<div class="seller-empty seller-earning-error"><span aria-hidden="true">!</span><b>Affiliate earnings could not be loaded</b><small>Please refresh the page. Your saved transactions have not been changed.</small></div>';}
 const ledger=lr.data||[],validLedger=ledger.filter(x=>!x.is_reversed),ws=wr.data||[],bookNet=validLedger.reduce((n,x)=>n+Number(x.seller_earning||0),0),affiliateNet=Math.max(0,affiliateRows.reduce((n,x)=>n+Number(x.amount||0),0)-affiliateTokenDebits.reduce((n,x)=>n+Number(x.amount||0),0)-affiliateTokenReservations.reduce((n,x)=>n+Number(x.amount||0),0)),net=bookNet+affiliateNet,pendingClearance=ws.filter(x=>String(x.status||"").toLowerCase()==="pending").reduce((n,x)=>n+Number(x.amount||0),0),reserved=ws.filter(x=>["pending","approved"].includes(String(x.status||"").toLowerCase())).reduce((n,x)=>n+Number(x.amount||0),0),available=Math.max(0,net-reserved);
 const bookWalletNode=$("walletBookSalesAmount");if(bookWalletNode)bookWalletNode.textContent=moneyINR(bookNet);const affiliateWalletNode=$("walletAffiliateAmount");if(affiliateWalletNode)affiliateWalletNode.textContent=moneyINR(affiliateNet);
 const totalWithdrawn=ws.filter(x=>String(x.status||"").toLowerCase()==="approved").reduce((n,x)=>n+Number(x.amount||0),0);const withdrawnNode=$("walletTotalWithdrawn");if(withdrawnNode)withdrawnNode.textContent=moneyINR(totalWithdrawn);const pendingClearanceNode=$("walletPendingClearance");if(pendingClearanceNode)pendingClearanceNode.textContent=moneyINR(pendingClearance);$("sellerNet").textContent=moneyINR(net);$("sellerAvailable").textContent=moneyINR(available);$("sellerSalesCount").textContent=validLedger.length;
  const sellerBookRowsForHistory=br.data||[];
 const approvedBooks=sellerBookRowsForHistory.filter(b=>["approved","sold"].includes(String(b.status||"").toLowerCase()));
 const pendingBooks=sellerBookRowsForHistory.filter(b=>String(b.status||"").toLowerCase()==="pending");
 const grossSales=validLedger.reduce((n,x)=>n+Number(x.gross_amount||0),0);
 const overviewLogo=$("sellerOverviewLogo");if(overviewLogo){const logoId=Number(profile.shop_logo_id)||1;overviewLogo.className="seller-overview-logo shop-logo-"+logoId;overviewLogo.innerHTML=shopLogoSvg(logoId);}
 const overviewName=$("sellerOverviewShopName");if(overviewName)overviewName.textContent=profile.display_name||"Your Shop";
 const overviewSellerId=$("sellerOverviewSellerId");if(overviewSellerId)overviewSellerId.textContent=String(profile.seller_code||"").trim()||"Not assigned yet";
 const overviewCount=$("sellerOverviewBookCount");if(overviewCount)overviewCount.textContent=sellerBookRowsForHistory.length+" Books";
 const overviewAvailable=$("sellerOverviewAvailable");if(overviewAvailable)overviewAvailable.textContent=moneyINR(available);
 const overviewGross=$("sellerOverviewGross");if(overviewGross)overviewGross.textContent="Total Sales: "+moneyINR(grossSales);
 const overviewLive=$("sellerOverviewLive");if(overviewLive)overviewLive.textContent=approvedBooks.length+" Live";
 const overviewPending=$("sellerOverviewPending");if(overviewPending)overviewPending.textContent=pendingBooks.length+" Pending";
 const overviewGrossStat=$("sellerOverviewGrossStat");if(overviewGrossStat)overviewGrossStat.textContent=moneyINR(grossSales);
 const overviewAllCount=$("sellerOverviewAllCount");if(overviewAllCount)overviewAllCount.textContent="("+sellerBookRowsForHistory.length+")";
 const overviewBookHost=$("sellerOverviewBooksList");if(overviewBookHost){const recentBooks=sellerBookRowsForHistory.filter(b=>["approved","sold","pending","rejected"].includes(String(b.status||"").toLowerCase())).slice(0,8);overviewBookHost.innerHTML=recentBooks.length?recentBooks.map(b=>{const image=b.cover_path?c.storage.from("ebook-seller-covers").getPublicUrl(b.cover_path).data.publicUrl:"",status=String(b.status||"").toLowerCase(),label=status==="approved"||status==="sold"?"Approved / Live":status==="pending"?"In Review":status==="rejected"?"Rejected":"Unpublished";return '<article class="seller-overview-book-row"><img src="'+esc(image)+'" alt="" loading="lazy" onerror="this.hidden=true"><div><b>'+esc(b.title||"Untitled work")+'</b><small>'+moneyINR(b.price)+' · '+esc(b.author_name||"")+'</small></div><span class="seller-overview-status-badge '+(status==="approved"||status==="sold"?"approved":status==="pending"?"pending":status==="rejected"?"rejected":"paused")+'">'+label+'</span></article>';}).join(""):'<div class="seller-empty">No submitted books yet. Publish your first digital work.</div>';}
 
  const sellerLedgerStatsByBook=new Map();
  validLedger.forEach(row=>{const key=String(row.book_id);const current=sellerLedgerStatsByBook.get(key)||{sales:0,earned:0};current.sales++;current.earned+=Number(row.seller_earning||0);sellerLedgerStatsByBook.set(key,current);});
  const renderSellerBookCard=(b,history=false)=>{
   const stats=sellerLedgerStatsByBook.get(String(b.id))||{sales:0,earned:0},isLive=b.status==="approved",isSold=b.status==="sold",isPending=b.status==="pending",isRejected=b.status==="rejected",isPaused=b.status==="paused"||b.status==="suspended";
   const label=isSold?"Sold":isLive?"Published":isPending?"Pending Review":isRejected?"Rejected":isPaused?"Unpublished":"Submission",badge=isSold?"sold":isLive?"published":isPending?"pending":isRejected?"rejected":"paused";
   const cover=b.cover_path?c.storage.from("ebook-seller-covers").getPublicUrl(b.cover_path).data.publicUrl:"";
   const editPanel='<div class="seller-book-edit-panel" data-seller-edit-panel="'+esc(b.id)+'" hidden><form class="seller-book-edit-form" data-seller-edit-form="'+esc(b.id)+'"><label>Book Title<input name="title" maxlength="120" value="'+esc(b.title)+'" required></label><label>Category<select name="category" required><option value="E-Book" '+(b.category==="E-Book"?"selected":"")+' >eBook</option><option value="Lyrics" '+(b.category==="Lyrics"?"selected":"")+' >Lyrics</option><option value="Poetry" '+(b.category==="Poetry"?"selected":"")+' >Poetry</option></select></label><label>Shop Name<input name="shop_name" maxlength="80" value="'+esc(profile.display_name||"")+'" required></label><label>Book Description<textarea name="description" maxlength="1200" rows="4" required>'+esc(b.description||"")+'</textarea><small>Up to 1,200 characters. Update the full description here.</small></label><div class="seller-book-edit-actions"><button type="submit" class="auth-submit">Save Changes</button><button type="button" class="seller-edit-cancel" data-seller-edit-close="'+esc(b.id)+'">Cancel</button></div></form></div>';
   const metrics=(isLive||isSold)?'<div class="seller-book-metrics"><span><small>Copies sold</small><b>'+stats.sales+'</b></span><span><small>Your earnings · 70%</small><b>'+moneyINR(stats.earned)+'</b></span></div>':'';
   const note=b.review_note?'<small class="seller-review-note"><b>Admin note:</b> '+esc(b.review_note)+'</small>':'';
   const previewStatus=bookSupportsFreePreview(b)?(b.preview_enabled?'<small class="seller-review-note">Free 2-page preview: ON</small>':'<small class="seller-review-note">Free preview: OFF</small>'):'<small class="seller-review-note">Free preview is not available for '+esc(b.category)+' items.</small>';
   const actions='<div class="seller-row-actions seller-book-manage-actions">'+(!isSold?'<button type="button" class="seller-edit-button" data-seller-edit-open="'+esc(b.id)+'">✎ Edit</button>':'')+(!history&&isLive?'<button type="button" class="seller-visibility-toggle is-live" data-seller-book-toggle="'+esc(b.id)+'" data-next-status="paused" aria-pressed="true">Unpublish</button>':'')+(history&&isRejected?'<button type="button" class="danger seller-delete-rejected" data-seller-delete-rejected="'+esc(b.id)+'">Delete</button>':'')+'</div>';
   return '<article class="seller-row seller-book-manage-row"><img class="seller-thumb seller-book-cover-thumb" src="'+esc(cover)+'" alt="'+esc(b.title)+' cover" loading="lazy" onerror="this.hidden=true"><div class="seller-row-main"><b>'+esc(b.title)+'</b><small>'+esc(b.author_name)+' · '+esc(b.category)+(b.subcategory?" / "+esc(b.subcategory):"")+' · '+moneyINR(b.price)+'</small><span class="seller-premium-badge '+badge+'"><i></i>'+label+'</span>'+metrics+previewStatus+note+editPanel+'</div>'+actions+'</article>';
  };
  const primarySellerBookRows=sellerBookRowsForHistory.filter(b=>["approved","pending","sold"].includes(b.status));
  $("sellerBooksList").innerHTML=primarySellerBookRows.length?primarySellerBookRows.map(b=>renderSellerBookCard(b,false)).join(""):'<div class="seller-empty">No published or pending books yet. Add a book to get started.</div>';
  const historySellerBookRows=sellerBookRowsForHistory.filter(b=>["approved","rejected","paused","suspended","pending","sold"].includes(b.status));
  const sellerSubmissionHistoryHost=$("sellerHistoryList");
  if(sellerSubmissionHistoryHost)sellerSubmissionHistoryHost.innerHTML=historySellerBookRows.length?historySellerBookRows.map(b=>renderSellerBookCard(b,true)).join(""):'<div class="seller-empty">Your submission history will appear here.</div>';
  const sellerSubmissionHistoryCount=$("sellerHistoryCount");if(sellerSubmissionHistoryCount)sellerSubmissionHistoryCount.textContent=historySellerBookRows.length+" submissions";
 sellerPayout=pr.data||null;
 const bankCard=$("sellerLinkedBank");if(bankCard){bankCard.hidden=!sellerPayout;if(sellerPayout){const compactBank=$("walletBankCompactText");if(compactBank)compactBank.textContent=(sellerPayout.bank_name||"Bank account")+"  •••• "+String(sellerPayout.account_number||"").slice(-4);}}
 $("sellerPayoutForm").hidden=!!sellerPayout;const supportNote=$("sellerPayoutLocked");if(supportNote)supportNote.hidden=!sellerPayout;
 $("walletAvailableBalance").textContent=moneyINR(available);
 const canWithdraw=available>=100&&!!sellerPayout;
 $("walletBalanceMessage").textContent="";
 const withdrawForm=$("sellerWithdrawForm"),withdrawInput=withdrawForm?.elements.amount,withdrawButton=withdrawForm?.querySelector('button[type="submit"]');
 withdrawForm.hidden=false;withdrawForm.classList.toggle("is-locked",!canWithdraw);withdrawForm.setAttribute("aria-disabled",String(!canWithdraw));const minimumNote=$("walletMinimumNote");if(minimumNote)minimumNote.hidden=available>=100;if(withdrawInput){withdrawInput.max=String(available);withdrawInput.disabled=!canWithdraw;}
 if(withdrawButton){withdrawButton.disabled=!canWithdraw;withdrawButton.textContent=!sellerPayout?"Link Bank Account →":"Withdraw Funds →";withdrawButton.title=!sellerPayout?"Save bank details first":available<100?"Minimum withdrawal ₹100":"";}
 const historyHost=$("sellerWithdrawals");
 $("withdrawalHistoryCount").textContent=ws.length?ws.length+" request"+(ws.length===1?"":"s"):"No requests yet";
 if(historyHost){if(!ws.length){historyHost.innerHTML='<div class="seller-empty">No withdrawal requests yet. When you request a withdrawal, its date, time and status will appear here.</div>';}else{
  const groups=new Map();ws.forEach(w=>{const day=new Date(w.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"long",year:"numeric"});if(!groups.has(day))groups.set(day,[]);groups.get(day).push(w);});
  historyHost.innerHTML=Array.from(groups.entries()).map(([day,items])=>'<section class="withdrawal-day-group"><div class="withdrawal-day-heading"><b>'+esc(day)+'</b><small>'+items.length+' request'+(items.length===1?"":"s")+' · '+moneyINR(items.reduce((n,w)=>n+Number(w.amount||0),0))+'</small></div>'+items.map(w=>{const status=String(w.status||"pending").toLowerCase()==="approved"?"success":String(w.status||"pending").toLowerCase()==="rejected"?"rejected":"pending",label=status==="success"?"SUCCESSFUL":status==="rejected"?"REJECTED":"PENDING",stamp=new Date(w.created_at).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}),ref=withdrawalDisplayId(w.id),teamNote=cleanWithdrawalNote(w.admin_note),detailId="withdrawal-detail-"+String(w.id).replace(/[^a-zA-Z0-9_-]/g,"");return '<article class="withdrawal-history-item withdrawal-card-'+status+'"><button type="button" class="withdrawal-summary-toggle" aria-expanded="false" aria-controls="'+esc(detailId)+'"><span class="withdrawal-summary-main"><strong>'+moneyINR(w.amount)+'</strong><span class="withdrawal-status withdrawal-status-'+status+'">● '+(status==="success"?"APPROVED":status==="rejected"?"REJECTED · BALANCE RELEASED":"PENDING")+'</span></span><span class="withdrawal-expand-icon" aria-hidden="true">⌄</span></button><div class="withdrawal-details" id="'+esc(detailId)+'" hidden><div class="withdrawal-reference-row"><span class="withdrawal-reference">'+esc(ref)+'</span><button type="button" class="withdrawal-copy-id" data-copy-withdrawal-id="'+esc(ref)+'">Copy ID</button></div><div class="withdrawal-meta-row"><small class="withdrawal-meta">Requested · '+esc(stamp)+'</small>'+(w.reviewed_at?'<small class="withdrawal-meta">Reviewed · '+esc(new Date(w.reviewed_at).toLocaleString("en-IN"))+'</small>':'')+'</div>'+(status==="success"?"WITHDRAWAL SUCCESSFUL":status==="rejected"?"REJECTED · BALANCE RELEASED":"PENDING REVIEW")+'</span></div><small class="withdrawal-meta">Requested at '+esc(stamp)+'</small>'+(w.reviewed_at?'<small class="withdrawal-meta">Reviewed: '+esc(new Date(w.reviewed_at).toLocaleString("en-IN"))+'</small>':'')+ (status==="success"?'<div class="withdrawal-result-panel withdrawal-result-success"><div class="withdrawal-result-heading"><span class="withdrawal-result-symbol" aria-hidden="true">✓</span><div><b>Congratulations! Payment sent successfully</b><small>Your withdrawal has been approved and marked as paid.</small></div></div><div class="withdrawal-utr-box"><span>Bank UTR / Transaction Reference</span><strong>'+esc(teamNote||"UTR not provided by admin") +'</strong></div></div>':status==="rejected"?'<div class="withdrawal-result-panel withdrawal-result-rejected"><b>Withdrawal request rejected</b><p class="withdrawal-rejection-reason">'+esc(teamNote||"No rejection reason was provided.")+'</p><div class="withdrawal-refund-note">↩ Reserved amount released back to your available wallet balance.</div></div>':'<div class="withdrawal-result-panel withdrawal-result-pending"><b>Under review</b><small>Your request is waiting for the admin team to review it.</small></div>')+'</div></article>';}).join("")+'</section>').join("");
 }}
 const earningHost=$("sellerEarningHistory"),earningCount=$("earningHistoryCount"),earningTotal=$("earningHistoryTotal"),earningBookTotal=$("earningBookTotal"),earningAffiliateTotal=$("earningAffiliateTotal"),bookTitles=new Map((br.data||[]).map(b=>[String(b.id),b.title]));
 let earningRangeDays="all";
 const renderEarningHistory=()=>{
  const cutoff=earningRangeDays==="all"?0:Date.now()-Number(earningRangeDays)*86400000;
  const combined=[...ledger.map(item=>({...item,earningType:"book",earningAmount:(item.is_reversed?-1:1)*Number(item.seller_earning||0)})),...affiliateRows.map(item=>({...item,earningType:"affiliate",earningAmount:Number(item.amount||0)}))].filter(item=>earningRangeDays==="all"||new Date(item.created_at).getTime()>=cutoff).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  const bookRows=combined.filter(item=>item.earningType==="book"),affiliateEarnings=combined.filter(item=>item.earningType==="affiliate");
  const bookNet=bookRows.reduce((sum,item)=>sum+item.earningAmount,0),affiliateNet=affiliateEarnings.reduce((sum,item)=>sum+item.earningAmount,0),filteredNet=bookNet+affiliateNet;
  if(earningCount)earningCount.textContent=combined.length+" earning"+(combined.length===1?"":"s");
  if(earningTotal)earningTotal.textContent=moneyINR(filteredNet);
  if(earningBookTotal)earningBookTotal.textContent=moneyINR(bookNet);
  if(earningAffiliateTotal)earningAffiliateTotal.textContent=moneyINR(affiliateNet);
  if(!earningHost)return;
  if(!combined.length){earningHost.innerHTML='<div class="seller-empty earning-empty-state"><span class="earning-empty-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M7 16.5h34v22H7z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M7 17l5-9h24l5 9M7 17h34M18 28h12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M33 8v7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></span><b>No earnings found in this date range</b><small>Try a wider date range to view your book sales and affiliate rewards.</small></div>';return;}
  const earningGroups=new Map();combined.forEach(item=>{const day=new Date(item.created_at).toLocaleDateString("en-IN",{day:"2-digit",month:"long",year:"numeric"});if(!earningGroups.has(day))earningGroups.set(day,[]);earningGroups.get(day).push(item);});
  earningHost.innerHTML=Array.from(earningGroups.entries()).map(([day,items])=>'<section class="withdrawal-day-group"><div class="withdrawal-day-heading"><b>'+esc(day)+'</b><small>'+items.length+' earning'+(items.length===1?"":"s")+' · '+moneyINR(items.reduce((sum,x)=>sum+x.earningAmount,0))+'</small></div>'+items.map(item=>{const reversed=item.earningType==="book"&&item.is_reversed,title=item.earningType==="affiliate"?"Affiliate commission":(bookTitles.get(String(item.book_id))||"Book sale"),kind=item.earningType==="affiliate"?"Affiliate · 10%":"Book Sale · 70%",stamp=new Date(item.created_at).toLocaleString("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});return '<article class="earning-history-item"><div><b>'+esc(title)+'</b><small><span class="earning-kind-pill '+item.earningType+'">'+kind+'</span><span>'+esc(stamp)+'</span></small></div><strong class="'+(reversed?"earning-reversed":"")+'">'+(item.earningAmount<0?"−":"+")+moneyINR(Math.abs(item.earningAmount))+'</strong>'+(reversed&&item.reversal_note?'<p>'+esc(item.reversal_note)+'</p>':'')+'</article>';}).join("")+'</section>').join("");
 };
 const earningFilterBar=$("earningFilterBar");
 if(earningFilterBar&&!earningFilterBar.dataset.bound){
  earningFilterBar.dataset.bound="true";
  earningFilterBar.addEventListener("click",event=>{
   const preset=event.target.closest("[data-earning-range]");if(preset){earningRangeDays=preset.dataset.earningRange==="all"?"all":Number(preset.dataset.earningRange);earningFilterBar.querySelectorAll("[data-earning-range]").forEach(button=>{const active=button===preset;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});renderEarningHistory();return;}
   if(event.target.closest("#earningApplyCustom")){const input=$("earningCustomDays"),days=Math.max(1,Math.min(30,Math.floor(Number(input?.value)||1)));if(input)input.value=String(days);earningRangeDays=days;earningFilterBar.querySelectorAll("[data-earning-range]").forEach(button=>{button.classList.remove("active");button.setAttribute("aria-pressed","false");});renderEarningHistory();}
  });
 }
 renderEarningHistory();


}

let sellerStudioLoadSequence=0;
async function loadSellerStudio(){const sequence=++sellerStudioLoadSequence,panel=document.getElementById("sellerPanel"),workspace=document.getElementById("sellerWorkspace");let loader=document.getElementById("sellerSessionLoading");if(!loader&&panel){loader=document.createElement("span");loader.id="sellerSessionLoading";loader.className="seller-session-loading";loader.setAttribute("role","status");loader.setAttribute("aria-live","polite");loader.setAttribute("aria-label","Checking seller status");loader.innerHTML='<span class="seller-session-spinner" aria-hidden="true"></span><span class="seller-session-loading-label">Checking seller status</span>';const header=panel.querySelector(".seller-dashboard-header");(header||panel).appendChild(loader);}if(loader)loader.hidden=false;if(workspace)workspace.hidden=true;["sellerWelcomePanel","sellerJoinPanel","sellerApplicationStatus"].forEach(id=>{const node=document.getElementById(id);if(node)node.hidden=true;});try{await loadSellerStudioData();}catch(error){if(sequence===sellerStudioLoadSequence){console.error("Seller dashboard refresh failed:",error);const greeting=document.getElementById("sellerGreeting");if(greeting)greeting.textContent="Seller details could not be loaded. Please retry.";const status=document.getElementById("sellerStatus");if(status)status.textContent="Connection issue";}throw error;}finally{if(sequence===sellerStudioLoadSequence&&loader)loader.hidden=true;}}



/* Multilingual 3D hero showcase: real catalogue books, shuffled by language. */
let heroBookOrder=[],heroBookIndex=0,heroBookSignature="";
function shuffleHeroBooks(items){
 const groups=new Map();
 for(const book of items){
  const language=String(book.languageLabel||book.language||"Other languages").trim()||"Other languages";
  if(!groups.has(language))groups.set(language,[]);
  groups.get(language).push(book);
 }
 const languages=[...groups.keys()];
 for(let i=languages.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[languages[i],languages[j]]=[languages[j],languages[i]];}
 for(const list of groups.values()){
  for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
 }
 const mixed=[];
 let remaining=true;
 while(remaining){
  remaining=false;
  for(const language of languages){const next=groups.get(language).shift();if(next){mixed.push(next);remaining=true;}}
 }
 return mixed;
}
function renderHeroBookCarousel(forceShuffle=false){
 const root=$("heroBookCarousel");if(!root)return;
 const models=[...root.querySelectorAll(".hero-art-book")];if(!models.length)return;
 if(forceShuffle)heroBookIndex=Math.floor(Math.random()*models.length);
 heroBookIndex=((heroBookIndex%models.length)+models.length)%models.length;
 models.forEach((model,index)=>{const active=index===heroBookIndex;model.classList.toggle("is-active",active);model.setAttribute("aria-hidden",String(!active));});
 const counter=$("heroBookCounter");if(counter)counter.textContent=String(heroBookIndex+1).padStart(2,"0")+" / "+String(models.length).padStart(2,"0");
 const stage=$("heroBookStage");if(stage){stage.classList.remove("hero-book-changing");void stage.offsetWidth;stage.classList.add("hero-book-changing");}
}
function moveHeroBook(step){
 const count=$("heroBookStage")?.querySelectorAll(".hero-art-book").length||0;if(!count)return;
 heroBookIndex=(heroBookIndex+step+count)%count;renderHeroBookCarousel();
}
$("heroBookPrev")?.addEventListener("click",()=>moveHeroBook(-1));
$("heroBookNext")?.addEventListener("click",()=>moveHeroBook(1));
(()=>{
 const stage=$("heroBookStage");if(!stage)return;let startX=0,startY=0;
 stage.addEventListener("pointerdown",event=>{startX=event.clientX;startY=event.clientY;});
 stage.addEventListener("pointerup",event=>{const dx=event.clientX-startX,dy=event.clientY-startY;if(Math.abs(dx)>38&&Math.abs(dx)>Math.abs(dy)*1.15)moveHeroBook(dx<0?1:-1);else if(Math.abs(dx)<12&&Math.abs(dy)<12)moveHeroBook(1);});
 stage.addEventListener("keydown",event=>{if(event.key==="ArrowRight"){event.preventDefault();moveHeroBook(1);}if(event.key==="ArrowLeft"){event.preventDefault();moveHeroBook(-1);}});
})();
renderHeroBookCarousel();
let marketplaceBooksPromise=null,marketplaceBooksLoaded=false;
async function loadMarketplaceBooks(){
 if(marketplaceBooksLoaded)return;if(marketplaceBooksPromise)return marketplaceBooksPromise;
 marketplaceBooksPromise=(async()=>{const c=getAnnotationClient();if(!c)return;const {data,error}=await c.from("ebook_seller_books").select("id,seller_id,title,author_name,category,subcategory,language,description,price,cover_path,preview_enabled,status").in("status",["approved","sold"]).order("published_at",{ascending:false}).limit(100);if(error){console.warn("Marketplace books could not load:",error);return;}
 const sellerIds=[...new Set((data||[]).map(b=>b.seller_id).filter(Boolean))];let sellers=[];if(sellerIds.length){const result=await c.from("ebook_seller_profiles").select("id,display_name,shop_logo_id,status").in("id",sellerIds);if(result.error)console.warn("Store names unavailable:",result.error);else sellers=result.data||[];}
 const known=new Set(books.map(x=>String(x.id)));for(const b of data||[]){if(known.has(String(b.id)))continue;const cover=b.cover_path?c.storage.from("ebook-seller-covers").getPublicUrl(b.cover_path).data.publicUrl:"";const seller=sellers.find(s=>s.id===b.seller_id)||{};books.push({id:b.id,title:b.title,author:b.author_name,storeName:seller.display_name||"EBOOK LEARN Store",sellerId:b.seller_id,sellerLogoId:Number(seller.shop_logo_id)||1,sellerVerified:["active","approved","verified"].includes(String(seller.status||"").toLowerCase()),category:b.category,subcategory:b.subcategory,language:b.language||"English",languageLabel:b.language||"English",price:Number(b.price),level:"Creator Edition",icon:"▤",colors:["#c6b8df","#65528d"],description:b.description||"Creator-published digital book.",learn:["Creator-published digital book"],coverImage:cover,sellerBook:true,soldOut:b.status==="sold",sellerStatus:b.status,previewEnabled:b.preview_enabled===true});known.add(String(b.id));}
 const ids=(data||[]).map(b=>b.id);if(ids.length){const [likes,user]=await Promise.all([c.from("ebook_book_likes").select("book_id").in("book_id",ids),currentAuthUser().catch(()=>null)]);if(likes.error)console.warn("Book likes unavailable:",likes.error);else{bookLikeCounts={};for(const row of likes.data||[])bookLikeCounts[row.book_id]=(bookLikeCounts[row.book_id]||0)+1;}if(user){const mine=await c.from("ebook_book_likes").select("book_id").eq("user_id",user.id).in("book_id",ids);if(!mine.error)myBookLikes=new Set((mine.data||[]).map(x=>String(x.book_id)));}}
 const selectedStillExists=categories.includes(activeCategory)||activeCategory==="All";categories.splice(0,categories.length,"All",...new Set(books.map(b=>b.category)));if(!selectedStillExists)activeCategory="All";renderChips();renderBooks();renderHeroBookCarousel(true);marketplaceBooksLoaded=true;updateBookStructuredData();})();
 try{return await marketplaceBooksPromise;}catch(error){console.error("Marketplace catalogue refresh failed:",error);renderBooks();return;}finally{marketplaceBooksPromise=null;}
}
async function refreshSellerMarketplace(){
 // The seller dashboard can change a listing from paused to approved while the
 // public catalogue has already loaded. Clear only seller-sourced rows and
 // fetch the live approved set again so OFF/ON changes appear immediately.
 if(marketplaceBooksPromise){try{await marketplaceBooksPromise;}catch(error){console.warn("Previous marketplace refresh did not finish:",error);}}
 for(let i=books.length-1;i>=0;i--)if(books[i]?.sellerBook)books.splice(i,1);
 marketplaceBooksLoaded=false;
 await loadMarketplaceBooks();
}
function setSellerApplicationStep(step){
 const form=$("sellerJoinForm");if(!form)return;
 form.querySelectorAll("[data-seller-step]").forEach(el=>el.hidden=Number(el.dataset.sellerStep)!==step);
 document.querySelectorAll("[data-step-indicator]").forEach(el=>{const n=Number(el.dataset.stepIndicator);el.classList.toggle("active",n===step);el.classList.toggle("complete",n<step);});
 form.dataset.currentStep=String(step);
}
function sellerFeeUpiConfig(){return EBOOK_UPI_METHODS[$("sellerUpiApp")?.value||"Super Money"];}
const SELLER_DRAFT_KEY="ebook-seller-application-draft-v1";
function updateSellerFeeQr(){
 const cfg=sellerFeeUpiConfig();if(!cfg)return;
 const qr=$("sellerFeeQr");
 if(!qr||!$("sellerFeeUpi")||!$("sellerOpenUpi"))return;
 const params=new URLSearchParams({pa:cfg.upiId,am:"49.00",cu:"INR",tn:"EBOOK LEARN Seller Registration"});
 const upiPayload="upi://pay?"+params.toString();
 qr.onerror=()=>{
  qr.alt="QR image unavailable. You can use the displayed UPI ID and Pay Now link.";
  qr.classList.add("qr-load-error");
 };
 qr.onload=()=>qr.classList.remove("qr-load-error");
 qr.src=ebookQrImageUrl(upiPayload);
 $("sellerFeeUpi").textContent=cfg.upiId;
 $("sellerOpenUpi").href=upiPayload;
}
function saveSellerDraft(){
 const f=$("sellerJoinForm");if(!f)return;
 const d={fullName:f.elements.fullName.value,marketName:f.elements.marketName.value,whatsapp:f.elements.whatsapp.value,category:f.elements.category.value,primaryLanguage:f.elements.primaryLanguage.value,countryRegion:f.elements.countryRegion.value,penNameBio:f.elements.penNameBio.value,guardianSupervised:!!f.elements.sellerAdultConfirm.checked,step:Number(f.dataset.currentStep||1)};
 try{localStorage.setItem(SELLER_DRAFT_KEY,JSON.stringify(d));}catch(e){}
}
function restoreSellerDraft(){
 const f=$("sellerJoinForm");if(!f)return;
 try{const d=JSON.parse(localStorage.getItem(SELLER_DRAFT_KEY)||"null");if(!d)return;
 for(const pair of [["fullName","fullName"],["marketName","marketName"],["whatsapp","whatsapp"],["category","category"],["primaryLanguage","primaryLanguage"],["countryRegion","countryRegion"],["penNameBio","penNameBio"]])if(d[pair[0]]!==undefined&&f.elements[pair[1]])f.elements[pair[1]].value=d[pair[0]];
 if(f.elements.sellerAdultConfirm)f.elements.sellerAdultConfirm.checked=d.guardianSupervised===true;
 setSellerApplicationStep([1,2,3].includes(d.step)?d.step:1);
 $("sellerPaymentResume").textContent="Your application details are saved. Complete secure checkout when ready.";
 }catch(e){}
}
function clearSellerDraft(){
 try{localStorage.removeItem(SELLER_DRAFT_KEY);}catch(e){}
 const f=$("sellerJoinForm");if(f){f.reset();setSellerApplicationStep(1);}
 updateSellerFeeQr();
}
function sellerStepOneNext(){
 const f=$("sellerJoinForm"),names=["fullName","marketName","whatsapp","category","primaryLanguage","countryRegion","sellerAdultConfirm"];
 for(const name of names){const el=f.elements[name];if(!el.reportValidity())return;}
 const phone=f.elements.whatsapp.value.trim().replace(/[\s()-]/g,"");
 if(!/^\+?[0-9]{10,15}$/.test(phone)){f.elements.whatsapp.setCustomValidity("Enter a valid WhatsApp number.");f.elements.whatsapp.reportValidity();f.elements.whatsapp.setCustomValidity("");return;}
 saveSellerDraft();setSellerApplicationStep(2);
}
async function sellerStepTwoNext(){
 const u=await currentAuthUser(),feedback=$("sellerApplicationFeedback");
 if(!u?.email||!u.email_confirmed_at){$("sellerGmailStatus").textContent="Gmail is not verified on this login. Sign in again using the existing email OTP verification.";feedback.textContent="Please verify your Gmail through your existing EBOOK LEARN login first.";return;}
 $("sellerApplicationEmail").value=u.email;$("sellerGmailStatus").textContent="✓ Gmail verified on your existing EBOOK LEARN login.";
 setSellerApplicationStep(3);updateSellerFeeQr();
}
function sellerReviewOverlay(stage="upload"){
 let el=$("sellerReviewOverlay");
 if(!el){
  el=document.createElement("div");el.id="sellerReviewOverlay";el.className="seller-review-overlay";el.innerHTML='<section class="seller-review-dialog" role="status" aria-live="polite"><div class="seller-review-spinner"><span></span><i>✓</i></div><span class="section-kicker">EBOOK LEARN · SECURE SUBMISSION</span><h3 id="sellerReviewOverlayTitle">Submitting your application</h3><p id="sellerReviewOverlayText">Please keep this page open while the receipt is uploaded and the UTR is checked for duplicate submissions.</p><div class="seller-review-mini-steps"><span class="active" data-review-step="upload">Receipt upload</span><span data-review-step="utr">UTR uniqueness</span><span data-review-step="queue">Owner review queue</span></div></section>';
  document.body.appendChild(el);
 }
 el.hidden=false;el.classList.add("visible");
 const labels={upload:["Uploading receipt securely","Your receipt is being uploaded to private storage."],utr:["Checking UTR reference","The database prevents a transaction reference from being submitted more than once."],queue:["Sending for owner review","Your application is being saved as pending. A real person must review the payment receipt and approve access."]};
 const data=labels[stage]||labels.upload;
 $("sellerReviewOverlayTitle").textContent=data[0];$("sellerReviewOverlayText").textContent=data[1];
 el.querySelectorAll("[data-review-step]").forEach((node,i)=>{const order=["upload","utr","queue"].indexOf(node.dataset.reviewStep),current=["upload","utr","queue"].indexOf(stage);node.classList.toggle("done",order<current);node.classList.toggle("active",order===current);});
}
function hideSellerReviewOverlay(){const el=$("sellerReviewOverlay");if(el){el.classList.remove("visible");el.hidden=true;}}
async function createSellerProfile(e){
 e.preventDefault();const c=getAnnotationClient(),u=await currentAuthUser(),f=e.currentTarget,feedback=$("sellerApplicationFeedback");
 if(!u){window.EbookAuth?.open();return;}
 if(!u.email||!u.email_confirmed_at){feedback.textContent="Please verify Gmail through your existing login OTP first.";setSellerApplicationStep(2);return;}
 if(f.dataset.currentStep!=="3"){feedback.textContent="Complete Steps 1 and 2 first.";return;}
 const fullName=f.elements.fullName.value.trim(),marketName=f.elements.marketName.value.trim(),whatsapp=f.elements.whatsapp.value.trim().replace(/[\s()-]/g,""),category=f.elements.category.value,utr=f.elements.sellerUtr.value.trim().replace(/\s+/g,""),paidAt=f.elements.sellerPaidAt.value,file=f.elements.sellerReceipt.files?.[0],cfg=sellerFeeUpiConfig();
 if(fullName.length<2||marketName.length<2||!/\+?[0-9]{10,15}/.test(whatsapp)||!["ebook","poetry","music lyrics"].includes(category)){feedback.textContent="Please go back and check Step 1.";setSellerApplicationStep(1);return;}
 if(!file||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){feedback.textContent="Upload a JPG, PNG or WebP payment screenshot up to 5 MB.";return;}
 if(!/^[A-Za-z0-9-]{8,40}$/.test(utr)||!paidAt||new Date(paidAt)>new Date(Date.now()+5*60*1000)){feedback.textContent="Enter the successful payment UTR and correct transaction date/time.";return;}
 if(!f.elements.sellerAdultConfirm.checked){feedback.textContent="Seller registration is available only to applicants aged 18 years or older. Please confirm your eligibility.";return;}
 saveSellerDraft();const button=f.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Submitting securely…";feedback.textContent="Submitting your application for manual review…";
 let uploadedPath="";
 try{
  sellerReviewOverlay("upload");
  const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg",path=u.id+"/seller-fee-"+crypto.randomUUID()+"."+ext;uploadedPath=path;
  const {error:uploadError}=await c.storage.from("ebook-payment-receipts").upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw uploadError;
  sellerReviewOverlay("utr");
  const {error}=await c.from("ebook_seller_applications").insert({user_id:u.id,full_name:fullName,market_name:marketName,whatsapp_number:whatsapp,category,email:u.email,registration_fee:49,payment_status:"pending",application_status:"pending",payment_utr:utr.toUpperCase(),payment_transaction_at:new Date(paidAt).toISOString(),payment_screenshot_path:path,payment_upi_app:$("sellerUpiApp").value,payment_receiver_upi_id:cfg.upiId});
  if(error)throw error;
  sellerReviewOverlay("queue");
  feedback.textContent="Application submitted. Status: Pending owner review. The UTR and receipt image must be checked by the admin review team. Seller ID and dashboard unlock only after owner approval.";
  clearSellerDraft();notify("Application submitted · Pending owner review.");
  setTimeout(hideSellerReviewOverlay,1600);
  await loadSellerStudio();
 }catch(err){
  if(uploadedPath){try{await c.storage.from("ebook-payment-receipts").remove([uploadedPath]);}catch(cleanupError){console.warn("Receipt cleanup failed",cleanupError);}}
  const duplicate=err?.code==="23505"||/duplicate key|unique constraint/i.test(err?.message||"");
  feedback.textContent=duplicate?"This UTR has already been submitted. Please verify the transaction reference and try again.":(err.message||"Could not submit the application. Please try again.");
  feedback.classList.add("error");hideSellerReviewOverlay();
 }finally{button.disabled=false;button.innerHTML="Submit Paid Seller Application <span>→</span>";}
}
async function getSellerCoverDimensions(file){
 if("createImageBitmap" in window){
  const bitmap=await createImageBitmap(file);
  const size={width:bitmap.width,height:bitmap.height};bitmap.close?.();return size;
 }
 return await new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{const size={width:img.naturalWidth,height:img.naturalHeight};URL.revokeObjectURL(url);resolve(size);};
  img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Invalid image"));};
  img.src=url;
 });
}
const SELLER_COVER_FRAMES={
 "E-Book":{className:"frame-ebook",ratio:3/4,ratioLabel:"3:4 portrait",width:1200,height:1600,minWidth:600,minHeight:800,maxWidth:2400,maxHeight:3200},
 "Poetry":{className:"frame-poetry",ratio:4/5,ratioLabel:"4:5 portrait",width:1080,height:1350,minWidth:540,minHeight:675,maxWidth:2160,maxHeight:2700},
 "Lyrics":{className:"frame-lyrics",ratio:1,ratioLabel:"1:1 square",width:1200,height:1200,minWidth:600,minHeight:600,maxWidth:2400,maxHeight:2400}
};
function selectedSellerCoverFrame(){
 const category=$("sellerBookCategory")?.value||"E-Book";
 return SELLER_COVER_FRAMES[category]||SELLER_COVER_FRAMES["E-Book"];
}
function updateLyricsSellerTerms(){const category=$("sellerBookCategory")?.value||"",panel=$("lyricsSellerTerms"),checkbox=$("sellerBookForm")?.elements.copyrightTerms;if(panel)panel.hidden=category!=="Lyrics";if(checkbox){checkbox.required=category==="Lyrics";if(category!=="Lyrics")checkbox.checked=false;}}
function updateSellerPreviewOption(){
 const category=$("sellerBookCategory")?.value||"",wrap=$("sellerPreviewOption"),toggle=$("sellerBookForm")?.elements.enable_free_preview;
 const allowed=category==="E-Book";
 if(wrap)wrap.hidden=!allowed;
 if(toggle){toggle.disabled=!allowed;if(!allowed)toggle.checked=false;}
}
function updateSellerCoverFrameUi(){
 const input=$("sellerBookForm")?.elements.cover,preview=$("sellerCoverPreview"),hint=$("sellerCoverHint");
 const category=$("sellerBookCategory")?.value||"E-Book",frame=selectedSellerCoverFrame();
 if(preview){preview.classList.remove("frame-ebook","frame-poetry","frame-lyrics");preview.classList.add(frame.className);}
 if(hint)hint.textContent=category+" cover: "+frame.ratioLabel+" · Recommended "+frame.width+" × "+frame.height+" px · JPG / PNG / WebP · Maximum 2 MB";
 if(input)input.setAttribute("accept","image/jpeg,image/png,image/webp");
}
function setupSellerCoverPreview(){
 const input=$("sellerBookForm")?.elements.cover,preview=$("sellerCoverPreview");
 if(!input||!preview||input.dataset.previewBound)return;
 input.dataset.previewBound="true";
 updateSellerCoverFrameUi();
 input.addEventListener("change",async()=>{
  preview.replaceChildren();
  const file=input.files?.[0];if(!file)return;
  const meta=document.createElement("small");
  meta.textContent="Checking thumbnail…";preview.appendChild(meta);
  try{
   const dim=await getSellerCoverDimensions(file);
   meta.textContent=dim.width+" × "+dim.height+" px · "+(file.size/1048576).toFixed(2)+" MB";
   const img=document.createElement("img");img.alt="Selected "+($("sellerBookCategory")?.value||"eBook")+" cover preview";
   img.src=URL.createObjectURL(file);img.onload=()=>URL.revokeObjectURL(img.src);
   preview.prepend(img);
  }catch(error){meta.textContent="Image could not be previewed.";}
 });
}
const SELLER_SUBCATEGORIES={
 "E-Book":["Freelance","Business","Education","Personal Growth","Self Help","Technology","Finance","Health & Wellness","Story / Novel","Biography","Other"],
 "Lyrics":["Sad","Romantic","Motivational","Party / DJ","Devotional","Friendship","Patriotic","Hip-Hop / Rap","Other"],
 "Poetry":["Romantic","Sad","Motivational","Nature","Devotional","Friendship","Patriotic","Life & Reality","Other"]
};
function updateSellerSubcategories(reset=true){
 const category=$("sellerBookCategory"),wrap=$("sellerSubcategoryWrap"),select=$("sellerBookSubcategory"),hint=$("sellerSubcategoryHint");
 if(!category||!wrap||!select)return;
 const options=SELLER_SUBCATEGORIES[category.value]||[];
 select.replaceChildren(new Option(options.length?"Select type":"First select a category",""));
 options.forEach(value=>select.add(new Option(value,value)));
 select.disabled=!options.length;select.required=!!options.length;wrap.hidden=!options.length;
 if(hint)hint.textContent=category.value==="E-Book"?"Choose the kind of eBook you are publishing.":category.value==="Lyrics"?"Choose the mood or style of your lyrics.":"Choose the poetry theme.";
 if(reset)select.value="";
}
function setupSellerLanguageField(){
 const language=$("sellerBookLanguage"),wrap=$("sellerOtherLanguageWrap"),other=$("sellerOtherLanguage");
 if(!language||!wrap||!other||language.dataset.bound)return;
 language.dataset.bound="1";
 language.addEventListener("change",()=>{
  const custom=language.value==="Other";wrap.hidden=!custom;other.disabled=!custom;other.required=custom;
  if(!custom)other.value="";
 });
}
async function submitSellerBook(e){
 e.preventDefault();const c=getAnnotationClient(),u=await currentAuthUser(),f=e.currentTarget;if(!sellerProfile||sellerProfile.status!=="active"){sellerFeedback("An active Seller ID is required.",true);return;}
 const title=f.elements.title.value.trim(),author=f.elements.author.value.trim(),category=f.elements.category.value.trim(),subcategory=f.elements.subcategory.value.trim(),language=f.elements.language.value.trim(),otherLanguage=f.elements.other_language.value.trim(),description=f.elements.description.value.trim(),price=Number(f.elements.price.value),cover=f.elements.cover.files?.[0],manuscript=f.elements.manuscript.files?.[0];
 if(!Object.prototype.hasOwnProperty.call(SELLER_SUBCATEGORIES,category)){sellerFeedback("Choose eBook, Lyrics or Poetry.",true);return;}if(!SELLER_SUBCATEGORIES[category].includes(subcategory)){sellerFeedback("Choose a related book type for the selected category.",true);return;}if(!["English","Hindi","Bodo","Assamese","Bengali","Nepali","Urdu","Other"].includes(language)){sellerFeedback("Please select the book language.",true);return;}if(language==="Other"&&(!otherLanguage||otherLanguage.length>40)){sellerFeedback("Please enter the book language.",true);return;}if(description.length>1200){sellerFeedback("Book description must be 1200 characters or fewer.",true);return;}if(category==="Lyrics"&&(lyricsContactViolation(title)||lyricsContactViolation(description))){sellerFeedback("Lyrics title/description mein phone number ya Instagram ID allowed nahi hai. Contact details hata dein.",true);return;}if(!f.elements.contentRights?.checked){sellerFeedback("Please read and accept the Content Rights & Copyright Declaration before submitting any listing.",true);return;}if(category==="Lyrics"&&!f.elements.copyrightTerms?.checked){sellerFeedback("Please read and accept the Lyrics Seller Terms & Copyright Policy before uploading.",true);return;}
 if(!title||!author||!category||!description||price<=0||price>100000){sellerFeedback("Check the book title, details and price.",true);return;}
 const MAX_COVER_BYTES=2*1024*1024,MAX_MANUSCRIPT_BYTES=8*1024*1024,MAX_TOTAL_BYTES=10*1024*1024;
 if(!cover||!["image/jpeg","image/png","image/webp"].includes(cover.type)){sellerFeedback("Book cover must be JPG, PNG or WebP.",true);return;}
 if(cover.size>MAX_COVER_BYTES){sellerFeedback("Thumbnail limit is 2 MB. Please choose a smaller image.",true);return;}
 const manuscriptExt=(manuscript?.name||"").split(".").pop().toLowerCase(),manuscriptType=manuscriptExt==="pdf"?"pdf":manuscriptExt==="epub"?"epub":manuscriptExt==="txt"||manuscript?.type==="text/plain"?"txt":"";
 const expectedMime={txt:"text/plain",pdf:"application/pdf",epub:"application/epub+zip"};
 if(!manuscriptType||!manuscript||manuscript.type&&manuscript.type!=="application/octet-stream"&&manuscript.type!==expectedMime[manuscriptType]){sellerFeedback("Upload a valid TXT, PDF or EPUB manuscript. PDF/EPUB are available for eBooks; Lyrics and Poetry must remain TXT.",true);return;}
 if(manuscriptType!=="txt"&&category!=="E-Book"){sellerFeedback("PDF and EPUB uploads are supported for eBooks only. Lyrics and Poetry must use TXT.",true);return;}
 if(manuscript.size>MAX_MANUSCRIPT_BYTES){sellerFeedback("Manuscript limit is 8 MB. Please reduce the file size.",true);return;}
 if(cover.size+manuscript.size>MAX_TOTAL_BYTES){sellerFeedback("Total book upload must stay within 10 MB (cover + manuscript).",true);return;}
 let coverDimensions;
 try{coverDimensions=await getSellerCoverDimensions(cover);}catch(error){sellerFeedback("Could not read the thumbnail. Please choose a valid JPG, PNG or WebP image.",true);return;}
 const frame=SELLER_COVER_FRAMES[category],coverRatio=coverDimensions.width/coverDimensions.height;
 if(coverDimensions.width<frame.minWidth||coverDimensions.height<frame.minHeight||coverDimensions.width>frame.maxWidth||coverDimensions.height>frame.maxHeight||Math.abs(coverRatio-frame.ratio)>0.02){
  sellerFeedback(category+" cover must use "+frame.ratioLabel+" ratio. Recommended "+frame.width+" × "+frame.height+" px; accepted range "+frame.minWidth+" × "+frame.minHeight+" to "+frame.maxWidth+" × "+frame.maxHeight+" px.",true);return;
 }
 const button=f.querySelector('button[type="submit"]');button.disabled=true;button.textContent="Uploading files…";sellerFeedback("");
 const manuscriptText=manuscriptType==="txt"?(await manuscript.text()).normalize("NFKC").replace(/^\uFEFF/,"").trim():"";
 const previewEnabled=manuscriptType==="txt"&&(category==="Lyrics"||(category==="E-Book"&&f.elements.enable_free_preview?.checked===true));
 const previewWords=[...manuscriptText.matchAll(/\S+/g)].slice(0,500);
 let previewPages=[];
 if(category==="Lyrics"){
  previewPages=[manuscriptText.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).slice(0,6).join("\n")].filter(Boolean);
 }else if(previewEnabled&&previewWords.length){
  const end=previewWords[previewWords.length-1].index+previewWords[previewWords.length-1][0].length;
  const previewText=manuscriptText.slice(0,end).trim();
  if(previewWords.length>250){
   const splitAt=previewWords[249].index+previewWords[249][0].length;
   previewPages=[manuscriptText.slice(0,splitAt).trim(),manuscriptText.slice(splitAt,end).trim()].filter(Boolean);
  }else previewPages=[previewText];
 }
 if(manuscriptType==="txt"&&!manuscriptText){button.disabled=false;button.textContent="Submit eBook for Review →";sellerFeedback("The TXT manuscript is empty.",true);return;}
 const hashInput=manuscriptType==="txt"?new TextEncoder().encode(manuscriptText.toLocaleLowerCase().replace(/\s+/g," ").trim()):await manuscript.arrayBuffer();
 const digestBytes=await crypto.subtle.digest("SHA-256",hashInput),contentHash=Array.from(new Uint8Array(digestBytes),x=>x.toString(16).padStart(2,"0")).join("");
 const id="seller-"+crypto.randomUUID().replace(/-/g,""),ext=cover.type==="image/png"?"png":cover.type==="image/webp"?"webp":"jpg",coverPath=u.id+"/"+id+"/cover."+ext,filePath=u.id+"/"+id+"/manuscript."+manuscriptType;
 try{const a=await c.storage.from("ebook-seller-covers").upload(coverPath,cover,{contentType:cover.type,upsert:false});if(a.error)throw a.error;const b=await c.storage.from("ebook-seller-files").upload(filePath,manuscript,{contentType:expectedMime[manuscriptType],upsert:false});if(b.error)throw b.error;const {error}=await c.from("ebook_seller_books").insert({id,seller_id:sellerProfile.id,title,author_name:author,category,subcategory,language:language==="Other"?otherLanguage:language,description,price,cover_path:coverPath,manuscript_path:filePath,manuscript_type:manuscriptType,preview_enabled:previewEnabled,preview_pages:previewEnabled?previewPages:[],content_rights_accepted:f.elements.contentRights?.checked===true,content_rights_version:"content-rights-v1",content_rights_accepted_at:new Date().toISOString(),copyright_terms_accepted:category==="Lyrics"&&f.elements.copyrightTerms?.checked===true,copyright_terms_version:category==="Lyrics"?"lyrics-seller-v1":null,copyright_terms_accepted_at:category==="Lyrics"?new Date().toISOString():null,status:"pending"});if(error)throw error;const final=await c.rpc("ebook_finalize_seller_book",{p_book_id:id,p_hash:contentHash});if(final.error)throw final.error;const result=final.data;f.reset();updateSellerSubcategories();updateSellerCoverFrameUi();$("sellerCoverPreview")?.replaceChildren();$("sellerDescriptionCount").textContent="0 / 1200";const statusMessage=result==="approved"?"Book automatically approved and published.":result==="duplicate_review"?"Possible duplicate found. Sent to Admin for review; it is not published.":"Submitted safely. Admin review is required while the old catalogue scan is being prepared.";sellerFeedback(statusMessage);const confirmation=$("sellerBookConfirmation");if(confirmation){confirmation.hidden=false;$("sellerBookConfirmationText").textContent=statusMessage+" You can track its status in Submission History.";}f.hidden=true;showSellerView("submit");notify(statusMessage);try{await loadSellerStudio();}catch(refreshError){console.warn("Seller dashboard refresh after successful upload failed:",refreshError);}}catch(err){console.error(err);sellerFeedback(err.message||"Upload failed.",true);notify(err.message||"Book upload failed.","error");}finally{button.disabled=false;button.textContent="Submit eBook for Review →";}
}
async function saveSellerPayout(e){e.preventDefault();const c=getAnnotationClient(),f=e.currentTarget;if(!sellerProfile)return;const holder=f.elements.holder.value.trim(),bank=f.elements.bank.value.trim(),account=f.elements.account.value.trim(),confirm=f.elements.confirm.value.trim(),ifsc=f.elements.ifsc.value.trim().toUpperCase(),confirmIfsc=f.elements.confirmIfsc.value.trim().toUpperCase();if(!holder||!bank||!/^[0-9]{9,18}$/.test(account)||account!==confirm||!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)||ifsc!==confirmIfsc){notify("Check Holder Name, Bank Name, account numbers and both matching IFSC codes.");return;}const {error}=await c.from("ebook_seller_payout_profiles").insert({seller_id:sellerProfile.id,account_holder_name:holder,bank_name:bank,account_number:account,ifsc_code:ifsc});if(error){notify(error.message);return;}notify("Payout details saved and locked.");await loadSellerStudio();}
async function requestSellerWithdrawal(e){e.preventDefault();const c=getAnnotationClient(),amount=Number(e.currentTarget.elements.amount.value),available=Number(String($("walletAvailableBalance")?.textContent||"").replace(/[^0-9.]/g,""));if(!Number.isFinite(available)||available<100)return notify("Withdrawals unlock when your available balance reaches ₹100.","error");if(!Number.isFinite(amount)||amount<100)return notify("Minimum withdrawal amount is ₹100.","error");if(amount>available)return notify("Insufficient available balance. Your current balance is "+moneyINR(available)+".","error");if(!sellerPayout)return notify("Link your bank details first.","error");const button=e.currentTarget.querySelector("button[type=submit]");button.disabled=true;try{const {error}=await c.rpc("ebook_request_seller_withdrawal",{p_amount:amount});if(error)throw error;e.currentTarget.reset();notify("Withdrawal request submitted. You can track its status in Withdrawal History.");await loadSellerStudio();}catch(error){notify(error.message||"Could not submit withdrawal request.","error");}finally{button.disabled=false;}}
async function loadSellerApplications(){
 const c=getAnnotationClient(),host=$("adminSellerApplications");if(!c||!host)return;
 const {data,error}=await c.from("ebook_seller_applications").select("id,user_id,full_name,market_name,whatsapp_number,category,email,registration_fee,payment_status,application_status,submitted_at,review_note,payment_utr,payment_transaction_at,payment_screenshot_path,payment_upi_app,payment_receiver_upi_id").order("submitted_at",{ascending:false});
 if(error){host.textContent=error.message;return;}
 const rows=await Promise.all((data||[]).map(async x=>{let receiptUrl="";if(x.payment_screenshot_path){const signed=await c.storage.from("ebook-payment-receipts").createSignedUrl(x.payment_screenshot_path,600);receiptUrl=signed.data?.signedUrl||"";}return '<article class="seller-row"><div class="seller-row-main"><b>'+esc(x.market_name)+' · '+esc(x.full_name)+'</b><small>'+esc(x.category)+' · '+esc(x.whatsapp_number)+'</small><small>'+esc(x.email)+' · Fee ₹'+Number(x.registration_fee).toFixed(2)+'</small><small>UTR: '+esc(x.payment_utr||"Not supplied")+' · '+esc(x.payment_upi_app||"")+'</small><small>Paid at: '+(x.payment_transaction_at?esc(new Date(x.payment_transaction_at).toLocaleString()):"Not supplied")+'</small>'+(receiptUrl?'<a class="seller-receipt-preview" href="'+esc(receiptUrl)+'" target="_blank" rel="noopener"><img src="'+esc(receiptUrl)+'" alt="Seller registration payment receipt preview"><span>Open full receipt ↗</span></a><small>Compare the receipt image with the UTR and transaction time manually before any adult owner approval.</small>':'<small>Receipt not available</small>')+'<span class="seller-status-text">Payment: '+esc(x.payment_status)+' · Application: '+esc(x.application_status)+'</span>'+(x.review_note?'<small>'+esc(x.review_note)+'</small>':'')+(x.application_status==="pending"?'<div class="seller-admin-actions"><button type="button" data-seller-app-approve="'+x.id+'">Verify payment & Approve</button><button type="button" data-seller-app-reject="'+x.id+'">Reject</button></div>':'')+'</div></article>';}));
 host.innerHTML=rows.join("")||'<div class="seller-empty">No seller applications yet.</div>';
}
async function loadAdminMarketplace(){
 const c=getAnnotationClient(),u=await currentAuthUser();if(!c||u?.app_metadata?.role!=="admin")return;
 await loadSellerApplications();
 const [br,wr,sr,pr,lr]=await Promise.all([c.from("ebook_seller_books").select("*").in("status",["pending","approved","paused"]).order("created_at",{ascending:false}).limit(100),c.from("ebook_seller_withdrawals").select("*").order("created_at",{ascending:false}).limit(100),c.from("ebook_seller_profiles").select("id,seller_code,display_name,contact_email,user_id"),c.from("ebook_seller_payout_profiles").select("*"),c.from("ebook_seller_ledger").select("*").order("created_at",{ascending:false}).limit(100)]);
 const profiles=sr.data||[],payouts=pr.data||[],profile=id=>profiles.find(x=>x.id===id),payout=id=>payouts.find(x=>x.seller_id===id);
 $("adminSellerBooks").innerHTML=br.data?.length?br.data.map(b=>{const s=profile(b.seller_id)||{},img=c.storage.from("ebook-seller-covers").getPublicUrl(b.cover_path).data.publicUrl;return '<div class="seller-row"><img class="seller-thumb" src="'+esc(img)+'" alt=""><div class="seller-row-main"><b>'+esc(b.title)+'</b><small>'+esc(b.author_name)+' · '+esc(b.category)+' · '+moneyINR(b.price)+'</small><small>Seller '+esc(s.seller_code||"")+' · '+esc(s.display_name||"")+' · '+esc(s.contact_email||"")+'</small><small>'+esc(b.id)+'</small></div><div class="seller-row-actions"><button data-admin-book="'+esc(b.id)+'" data-status="approved">Approve</button><button class="danger" data-admin-book="'+esc(b.id)+'" data-status="rejected">Reject</button><button class="danger" data-admin-book="'+esc(b.id)+'" data-status="suspended">Suspend & Revoke</button></div></div>';}).join(""):'<div class="seller-empty">No pending book submissions.</div>';
 $("adminSellerWithdrawals").innerHTML=wr.data?.length?wr.data.map(w=>{const s=profile(w.seller_id)||{},p=payout(w.seller_id)||{};return '<div class="seller-row"><div class="seller-row-main"><b>'+moneyINR(w.amount)+' · '+esc(w.status)+'</b><small>'+esc(s.seller_code||"")+' · '+esc(s.display_name||"")+' · '+esc(s.contact_email||"")+'</small><small>'+esc(p.account_holder_name||"")+' · '+esc(p.bank_name||"")+' · A/C '+esc(p.account_number||"")+' · '+esc(p.ifsc_code||"")+'</small></div>'+(w.status==="pending"?'<div class="seller-row-actions"><button data-admin-withdraw="'+w.id+'" data-status="approved">Mark paid / Approve</button><button class="danger" data-admin-withdraw="'+w.id+'" data-status="rejected">Reject</button></div>':'')+'</div>';}).join(""):'<div class="seller-empty">No withdrawal requests.</div>';
 $("adminSellerSales").innerHTML=lr.data?.length?lr.data.map(x=>{const s=profile(x.seller_id)||{};return '<div class="seller-row"><div class="seller-row-main"><b>'+esc(s.seller_code||"Seller")+' · '+moneyINR(x.gross_amount)+'</b><small>Platform 30%: '+moneyINR(x.platform_commission)+' · Seller 70%: '+moneyINR(x.seller_earning)+'</small><small>Book: '+esc(x.book_id)+' · Payment: '+esc(x.payment_id)+'</small></div></div>';}).join(""):'<div class="seller-empty">No marketplace sales yet.</div>';
}
async function handleAdminAction(e){const book=e.target.closest("[data-admin-book]"),withdraw=e.target.closest("[data-admin-withdraw]");if(!book&&!withdraw)return;const c=getAnnotationClient();if(book){const note=(await EbookDialog.prompt("Optional review note:"))||"";const {error}=await c.rpc("ebook_admin_review_seller_book",{p_book_id:book.dataset.adminBook,p_status:book.dataset.status,p_note:note});if(error)notify(error.message);else notify("Book status updated.");}if(withdraw){const status=withdraw.dataset.status;if(status==="approved"&&!await EbookDialog.confirm("Confirm bank transfer is completed?"))return;const note=(await EbookDialog.prompt("Admin note / transfer reference:"))||"";const {error}=await c.rpc("ebook_admin_review_seller_withdrawal",{p_withdrawal_id:withdraw.dataset.adminWithdraw,p_status:status,p_note:note});if(error)notify(error.message);else notify("Withdrawal request updated.");}await loadAdminMarketplace();}

document.querySelectorAll("[data-account-bottom]").forEach(button=>button.addEventListener("click",()=>{const destination=button.dataset.accountBottom;document.querySelectorAll("[data-account-bottom]").forEach(item=>{const active=item.dataset.accountBottom===destination;item.classList.toggle("active",active);if(active)item.setAttribute("aria-current","page");else item.removeAttribute("aria-current");});document.querySelectorAll('.mobile-bottom-nav a,.mobile-bottom-nav button').forEach(item=>{const active=(item.tagName==="A"&&item.getAttribute("href")==="#"+destination)||(destination==="account"&&item.id==="mobileAccountButton")||(destination==="seller"&&item.id==="mobileSellButton");item.classList.toggle("active",active);if(active)item.setAttribute("aria-current","page");else item.removeAttribute("aria-current");});if(destination==="home"||destination==="books"||destination==="community"){const account=document.getElementById("signedInPanel"),seller=document.getElementById("sellerPanel");account?.classList.remove("account-screen-open","account-menu-open");if(account){account.hidden=true;account.setAttribute("aria-hidden","true");}seller?.classList.remove("seller-screen-open","seller-menu-open");if(seller){seller.hidden=true;seller.removeAttribute("style");seller.setAttribute("aria-hidden","true");}document.body.classList.remove("account-screen-active","seller-screen-active");document.body.classList.toggle("community-screen-active",destination==="community");if(destination==="community"){window.scrollTo({top:0,behavior:"smooth"});window.dispatchEvent(new Event("ebook:community-open"));}else document.getElementById(destination)?.scrollIntoView({behavior:"smooth",block:"start"});return;}if(destination==="seller"){window.EbookAuth?.openSeller?.();return;}document.querySelector('[data-account-tab="dashboard"]')?.click();document.getElementById("accountMenuToggle")?.focus({preventScroll:true});}));

// Keep the Knowledge Community out of Home and Books. Open it only from an explicit Community navigation link.
document.querySelectorAll('a[href="#community"]').forEach(link=>link.addEventListener("click",event=>{
 event.preventDefault();
 document.body.classList.add("community-screen-active");
 history.replaceState(null,"","#community");
 window.scrollTo({top:0,behavior:"smooth"});
 window.dispatchEvent(new Event("ebook:community-open"));
}));
document.querySelectorAll('a[href="#home"],a[href="#books"]').forEach(link=>link.addEventListener("click",event=>{
 if(!document.body.classList.contains("community-screen-active"))return;
 event.preventDefault();
 document.body.classList.remove("community-screen-active");
 const destination=link.getAttribute("href").slice(1);
 history.replaceState(null,"","#"+destination);
 document.getElementById(destination)?.scrollIntoView({behavior:"smooth",block:"start"});
}));
document.querySelectorAll('[data-account-tab="purchases"],[data-account-tab="removed"],[data-account-tab="payments"]').forEach(btn=>btn.addEventListener("click",refreshMyPurchases));
let sellerStudioLoading=false;window.addEventListener("ebook:seller-open",()=>{if(sellerStudioLoading)return;sellerStudioLoading=true;restoreSellerDraft();const greeting=$("sellerGreeting"),status=$("sellerStatus");if(greeting)greeting.textContent="Seller dashboard is opening…";if(status)status.textContent="Loading";Promise.race([loadSellerStudio(),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Seller data request timed out. Supabase did not respond in time.")),12000))]).catch(error=>{console.error("Seller workspace load failed:",error);if(greeting)greeting.textContent="Could not load seller data: "+(error?.message||"Unknown error")+". Please check connection and try again.";if(status)status.textContent="Connection issue";}).finally(()=>{sellerStudioLoading=false;});});$("sellerStep1Next")?.addEventListener("click",sellerStepOneNext);$("sellerStep2Next")?.addEventListener("click",sellerStepTwoNext);document.querySelectorAll("[data-seller-back]").forEach(b=>b.addEventListener("click",()=>setSellerApplicationStep(Number(b.dataset.sellerBack))));$("sellerUpiApp")?.addEventListener("change",updateSellerFeeQr);$("sellerRazorpayPay")?.addEventListener("click",async()=>{
 const form=$("sellerJoinForm"),feedback=$("sellerApplicationFeedback");
 if(!form||form.dataset.currentStep!=="3"){if(feedback)feedback.textContent="Complete the seller details and Gmail steps first.";return;}
 const fullName=form.elements.fullName.value.trim(),marketName=form.elements.marketName.value.trim(),whatsapp=form.elements.whatsapp.value.trim(),category=form.elements.category.value,primaryLanguage=form.elements.primaryLanguage.value,countryRegion=form.elements.countryRegion.value,penNameBio=form.elements.penNameBio.value.trim();
 if(fullName.length<2||marketName.length<2||!whatsapp||!category||!primaryLanguage||!countryRegion){feedback.textContent="Please complete your creator profile first.";setSellerApplicationStep(1);return;}
 if(!form.elements.sellerAdultConfirm.checked){feedback.textContent="A parent or legal guardian must supervise this seller registration and payment where required.";setSellerApplicationStep(1);return;}
 if(!form.elements.sellerTermsConfirm?.checked){feedback.textContent="Please accept the Seller Terms & Conditions before payment.";setSellerApplicationStep(3);form.elements.sellerTermsConfirm?.focus();return;}
 saveSellerDraft();
 const button=$("sellerRazorpayPay");
 try{await startRazorpayCheckout("seller_registration",{fullName,marketName,whatsapp,category,primaryLanguage,countryRegion,penNameBio,guardianSupervised:true},feedback,button,async()=>{
  feedback.textContent="₹49 Razorpay payment verified. Your Seller Account is now active.";
  notify("Razorpay payment verified · Seller Account activated.");
  clearSellerDraft();await loadSellerStudio();
 });}catch(error){console.error("Razorpay seller checkout:",error);}
});
document.querySelectorAll("[data-seller-payment-route]").forEach(routeButton=>routeButton.addEventListener("click",()=>{
 const route=routeButton.dataset.sellerPaymentRoute;
 document.querySelectorAll("[data-seller-payment-route]").forEach(button=>{const active=button===routeButton;button.classList.toggle("is-active",active);button.setAttribute("aria-pressed",String(active));});
 $("sellerRazorpayRoute").hidden=route!=="razorpay";
 $("sellerInternationalRoute").hidden=route!=="international";
}));
document.querySelectorAll("[data-seller-intl-currency]").forEach(currencyButton=>currencyButton.addEventListener("click",()=>{
 const currency=currencyButton.dataset.sellerIntlCurrency;
 document.querySelectorAll("[data-seller-intl-currency]").forEach(button=>button.classList.toggle("is-active",button===currencyButton));
 document.querySelectorAll("[data-seller-intl-image]").forEach(image=>image.hidden=image.dataset.sellerIntlImage!==currency);
}));
$("sellerInternationalSubmit")?.addEventListener("click",async()=>{
 const form=$("sellerJoinForm"),feedback=$("sellerInternationalFeedback"),button=$("sellerInternationalSubmit");
 if(!form||form.dataset.currentStep!=="3"){if(feedback)feedback.textContent="Complete Steps 1 and 2 first.";return;}
 if(!form.elements.sellerAdultConfirm?.checked){feedback.textContent="A parent or legal guardian must supervise this seller registration and payment where required.";setSellerApplicationStep(1);return;}
 if(!form.elements.sellerTermsConfirm?.checked){feedback.textContent="Please accept the Seller Terms & Conditions before submitting.";form.elements.sellerTermsConfirm?.focus();return;}
 const user=await currentAuthUser();if(!user?.email||!user.email_confirmed_at){feedback.textContent="Please sign in with your verified Gmail first.";return;}
 const platform=$("sellerIntlPlatform")?.value.trim()||"",reference=$("sellerIntlReference")?.value.trim()||"",file=$("sellerIntlReceipt")?.files?.[0];
 if(platform.length<2||platform.length>80){feedback.textContent="Enter the payment platform or bank name.";return;}
 if(!/^[A-Za-z0-9][A-Za-z0-9 ._:/-]{5,79}$/.test(reference)){feedback.textContent="Enter a valid transaction / reference ID (6–80 characters).";return;}
 if(!file||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){feedback.textContent="Choose a JPG, PNG or WebP receipt image up to 5 MB.";return;}
 const fullName=form.elements.fullName.value.trim(),marketName=form.elements.marketName.value.trim(),whatsapp=form.elements.whatsapp.value.trim().replace(/[\s()-]/g,""),category=form.elements.category.value,primaryLanguage=form.elements.primaryLanguage.value,countryRegion=form.elements.countryRegion.value,penNameBio=form.elements.penNameBio.value.trim();
 if(fullName.length<2||marketName.length<2||!/^\+?[0-9]{10,15}$/.test(whatsapp)||!["ebook","poetry","music lyrics"].includes(category)){feedback.textContent="Please check your creator profile details.";setSellerApplicationStep(1);return;}
 button.disabled=true;button.textContent="Submitting for Admin review…";feedback.textContent="Uploading payment receipt securely…";let uploadedPath="";
 try{
  const db=getAnnotationClient(),ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
  uploadedPath=user.id+"/seller-international-"+crypto.randomUUID()+"."+ext;
  const {error:uploadError}=await db.storage.from("ebook-payment-receipts").upload(uploadedPath,file,{contentType:file.type,upsert:false});
  if(uploadError)throw uploadError;
  const {error:insertError}=await db.rpc("ebook_submit_international_seller_application",{p_full_name:fullName,p_market_name:marketName,p_whatsapp:whatsapp,p_category:category,p_primary_language:primaryLanguage,p_country_region:countryRegion,p_pen_name_bio:penNameBio,p_payment_platform:platform,p_reference_id:reference,p_receipt_path:uploadedPath,p_guardian_supervised:true});
  if(insertError)throw insertError;
  feedback.textContent="✓ International payment submitted. Your application is Pending Admin verification. Your Seller Account activates only after approval.";
  notify("International seller payment submitted · Pending Admin review.");
  clearSellerDraft();$("sellerIntlPlatform").value="";$("sellerIntlReference").value="";$("sellerIntlReceipt").value="";
  await loadSellerStudio();
 }catch(error){
  if(uploadedPath){try{await getAnnotationClient().storage.from("ebook-payment-receipts").remove([uploadedPath]);}catch(cleanupError){console.warn("Seller receipt cleanup failed",cleanupError);}}
  feedback.textContent=error?.message||"Could not submit the International payment. Please retry.";
 }finally{button.disabled=false;button.textContent="Submit International Payment for Review →";}
});
$("sellerJoinForm")?.addEventListener("input",saveSellerDraft);$("sellerJoinForm")?.addEventListener("change",saveSellerDraft);$("sellerOpenUpi")?.addEventListener("click",saveSellerDraft);document.addEventListener("visibilitychange",()=>{if(!document.hidden&&$("sellerPanel")?.classList.contains("seller-screen-open"))$("sellerPaymentResume").textContent="Back on EBOOK LEARN. If payment is complete, add UTR and receipt. Otherwise open UPI again or cancel.";});$("sellerCopyUpi")?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(sellerFeeUpiConfig().upiId);notify("UPI ID copied.");}catch{notify("Copy is unavailable. Please select the UPI ID.");}});window.addEventListener("ebook:account-open",()=>{refreshMyPurchases();refreshMyMarks();});document.querySelector('[data-account-tab="admin"]')?.addEventListener("click",loadAdminMarketplace);document.addEventListener("click",event=>{const button=event.target instanceof Element?event.target.closest("#sellerWelcomeApply"):null;if(!button)return;event.preventDefault();event.stopPropagation();const welcome=$("sellerWelcomePanel"),form=$("sellerJoinPanel");if(!welcome||!form){notify("Seller registration form could not be loaded. Please refresh and try again.","error");return;}welcome.hidden=true;form.hidden=false;setSellerApplicationStep(1);form.scrollIntoView({behavior:"smooth",block:"start"});requestAnimationFrame(()=>{$("sellerJoinForm")?.querySelector('[data-seller-step="1"] input')?.focus({preventScroll:true});});},true);$("sellerJoinForm").addEventListener("submit",createSellerProfile);
$("adminSellerApplications")?.addEventListener("click",async e=>{
 const approve=e.target.closest("[data-seller-app-approve]"),reject=e.target.closest("[data-seller-app-reject]");if(!approve&&!reject)return;
 const id=(approve||reject).dataset.sellerAppApprove||(approve?null:reject.dataset.sellerAppReject);
 if(!id)return;
 const decision=approve?"approved":"rejected",note=reject?((await EbookDialog.prompt("Reason for rejection (optional):"))||"Application not approved."):"$5.00 USD international seller registration fee confirmed by admin.";
 if(approve&&!await EbookDialog.confirm("Confirm the $5.00 USD international seller registration fee was received, then approve and generate a unique Seller ID?"))return;
 const btn=approve||reject;btn.disabled=true;
 const {data,error}=await getAnnotationClient().rpc("ebook_admin_review_seller_application",{p_application_id:id,p_payment_verified:!!approve,p_decision:decision,p_note:note});
 btn.disabled=false;if(error){notify(error.message);return;}
 notify(decision==="approved"?"Seller approved. Unique ID generated.":"Seller application rejected.");
 await loadSellerApplications();if(approve&&data?.seller_code)notify("Approved Seller ID: "+data.seller_code);
});
document.addEventListener("click",async e=>{const button=e.target.closest("[data-seller-delete-rejected]");if(!button||button.disabled)return;const id=button.dataset.sellerDeleteRejected;if(!await EbookDialog.confirm("Delete this rejected submission and its uploaded cover/manuscript? This cannot be undone."))return;button.disabled=true;button.textContent="Deleting…";try{const {data,error}=await getAnnotationClient().rpc("ebook_seller_delete_rejected_book",{p_book_id:id});if(error)throw error;if(!data?.deleted)throw new Error("The rejected submission was not deleted.");const removals=[];if(data.cover_path)removals.push(getAnnotationClient().storage.from("ebook-seller-covers").remove([data.cover_path]));if(data.manuscript_path)removals.push(getAnnotationClient().storage.from("ebook-seller-files").remove([data.manuscript_path]));const results=await Promise.allSettled(removals);const storageFailed=results.some(x=>x.status==="rejected"||x.value?.error);await loadSellerStudio();notify(storageFailed?"Submission deleted. An uploaded file could not be cleaned up; please contact support.":"Rejected submission and uploaded files deleted.");}catch(error){console.error("Rejected book deletion failed:",error);notify(error.message||"Could not delete rejected submission.","error");button.disabled=false;button.textContent="Delete";}});
document.addEventListener("click",async e=>{const editOpen=e.target.closest("[data-seller-edit-open]");if(editOpen){const panel=editOpen.closest(".seller-book-manage-row")?.querySelector(".seller-book-edit-panel");if(panel)panel.hidden=!panel.hidden;return;}const editClose=e.target.closest("[data-seller-edit-close]");if(editClose){const panel=editClose.closest(".seller-book-manage-row")?.querySelector(".seller-book-edit-panel");if(panel)panel.hidden=true;return;}const button=e.target.closest("[data-seller-book-toggle]");if(!button||button.disabled)return;const bookId=button.dataset.sellerBookToggle,nextStatus=button.dataset.nextStatus;if(!bookId||!["approved","paused"].includes(nextStatus))return;button.disabled=true;button.textContent="Saving…";button.setAttribute("aria-busy","true");try{const {data,error}=await getAnnotationClient().rpc("ebook_seller_set_book_visibility",{p_book_id:bookId,p_status:nextStatus});if(error)throw error;if(data!==true)throw new Error("Database did not change this book. Please refresh and retry.");try{await loadSellerStudio();}catch(refreshError){console.warn("Seller dashboard refresh failed after visibility was saved:",refreshError);}await refreshSellerMarketplace();notify(nextStatus==="approved"?"Book is ON again and has been reloaded in the marketplace.":"Book is OFF and has been removed from the marketplace.");}catch(error){console.error("Seller book visibility update failed:",error);notify(error.message||"Could not update book visibility. Please retry.","error");try{await loadSellerStudio();}catch{}button.disabled=false;button.removeAttribute("aria-busy");}});document.addEventListener("submit",async e=>{
 const form=e.target.closest("[data-seller-edit-form]");if(!form)return;e.preventDefault();
 const bookId=form.dataset.sellerEditForm,title=form.elements.title.value.trim(),category=form.elements.category.value,shopName=form.elements.shop_name.value.trim(),description=form.elements.description.value.trim(),submit=form.querySelector('button[type="submit"]');
 if(title.length<2||shopName.length<2||description.length>1200){notify("Check the title, shop name and description (up to 1,200 characters).","error");return;}
 submit.disabled=true;submit.textContent="Saving…";
 try{
  const {data,error}=await getAnnotationClient().rpc("ebook_seller_edit_book_details",{p_book_id:bookId,p_title:title,p_category:category,p_shop_name:shopName,p_description:description});
  if(error)throw error;if(data!==true)throw new Error("No changes were saved. Please refresh and retry.");
  await loadSellerStudio();await refreshSellerMarketplace();notify("Book details, description and shop name updated successfully.");
 }catch(error){console.error("Seller book edit failed:",error);notify(error.message||"Could not save book details.","error");submit.disabled=false;submit.textContent="Save Changes";}
});
function setupSellerWizard(){const form=$("sellerBookForm");if(!form||form.dataset.wizardReady)return;form.dataset.wizardReady="1";form.noValidate=true;let step=1;const panels=[...form.querySelectorAll("[data-wizard-panel]")],items=[...form.querySelectorAll("[data-wizard-indicator]")];const render=()=>{panels.forEach(p=>p.hidden=Number(p.dataset.wizardPanel)!==step);items.forEach(el=>{const n=Number(el.dataset.wizardIndicator);el.classList.toggle("active",n===step);el.classList.toggle("complete",n<step);});form.dataset.currentStep=String(step);};const validate=()=>{const panel=panels.find(p=>Number(p.dataset.wizardPanel)===step);for(const field of panel.querySelectorAll("input,select,textarea")){if(field.disabled)continue;if(field.required&&!field.checkValidity()){field.reportValidity();return false;}}return true;};form.addEventListener("click",e=>{const next=e.target.closest("[data-wizard-next]"),prev=e.target.closest("[data-wizard-prev]");if(next){if(!validate())return;step=Number(next.dataset.wizardNext);render();form.scrollIntoView({behavior:"smooth",block:"start"});}else if(prev){step=Number(prev.dataset.wizardPrev);render();form.scrollIntoView({behavior:"smooth",block:"start"});}});const price=form.elements.price,earn=$("sellerEarningsAmount"),fee=$("sellerCommissionAmount"),update=()=>{const v=Math.max(0,Number(price?.value)||0);if(earn)earn.textContent="₹"+(v*.7).toFixed(2);if(fee)fee.textContent="₹"+(v*.3).toFixed(2);};price?.addEventListener("input",update);update();const manuscript=form.elements.manuscript;manuscript?.addEventListener("change",()=>{const file=manuscript.files?.[0];$("sellerManuscriptFileInfo").textContent=file?file.name+" · "+(file.size/1048576).toFixed(2)+" MB / 8 MB":"No file selected";$("sellerManuscriptMeter").style.width=file?Math.min(100,file.size/(8*1048576)*100)+"%":"0%";});render();}setupSellerWizard();$("sellerSubmitAnother")?.addEventListener("click",()=>{const f=$("sellerBookForm");$("sellerBookConfirmation").hidden=true;f.hidden=false;f.reset();f.querySelectorAll("[data-wizard-panel]").forEach(p=>p.hidden=p.dataset.wizardPanel!=="1");f.querySelectorAll("[data-wizard-indicator]").forEach((el,i)=>{el.classList.toggle("active",i===0);el.classList.remove("complete");});$("sellerCoverPreview")?.replaceChildren();$("sellerDescriptionCount").textContent="0 / 1200";$("sellerManuscriptFileInfo").textContent="No file selected";$("sellerManuscriptMeter").style.width="0%";updateSellerSubcategories();updateSellerCoverFrameUi();updateSellerPreviewOption();updateLyricsSellerTerms();});setupSellerCoverPreview();setupSellerLanguageField();$("sellerBookForm")?.elements.manuscript?.addEventListener("change",event=>{const file=event.target.files?.[0],ext=(file?.name||"").split(".").pop().toLowerCase(),isTxt=ext==="txt";const preview=$("sellerPreviewOption"),checkbox=$("sellerBookForm")?.elements.enable_free_preview;if(!isTxt&&checkbox)checkbox.checked=false;if(preview)preview.querySelector("small").textContent=isTxt?"ON: automatically shares up to the first 500 words from your TXT manuscript as two preview pages. OFF: no free preview.":"Free preview is currently available for TXT manuscripts only.";});$("sellerBookCategory")?.addEventListener("change",()=>{updateSellerSubcategories();updateSellerPreviewOption();updateLyricsSellerTerms();});updateSellerSubcategories();updateSellerCoverFrameUi();updateSellerPreviewOption();updateLyricsSellerTerms();$("sellerBookCategory")?.addEventListener("change",updateSellerCoverFrameUi);$("sellerBookForm").addEventListener("submit",submitSellerBook);$("sellerPayoutForm").addEventListener("submit",saveSellerPayout);$("sellerWithdrawForm").addEventListener("submit",requestSellerWithdrawal);$("sellerWithdrawForm")?.elements.amount?.addEventListener("input",()=>{const input=$("sellerWithdrawForm").elements.amount,available=Number(String($("walletAvailableBalance")?.textContent||"").replace(/[^0-9.]/g,"")),button=$("sellerWithdrawForm").querySelector("button[type=submit]");if(button)button.disabled=!sellerPayout||available<100||Number(input.value)<100||Number(input.value)>available;});document.getElementById("sellerShopLogoGrid")?.addEventListener("click",event=>{const option=event.target.closest("[data-shop-logo]");if(!option)return;const form=$("sellerProfileForm"),input=form?.elements.shopLogoId;if(!input)return;input.value=option.dataset.shopLogo;form.querySelectorAll("[data-shop-logo]").forEach(button=>{const active=button===option;button.classList.toggle("selected",active);button.setAttribute("aria-pressed",String(active));});updateShopIdentityPreview();});$("sellerProfileForm")?.elements.displayName?.addEventListener("input",updateShopIdentityPreview);$("sellerProfileForm").addEventListener("submit",async e=>{e.preventDefault();if(!sellerProfile)return;const form=e.currentTarget,button=form.querySelector("button[type=submit]"),name=form.elements.displayName.value.trim(),logoId=Number(form.elements.shopLogoId.value),feedback=$("sellerProfileFeedback");if(name.length<2){notify("Enter a shop name with at least 2 characters.","error");return;}if(!Number.isInteger(logoId)||logoId<1||logoId>12){notify("Choose one of the 12 shop logos.","error");return;}button.disabled=true;button.dataset.originalText=button.textContent;button.textContent="Saving…";try{const {error}=await getAnnotationClient().rpc("ebook_update_seller_shop_profile",{p_display_name:name,p_shop_logo_id:logoId});if(error)throw error;feedback.textContent="Shop profile updated. Your book cards are being refreshed.";feedback.classList.remove("error");await loadSellerStudio();await refreshSellerMarketplace();notify("Shop profile saved. All your published book cards now use this logo.");}catch(error){feedback.textContent=error.message||"Could not save shop profile.";feedback.classList.add("error");notify(feedback.textContent,"error");}finally{button.disabled=false;button.textContent="Update Shop Identity →";}});const desc=$("sellerBookForm").elements.description;desc?.addEventListener("input",()=>{$("sellerDescriptionCount").textContent=desc.value.length+" / 1200";});
const sellerPanelEl=$("sellerPanel"),sellerMenuToggle=$("sellerMenuToggle");function closeSellerMenu(){sellerPanelEl?.classList.remove("seller-menu-open");sellerMenuToggle?.setAttribute("aria-expanded","false");document.querySelector("#sellerPanel .seller-menu-scrim")?.setAttribute("aria-hidden","true");}sellerMenuToggle?.addEventListener("click",()=>{const open=!sellerPanelEl.classList.contains("seller-menu-open");sellerPanelEl.classList.toggle("seller-menu-open",open);sellerMenuToggle.setAttribute("aria-expanded",String(open));});
 document.getElementById("sellerSidebarClose")?.addEventListener("click",closeSellerMenu);sellerPanelEl?.addEventListener("click",e=>{if(e.target.matches(".seller-menu-scrim"))closeSellerMenu();});document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSellerMenu();});function showSellerView(view){const map={sellerOverview:"overview",sellerProfile:"profile",sellerSubmit:"submit",sellerBooks:"books",sellerHistory:"history",sellerWallet:"wallet",sellerWithdrawalHistory:"withdrawalHistory",sellerEarnings:"earnings",sellerOrderChat:"orderChat",sellerAudience:"audience",sellerCertificate:"certificate"};const key=map[view]||view;document.querySelectorAll("#sellerPanel [data-seller-view]").forEach(panel=>{const active=panel.dataset.sellerView===key;panel.hidden=!active;panel.classList.toggle("seller-view-active",active);let back=panel.querySelector(".seller-view-back");if(!active){back?.remove();return;}if(key!=="overview"&&!back){back=document.createElement("button");back.type="button";back.className="seller-view-back";back.textContent="←";back.setAttribute("aria-label","Back to overview");back.title="Back to overview";back.addEventListener("click",()=>showSellerView("overview"));panel.prepend(back);}});document.querySelectorAll("#sellerPanel .seller-nav[data-seller-jump]").forEach(btn=>btn.classList.toggle("active",(map[btn.dataset.sellerJump]||btn.dataset.sellerJump)===key));closeSellerMenu();if(key==="certificate")loadSellerCertificate();if(key==="orderChat")window.refreshSellerOrderConversations?.();if(key==="earnings")loadSellerStudio().catch(error=>{console.error("Earning history refresh failed:",error);notify("Earning history could not be refreshed. Please retry.","error");});if(key==="audience")loadSellerAudience();const panel=document.getElementById("sellerPanel");if(panel)panel.scrollTop=0;const main=panel?.querySelector(".seller-dashboard-main");if(main)main.scrollTop=0;}
document.querySelectorAll("#sellerPanel [data-seller-jump]").forEach(btn=>btn.addEventListener("click",()=>showSellerView(btn.dataset.sellerJump)));
$("sellerAudienceRefresh")?.addEventListener("click",loadSellerAudience);
$("sellerAudienceBookList")?.addEventListener("click",event=>{const button=event.target.closest("[data-audience-manage]");if(!button)return;const id=button.dataset.audienceManage,status=button.dataset.audienceStatus;if(["sold"].includes(status)){if(typeof openSellerStore==="function")openSellerStore(sellerProfile?.id);return;}showSellerView("books");setTimeout(()=>{const edit=document.querySelector('#sellerBooksList [data-seller-edit-open="'+CSS.escape(id)+'"]');if(edit)edit.click();else notify("Open this book from My Books to manage its details.");},80);});
let sellerPublicPreviewBusy=false;
$("sellerPublicStorePreview")?.addEventListener("click",async event=>{const button=event.currentTarget;if(sellerPublicPreviewBusy)return;sellerPublicPreviewBusy=true;const originalLabel=button.textContent;button.disabled=true;button.textContent="Opening your store…";try{let profile=sellerProfile;if(!profile?.id){const client=getAnnotationClient(),user=await currentAuthUser();if(!client||!user)throw new Error("Please sign in to preview your public store.");const result=await client.from("ebook_seller_profiles").select("id,seller_code,display_name,shop_logo_id,status,created_at,followers_count").eq("user_id",user.id).maybeSingle();if(result.error)throw result.error;profile=result.data||null;sellerProfile=profile;}if(!profile?.id)throw new Error("No seller profile is linked to this account yet. Complete seller approval first.");if(typeof openSellerStore!=="function")throw new Error("Store preview is still loading. Refresh the page and try again.");closeSellerMenu();await openSellerStore(profile.id); }catch(error){console.error("Preview My Public Store:",error);notify(error.message||"Your public store could not be opened. Please try again.","error");}finally{sellerPublicPreviewBusy=false;button.disabled=false;button.textContent=originalLabel;}});

document.getElementById("sellerShopLogoGrid")?.addEventListener("click",event=>{const choice=event.target.closest("[data-shop-logo]");if(!choice)return;const form=$("sellerProfileForm");if(!form)return;form.elements.shopLogoId.value=choice.dataset.shopLogo;customShopAvatarData="";try{localStorage.removeItem("ebook-shop-custom-avatar");}catch(_e){}document.querySelectorAll("#sellerShopLogoGrid [data-shop-logo]").forEach(el=>{const active=el===choice;el.classList.toggle("selected",active);el.setAttribute("aria-pressed",String(active));});updateShopIdentityPreview();});document.getElementById("sellerCustomAvatarInput")?.addEventListener("change",event=>{const file=event.target.files?.[0];if(!file)return;if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>2*1024*1024){event.target.value="";notify("Choose a JPG, PNG or WebP image up to 2 MB.","error");return;}const reader=new FileReader();reader.onload=()=>{customShopAvatarData=String(reader.result||"");try{localStorage.setItem("ebook-shop-custom-avatar",customShopAvatarData);}catch(_e){}updateShopIdentityPreview();document.querySelectorAll("#sellerShopLogoGrid [data-shop-logo]").forEach(el=>{el.classList.remove("selected");el.setAttribute("aria-pressed","false");});};reader.readAsDataURL(file);});document.getElementById("sellerOverviewEditShop")?.addEventListener("click",()=>{const form=$("sellerProfileForm");if(!form)return;const logoId=Number(form.elements.shopLogoId?.value)||1;renderShopLogoPicker(logoId);updateShopIdentityPreview();showSellerView("sellerProfile");});document.getElementById("sellerProfileBack")?.addEventListener("click",()=>showSellerView("sellerOverview"));
document.querySelectorAll("#sellerPanel [data-seller-global]").forEach(btn=>btn.addEventListener("click",()=>{const dest=btn.dataset.sellerGlobal;if(dest==="seller"){showSellerView("overview");return;}const seller=document.getElementById("sellerPanel"),account=document.getElementById("signedInPanel");seller.classList.remove("seller-screen-open","seller-menu-open");seller.removeAttribute("style");seller.hidden=true;seller.setAttribute("aria-hidden","true");document.body.classList.remove("seller-screen-active","account-screen-active");account?.classList.remove("account-screen-open","account-menu-open");if(account){account.hidden=true;account.setAttribute("aria-hidden","true");}closeSellerMenu();if(dest==="account"||dest==="affiliate"){window.EbookAuth?.open();const tab=dest==="affiliate"?"affiliate":"dashboard";document.querySelector('[data-account-tab="'+tab+'"]')?.click();return;}setSidebar(false);const target=document.getElementById(dest==="home"?"home":"books");requestAnimationFrame(()=>{window.scrollTo({top:0,left:0,behavior:"auto"});target?.scrollIntoView({behavior:"auto",block:"start"});});}));
window.addEventListener("ebook:seller-session-reset",()=>{sellerStudioLoadSequence++;sellerProfile=null;sellerPayout=null;const panel=document.getElementById("sellerPanel"),workspace=document.getElementById("sellerWorkspace");if(workspace)workspace.hidden=true;["sellerWelcomePanel","sellerJoinPanel","sellerApplicationStatus","sellerSessionLoading"].forEach(id=>{const node=document.getElementById(id);if(node)node.hidden=true;});if(panel)panel.classList.remove("seller-onboarding-only");const greeting=document.getElementById("sellerGreeting"),status=document.getElementById("sellerStatus");if(greeting)greeting.textContent="";if(status)status.textContent="";});
document.addEventListener("ebook:seller-open",()=>{if(window.currentEbookUser?.id)loadSellerStudio().catch(()=>{});});
$("adminRefresh")?.addEventListener("click",loadAdminMarketplace);$("adminSection").addEventListener("click",handleAdminAction);window.EbookAuth?.getClient?.()?.auth.onAuthStateChange((event,session)=>{if(session?.user){if(event==="SIGNED_IN"||event==="TOKEN_REFRESHED"){window.dispatchEvent(new Event("ebook:auth-session-ready"));if(document.getElementById("sellerPanel")?.classList.contains("seller-screen-open"))loadSellerStudio().catch(()=>{});}if(pendingCheckoutBookId){const pending=books.find(item=>String(item.id)===pendingCheckoutBookId);pendingCheckoutBookId=null;if(pending){selectedBook=pending;setTimeout(()=>openManualPayment(),250);}}loadMarketplaceBooks();const t=$("adminAccountTab");if(t)t.hidden=!(session.user.app_metadata?.role==="admin"&&session.user.app_metadata?.owner===true);}else{sellerProfile=null;sellerPayout=null;sellerStudioLoadSequence++;window.dispatchEvent(new Event("ebook:seller-session-reset"));}});
$("previewBuyFullBook")?.addEventListener("click",()=>{if(!selectedBook)return;closeReader();try{openManualPayment();}catch(error){console.error("Preview purchase action failed:",error);notify("Checkout open nahi hua. Please try again.","error");}});$("closeReader").addEventListener("click",closeReader);window.addEventListener("popstate",()=>{if($("readerOverlay").classList.contains("open"))closeReader();});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("readerOverlay").classList.contains("open")){e.preventDefault();closeReader();}});$("readerSoundToggle").addEventListener("click",()=>{readerSoundEnabled=!readerSoundEnabled;localStorage.setItem("ebook-page-sound",readerSoundEnabled?"on":"off");updateReaderSoundButton();if(readerSoundEnabled)resumePageAudio();});updateReaderSoundButton();$("prevPage").addEventListener("click",()=>{const host=$("flipBook");if(pageFlip){pageFlip.flipPrev();}else if(host.classList.contains("mobile-simple-reader")){if(readerPageIndex>0){readerPageIndex--;Array.from(host.children).forEach((page,index)=>{page.style.display=index===readerPageIndex?(page.classList.contains("cover-page")?"flex":"block"):"none";page.setAttribute("aria-hidden",String(index!==readerPageIndex));});$("pageCounter").textContent=(readerPageIndex+1)+" / "+host.children.length;updateReaderProgress(readerPageIndex+1,host.children.length);updatePreviewEndCard(readerPreviewMode,readerPageIndex+1,host.children.length);playPageTurnSound();}}else{playPageTurnSound();host.scrollBy({top:-Math.max(300,host.clientHeight),behavior:"smooth"});}});$("nextPage").addEventListener("click",()=>{const host=$("flipBook");if(pageFlip){pageFlip.flipNext();}else if(host.classList.contains("mobile-simple-reader")){if(readerPageIndex<host.children.length-1){readerPageIndex++;Array.from(host.children).forEach((page,index)=>{page.style.display=index===readerPageIndex?(page.classList.contains("cover-page")?"flex":"block"):"none";page.setAttribute("aria-hidden",String(index!==readerPageIndex));});$("pageCounter").textContent=(readerPageIndex+1)+" / "+host.children.length;updateReaderProgress(readerPageIndex+1,host.children.length);updatePreviewEndCard(readerPreviewMode,readerPageIndex+1,host.children.length);playPageTurnSound();}}else{playPageTurnSound();host.scrollBy({top:Math.max(300,host.clientHeight),behavior:"smooth"});}});$("fullscreenReader").addEventListener("click",()=>{if(!document.fullscreenElement)$("readerOverlay").requestFullscreen?.();else document.exitFullscreen?.();});$("mobileAccountButton")?.addEventListener("click",()=>window.EbookAuth?.open());
const sidebar=$("appSidebar"),scrim=$("sidebarScrim");function setSidebar(open){sidebar.classList.toggle("open",open);scrim.classList.toggle("open",open);sidebar.setAttribute("aria-hidden",String(!open));$("menuTrigger").setAttribute("aria-expanded",String(open));document.body.classList.toggle("sidebar-open",open);}function setSidebarActive(el){document.querySelectorAll(".sidebar-link").forEach(item=>item.classList.toggle("active",item===el));}$("menuTrigger").addEventListener("click",()=>setSidebar(true));$("sidebarClose").addEventListener("click",()=>setSidebar(false));scrim.addEventListener("click",()=>setSidebar(false));document.querySelectorAll(".sidebar-link[href]").forEach(link=>link.addEventListener("click",()=>{setSidebarActive(link);setSidebar(false);}));$("sidebarAccount").addEventListener("click",()=>{setSidebarActive($("sidebarAccount"));setSidebar(false);window.EbookAuth?.open();});$("sidebarNotifications").addEventListener("click",()=>{setSidebarActive($("sidebarNotifications"));setSidebar(false);const account=$("signedInPanel");if(account&&!account.hidden&&account.classList.contains("account-screen-open")){document.querySelector('[data-account-tab="notifications"]')?.click();return;}window.addEventListener("ebook:account-open",()=>document.querySelector('[data-account-tab="notifications"]')?.click(),{once:true});window.EbookAuth?.open();});$("sidebarSellBook").addEventListener("click",()=>{setSidebarActive($("sidebarSellBook"));setSidebar(false);window.EbookAuth?.openSeller();});document.querySelectorAll(".mobile-bottom-nav a,.mobile-bottom-nav button").forEach(item=>item.addEventListener("click",()=>{document.querySelectorAll(".mobile-bottom-nav a,.mobile-bottom-nav button").forEach(navItem=>{const active=navItem===item;navItem.classList.toggle("active",active);if(active)navItem.setAttribute("aria-current","page");else navItem.removeAttribute("aria-current");});}));window.addEventListener("ebook:account-open",()=>{setSidebarActive($("sidebarAccount"));});window.addEventListener("ebook:seller-open",()=>{setSidebarActive($("sidebarSellBook"));});window.addEventListener("ebook:close-sidebar",()=>setSidebar(false));
$("highlightSelection").hidden=true;
 $("saveHighlight").addEventListener("pointerdown",e=>e.preventDefault());
$("saveHighlight").addEventListener("click",async()=>{
 if(!selectionRange&&!window.getSelection()?.toString().trim())return notify("Pehle line select karein.","error");
 await saveSelectedHighlight("yellow");
 $("annotationToolbar").hidden=true;window.getSelection()?.removeAllRanges();
});
$("cancelHighlight").addEventListener("click",()=>{selectionRange=null;window.getSelection()?.removeAllRanges();$("annotationToolbar").hidden=true;});

$("highlightNote").addEventListener("pointerdown",e=>e.preventDefault());
$("highlightNote").addEventListener("click",async()=>{const note=await EbookDialog.prompt("Add a short note for this line (optional):");if(note===null)return;await saveSelectedHighlight("yellow",note.trim());});
$("readerBookmark").addEventListener("click",saveCurrentBookmark);
function toggleReaderChrome(force){const overlay=$("readerOverlay"),hidden=typeof force==="boolean"?force:!overlay.classList.contains("reader-chrome-hidden");overlay.classList.toggle("reader-chrome-hidden",hidden);$("readerAppearancePanel").hidden=true;$("readerAppearanceToggle").setAttribute("aria-expanded","false");}
$("readerAppearanceToggle").addEventListener("click",event=>{event.stopPropagation();const panel=$("readerAppearancePanel"),show=panel.hidden;panel.hidden=!show;$("readerAppearanceToggle").setAttribute("aria-expanded",String(show));});
$("readerAppearancePanel").addEventListener("click",event=>{const theme=event.target.closest("[data-reader-theme]");if(theme){readerTheme=theme.dataset.readerTheme;localStorage.setItem("ebook-reader-theme",readerTheme);applyReaderAppearance();return;}if(event.target.closest("#readerAppearanceReset")){readerFontScale=1;readerTheme="light";localStorage.setItem("ebook-reader-font-scale","1");localStorage.setItem("ebook-reader-theme","light");applyReaderAppearance();notify("Reading appearance reset.");return;}if(event.target.closest("#readerClearHighlights")){clearCurrentBookHighlights();return;}if(event.target.closest("#readerFontDecrease"))readerFontScale=Math.max(.85,Math.round((readerFontScale-.1)*100)/100);else if(event.target.closest("#readerFontIncrease"))readerFontScale=Math.min(1.35,Math.round((readerFontScale+.1)*100)/100);else return;localStorage.setItem("ebook-reader-font-scale",String(readerFontScale));applyReaderAppearance();});
document.addEventListener("click",event=>{if(!$("readerOverlay").classList.contains("open"))return;if(!event.target.closest("#readerAppearancePanel,#readerAppearanceToggle")){$("readerAppearancePanel").hidden=true;$("readerAppearanceToggle").setAttribute("aria-expanded","false");}});
$("readerOverlay").querySelector(".reader-stage").addEventListener("click",event=>{if(!$("readerOverlay").classList.contains("open")||$("readerLoading")?.hidden===false)return;if(window.getSelection()?.toString().trim())return;const rect=event.currentTarget.getBoundingClientRect(),x=event.clientX-rect.left;if(x<rect.width*.18){$("prevPage").click();return;}if(x>rect.width*.82){$("nextPage").click();return;}toggleReaderChrome();});
 let readerSwipeStart=null;const readerStage=$("readerOverlay").querySelector(".reader-stage");
 readerStage.addEventListener("pointerdown",event=>{if(pageFlip||event.target.closest("button,#readerLoading,.reader-page-body"))return;readerSwipeStart={x:event.clientX,y:event.clientY,id:event.pointerId};},{passive:true});
 readerStage.addEventListener("pointerup",event=>{if(!readerSwipeStart||readerSwipeStart.id!==event.pointerId)return;const dx=event.clientX-readerSwipeStart.x,dy=event.clientY-readerSwipeStart.y;readerSwipeStart=null;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.2){if(dx<0)$("nextPage").click();else $("prevPage").click();}},{passive:true});
 readerStage.addEventListener("pointercancel",()=>{readerSwipeStart=null;},{passive:true});


$("readerHelp").addEventListener("click",()=>openReaderGuide("all"));
$("readerGuideClose").addEventListener("click",closeReaderGuide);
$("readerGuideDone").addEventListener("click",closeReaderGuide);
$("readerGuide").addEventListener("click",e=>{if(e.target===$("readerGuide"))closeReaderGuide();});
document.addEventListener("selectionchange",()=>{
 if(!annotationAllowed||!$("readerOverlay").classList.contains("open"))return;
 const sel=window.getSelection();if(!sel||!sel.toString().trim()||!sel.rangeCount){selectionRange=null;selectionToolbar(false);return;}
 const range=sel.getRangeAt(0);if(!$("flipBook").contains(range.commonAncestorContainer)||!selectedPageElement(range)){selectionRange=null;selectionToolbar(false);return;}
 selectionRange=range.cloneRange();selectionToolbar(true);
});
/* PageFlip 2.x listens to mouse/touch events (not just Pointer Events).
   Intercept every gesture before it reaches PageFlip, without preventDefault,
   so native long-press and drag text selection continue to work. */
const stopReaderPageTurnDuringSelection=e=>{
 const target=e.target;
 if(!(target instanceof Element)||!target.closest("#flipBook .reader-page-body, #flipBook .reader-page-body *"))return;
 e.stopImmediatePropagation();
 };
 ["pointerdown","pointermove","pointerup","mousedown","mousemove","mouseup",
 "touchstart","touchmove","touchend","touchcancel"].forEach(type=>{
 document.addEventListener(type,stopReaderPageTurnDuringSelection,{capture:true,passive:type.startsWith("touch")});
});
document.addEventListener("contextmenu",e=>{if(e.target instanceof Element&&e.target.closest("#flipBook .reader-page-body")){e.preventDefault();e.stopImmediatePropagation();}},true);
$("annotationToolbar").addEventListener("pointerdown",e=>e.preventDefault());
$("annotationToolbar").addEventListener("mousedown",e=>e.preventDefault());
document.addEventListener("click",async e=>{
 const savedLine=e.target.closest("mark.ebook-highlight[data-annotation-id]");
 if(savedLine){if(!annotationAllowed)return;const id=savedLine.dataset.annotationId;if(!await EbookDialog.confirm("Remove this saved highlight everywhere?"))return;const result=await deleteSavedAnnotation(id);if(result.error){console.error("Highlight deletion failed:",result.error);notify("Highlight remove nahi hua: "+(result.error.message||"Please retry."),"error");return;}notify("Highlight removed from your saved list and all devices.");return;}
 const del=e.target.closest("[data-mark-delete]");if(del){del.disabled=true;const result=await deleteSavedAnnotation(del.dataset.markDelete);if(result.error){del.disabled=false;console.error("Saved item deletion failed:",result.error);notify("Remove nahi hua: "+(result.error.message||"Please retry."),"error");}else notify("Saved item removed everywhere.");return;}
 const edit=e.target.closest("[data-mark-edit]");if(edit){const note=await EbookDialog.prompt("Update your note:");if(note===null)return;const c=getAnnotationClient(),u=await currentAuthUser();const {error}=await c.from("ebook_annotations").update({note:note.trim(),updated_at:new Date().toISOString()}).eq("id",edit.dataset.markEdit).eq("user_id",u.id);if(error)notify("Note update nahi hua: "+error.message,"error");else refreshMyMarks();return;}
 const open=e.target.closest("[data-mark-open]");if(open){const book=books.find(v=>v.id===open.dataset.markOpen);if(!book)return;closeAuth();await openReader(book);setTimeout(()=>pageFlip?.flip?.(Math.max(0,Number(open.dataset.markPage)-1)),350);}
});
document.querySelector('[data-account-tab="highlights"]')?.addEventListener("click",refreshMyMarks);
if($("year"))$("year").textContent=new Date().getFullYear();try{readCatalogueFiltersFromUrl();if($("bookSearch"))$("bookSearch").value=new URLSearchParams(location.search).get("q")||"";updateFilterOptions();updateCatalogueFilterBar();renderChips();renderBooks();renderHeroBookCarousel(true);}catch(error){console.error("Initial catalogue render failed:",error);const grid=$("bookGrid");if(grid)grid.innerHTML='<div class="catalog-load-error" role="status">Books could not be displayed right now. Please refresh to try again.</div>';}loadMarketplaceBooks().catch(error=>{console.error("Catalogue load failed:",error);renderBooks();});if("serviceWorker"in navigator&&location.protocol!=="file:"){
 const registerEbookServiceWorker=()=>navigator.serviceWorker.register("./sw.js?v=339",{updateViaCache:"none"}).catch(error=>console.warn("Offline cache registration failed:",error));
 if(document.readyState==="complete")registerEbookServiceWorker();
 else addEventListener("load",registerEbookServiceWorker,{once:true});
}

/* EBOOK LEARN: About & Policies navigation and readable policy sheets */
(()=>{
 const $=id=>document.getElementById(id);
 const policyContent={
 about:{title:"About EBOOK LEARN",html:`
 <p><b>EBOOK LEARN</b> is a digital bookshelf and creator marketplace where readers can discover and read digital books, and approved creators can publish eligible eBooks.</p>
 <section class="ebook-founder-card" aria-label="Founder of EBOOK LEARN">
  <img class="ebook-founder-photo" src="https://deep-hideout-gentlemen.wpcomstaging.com/wp-content/uploads/2026/12/ebook-learn-founder-santiram.jpg" alt="Santiram Swargiary, Founder of EBOOK LEARN" loading="lazy">
  <div class="ebook-founder-copy"><span class="ebook-founder-label">FOUNDER</span><h3>Santiram Swargiary</h3><p><strong>Founder of EBOOK LEARN</strong></p><p>Created EBOOK LEARN to make digital reading, learning and independent publishing more accessible through one simple platform.</p></div>
 </section>
 <h3>For readers</h3><p>Browse the catalogue, review book details and previews where available, and purchase books through the checkout options shown on the platform. Purchased access is linked to the reader account and platform records.</p>
 <h3>For creators</h3><p>Eligible creators can apply for a seller account, submit original digital manuscripts for review, and receive a share of eligible completed book sales after payment verification.</p>
 <h3>Our approach</h3><p>We aim to provide a clear reading experience, transparent seller terms, responsible handling of account information, and a review process for submitted books.</p>
 <div class="policy-note">EBOOK LEARN is a marketplace platform. A book's publication or availability does not mean the platform claims authorship of that book.</div>`},
 privacy:{title:"Privacy Policy",html:`
 <p>This policy explains the information EBOOK LEARN may process to operate reader accounts, seller applications, purchases, book access and platform support.</p>
 <h3>Information we handle</h3><ul><li>Account details such as name, email address and authentication identifiers.</li><li>Seller application details, contact information and the applicant’s age-eligibility confirmation.</li><li>Book titles, descriptions, cover images, TXT manuscripts and review records submitted by sellers.</li><li>Purchase, payment-reference, payment-verification, receipt-image, wallet and withdrawal records needed to operate the marketplace.</li><li>Basic technical and security information generated when the website is used.</li></ul>
 <h3>Why it is used</h3><p>Information is used to create and secure accounts, review seller applications and books, verify payments, provide purchased access, calculate seller earnings, process withdrawal requests, prevent fraud and respond to support or legal requests.</p>
 <h3>Storage and service providers</h3><p>Platform data is processed using the authentication, database and file-storage services configured for EBOOK LEARN, including Supabase. Those providers process information under their own service terms and privacy documentation.</p>
 <h3>Sharing and access</h3><p>Only information needed for platform operations is made available to authorized administrators and relevant service providers. Seller profile and book information intended for publication may be visible to readers. Payment evidence and private account details are not intended to be public.</p>
 <h3>Retention and your choices</h3><p>Some records may be retained while an account, purchase, seller balance, dispute, security review or legal obligation remains active. You may contact platform support to request access or correction where available. Deletion may be limited where records must be retained for accounting, fraud prevention or legal compliance.</p>
 <div class="policy-note">Do not upload passwords, government identity numbers, or another person's private information into book manuscripts or support messages.</div><section class="policy-contact-card" aria-label="EBOOK LEARN contact support"><span class="section-kicker">CONTACT</span><h3>Contact Support</h3><p>For account, privacy, payment, seller or other platform support, submit a secure ticket through the Help &amp; Support page.</p><p class="policy-contact-email">Our support team will receive your request through the secure ticket system.</p></section>`},
 terms:{title:"Terms & Conditions",html:`
 <p>By using EBOOK LEARN, you agree to use the service lawfully and follow these terms and the relevant policies shown on the platform.</p>
 <h3>Accounts and eligibility</h3><p>Keep your login credentials private and provide accurate information. Seller registration is available only to individuals who are at least 18 years old. Applicants must confirm that they meet this age requirement and provide accurate information. Reader access remains subject to the applicable platform terms.</p>
 <h3>Purchases and access</h3><p>Review the title, language, description, price and available preview before purchasing. Digital access is provided after the payment is verified and the relevant entitlement is activated. Do not share, resell, redistribute or publicly post purchased manuscripts.</p>
 <h3>Seller content</h3><p>Sellers must own or have permission to distribute every submitted manuscript and cover. Submissions are reviewed and are not published until approved. EBOOK LEARN may reject, suspend or remove content that appears unlawful, misleading, infringing, unsafe or inconsistent with platform rules.</p>
 <h3>Platform availability</h3><p>We may update features, moderate content, restrict accounts during security reviews, or temporarily make parts of the service unavailable for maintenance or technical reasons.</p>
 <h3>Contact and changes</h3><p>Policies may be updated as the platform evolves. The latest version displayed here applies from its publication. Continued use after an update means you accept the updated terms, to the extent permitted by law.</p>
 <div class="policy-note">Nothing in these terms limits any consumer right that cannot legally be excluded under applicable law.</div>`},
 refund:{title:"Refund & Cancellation Policy (EBOOK LEARN)",html:`
 <p><b>Last Updated: January 2027</b></p>
 <p>At EBOOK LEARN (ebooklearn.us.cc), we provide instant digital access to eBooks, poetry, lyrics, and creator tools. Please read this refund policy carefully before making a purchase or registering as a seller.</p>
 <h3>1. Strict No-Refund Policy on Completed Digital Purchases</h3>
 <ul><li>Because our products are digital and delivered instantly upon payment confirmation, all sales are final.</li><li>Once a payment is successfully completed and the digital book or creator account access is unlocked, no refunds, cancellations, or exchanges will be granted, including for change of mind, accidental purchase, or dissatisfaction after reading.</li><li>We encourage readers to use the Free Preview option, where available, before purchasing any book.</li></ul>
 <h3>2. Exceptions: When a Refund Will Be Issued</h3>
 <p>A full refund will only be processed if there is a verified technical fault from our side, specifically:</p>
 <ul><li><b>Duplicate Payment:</b> You were accidentally charged more than once for the exact same order due to a payment gateway glitch.</li><li><b>Payment Deducted, Access Not Granted:</b> Your payment was successfully debited from your bank, UPI or card, our system verified the payment, but the book or seller access failed to unlock due to a technical error on EBOOK LEARN, and our support team is unable to restore access within 48 hours.</li><li><b>Corrupted / Unreadable File:</b> The purchased digital file is technically broken or completely inaccessible on our reader, and no working replacement can be provided.</li></ul>
 <h3>3. How to Report a Technical Payment Issue</h3>
 <p>If you experience any technical error listed above, please contact us within 7 days of the transaction through our Help &amp; Support desk on the website with:</p>
 <ul><li>Your registered Gmail address and WhatsApp number</li><li>Order / Transaction Reference ID</li><li>A clear screenshot of the payment receipt or error message</li></ul>
 <p>Approved refunds for verified technical issues are processed back to the original payment method within 5–7 business days.</p>
 <h3>हिंदी सारांश (रिफंड पॉलिसी)</h3>
 <ul><li><b>नो-रिफंड नियम:</b> चूँकि हमारी सभी किताबें डिजिटल हैं और पेमेंट होते ही तुरंत खुल जाती हैं, इसलिए एक बार पेमेंट पूरा होने और किताब/अकाउंट का एक्सेस मिलने के बाद कोई रिफंड नहीं दिया जाएगा।</li><li><b>रिफंड कब मिलेगा:</b> रिफंड केवल तभी दिया जाएगा जब हमारी वेबसाइट की तरफ से कोई तकनीकी गड़बड़ी हुई हो—जैसे पैसे कटने के बाद भी 48 घंटे के भीतर किताब न खुले, या एक ही ऑर्डर के लिए दो बार पैसे कट गए हों। ऐसी स्थिति में आप Help &amp; Support पर टिकट बनाकर अपना रिफंड प्राप्त कर सकते हैं।</li></ul>
 <h3>Legal Rights</h3><p>This policy does not limit any refund, remedy or consumer right that applicable law requires us to provide.</p>
 `},
 seller:{title:"Seller Policy & Complete Guide",html:`
 <h3>1. Eligibility and registration</h3><p>Seller registration is strictly limited to individuals aged <b>18 years or older</b>. Applicants must confirm that they meet this age requirement and provide accurate profile and contact details. Registration has a one-time <b>₹49 non-refundable registration fee</b>. Submit the required payment reference and evidence for review. Applications that do not meet the age requirement are not eligible for seller access.</p>
 <h3>2. Application review and approval</h3><p>Submitting an application does not create an active seller account. The registration payment and application are checked by the platform team. Seller access is enabled only after the application is approved and an active Seller ID/profile is issued. A book submission is separately reviewed; it becomes publicly available only after book approval and publication.</p>
 <h3>3. Manuscript and cover upload rules</h3><ul><li>Submit the manuscript as a readable <b>.TXT</b> file only, maximum <b>8 MB</b>.</li><li>Upload a book thumbnail/cover image up to <b>2 MB</b>; combined cover and manuscript size must remain within the displayed <b>10 MB</b> total limit.</li><li>Enter an accurate title, author name, category, selling price and short description.</li><li>Submit a complete, readable manuscript. Do not upload malware, misleading material, personal data of others or content that violates applicable law.</li></ul>
 <h3>4. Copyright and originality</h3><p>You must be the author or hold the necessary written permissions and distribution rights for the manuscript, title elements and cover. Do not upload pirated books, copied commercial works, unauthorized translations, plagiarized writing, or content using another creator's protected material without permission. Keep evidence of your rights. EBOOK LEARN may reject, unpublish or suspend content following a credible copyright complaint or rights review.</p>
 <h3>5. Revenue sharing</h3><p>For each eligible, successfully paid and verified book sale, the current marketplace split is <b>70% seller earnings</b> and <b>30% platform share</b>. The seller share is calculated from the sale amount recorded by the platform. Reversed, refunded where legally required, disputed or fraudulent transactions may be excluded or adjusted in the earnings ledger.</p>
 <h3>6. Wallet and withdrawals</h3><ul><li>Minimum withdrawal request: <b>₹100</b> of available seller balance.</li><li>Pending withdrawal requests reserve the requested amount and reduce the balance available for another request.</li><li>After a request is submitted, verification and processing may take <b>1 to 7 working days</b>. Additional checks or banking delays may extend the time.</li><li>Keep beneficiary bank details accurate. Seller payout details must belong to or be lawfully controlled by the eligible adult seller, subject to payment-provider and banking requirements.</li><li>A status such as “Approved” means the request passed the platform review; it does not by itself confirm that the bank transfer has been completed. Check the final payout status and bank statement.</li></ul>
 <h3>7. Seller responsibilities</h3><p>Set fair and accurate prices, keep your profile current, respond to legitimate platform queries, protect your login, and do not manipulate purchases, ratings, likes or payment evidence. Do not promise readers features or rights that the listing does not provide.</p>
 <h3>8. Moderation and account action</h3><p>Applications and books may be held, rejected, suspended or removed for incomplete information, failed verification, copyright concerns, policy violations, suspected fraud or legal requirements. Unsettled balances may be reviewed before payout where there is a genuine dispute, reversal or compliance concern.</p>
 <div class="policy-note">Seller registration fee: ₹49 · Seller share: 70% · Platform share: 30% · Minimum withdrawal: ₹100 · Processing estimate: 1–7 working days. These operational terms are subject to applicable law and any updated notice shown in the seller dashboard.</div>`}
 };
 const modal=$("policyModal"),title=$("policyTitle"),body=$("policyContent"),aboutPage=$("ebookAboutPage");
 if(!modal||!title||!body)return;
 const closeAbout=()=>{aboutPage?.classList.remove("open");aboutPage?.setAttribute("aria-hidden","true");document.body.classList.remove("ebook-about-open");};
 const openAbout=()=>{if(!aboutPage)return;close();$("sidebarClose")?.click();aboutPage.classList.add("open");aboutPage.setAttribute("aria-hidden","false");document.body.classList.add("ebook-about-open");aboutPage.querySelector(".ebook-about-scroll")?.scrollTo(0,0);$("ebookAboutBack")?.focus();};
 const close=()=>{modal.classList.remove("open");modal.setAttribute("aria-hidden","true");document.body.classList.remove("policy-open");};
 const open=key=>{if(key==="about"){openAbout();return;}const item=policyContent[key];if(!item)return;title.textContent=item.title;body.innerHTML=item.html;modal.classList.add("open");modal.setAttribute("aria-hidden","false");document.body.classList.add("policy-open");$("sidebarClose")?.click();$("policyClose")?.focus();};

 document.addEventListener("click",event=>{const button=event.target instanceof Element?event.target.closest("[data-policy]"):null;if(button){event.preventDefault();open(button.dataset.policy);}});
 $("ebookAboutBack")?.addEventListener("click",closeAbout);
 $("policyClose")?.addEventListener("click",close);
 modal.addEventListener("click",event=>{if(event.target===modal)close();});
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&modal.classList.contains("open"))close();if(event.key==="Escape"&&aboutPage?.classList.contains("open"))closeAbout();});

})();


/* EBOOK LEARN · Knowledge Feed */
(()=>{
 const root=document.getElementById("community");
 if(!root||root.dataset.initialized==="true")return;
 root.dataset.initialized="true";
 const $id=id=>document.getElementById(id),list=$id("knowledgePostList"),editor=$id("knowledgeEditor"),composer=$id("knowledgeComposer"),status=$id("knowledgeFeedStatus");
 // Portal the editor to body so fixed positioning cannot be trapped by feed ancestors.
 document.body.appendChild(composer);
 // Keep exactly one publish action: the header button is the canonical submit control.
 composer.querySelectorAll(".knowledge-composer-bottom .knowledge-publish-btn,.knowledge-composer-bottom button[type=submit],.knowledge-composer-bottom [data-knowledge-publish]").forEach(button=>button.remove());
 composer.querySelectorAll(".knowledge-publish-btn").forEach(button=>{if(button.id!=="knowledgePublishBtn")button.remove();});
 let client=null,user=null,filter="all",offset=0,hasMore=true,loading=false,editingId=null,cache=[],noteCategory="poetry",noteBanner="p1",noteStyle="pt1";
 let pageSize=10;
 const communityAvatarMarkup=(name,url,show=true,small=false,avatarId=null)=>{const initial=esc(String(name||"R").trim().charAt(0).toUpperCase()||"R");let safeUrl="";try{const parsed=new URL(url);if(parsed.protocol==="https:"&&/(^|\.)googleusercontent\.com$/i.test(parsed.hostname))safeUrl=esc(parsed.href);}catch{}const n=Number(avatarId),preset=!show&&Number.isInteger(n)&&n>=1&&n<=12?'<img class="preset-human-avatar" src="'+new URL("./avatar"+n+".png",document.baseURI).href+'" alt="" loading="lazy" decoding="async">':"";return '<span class="knowledge-avatar '+(small?'knowledge-avatar-small':'')+'">'+(preset|| (show&&safeUrl?'<img src="'+safeUrl+'" alt="" loading="lazy" referrerpolicy="no-referrer" data-initial="'+initial+'" onerror="this.parentElement.textContent=this.dataset.initial||&#39;R&#39;">':initial))+'</span>';};
 const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));

 const CREATIVE_STUDIO_PRESETS={
 poetry:{banners:[
 ["p1","Midnight Rain","linear-gradient(135deg,#0f172a,#1e1b4b)"],["p2","Starry Ghazal","radial-gradient(circle at top,#1e1b4b,#090d16)"],["p3","Deep Twilight","linear-gradient(135deg,#1e1b4b,#312e81)"],["p4","Misty Dusk","linear-gradient(135deg,#16222a,#3a6073)"],["p5","Velvet Moon","linear-gradient(135deg,#241734,#120d1d)"],["p6","Indigo Mist","linear-gradient(135deg,#1a237e,#0d1333)"],["p7","Rose Shadow","linear-gradient(135deg,#2d1b36,#140c1c)"],["p8","Quiet Night","linear-gradient(135deg,#0b132b,#1c2541)"],["p9","Ocean Calm","linear-gradient(135deg,#0f2027,#203a43,#2c5364)"],["p10","Northern Aurora","linear-gradient(135deg,#132a3a,#1f4068)"],["p11","Soft Lavender","linear-gradient(135deg,#2b234a,#19162e)"],["p12","Dark Ink","linear-gradient(135deg,#111827,#1f2937)"]],
 textStyles:[
 ["pt1","Classic Shayari Serif","font-family:Georgia,serif;text-align:center;line-height:1.8;font-size:17px"],["pt2","Poetic Italic","font-family:Georgia,serif;font-style:italic;text-align:center;line-height:1.85;font-size:17px"],["pt3","Centered Verse","font-family:Inter,sans-serif;text-align:center;letter-spacing:.03em;line-height:1.8"],["pt4","Deep Ghazal","font-family:Georgia,serif;text-align:left;line-height:1.9;font-size:17px"],["pt5","Soft Calligraphy","font-family:Georgia,serif;font-weight:300;text-align:center;letter-spacing:.05em;line-height:2"],["pt6","Minimal Couplet","font-family:system-ui,sans-serif;font-weight:300;text-align:center;letter-spacing:.05em;line-height:2"],["pt7","Rhythmic Stanza","font-family:Georgia,serif;text-align:center;line-height:1.75"],["pt8","Dramatic Quote","font-family:Georgia,serif;font-weight:700;text-align:center;font-size:18px;line-height:1.6"],["pt9","Whisper Light","font-family:Inter,sans-serif;font-weight:300;font-style:italic;text-align:left;line-height:1.8"],["pt10","Bold Emotion","font-family:Inter,sans-serif;font-weight:700;text-align:left;font-size:17px;line-height:1.6"],["pt11","Editorial Verse","font-family:Georgia,serif;text-align:left;border-left:3px solid #818cf8;padding-left:14px;line-height:1.8"],["pt12","Storytelling Flow","font-family:system-ui,sans-serif;text-align:left;font-size:16px;line-height:1.85"]]},
 lyrics:{banners:[
 ["l1","Neon Beat","linear-gradient(135deg,#1e1b4b,#4338ca)"],["l2","Studio Pulse","linear-gradient(135deg,#0f172a,#3b0764)"],["l3","Electric Stage","linear-gradient(135deg,#172554,#1d4ed8)"],["l4","Acoustic Night","linear-gradient(135deg,#18181b,#27272a)"],["l5","Midnight Bass","linear-gradient(135deg,#09090b,#1e1b4b)"],["l6","Synth Wave","linear-gradient(135deg,#2e1065,#1e3a8a)"],["l7","Echo Blue","linear-gradient(135deg,#0c4a6e,#1e293b)"],["l8","Rhythm Glow","linear-gradient(135deg,#312e81,#0f766e)"],["l9","Concert Violet","linear-gradient(135deg,#3b0764,#1e1b4b)"],["l10","Deep Bassline","linear-gradient(135deg,#020617,#1e293b)"],["l11","Lo-Fi Chill","linear-gradient(135deg,#1e293b,#334155)"],["l12","Melody Mist","linear-gradient(135deg,#164e63,#1e1b4b)"]],
 textStyles:[
 ["lt1","Chorus Center","font-family:Inter,sans-serif;font-weight:700;text-align:center;line-height:1.75;font-size:17px"],["lt2","Rap & Rhythm Bold","font-family:Inter,sans-serif;font-weight:800;text-align:left;letter-spacing:.02em;line-height:1.65"],["lt3","Acoustic Verse","font-family:Georgia,serif;font-style:italic;text-align:center;line-height:1.85"],["lt4","Hook Highlight","font-family:Inter,sans-serif;font-weight:700;text-align:center;text-transform:uppercase;letter-spacing:.06em;line-height:1.7"],["lt5","Studio Monospace","font-family:Courier New,monospace;text-align:left;font-size:15px;line-height:1.75"],["lt6","Melody Italic","font-family:system-ui,sans-serif;font-style:italic;text-align:left;line-height:1.8"],["lt7","Bridge Minimal","font-family:Inter,sans-serif;font-weight:300;text-align:center;letter-spacing:.05em;line-height:1.9"],["lt8","Pop Lyric Clean","font-family:Inter,sans-serif;font-weight:500;text-align:center;font-size:16px;line-height:1.75"],["lt9","Soulful Serif","font-family:Georgia,serif;text-align:left;font-size:17px;line-height:1.8"],["lt10","Beat Drop Caps","font-family:Inter,sans-serif;font-weight:800;text-align:center;text-transform:uppercase;letter-spacing:.08em;line-height:1.65"],["lt11","Tracklist Style","font-family:Courier New,monospace;text-align:center;letter-spacing:.04em;line-height:1.8"],["lt12","Vocal Flow","font-family:system-ui,sans-serif;font-weight:600;text-align:left;line-height:1.85"]]},
 ebook:{banners:[
 ["e1","Classic Slate","linear-gradient(135deg,#0f172a,#1e293b)"],["e2","Library Midnight","linear-gradient(135deg,#111827,#1e1b4b)"],["e3","Scholar Indigo","linear-gradient(135deg,#1e1b4b,#2e2a6b)"],["e4","Deep Paper","linear-gradient(135deg,#18181b,#262626)"],["e5","Executive Navy","linear-gradient(135deg,#0a192f,#172a45)"],["e6","Knowledge Teal","linear-gradient(135deg,#042f2e,#115e59)"],["e7","Minimal Dark","linear-gradient(135deg,#090d16,#161b26)"],["e8","Chapter Charcoal","linear-gradient(135deg,#1f2937,#111827)"],["e9","Wisdom Violet","linear-gradient(135deg,#231942,#15122b)"],["e10","Study Frost","linear-gradient(135deg,#1e293b,#0f172a)"],["e11","Focus Blue","linear-gradient(135deg,#0c2442,#1b3b6f)"],["e12","Editorial Dark","linear-gradient(135deg,#141824,#22293d)"]],
 textStyles:[
 ["et1","Book Chapter Serif","font-family:Georgia,serif;text-align:left;font-size:16.5px;line-height:1.85"],["et2","Key Takeaway Box","font-family:Inter,sans-serif;font-weight:600;text-align:left;border-left:4px solid #818cf8;padding-left:14px;line-height:1.75"],["et3","Clean Reader Sans","font-family:Inter,sans-serif;font-weight:400;text-align:left;font-size:16px;line-height:1.8"],["et4","Summary Bullet","font-family:system-ui,sans-serif;text-align:left;font-size:15.5px;line-height:1.85"],["et5","Book Quote","font-family:Georgia,serif;font-style:italic;text-align:center;font-size:17.5px;line-height:1.75"],["et6","Academic Note","font-family:Times New Roman,serif;text-align:left;font-size:16.5px;line-height:1.8"],["et7","Bold Insight","font-family:Inter,sans-serif;font-weight:700;text-align:left;font-size:17px;line-height:1.65"],["et8","Margin Note","font-family:Inter,sans-serif;text-align:left;background:rgba(99,102,241,.12);padding:12px;border-radius:10px;line-height:1.75"],["et9","Executive Brief","font-family:system-ui,sans-serif;font-weight:500;text-align:left;letter-spacing:.01em;line-height:1.75"],["et10","Study Card","font-family:Inter,sans-serif;text-align:center;font-weight:500;font-size:16px;line-height:1.75"],["et11","Focus Reading","font-family:Inter,sans-serif;font-weight:400;text-align:left;font-size:16px;line-height:1.9;letter-spacing:.01em"],["et12","Classic Novel","font-family:Palatino Linotype,Georgia,serif;text-align:justify;font-size:16.5px;line-height:1.85"]]}
 };
 const studioCategory=()=>noteCategory==="lyrics"?"lyrics":(noteCategory==="book"||noteCategory==="insight")?"ebook":"poetry";
 const studioPresets=()=>CREATIVE_STUDIO_PRESETS[studioCategory()];
 const studioStyleNode=()=>{let node=$id("knowledgeStudioPresetStyles");if(!node){node=document.createElement("style");node.id="knowledgeStudioPresetStyles";document.head.appendChild(node);}return node;};
 const renderStudioPresetStyles=()=>{const rules=[];Object.values(CREATIVE_STUDIO_PRESETS).forEach(group=>{group.banners.forEach(([id,name,bg])=>rules.push(".knowledge-editor-wrap.banner-"+id+"{background:"+bg+"!important}.knowledge-note-content.banner-"+id+"{background:"+bg+"!important}"));group.textStyles.forEach(([id,name,decl])=>rules.push(".knowledge-editor.text-"+id+"{"+decl+"!important}.knowledge-note-content.text-"+id+"{"+decl+"!important}"));});studioStyleNode().textContent=rules.join("\n");};
 const renderStudioChoices=()=>{const group=studioPresets(),bannerBox=composer.querySelector('[data-note-panel="banner"] .knowledge-banner-choices'),styleBox=composer.querySelector('[data-note-panel="style"] .knowledge-choice-row');if(bannerBox)bannerBox.innerHTML=group.banners.map(([id,name,bg])=>'<button type="button" class="banner-preset banner-'+id+(noteBanner===id?' active':'')+'" data-note-banner="'+id+'" style="background:'+bg+'" aria-label="'+esc(name)+'" title="'+esc(name)+'"><span>'+esc(name)+'</span></button>').join('');if(styleBox)styleBox.innerHTML=group.textStyles.map(([id,name])=>'<button type="button" class="'+(noteStyle===id?'active':'')+'" data-note-style="'+id+'">'+esc(name)+'</button>').join('');};

 const safeHtml=html=>{const parsed=new DOMParser().parseFromString(String(html||""),"text/html"),allowed=new Set(["H2","P","STRONG","B","EM","I","UL","OL","LI","BR","BLOCKQUOTE"]),cats=new Set(["poetry","lyrics","book","insight"]),banners=new Set(Object.values(CREATIVE_STUDIO_PRESETS).flatMap(g=>g.banners.map(x=>x[0])).concat(["midnight","teal","violet","slate","cosmos","aurora"])),styles=new Set(Object.values(CREATIVE_STUDIO_PRESETS).flatMap(g=>g.textStyles.map(x=>x[0])).concat(["serif","italic","center","quote"]));const clean=node=>{let out="";node.childNodes.forEach(child=>{if(child.nodeType===Node.TEXT_NODE){out+=esc(child.textContent);return;}if(child.nodeType!==Node.ELEMENT_NODE)return;const inner=clean(child);if(child.tagName==="DIV"&&child.classList.contains("knowledge-note-content")){const c=cats.has(child.dataset.category)?child.dataset.category:"poetry",b=banners.has(child.dataset.banner)?child.dataset.banner:"midnight",s=styles.has(child.dataset.textStyle)?child.dataset.textStyle:"serif";out+='<div class="knowledge-note-content banner-'+b+' text-'+s+'" data-category="'+c+'" data-banner="'+b+'" data-text-style="'+s+'">'+inner+"</div>";}else if(allowed.has(child.tagName)){const tag=child.tagName==="B"?"STRONG":child.tagName==="I"?"EM":child.tagName.toLowerCase();out+="<"+tag+">"+inner+"</"+tag+">";}else out+=inner;});return out;};return clean(parsed.body);};
 const plainFrom=html=>{const d=new DOMParser().parseFromString(String(html||""),"text/html");return(d.body.textContent||"").replace(/\u00a0/g," ").trim();};
 const toast=(message,type)=>{if(typeof notify==="function")notify(message,type);else status.textContent=message;};
 const openLogin=()=>{window.EbookAuth?.open?.();toast("Please log in with your existing account to continue.");};
 const clientOf=()=>window.EbookAuth?.getClient?.()||null;
 const getName=()=>{const m=user?.user_metadata||{};return String(m.full_name||m.name||m.display_name||user?.email?.split("@")[0]||"Reader").trim().slice(0,80)||"Reader";};
 const formatDate=value=>{try{return new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return"";}};
 const renderCommunityComposerProfile=()=>{const avatar=$id("knowledgeCurrentAvatar"),name=$id("knowledgeCurrentName");if(!avatar)return;const m=user?.user_metadata||{},label=getName(),show=m.show_google_avatar!==false,google=user?.app_metadata?.provider==="google"||(user?.app_metadata?.providers||[]).includes("google")||(user?.identities||[]).some(x=>x.provider==="google");let photo=show&&google?(m.avatar_url||m.picture||(user?.identities||[]).find(x=>x.provider==="google")?.identity_data?.avatar_url||""):"",src="";try{const u=new URL(photo);if(u.protocol==="https:"&&/(^|\\.)googleusercontent\\.com$/i.test(u.hostname))src=u.href;}catch{}const id=Number(m.avatar_id);avatar.innerHTML=!show&&id>=1&&id<=12?'<img class="preset-human-avatar" src="'+new URL("./avatar"+id+".png",document.baseURI).href+'" alt="">':src?'<img src="'+esc(src)+'" alt="">':esc(label.charAt(0).toUpperCase()||"R");if(name)name.textContent=label;};
 const applyNoteDesign=()=>{renderStudioPresetStyles();renderStudioChoices();const wrap=editor.parentElement;wrap.className="knowledge-editor-wrap banner-"+noteBanner;editor.className="knowledge-editor text-"+noteStyle;composer.querySelectorAll("[data-note-category]").forEach(b=>b.classList.toggle("active",b.dataset.noteCategory===noteCategory));const labels={poetry:"Poetry",lyrics:"Song Lyrics",book:"E-Book",insight:"E-Book"};const label=$id("knowledgeCategoryLabel");if(label)label.textContent=labels[noteCategory]||"Poetry";};
 const noteMeta=html=>{const d=new DOMParser().parseFromString(String(html||""),"text/html"),w=d.querySelector(".knowledge-note-content");return{category:w?.dataset.category||"poetry",banner:w?.dataset.banner||"p1",style:w?.dataset.textStyle||"pt1",body:w?.innerHTML||String(html||"")};};
 const closeNotePanel=()=>{const sheet=$id("knowledgeOptionsSheet"),backdrop=$id("knowledgeOptionsBackdrop");if(sheet)sheet.hidden=true;if(backdrop)backdrop.hidden=true;composer.querySelectorAll("[data-open-note-panel]").forEach(b=>b.setAttribute("aria-expanded","false"));};const openNotePanel=panel=>{const sheet=$id("knowledgeOptionsSheet"),backdrop=$id("knowledgeOptionsBackdrop");if(!sheet||!backdrop)return;composer.querySelectorAll("[data-note-panel]").forEach(p=>p.hidden=p.dataset.notePanel!==panel);$id("knowledgeOptionsTitle").textContent=({category:"Note category",banner:"Choose card banner",style:"Text style"})[panel]||"Customize note";sheet.hidden=false;backdrop.hidden=false;composer.querySelectorAll("[data-open-note-panel]").forEach(b=>b.setAttribute("aria-expanded",String(b.dataset.openNotePanel===panel)));};const setComposer=open=>{composer.hidden=!open;document.body.classList.toggle("knowledge-composer-open",open);closeNotePanel();if(open){composer.setAttribute("aria-modal","true");composer.setAttribute("role","dialog");$id("knowledgeComposerTitle").textContent=editingId?"Edit your note":"Create a Styled Note";$id("knowledgePublishBtn").textContent=editingId?"Save →":"Publish →";applyNoteDesign();requestAnimationFrame(()=>editor.focus());}else{composer.removeAttribute("aria-modal");composer.removeAttribute("role");editingId=null;editor.innerHTML="";noteCategory="poetry";noteBanner="p1";noteStyle="pt1";applyNoteDesign();$id("knowledgeComposerTitle").textContent="Create a Styled Note";$id("knowledgePublishBtn").textContent="Publish →";}};
 async function refreshUser(){client=clientOf();if(!client)throw new Error("Authentication service is unavailable. Refresh and try again.");const{data,error}=await client.auth.getSession();if(error)throw error;user=data?.session?.user||null;renderCommunityComposerProfile();}
 const checking=$id("knowledgeChecking"),issueBox=$id("knowledgePostIssue");
 const communityIssuePatterns=[
  /https?:\/\/[^\s<]+|www\.[^\s<]+|\b[\w-]+\.(?:com|in|net|org|co|io|me|biz|info|app|dev)\b/i,
  /(?:\+?91[\s-]*)?[6-9]\d(?:[\s-]*\d){8}/,
  /\b(?:fuck(?:ing)?|motherfucker|shit|bullshit|bitch(?:es)?|asshole|bastard|dickhead|whore|slut|cunt|madarchod|behenchod|bhosdike|chutiya|gandu|gaand|harami|randi|kamina|kamini)\b/i,
  /(?:^|[\s\p{P}])(मादरचोद|बहनचोद|भोसड़ी|चूतिया|गांडू|हरामी|रंडी|कमीना|कमीनी)(?=$|[\s\p{P}])/u,
  /(?:send|share|give|tell)\s+(?:me\s+)?(?:your\s+)?(?:otp|upi\s*pin|password|bank\s+details)|double\s+your\s+money|guaranteed\s+returns?|click\s+here\s+to\s+claim|claim\s+your\s+prize|pay\s+registration\s+fee\s+to\s+win/i
 ];
 const detectCommunityIssue=text=>{for(const pattern of communityIssuePatterns){const match=String(text||"").match(pattern);if(match)return{term:String(match[0]).trim()};}return null;};
 const clearIssueHighlight=()=>{editor.querySelectorAll(".knowledge-flagged-term").forEach(mark=>mark.replaceWith(document.createTextNode(mark.textContent||"")));editor.normalize();};
 const highlightIssue=term=>{clearIssueHighlight();if(!term)return;const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode())){const index=(node.nodeValue||"").toLowerCase().indexOf(term.toLowerCase());if(index<0)continue;const range=document.createRange();range.setStart(node,index);range.setEnd(node,index+term.length);const mark=document.createElement("mark");mark.className="knowledge-flagged-term";try{range.surroundContents(mark);}catch{}break;}};
 const showPostIssue=term=>{issueBox.replaceChildren();const label=document.createTextNode("Your post contains a blocked term: ");const strong=document.createElement("strong");strong.textContent=term||"flagged content";issueBox.append(label,strong);issueBox.hidden=false;highlightIssue(term);};
 editor.addEventListener("input",()=>{clearIssueHighlight();issueBox.hidden=true;});


 async function loadFeed(reset=true){
  if(loading)return;loading=true;pageSize=(filter==="trending"||filter==="poetry"||filter==="books")?50:10;if(reset){offset=0;hasMore=true;cache=[];list.setAttribute("aria-busy","true");list.innerHTML='<div class="knowledge-loading-state" role="status" aria-live="polite"><span class="knowledge-loading-spinner" aria-hidden="true"></span><strong>Loading, please wait...</strong></div>';}
  status.textContent="";$id("knowledgeLoadMore").hidden=true;
  try{
   await refreshUser();let query=client.from("knowledge_posts").select("id,author_id,author_name,content_html,content_text,created_at,updated_at,moderation_hidden").eq("moderation_hidden",false).order("created_at",{ascending:false}).range(offset,offset+pageSize-1);
   if(filter==="mine"){if(!user){list.innerHTML="";list.removeAttribute("aria-busy");$id("knowledgeEmpty").hidden=false;status.textContent="Log in to view your posts.";return;}query=query.eq("author_id",user.id);}
   const{data:posts,error}=await Promise.race([query,new Promise((_,reject)=>setTimeout(()=>reject(new Error("Community request timed out. Please retry.")),12000))]);if(error)throw error;const fetched=posts||[];hasMore=fetched.length===pageSize;offset+=fetched.length;let rows=fetched;if(filter==="poetry")rows=rows.filter(p=>["poetry","lyrics"].includes(noteMeta(p.content_html).category));if(filter==="books")rows=rows.filter(p=>noteMeta(p.content_html).category==="book");cache=cache.concat(rows);
   if(!rows.length&&!cache.length){list.innerHTML="";list.removeAttribute("aria-busy");$id("knowledgeEmpty").hidden=false;status.textContent="0 posts";return;}
   $id("knowledgeEmpty").hidden=cache.length>0;const ids=rows.map(p=>p.id),comments=[],likes=[],replies=[];
   if(ids.length){const[cr,lr]=await Promise.all([client.from("knowledge_post_comments").select("id,post_id,author_id,author_name,body,created_at").in("post_id",ids).order("created_at",{ascending:true}),client.from("knowledge_post_likes").select("post_id,user_id").in("post_id",ids)]);if(cr.error)throw cr.error;if(lr.error)throw lr.error;comments.push(...(cr.data||[]));likes.push(...(lr.data||[]));const cids=comments.map(c=>c.id);if(cids.length){const rr=await client.from("knowledge_author_replies").select("id,comment_id,post_id,author_id,body,created_at").in("comment_id",cids);if(rr.error)throw rr.error;replies.push(...(rr.data||[]));}}
   const profileIds=[...new Set([...rows.map(p=>p.author_id),...comments.map(c=>c.author_id),...replies.map(r=>r.author_id)].filter(Boolean))];let profiles=[];if(profileIds.length){const pr=await client.from("knowledge_public_profiles").select("user_id,display_name,avatar_url,show_google_avatar,avatar_id").in("user_id",profileIds);if(pr.error)throw pr.error;profiles=pr.data||[];}const profileMap=new Map(profiles.map(p=>[p.user_id,p]));const publicName=(id,fallback)=>profileMap.get(id)?.display_name||fallback||"Reader";const publicAvatar=(id,name,small)=>{const p=profileMap.get(id)||{};return communityAvatarMarkup(name||p.display_name||"R",p.avatar_url,p.show_google_avatar!==false,!!small,p.avatar_id||null);};
   if(filter==="trending")rows.sort((a,b)=>likes.filter(x=>x.post_id===b.id).length-likes.filter(x=>x.post_id===a.id).length);
   if(reset)list.innerHTML="";list.removeAttribute("aria-busy");const byPost=new Map(),replyMap=new Map();comments.forEach(c=>{if(!byPost.has(c.post_id))byPost.set(c.post_id,[]);byPost.get(c.post_id).push(c);});replies.forEach(r=>replyMap.set(r.comment_id,r));
   rows.forEach(p=>{const postComments=byPost.get(p.id)||[],likeCount=likes.filter(l=>l.post_id===p.id).length,liked=!!user&&likes.some(l=>l.post_id===p.id&&l.user_id===user.id),own=user?.id===p.author_id;
    const menu=own?'<details class="knowledge-post-menu"><summary aria-label="Post options">⋮</summary><div class="knowledge-post-menu-actions"><button type="button" data-post-edit="'+p.id+'">Edit</button><button type="button" data-post-delete="'+p.id+'">Delete</button></div></details>':'';
    const commentHtml=postComments.map(c=>{const reply=replyMap.get(c.id),canReply=own&&!reply,canDelete=!!user&&(user.id===c.author_id||(user.app_metadata?.role==="admin"&&user.app_metadata?.owner==="true")),commentName=publicName(c.author_id,c.author_name),replyName=publicName(reply?.author_id,p.author_name);return '<article class="knowledge-comment" data-comment-id="'+esc(c.id)+'" data-comment-owner="'+(canDelete?"true":"false")+'"><div class="knowledge-comment-head">'+publicAvatar(c.author_id,commentName,true)+'<div><strong>'+esc(commentName)+'</strong><time>'+esc(formatDate(c.created_at))+'</time></div></div><p>'+esc(c.body)+'</p>'+(reply?'<div class="knowledge-author-reply"><div class="knowledge-comment-head">'+publicAvatar(p.author_id,replyName,true)+'<div><strong>'+esc(replyName)+'</strong><span class="knowledge-author-badge">AUTHOR</span></div></div><p>'+esc(reply.body)+'</p></div>':(canReply?'<form class="knowledge-reply-form" data-reply-form="'+c.id+'"><textarea name="reply" rows="1" required placeholder="Reply as the post author…"></textarea><button type="submit">Reply</button></form>':''))+'</article>';}).join("");
    const authorName=publicName(p.author_id,p.author_name),note=noteMeta(p.content_html);let savedIds=[];try{savedIds=JSON.parse(localStorage.getItem("ebook_community_saved_notes_v1")||"[]");}catch{}const isSaved=Array.isArray(savedIds)&&savedIds.includes(p.id);const card='<article class="knowledge-post-card" data-post-card="'+p.id+'"><header class="knowledge-post-head"><div class="knowledge-author">'+publicAvatar(p.author_id,authorName,false)+'<div><strong>'+esc(authorName)+'</strong><small>'+esc(formatDate(p.created_at))+(p.updated_at&&Math.abs(new Date(p.updated_at)-new Date(p.created_at))>2000?' · Edited':'')+'</small></div></div>'+menu+'</header><div class="knowledge-post-body"><span class="knowledge-note-category">'+({poetry:"POETRY",lyrics:"SONG LYRICS",book:"BOOK NOTE",insight:"STUDY INSIGHT"}[note.category]||"CREATIVE NOTE")+'</span>'+safeHtml(p.content_html)+'</div><div class="knowledge-post-meta"><button type="button" class="knowledge-like-btn '+(liked?'liked':'')+'" data-post-like="'+p.id+'" aria-pressed="'+liked+'"><svg viewBox="0 0 24 24"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zm0 0 5-8c2 0 3 2 2 4l-1 4h6a2 2 0 0 1 2 2l-1 7a2 2 0 0 1-2 2H7"/></svg><span>'+likeCount+'</span></button><button type="button" class="knowledge-comments-toggle" data-comments-toggle="'+p.id+'" aria-expanded="false" aria-controls="knowledge-comments-'+p.id+'">▾ Comments <span>'+postComments.length+'</span></button><button type="button" class="knowledge-save-btn" data-post-save="'+p.id+'" aria-pressed="'+isSaved+'">'+(isSaved?"★ Saved":"☆ Save")+'</button></div><section class="knowledge-comments" id="knowledge-comments-'+p.id+'" hidden><h4>Comments <span>'+postComments.length+'</span></h4><div class="knowledge-comment-list">'+commentHtml+'</div></section><button type="button" class="knowledge-comment-trigger" data-comment-trigger="'+p.id+'">Write a comment…</button></article>';list.insertAdjacentHTML("beforeend",card);
   });
   status.textContent=cache.length+" post"+(cache.length===1?"":"s");list.removeAttribute("aria-busy");$id("knowledgeLoadMore").hidden=!hasMore;
  }catch(error){console.error("Knowledge Feed load failed:",error);list.removeAttribute("aria-busy");status.textContent="Could not load feed";if(reset)list.innerHTML='<div class="knowledge-loading-error">Community could not be loaded. Please try again.</div>';toast("Knowledge Feed: "+(error?.message||"Please try again."),"error");}finally{loading=false;}
 }
 async function publish(event){event.preventDefault();let isEdit=!!editingId;const button=$id("knowledgePublishBtn");try{await refreshUser();if(!user){openLogin();return;}clearIssueHighlight();issueBox.hidden=true;const raw=editor.innerText||editor.textContent||"",plain=plainFrom(safeHtml(editor.innerHTML));if(!plain){toast("Please write something before publishing.","error");return;}button.disabled=true;button.textContent="Checking…";checking.hidden=false;await new Promise(resolve=>setTimeout(resolve,2000));const issue=detectCommunityIssue(raw);checking.hidden=true;if(issue){showPostIssue(issue.term);button.disabled=false;button.textContent=isEdit?"Save changes →":"Publish →";return;}const clean=safeHtml('<div class="knowledge-note-content" data-category="'+noteCategory+'" data-banner="'+noteBanner+'" data-text-style="'+noteStyle+'">'+editor.innerHTML+"</div>");const payload={author_name:getName(),content_html:clean,content_text:plain,updated_at:new Date().toISOString(),moderation_hidden:false};button.textContent="Publishing…";let result;if(isEdit)result=await client.from("knowledge_posts").update(payload).eq("id",editingId).eq("author_id",user.id).select("id,moderation_hidden").maybeSingle();else result=await client.from("knowledge_posts").insert({...payload,author_id:user.id}).select("id,moderation_hidden").maybeSingle();if(result.error)throw result.error;if(!result.data){showPostIssue("flagged content");return;}if(result.data.moderation_hidden){showPostIssue("flagged content");await loadFeed(true);return;}toast(isEdit?"Post updated successfully.":"Your post is published.");setComposer(false);await loadFeed(true);}catch(error){console.error(error);toast(error?.message||"Could not save post.","error");}finally{checking.hidden=true;button.disabled=false;button.textContent=editingId?"Save changes →":"Publish →";}}
 function openCommentsSheet(card,panel,form,toggle){
  if(document.querySelector(".knowledge-comments-sheet"))return;
  const panelHome=document.createElement("span");panelHome.hidden=true;panel.after(panelHome);
  let formHome=null;
  if(form){formHome=document.createElement("span");formHome.hidden=true;form.after(formHome);}
  const sheet=document.createElement("div");sheet.className="knowledge-comments-sheet";
  sheet.innerHTML='<div class="knowledge-comments-backdrop" data-sheet-close></div><section class="knowledge-comments-dialog" role="dialog" aria-modal="true" aria-label="Comments"><header class="knowledge-comments-sheet-head"><div><strong>Comments</strong><small>Join the conversation</small></div><button type="button" class="knowledge-sheet-close" aria-label="Close comments" data-sheet-close>×</button></header><div class="knowledge-comments-sheet-body"></div></section>';
  const body=sheet.querySelector(".knowledge-comments-sheet-body");panel.hidden=false;panel.querySelector("h4")?.remove();body.append(panel);if(form)body.append(form);card.append(sheet);
  toggle.setAttribute("aria-expanded","true");toggle.classList.add("is-open");toggle.firstChild.textContent="▴ Comments ";
  const input=form?.querySelector("textarea"),viewport=window.visualViewport;
  const close=()=>{if(!sheet.isConnected)return;input?.blur();panelHome.replaceWith(panel);if(form&&formHome)formHome.replaceWith(form);panel.hidden=true;toggle.setAttribute("aria-expanded","false");toggle.classList.remove("is-open");toggle.firstChild.textContent="▾ Comments ";sheet.remove();document.body.classList.remove("knowledge-comment-focus");document.documentElement.style.removeProperty("--knowledge-vv-height");};
  sheet.addEventListener("click",event=>{if(event.target.closest("[data-sheet-close]"))close();});
  const escClose=event=>{if(event.key==="Escape"&&sheet.isConnected){close();document.removeEventListener("keydown",escClose);}};document.addEventListener("keydown",escClose);
  input?.addEventListener("focus",()=>document.body.classList.add("knowledge-comment-focus"));
  input?.addEventListener("blur",()=>{if(!viewport||viewport.height>window.innerHeight*.82)document.body.classList.remove("knowledge-comment-focus");});
  const updateViewport=()=>{if(!sheet.isConnected||!viewport)return;document.documentElement.style.setProperty("--knowledge-vv-height",Math.round(viewport.height)+"px");document.body.classList.toggle("knowledge-comment-focus",document.activeElement===input||viewport.height<window.innerHeight*.82);};
  viewport?.addEventListener("resize",updateViewport);viewport?.addEventListener("scroll",updateViewport);
  const remove=sheet.remove.bind(sheet);sheet.remove=()=>{viewport?.removeEventListener("resize",updateViewport);viewport?.removeEventListener("scroll",updateViewport);document.removeEventListener("keydown",escClose);remove();};
  updateViewport();
 }
 async function openCommentInputModal(trigger){
  if(document.querySelector(".knowledge-input-modal"))return;
  await refreshUser();if(!user){openLogin();return;}
  const card=trigger.closest("[data-post-card]");if(!card)return;
  const profileResult=await client.from("knowledge_public_profiles").select("display_name,avatar_url,show_google_avatar,avatar_id").eq("user_id",user.id).maybeSingle();
  const profile=profileResult.data||{},name=profile.display_name||getName()||"Reader";
  const avatar=communityAvatarMarkup(name,profile.avatar_url,profile.show_google_avatar!==false,true,profile.avatar_id||null);
  const modal=document.createElement("div");modal.className="knowledge-input-modal";
  modal.innerHTML='<div class="knowledge-input-backdrop" data-input-close></div><section class="knowledge-input-dialog" role="dialog" aria-modal="true" aria-label="Write a comment"><form class="knowledge-comment-compose" data-comment-form="'+esc(trigger.dataset.commentTrigger)+'"><header class="knowledge-input-head"><div><strong>Add a comment</strong><small>Share your thoughts with the community</small></div><div class="knowledge-input-actions"><button type="submit" class="knowledge-send-top" aria-label="Post comment">Post <span aria-hidden="true">➤</span></button><button type="button" data-input-close aria-label="Close">×</button></div></header><div class="knowledge-compose-author">'+avatar+'<strong>'+esc(name)+'</strong></div><textarea name="comment" rows="1" maxlength="2000" required placeholder="Write your comment…"></textarea><footer><span class="knowledge-compose-hint">Up to 2000 characters</span></footer></form></section>';
  card.append(modal);
  const input=modal.querySelector("textarea"),viewport=window.visualViewport;
  const close=()=>{if(!modal.isConnected)return;input.blur();modal.remove();document.body.classList.remove("knowledge-input-focus");document.documentElement.style.removeProperty("--knowledge-input-vh");};
  modal.addEventListener("click",event=>{if(event.target.closest("[data-input-close]"))close();});
  const onKey=event=>{if(event.key==="Escape"&&modal.isConnected)close();};document.addEventListener("keydown",onKey);
  const update=()=>{if(!modal.isConnected||!viewport)return;document.documentElement.style.setProperty("--knowledge-input-vh",Math.round(viewport.height)+"px");document.body.classList.toggle("knowledge-input-focus",viewport.height<window.innerHeight*.82||document.activeElement===input);};
  input.addEventListener("focus",()=>document.body.classList.add("knowledge-input-focus"));
  input.addEventListener("blur",()=>{if(!viewport||viewport.height>window.innerHeight*.82)document.body.classList.remove("knowledge-input-focus");});
  viewport?.addEventListener("resize",update);viewport?.addEventListener("scroll",update);
  const remove=modal.remove.bind(modal);modal.remove=()=>{viewport?.removeEventListener("resize",update);viewport?.removeEventListener("scroll",update);document.removeEventListener("keydown",onKey);remove();};
  const resizeInput=()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,Math.round((viewport?.height||window.innerHeight)*.3))+"px";};input.addEventListener("input",resizeInput);modal._close=close;update();resizeInput();requestAnimationFrame(()=>input.focus());
 }
 let commentPressTimer=null,commentPressTarget=null,commentPressStart=null;
 function closeCommentDeleteMenus(except=null){document.querySelectorAll(".knowledge-comment-delete-menu").forEach(menu=>{if(menu!==except)menu.remove();});}
 function showCommentDeleteMenu(comment){if(!comment||comment.dataset.commentOwner!=="true")return;closeCommentDeleteMenus();const menu=document.createElement("div");menu.className="knowledge-comment-delete-menu";menu.innerHTML='<button type="button" data-comment-delete="'+esc(comment.dataset.commentId)+'"><span aria-hidden="true">⌫</span> Delete comment</button>';comment.append(menu);}
 async function deleteOwnComment(button){const comment=button.closest("[data-comment-id]");if(!comment||comment.dataset.commentOwner!=="true")return;const id=comment.dataset.commentId;if(!id||button.dataset.busy==="true")return;const ok=await window.EbookDialog.confirm("Delete this comment permanently?");if(!ok)return;try{await refreshUser();if(!user)return;button.dataset.busy="true";button.disabled=true;const{error}=await client.from("knowledge_post_comments").delete().eq("id",id);if(error)throw error;const postCard=comment.closest("[data-post-card]"),commentsPanel=comment.closest(".knowledge-comments"),commentList=commentsPanel?.querySelector(".knowledge-comment-list");comment.classList.add("knowledge-comment-removing");setTimeout(()=>{comment.remove();const total=commentList?.querySelectorAll(".knowledge-comment").length||0;const heading=commentsPanel?.querySelector("h4 span"),toggle=postCard?.querySelector("[data-comments-toggle] span");if(heading)heading.textContent=String(total);if(toggle)toggle.textContent=String(total);},260);closeCommentDeleteMenus();toast("✓  Comment Deleted!");}catch(error){button.disabled=false;delete button.dataset.busy;toast(error?.message||"Could not delete comment.","error");}}
 async function likePost(id,button){if(button.dataset.busy==="true")return;const countNode=button.querySelector("span"),previousCount=Number(countNode?.textContent||0),wasLiked=button.getAttribute("aria-pressed")==="true";try{await refreshUser();if(!user){openLogin();return;}button.dataset.busy="true";button.disabled=true;button.setAttribute("aria-pressed",String(!wasLiked));button.classList.toggle("liked",!wasLiked);if(countNode)countNode.textContent=String(Math.max(0,previousCount+(wasLiked?-1:1)));const result=wasLiked?await client.from("knowledge_post_likes").delete().eq("post_id",id).eq("user_id",user.id):await client.from("knowledge_post_likes").insert({post_id:id,user_id:user.id});if(result.error)throw result.error;}catch(error){button.setAttribute("aria-pressed",String(wasLiked));button.classList.toggle("liked",wasLiked);if(countNode)countNode.textContent=String(previousCount);toast(error?.message||"Could not update like.","error");}finally{button.disabled=false;delete button.dataset.busy;}}
 list.addEventListener("click",async event=>{const deleteCommentButton=event.target.closest("[data-comment-delete]");if(deleteCommentButton){await deleteOwnComment(deleteCommentButton);return;}if(!event.target.closest(".knowledge-comment-delete-menu"))closeCommentDeleteMenus();const commentTrigger=event.target.closest("[data-comment-trigger]");if(commentTrigger){await openCommentInputModal(commentTrigger);return;}const toggle=event.target.closest("[data-comments-toggle]");if(toggle){const panel=$id("knowledge-comments-"+toggle.dataset.commentsToggle),card=toggle.closest("[data-post-card]"),form=card?.querySelector("[data-comment-form]");if(panel&&card)openCommentsSheet(card,panel,form,toggle);return;}const like=event.target.closest("[data-post-like]");if(like){await likePost(like.dataset.postLike,like);return;}const edit=event.target.closest("[data-post-edit]");if(edit){await refreshUser();const post=cache.find(p=>p.id===edit.dataset.postEdit);if(!post||post.author_id!==user?.id)return;editingId=post.id;const meta=noteMeta(post.content_html);noteCategory=meta.category;noteBanner=meta.banner;noteStyle=meta.style;const allowedGroup=studioPresets();if(!allowedGroup.banners.some(x=>x[0]===noteBanner))noteBanner=allowedGroup.banners[0][0];if(!allowedGroup.textStyles.some(x=>x[0]===noteStyle))noteStyle=allowedGroup.textStyles[0][0];editor.innerHTML=safeHtml(meta.body);applyNoteDesign();$id("knowledgeComposerTitle").textContent="Edit your note";$id("knowledgePublishBtn").textContent="Save changes →";setComposer(true);return;}const del=event.target.closest("[data-post-delete]");if(del){if(!confirm("Delete this post and its comments and likes?"))return;try{await refreshUser();const{error}=await client.from("knowledge_posts").delete().eq("id",del.dataset.postDelete).eq("author_id",user.id);if(error)throw error;toast("Post deleted.");await loadFeed(true);}catch(error){toast(error?.message||"Could not delete post.","error");}}});
 list.addEventListener("pointerdown",event=>{const comment=event.target.closest(".knowledge-comment[data-comment-owner='true']");if(!comment||event.target.closest("button,a,textarea,input,form"))return;commentPressTarget=comment;commentPressStart={x:event.clientX,y:event.clientY};clearTimeout(commentPressTimer);commentPressTimer=setTimeout(()=>{if(comment.isConnected){showCommentDeleteMenu(comment);comment.dataset.longPressed="true";}},520);});
 list.addEventListener("pointermove",event=>{if(!commentPressStart)return;if(Math.hypot(event.clientX-commentPressStart.x,event.clientY-commentPressStart.y)>12){clearTimeout(commentPressTimer);commentPressTimer=null;commentPressStart=null;commentPressTarget=null;}});
 ["pointerup","pointercancel","pointerleave"].forEach(type=>list.addEventListener(type,()=>{clearTimeout(commentPressTimer);commentPressTimer=null;commentPressStart=null;commentPressTarget=null;}));
 list.addEventListener("contextmenu",event=>{const comment=event.target.closest(".knowledge-comment[data-comment-owner='true']");if(comment){event.preventDefault();showCommentDeleteMenu(comment);}});
 list.addEventListener("submit",async event=>{const commentForm=event.target.closest("[data-comment-form]"),replyForm=event.target.closest("[data-reply-form]");if(!commentForm&&!replyForm)return;event.preventDefault();const form=event.target,submitButton=form.querySelector("button[type=submit]");if(submitButton?.disabled)return;try{await refreshUser();if(!user){openLogin();return;}const body=String(new FormData(form).get(commentForm?"comment":"reply")||"").trim();if(!body)return;if(submitButton)submitButton.disabled=true;let result,postCard=form.closest("[data-post-card]");if(commentForm){result=await client.from("knowledge_post_comments").insert({post_id:commentForm.dataset.commentForm,author_id:user.id,author_name:getName(),body}).select("id,post_id,author_id,author_name,body,created_at").single();if(result.error)throw result.error;const row=result.data,profileResult=await client.from("knowledge_public_profiles").select("display_name,avatar_url,show_google_avatar,avatar_id").eq("user_id",user.id).maybeSingle();const profile=profileResult.data||{},name=profile.display_name||row.author_name||getName()||"Reader",avatar=communityAvatarMarkup(name,profile.avatar_url,profile.show_google_avatar!==false,true,profile.avatar_id||null);const commentMarkup='<article class="knowledge-comment" data-comment-id="'+esc(row.id)+'" data-comment-owner="true"><div class="knowledge-comment-head">'+avatar+'<div><strong>'+esc(name)+'</strong><time>'+esc(formatDate(row.created_at))+"</time></div></div><p>"+esc(row.body)+"</p></article>";const commentsPanel=$id("knowledge-comments-"+row.post_id),commentList=commentsPanel?.querySelector(".knowledge-comment-list");if(commentList)commentList.insertAdjacentHTML("beforeend",commentMarkup);if(commentsPanel){commentsPanel.hidden=false;const toggle=postCard?.querySelector("[data-comments-toggle]");if(toggle){toggle.setAttribute("aria-expanded","true");toggle.classList.add("is-open");toggle.firstChild.textContent="▴ Comments ";}const total=commentList?.querySelectorAll(".knowledge-comment").length||0;const heading=commentsPanel.querySelector("h4 span");if(heading)heading.textContent=String(total);if(toggle?.querySelector("span"))toggle.querySelector("span").textContent=String(total);}form.reset();const inputModal=form.closest(".knowledge-input-modal");if(inputModal?._close)inputModal._close();toast("✓  Comment Posted!");}else{const commentId=replyForm.dataset.replyForm,postId=postCard?.dataset.postCard;result=await client.from("knowledge_author_replies").insert({comment_id:commentId,post_id:postId,author_id:user.id,body}).select("id,comment_id,post_id,author_id,body,created_at").single();if(result.error)throw result.error;const profileResult=await client.from("knowledge_public_profiles").select("display_name,avatar_url,show_google_avatar,avatar_id").eq("user_id",user.id).maybeSingle(),profile=profileResult.data||{},name=profile.display_name||getName()||"Reader",avatar=communityAvatarMarkup(name,profile.avatar_url,profile.show_google_avatar!==false,true,profile.avatar_id||null);const replyMarkup='<div class="knowledge-author-reply"><div class="knowledge-comment-head">'+avatar+'<div><strong>'+esc(name)+'</strong><span class="knowledge-author-badge">AUTHOR</span></div></div><p>'+esc(result.data.body)+'</p></div>';replyForm.closest(".knowledge-comment")?.insertAdjacentHTML("beforeend",replyMarkup);form.remove();toast("Author reply added.");}}catch(error){toast(error?.message||"Could not submit comment.","error");}finally{if(submitButton&&submitButton.isConnected)submitButton.disabled=false;}});
 const openKnowledgeComposer=async()=>{try{await refreshUser();if(!user){openLogin();return;}editingId=null;noteCategory="poetry";noteBanner="p1";noteStyle="pt1";applyNoteDesign();setComposer(true);}catch(e){toast(e.message,"error");}};root.querySelector("#knowledgeShareStart").addEventListener("click",openKnowledgeComposer);$id("knowledgeNavCreateBtn")?.addEventListener("click",event=>{event.preventDefault();openKnowledgeComposer();});
 $id("knowledgeWriteBtn")?.addEventListener("click",async()=>{try{await refreshUser();if(!user){openLogin();return;}editingId=null;setComposer(true);}catch(e){toast(e.message,"error");}});
 $id("knowledgeComposerClose").addEventListener("click",()=>setComposer(false));$id("knowledgeOptionsClose")?.addEventListener("click",closeNotePanel);$id("knowledgeOptionsBackdrop")?.addEventListener("click",closeNotePanel);composer.querySelectorAll("[data-open-note-panel]").forEach(b=>b.addEventListener("click",()=>openNotePanel(b.dataset.openNotePanel)));document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!composer.hidden){if(!$id("knowledgeOptionsSheet")?.hidden)closeNotePanel();else setComposer(false);}});composer.addEventListener("submit",publish);
 composer.querySelector(".knowledge-format-toolbar").addEventListener("click",event=>{const button=event.target.closest("[data-format]");if(!button)return;editor.focus();const f=button.dataset.format;if(f==="bold"||f==="italic")document.execCommand(f,false,null);else if(f==="ul")document.execCommand("insertUnorderedList",false,null);else if(f==="justifyCenter"||f==="justifyLeft")document.execCommand(f,false,null);else document.execCommand("formatBlock",false,f==="h2"?"H2":"P");});
 composer.querySelectorAll("[data-note-category]").forEach(b=>b.addEventListener("click",()=>{noteCategory=b.dataset.noteCategory;const group=studioPresets();noteBanner=group.banners[0][0];noteStyle=group.textStyles[0][0];applyNoteDesign();closeNotePanel();}));
 composer.addEventListener("click",event=>{const b=event.target.closest("[data-note-banner]");if(!b)return;noteBanner=b.dataset.noteBanner;applyNoteDesign();closeNotePanel();});
 composer.addEventListener("click",event=>{const b=event.target.closest("[data-note-style]");if(!b)return;noteStyle=b.dataset.noteStyle;applyNoteDesign();closeNotePanel();});
 list.addEventListener("click",event=>{const save=event.target.closest("[data-post-save]");if(!save)return;let saved=[];try{saved=JSON.parse(localStorage.getItem("ebook_community_saved_notes_v1")||"[]");}catch{}if(!Array.isArray(saved))saved=[];const id=save.dataset.postSave,exists=saved.includes(id);saved=exists?saved.filter(x=>x!==id):[...saved,id];localStorage.setItem("ebook_community_saved_notes_v1",JSON.stringify(saved));save.setAttribute("aria-pressed",String(!exists));save.textContent=exists?"☆ Save":"★ Saved";});
 $id("knowledgeRefreshBtn").addEventListener("click",()=>loadFeed(true));$id("knowledgeLoadMore").addEventListener("click",()=>loadFeed(false));
 root.querySelectorAll("[data-knowledge-filter]").forEach(button=>button.addEventListener("click",()=>{filter=button.dataset.knowledgeFilter;root.querySelectorAll("[data-knowledge-filter]").forEach(b=>b.classList.toggle("active",b===button));loadFeed(true);}));
 clientOf()?.auth.onAuthStateChange(()=>loadFeed(true));loadFeed(true);
})();

(function(){
 const el=id=>document.getElementById(id);
 const esc=value=>String(value==null?"":value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const tokenText=value=>"ET "+Number(value||0).toFixed(2);
 let busy=false,storeBusy=false,tokenBalance=0,ownedBookIds=new Set();
 function setAffiliateTab(name){
  const history=name==="history";
  const rTab=el("affiliateReferralsTab"),hTab=el("affiliateHistoryTab"),rPanel=el("affiliateReferralsPanel"),hPanel=el("affiliateHistoryPanel");
  if(!rTab||!hTab||!rPanel||!hPanel)return;
  rTab.classList.toggle("active",!history);hTab.classList.toggle("active",history);
  rTab.setAttribute("aria-selected",String(!history));hTab.setAttribute("aria-selected",String(history));
  rPanel.hidden=history;hPanel.hidden=!history;
 }
 function affiliateBookMarkup(book){
  const owned=ownedBookIds.has(String(book.id)),sold=!!book.soldOut;
  const canAfford=tokenBalance+0.0001>=Number(book.price||0);
  const unavailable=owned||sold||!canAfford;
  const label=owned?"Already Unlocked":sold?"Sold Out":!canAfford?"Need "+tokenText(Math.max(0,Number(book.price||0)-tokenBalance)):"Redeem · "+tokenText(book.price);
  const cover=book.coverImage?'<img src="'+esc(book.coverImage)+'" alt="'+esc(book.title)+' cover" loading="lazy">':'<span class="affiliate-cover-placeholder">E</span>';
  return '<article class="affiliate-redeem-book"><div class="affiliate-redeem-cover">'+cover+'</div><div class="affiliate-redeem-info"><small>'+esc(book.category||"EBOOK LEARN")+' · '+esc(book.languageLabel||book.language||"")+'</small><strong>'+esc(book.title)+'</strong><span>By '+esc(book.author||"EBOOK LEARN")+'</span><div class="affiliate-redeem-price"><b>'+tokenText(book.price)+'</b><button type="button" data-affiliate-redeem="'+esc(book.id)+'" '+(unavailable?'disabled':'')+'>'+label+'</button></div></div></article>';
 }
 async function loadRedeemStore(){
  const host=el("affiliateRedeemStore");if(!host||storeBusy)return;storeBusy=true;
  host.innerHTML='<p class="affiliate-empty">Loading eligible books…</p>';
  try{
   const client=getAnnotationClient(),user=await currentAuthUser();
   if(!client||!user)throw new Error("Please sign in to redeem books.");
   await loadMarketplaceBooks();
   const [platformResult,sellerResult,ownedResult,balanceResult]=await Promise.all([
    client.from("ebook_platform_books").select("book_id,title,price").eq("active",true).order("title"),
    client.from("ebook_seller_books").select("id,title,author_name,category,language,price,cover_path,status").eq("status","approved").order("published_at",{ascending:false}).limit(100),
    client.from("ebook_book_entitlements").select("book_id,status,expires_at").eq("user_id",user.id).eq("status","active"),
    client.rpc("ebook_available_tokens",{p_user_id:user.id})
   ]);
   if(platformResult.error)throw platformResult.error;if(sellerResult.error)throw sellerResult.error;if(ownedResult.error)throw ownedResult.error;if(balanceResult.error)throw balanceResult.error;
   tokenBalance=Number(balanceResult.data||0);
   ownedBookIds=new Set((ownedResult.data||[]).filter(x=>!x.expires_at||new Date(x.expires_at)>new Date()).map(x=>String(x.book_id)));
   const catalog=new Map(books.filter(b=>!b.sellerBook).map(b=>[String(b.id),b]));
   const platform=(platformResult.data||[]).map(row=>({...catalog.get(String(row.book_id)),id:String(row.book_id),title:row.title,price:Number(row.price),sellerBook:false,soldOut:false}));
   const sellerRows=(sellerResult.data||[]).map(row=>{
    const found=books.find(b=>b.sellerBook&&String(b.id)===String(row.id));
    const cover=found?.coverImage||(row.cover_path?client.storage.from("ebook-seller-covers").getPublicUrl(row.cover_path).data.publicUrl:"");
    return {...(found||{}),id:String(row.id),title:row.title,author:row.author_name,category:row.category,language:row.language||"English",languageLabel:row.language||"English",price:Number(row.price),coverImage:cover,sellerBook:true,soldOut:false};
   });
   const all=[...platform,...sellerRows];
   el("affiliateStoreBalance").textContent=tokenText(tokenBalance);
   el("affiliateRedeemStore").innerHTML=all.length?all.map(affiliateBookMarkup).join(""):'<p class="affiliate-empty">No books are currently available for token redemption. Please check back later.</p>';
  }catch(error){console.error("Token Redeem Store load failed:",error);host.innerHTML='<p class="affiliate-empty">'+esc(error.message||"Could not load token store.")+'</p>';}
  finally{storeBusy=false;}
 }
 async function redeemBook(bookId,button){
  if(button.disabled||button.dataset.busy==="true")return;
  const book=books.find(item=>String(item.id)===String(bookId))||null;
  const price=Number(button.closest(".affiliate-redeem-book")?.querySelector(".affiliate-redeem-price b")?.textContent?.replace(/[^\d.]/g,"")||0);
  if(!bookId||!Number.isFinite(price)||price<=0){notify("Book details are unavailable. Refresh the store.","error");return;}
  const user=await currentAuthUser().catch(()=>null),client=getAnnotationClient();
  if(!user||!client){notify("Please sign in to redeem a book.","error");return;}
  if(tokenBalance+0.0001<price){notify("Your available Earning Token balance is not enough.","error");return;}
  if(!await window.EbookDialog.confirm("Redeem this book for "+tokenText(price)+"? The tokens will be used and the book will be added to your library."))return;
  button.dataset.busy="true";button.disabled=true;button.textContent="Unlocking…";
  try{
   const args={p_book_id:String(bookId),p_token_amount:price,p_payer_name:null,p_utr:null,p_transaction_at:null,p_receiver_name:"EBOOK LEARN Token Store",p_screenshot_path:null,p_ocr_text:"",p_ocr_match:false,p_upi_app:"TOKEN_WALLET",p_receiver_upi_id:"",p_sender_upi_id:null,p_ocr_confidence:0,p_verification_details:{checkout_source:"affiliate_token_redeem_store"}};
   const {data,error}=await client.rpc("ebook_create_token_checkout",args);if(error)throw error;
   if(data?.status!=="verified")throw new Error("Redemption was not confirmed. Please check your Purchase History.");
   notify("Book unlocked successfully with Earning Tokens.");
   await Promise.all([refreshMyPurchases(),loadAffiliate()]);
  }catch(error){console.error("Affiliate token redemption failed:",error);notify(error.message||"Book redemption failed. Please try again.","error");button.disabled=false;button.textContent="Redeem · "+tokenText(price);}
  finally{delete button.dataset.busy;}
 }
 async function loadAffiliate(){
  if(busy)return;busy=true;
  try{
   const client=getAnnotationClient(),user=await currentAuthUser();
   if(!client||!user)throw new Error("Please sign in to view your Affiliate dashboard.");
   const result=await client.rpc("ebook_get_affiliate_summary");if(result.error)throw result.error;
   const data=result.data||{},code=String(data.referral_code||"");
   let sellerActive=false;try{const sellerResult=await client.from("ebook_seller_profiles").select("id,status").eq("user_id",user.id).maybeSingle();if(sellerResult.error)throw sellerResult.error;sellerActive=!!sellerResult.data&&sellerResult.data.status==="active";}catch(sellerCheckError){console.warn("Seller account status could not be checked:",sellerCheckError);}
   const accountStatus=el("affiliateAccountStatus");if(accountStatus)accountStatus.textContent=sellerActive?"Seller Account Active":"Reader Affiliate Account";const affiliateSection=el("affiliateSection");if(affiliateSection)affiliateSection.classList.toggle("affiliate-seller-view",sellerActive);const rewardNotice=el("affiliateRewardNotice");if(rewardNotice)rewardNotice.textContent=sellerActive?"Your 10% affiliate commission can be redeemed for eligible books here. Any unused commission is also included in your Seller Dashboard Wallet and can be withdrawn to your linked bank account.":"Your 10% Earning Token rewards can be redeemed for eligible EBOOK LEARN books. Cash withdrawal is not available without an active Seller Account.";const affiliateFootnote=el("affiliateSection")?.querySelector(".affiliate-footnote");if(affiliateFootnote)affiliateFootnote.textContent=sellerActive?"Active sellers can redeem eligible books here. Remaining affiliate commission is included in the Seller Wallet for bank withdrawal.":"Affiliate rewards are platform credits, not cash. They cannot be withdrawn or transferred and can be redeemed for eligible EBOOK LEARN books.";if(!code)throw new Error("Your Affiliate ID is not ready yet. Please refresh in a moment.");
   const link=new URL(window.location.pathname,window.location.origin);link.search="";link.hash="";link.searchParams.set("ref",code);
   el("affiliateCodeDisplay").textContent=code;el("affiliateLinkInput").value=link.toString();
   el("affiliateReferralCount").textContent=String(data.referral_count||0);el("affiliateClickCount").textContent=String(data.click_count||0);const displayedRewardBalance=sellerActive?moneyINR(data.token_balance):tokenText(data.token_balance);el("affiliateTokenBalance").textContent=displayedRewardBalance;if(el("affiliateRewardBalance"))el("affiliateRewardBalance").textContent=displayedRewardBalance;
   const referrals=Array.isArray(data.referrals)?data.referrals:[];
   el("affiliateReferralListCount").textContent=String(referrals.length);
   el("affiliateReferralList").innerHTML=referrals.length?referrals.map(row=>'<div class="affiliate-history-row"><div><strong>'+esc(row.name||"Reader")+'</strong><small>Joined '+esc(row.joined_at?new Date(row.joined_at).toLocaleDateString():"—")+'</small></div><span class="affiliate-joined-pill">Joined</span></div>').join(""):'<p class="affiliate-empty">No referred readers yet. Share your link to get started.</p>';
   const ledger=Array.isArray(data.ledger)?data.ledger:[];
   el("affiliateLedgerList").innerHTML=ledger.length?ledger.map(row=>{const credit=row.entry_type==="credit";return '<div class="affiliate-history-row"><div><strong>'+esc(row.reason||"Token activity")+'</strong><small>'+esc(row.created_at?new Date(row.created_at).toLocaleString():"—")+'</small></div><span class="affiliate-token-'+(credit?"credit":"debit")+'">'+(credit?"+":"−")+tokenText(row.amount)+'</span></div>';}).join(""):'<p class="affiliate-empty">Your token transactions will appear here.</p>';
   tokenBalance=Number(data.token_balance||0);el("affiliateStoreBalance").textContent=tokenText(tokenBalance);
   await loadRedeemStore();
  }catch(error){
   console.error("Affiliate dashboard load failed:",error);
   if(el("affiliateReferralList"))el("affiliateReferralList").innerHTML='<p class="affiliate-empty">'+esc(error.message||"Could not load Affiliate details.")+'</p>';
   if(el("affiliateLedgerList"))el("affiliateLedgerList").innerHTML='<p class="affiliate-empty">Token history is unavailable right now.</p>';
   if(el("affiliateCodeDisplay"))el("affiliateCodeDisplay").textContent="Unavailable";
  }finally{busy=false;}
 }
 async function trackAffiliateLanding(){const referralCode=new URLSearchParams(window.location.search).get("ref");if(!referralCode||!/^[A-Za-z0-9]{4,24}$/.test(referralCode))return;try{const client=getAnnotationClient();if(!client)return;let visitorKey=localStorage.getItem("ebook-affiliate-visitor-key");if(!visitorKey){visitorKey=window.crypto?.randomUUID?.()||("v"+Date.now().toString(36)+Math.random().toString(36).slice(2));localStorage.setItem("ebook-affiliate-visitor-key",visitorKey);}const {error}=await client.rpc("ebook_track_affiliate_click",{p_referral_code:referralCode,p_visitor_key:visitorKey});if(error)console.warn("Affiliate click could not be recorded:",error.message);}catch(error){console.warn("Affiliate click tracking unavailable:",error);}}trackAffiliateLanding();window.loadEbookAffiliateDashboard=loadAffiliate;
 window.addEventListener("ebook:affiliate-open",loadAffiliate);
 document.addEventListener("click",async event=>{
  const tab=event.target.closest("[data-affiliate-tab]");if(tab){setAffiliateTab(tab.dataset.affiliateTab);return;}
  const redeem=event.target.closest("[data-affiliate-redeem]");if(redeem){await redeemBook(redeem.dataset.affiliateRedeem,redeem);return;}
  const refresh=event.target.closest("#affiliateRefreshIcon");if(refresh){refresh.classList.add("is-refreshing");await loadAffiliate();refresh.classList.remove("is-refreshing");return;}
  const jump=event.target.closest("#affiliateJumpToRedeem");if(jump){el("affiliateRedeemSection")?.scrollIntoView({behavior:"smooth",block:"start"});return;}const button=event.target.closest("#affiliateCopyCode,#affiliateCopyLink,#affiliateShareButton");if(!button)return;
  const code=el("affiliateCodeDisplay")?.textContent,url=el("affiliateLinkInput")?.value;
  if(!url||!code||code==="Loading…"||code==="Unavailable"){notify("Affiliate link is not ready yet. Please wait and try again.","error");return;}
  if(button.id==="affiliateShareButton"&&navigator.share){try{await navigator.share({title:"Join EBOOK LEARN",text:"Sign up on EBOOK LEARN using my Affiliate Link:",url});}catch(error){if(error.name!=="AbortError")notify("Share could not be opened. Copy the link instead.","error");}return;}
  try{await navigator.clipboard.writeText(button.id==="affiliateCopyCode"?code:url);notify(button.id==="affiliateCopyCode"?"Affiliate ID copied.":"Affiliate link copied.");}
  catch(error){const input=el("affiliateLinkInput");input.focus();input.select();notify("Select and copy the link manually.","error");}
 });
 setAffiliateTab("referrals");
})();;


/* Secure, order-linked Lyrics chat UI. Access is enforced again by database RLS. */
(function(){
 const bucket="ebook-lyrics-order-chat",maxBytes=5*1024*1024;
 let activeOrder=null,chatChannel=null,refreshTimer=null;
 const safe=s=>esc(String(s??""));
 const contactText=s=>/(?:^|\D)(?:\+?91[\s.-]?)?[6-9]\d{9}(?:\D|$)|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|https?:\/\/|www\.|wa\.me|whatsapp|telegram|t\.me|instagram|instagr\.am|facebook|fb\.com|messenger|snapchat|discord\.gg|twitter\.com|x\.com|youtube\.com|tiktok\.com|call me|phone number|mobile number|(^|[\s])@[a-z0-9_.]{2,30}|(?:[a-z0-9-]+\.)+(?:com|net|org|in|io|co|me|app|dev|xyz)(?:\/[^\s]*)?/i.test(String(s||""));
 function styles(){
  if(document.getElementById("lyricsChatStyles"))return;
  const st=document.createElement("style");st.id="lyricsChatStyles";st.textContent=`
  .lyrics-order-panel{margin:18px 0;padding:18px;border:1px solid rgba(139,92,246,.24);border-radius:18px;background:#161B2E;color:#F8FAFC}
  .lyrics-order-panel h4{margin:0 0 12px;color:#F8FAFC}.lyrics-order-panel>small{color:#CBD5E1}.lyrics-order-row{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:13px 0;border-top:1px solid rgba(148,163,184,.16)}.lyrics-order-row>div{min-width:0;flex:1}.lyrics-order-row strong,.lyrics-order-row small{display:block}.lyrics-order-row strong{color:#F8FAFC}.lyrics-order-row small{color:#AAB4C8;margin-top:4px}.lyrics-chat-open,.lyrics-chat-send,.lyrics-chat-complete,.lyrics-chat-request-btn{border:1px solid rgba(167,139,250,.28);border-radius:10px;padding:10px 14px;background:#4F46E5;color:#fff;font-weight:700}.lyrics-chat-request-btn.remove{background:#92400E;border-color:#F59E0B}
  .lyrics-chat-overlay[hidden],.lyrics-chat-compose[hidden],.lyrics-chat-closed[hidden]{display:none!important}
  .lyrics-chat-overlay{position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,.82);display:flex;align-items:center;justify-content:center;padding:14px}.lyrics-chat-box{width:min(100%,680px);height:min(88vh,760px);background:#0B0D17;color:#F8FAFC;border:1px solid rgba(139,92,246,.28);border-radius:20px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 70px #0009}.lyrics-chat-head{padding:16px 18px;border-bottom:1px solid rgba(148,163,184,.18);display:flex;gap:12px;justify-content:space-between;align-items:center;background:#161B2E}.lyrics-chat-head strong{display:block;color:#fff}.lyrics-chat-head small{color:#CBD5E1}.lyrics-chat-close{flex:none;border:1px solid rgba(148,163,184,.2);background:#0B0D17;color:#E2E8F0;border-radius:9px;padding:8px 12px}.lyrics-chat-messages{flex:1;overflow:auto;padding:16px;background:#0B0D17}.lyrics-chat-message{max-width:88%;margin:8px 0;padding:11px 13px;background:#161B2E;color:#F8FAFC;border:1px solid rgba(148,163,184,.18);border-radius:14px;overflow-wrap:anywhere}.lyrics-chat-message.mine{margin-left:auto;background:#29204A;border-color:rgba(167,139,250,.25)}.lyrics-chat-message small{display:block;color:#AAB4C8;margin-top:6px}.lyrics-chat-message a{color:#C4B5FD}.lyrics-chat-compose{padding:12px;border-top:1px solid rgba(148,163,184,.18);display:grid;gap:8px;background:#161B2E}.lyrics-chat-compose textarea,.lyrics-chat-request-details{width:100%;min-height:68px;resize:vertical;border:1px solid rgba(148,163,184,.25);background:#0B0D17;color:#F8FAFC;border-radius:11px;padding:10px}.lyrics-chat-compose textarea::placeholder,.lyrics-chat-request-details::placeholder{color:#94A3B8}.lyrics-chat-compose-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.lyrics-chat-compose input[type=file]{max-width:100%;font-size:12px;color:#CBD5E1}.lyrics-chat-note{font-size:11px;color:#AAB4C8}.lyrics-chat-closed{padding:12px;background:#302513;color:#FDE68A;font-size:13px}.lyrics-chat-requests{padding:12px;border-top:1px solid rgba(148,163,184,.18);background:#111525;max-height:32vh;overflow:auto}.lyrics-chat-requests h5{margin:0 0 8px;color:#fff}.lyrics-chat-request{padding:10px;margin:8px 0;background:#161B2E;border:1px solid rgba(139,92,246,.22);border-radius:12px}.lyrics-chat-request p,.lyrics-chat-request small{color:#CBD5E1}.lyrics-chat-request-actions{display:flex;gap:8px;flex-wrap:wrap}.lyrics-chat-request-btn:disabled{opacity:.5}
  /* Premium order cards and chat controls */
  #sellerPanel [data-seller-view="orderChat"] .history-page-heading>.seller-status-pill{
    background:rgba(139,92,246,.15)!important;color:#E9D5FF!important;-webkit-text-fill-color:#E9D5FF!important;
    border:1px solid #8B5CF6!important;border-radius:999px!important;padding:7px 12px!important;font-weight:700!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .seller-view-back{
    background:#161B2E!important;color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;
    border:1px solid rgba(139,92,246,.3)!important;border-radius:11px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-panel{
    margin:18px 0!important;padding:16px!important;background:#161B2E!important;
    border:1px solid rgba(139,92,246,.25)!important;border-radius:14px!important;color:#FFFFFF!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-panel h4{
    color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;font-weight:800!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-row{
    display:flex!important;align-items:center!important;gap:13px!important;flex-wrap:wrap!important;
    padding:14px!important;margin:10px 0!important;background:#161B2E!important;
    border:1px solid rgba(139,92,246,.25)!important;border-radius:14px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-cover{
    width:58px!important;height:78px!important;flex:0 0 58px!important;overflow:hidden!important;
    border-radius:8px!important;background:#252044!important;border:1px solid rgba(167,139,250,.35)!important;
    display:flex!important;align-items:center!important;justify-content:center!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-cover img{
    display:block!important;width:100%!important;height:100%!important;object-fit:cover!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-cover-fallback{
    color:#E9D5FF!important;font-size:24px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-info{
    min-width:150px!important;flex:1 1 180px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-info>strong{
    display:block!important;color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;
    font-size:16px!important;line-height:1.4!important;font-weight:800!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-meta{
    display:flex!important;align-items:center!important;gap:7px!important;flex-wrap:wrap!important;margin-top:9px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-status{
    display:inline-flex!important;align-items:center!important;padding:5px 8px!important;border-radius:999px!important;
    background:#064E3B!important;color:#34D399!important;-webkit-text-fill-color:#34D399!important;
    font-size:11px!important;font-weight:800!important;border:1px solid rgba(52,211,153,.22)!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-id{
    display:inline-flex!important;padding:5px 8px!important;border-radius:999px!important;
    background:rgba(234,204,65,.10)!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important;
    border:1px solid rgba(234,204,65,.25)!important;font-size:11px!important;font-weight:800!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-date{
    display:block!important;margin-top:8px!important;color:#94A3B8!important;
    -webkit-text-fill-color:#94A3B8!important;font-size:12px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-chat-open{
    flex:0 0 auto!important;background:linear-gradient(110deg,#7C3AED 0%,#4F46E5 100%)!important;
    background-image:linear-gradient(110deg,#7C3AED 0%,#4F46E5 100%)!important;
    color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;font-weight:600!important;
    border:1px solid rgba(196,181,253,.55)!important;border-radius:11px!important;
    box-shadow:0 7px 18px rgba(79,70,229,.25)!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-chat-open:focus-visible{
    outline:2px solid #C4B5FD!important;outline-offset:3px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-panel>small{
    color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important;
  }
  #sellerPanel .seller-menu-toggle,#sellerPanel .seller-sidebar-close,#sellerPanel .seller-view-back{background:#161B2E!important;color:#E2E8F0!important;border:1px solid rgba(139,92,246,.28)!important;border-radius:10px!important;box-shadow:none!important}#sellerPanel .seller-menu-toggle span{background:#E2E8F0!important}
  @media(max-width:520px){.lyrics-chat-overlay{padding:0}.lyrics-chat-box{height:100%;width:100%;border-radius:0}.lyrics-order-row{align-items:stretch;flex-direction:column}.lyrics-order-row button{width:100%}.lyrics-chat-head{padding:13px}.lyrics-chat-requests{max-height:30vh}}
  /* v315 — enforce the complete premium Buyer Conversations palette after legacy seller styles */
  #sellerPanel{background:#0B0D17!important;color:#FFFFFF!important}
  #sellerPanel [data-seller-view="orderChat"]{background:#0B0D17!important;color:#FFFFFF!important}
  #sellerPanel [data-seller-view="orderChat"]>.seller-card{
    background:#161B2E!important;color:#FFFFFF!important;border:1px solid rgba(139,92,246,.25)!important;border-radius:16px!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .history-page-heading h4,
  #sellerPanel [data-seller-view="orderChat"] .history-page-heading p{color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important}
  #sellerPanel [data-seller-view="orderChat"] .history-page-heading p,
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-panel>small{color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}
  #sellerPanel [data-seller-view="orderChat"] .history-page-heading>.seller-status-pill{
    background:rgba(139,92,246,.15)!important;border:1px solid #8B5CF6!important;
    color:#E9D5FF!important;-webkit-text-fill-color:#E9D5FF!important;font-weight:700!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .seller-view-back{
    background:#161B2E!important;color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;
    border:1px solid rgba(139,92,246,.3)!important;box-shadow:none!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-row{
    background:#161B2E!important;border:1px solid rgba(139,92,246,.25)!important;border-radius:14px!important;
    padding:14px!important;margin:10px 0!important;box-shadow:0 8px 22px rgba(0,0,0,.16)!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-info>strong{
    color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;font-size:16px!important;font-weight:800!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-status{
    background:#064E3B!important;color:#34D399!important;-webkit-text-fill-color:#34D399!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-id{
    background:rgba(234,204,65,.10)!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-date{
    color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-chat-open,
  #sellerPanel [data-seller-view="orderChat"] .lyrics-chat-open:hover,
  #sellerPanel [data-seller-view="orderChat"] .lyrics-chat-open:active{
    background:linear-gradient(110deg,#7C3AED 0%,#4F46E5 100%)!important;
    background-image:linear-gradient(110deg,#7C3AED 0%,#4F46E5 100%)!important;
    color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;font-weight:600!important;
  }
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-cover{flex:0 0 58px!important;width:58px!important;height:78px!important}
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-cover img{width:100%!important;height:100%!important;object-fit:cover!important}
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-row,
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-row *{text-shadow:none}
  #sellerPanel [data-seller-view="orderChat"] .lyrics-order-row .lyrics-chat-open{min-height:42px!important;padding:10px 14px!important}

  `;document.head.appendChild(st);
 }
 function ensureModal(){
  styles();if(document.getElementById("lyricsChatOverlay"))return;
  const root=document.createElement("div");root.id="lyricsChatOverlay";root.className="lyrics-chat-overlay";root.hidden=true;
  root.innerHTML='<section class="lyrics-chat-box" role="dialog" aria-modal="true" aria-label="Verified order private chat"><header class="lyrics-chat-head"><div><strong id="lyricsChatTitle">Order conversation</strong><small id="lyricsChatStatus">Verified order</small></div><button type="button" class="lyrics-chat-close" id="lyricsChatClose">Close ×</button></header><div id="lyricsChatMessages" class="lyrics-chat-messages" aria-live="polite"></div><section id="lyricsChatRequests" class="lyrics-chat-requests" aria-live="polite"></section><div id="lyricsChatLocked" class="lyrics-chat-closed" hidden>This chat is read-only. Messages remain available to the order participants.</div><form id="lyricsChatCompose" class="lyrics-chat-compose"><textarea name="body" maxlength="2000" placeholder="Write a message…" aria-label="Message"></textarea><div class="lyrics-chat-compose-row"><input type="file" name="attachment" accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm,audio/aac,.mp3,.m4a,.wav,.ogg,.webm,.aac,.txt,.pdf" aria-label="Attach short audio or lyrics file"><button class="lyrics-chat-send" type="submit">Send message →</button></div><small class="lyrics-chat-note">Text, short audio, TXT or PDF · max 5 MB. Phone, email, social handles and external links are blocked.</small></form></section>';
  document.body.appendChild(root);
  root.addEventListener("click",e=>{if(e.target===root||e.target.closest("#lyricsChatClose"))closeChat();});
  root.querySelector("#lyricsChatCompose").addEventListener("submit",sendMessage);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!root.hidden)closeChat();});
 }
 function closeChat(){const root=document.getElementById("lyricsChatOverlay");if(root)root.hidden=true;activeOrder=null;if(chatChannel){getAnnotationClient()?.removeChannel(chatChannel);chatChannel=null;}}
 function chatWritable(order){return ["verified","completed"].includes(order.status)&&(!order.completed_at||Date.now()<new Date(order.completed_at).getTime()+48*3600000);}
 async function orderBooks(client,rows){
  const ids=[...new Set(rows.map(r=>r.book_id).filter(Boolean))];if(!ids.length)return new Map();
  const {data,error}=await client.from("ebook_seller_books").select("id,title,author_name,category,cover_path,status").in("id",ids);
  if(error)throw error;
  return new Map((data||[]).map(b=>{
   const cover=b.cover_path?client.storage.from("ebook-seller-covers").getPublicUrl(b.cover_path).data?.publicUrl||"": "";
   return [String(b.id),{...b,cover_url:cover}];
  }));
 }
 function orderRow(order,book,role){
  const deadline=order.completed_at?new Date(new Date(order.completed_at).getTime()+48*3600000):null;
  const completed=order.status==="completed";
  const statusLabel=completed?"● Completed · Chat "+(deadline&&Date.now()<deadline.getTime()?"Open":"Read-only"):"● Verified · Chat Open";
  const orderCode=String(order.id).slice(0,8).toUpperCase();
  const dateValue=order.created_at?new Date(order.created_at):null;
  const dateLabel=dateValue&&!Number.isNaN(dateValue.getTime())?dateValue.toLocaleString(undefined,{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"Date unavailable";
  const title=book?.title||"Purchased item";
  const cover=book?.cover_url?'<img src="'+safe(book.cover_url)+'" alt="'+safe(title)+' cover" loading="lazy">':'<span class="lyrics-order-cover-fallback" aria-hidden="true">▤</span>';
  return '<article class="lyrics-order-row"><div class="lyrics-order-cover">'+cover+'</div><div class="lyrics-order-info"><strong>'+safe(title)+'</strong><div class="lyrics-order-meta"><span class="lyrics-order-status">'+safe(statusLabel)+'</span><span class="lyrics-order-id">Order #'+safe(orderCode)+'</span></div><small class="lyrics-order-date">'+safe(dateLabel)+'</small></div><button type="button" class="lyrics-chat-open" data-lyrics-chat="'+safe(order.id)+'" data-lyrics-title="'+safe(title)+'">Open Private Chat →</button></article>';
 }
 async function refreshBuyerOrders(){
  const client=getAnnotationClient(),user=await currentAuthUser().catch(()=>null);if(!client||!user)return;
  const host=document.getElementById("paymentHistory");if(!host)return;
  let panel=document.getElementById("buyerLyricsOrders");if(!panel){panel=document.createElement("section");panel.id="buyerLyricsOrders";panel.className="lyrics-order-panel";host.appendChild(panel);}
  panel.innerHTML='<h4>Verified order conversations</h4><small>Loading your verified purchases…</small>';
  try{
   const {data,error}=await client.from("ebook_payments").select("id,book_id,status,created_at,completed_at,chat_locked_at,user_id,seller_id").eq("user_id",user.id).in("status",["verified","completed"]).order("created_at",{ascending:false});
   if(error)throw error;
   const booksById=await orderBooks(client,data||[]);
   panel.innerHTML='<h4>Verified order conversations</h4>'+((data||[]).length?(data||[]).map(p=>orderRow(p,booksById.get(String(p.book_id)),"buyer")).join(""):'<small>Your verified paid orders will appear here.</small>');
  }catch(error){console.error("Buyer verified order conversations:",error);panel.innerHTML='<h4>Verified order conversations</h4><small>Orders could not load: '+safe(error.message||"Database request failed")+'. Please refresh or contact support.</small>';}
 }
 async function refreshSellerOrders(){
  const host=document.getElementById("sellerOrderChatList");if(!host)return;
  const client=getAnnotationClient(),user=await currentAuthUser().catch(()=>null);
  if(!client||!user){host.innerHTML='<div class="seller-empty">Please sign in again to load verified buyer orders.</div>';return;}
  if(!sellerProfile?.id){host.innerHTML='<div class="seller-empty">Your active Seller Account was not found. Complete seller activation to view buyer conversations.</div>';return;}
  host.innerHTML='<div class="seller-empty">Checking verified paid orders…</div>';
  try{
   const {data,error}=await client.from("ebook_payments").select("id,book_id,status,created_at,completed_at,chat_locked_at,user_id,seller_id").eq("seller_id",sellerProfile.id).in("status",["verified","completed"]).order("created_at",{ascending:false});
   if(error)throw error;
   const booksById=await orderBooks(client,data||[]);
   host.innerHTML='<section id="sellerLyricsOrders" class="lyrics-order-panel"><h4>Verified orders · Buyer conversations</h4>'+((data||[]).length?(data||[]).map(p=>orderRow(p,booksById.get(String(p.book_id)),"seller")).join(""):'<small>No verified paid orders are linked to this seller account yet.</small>')+'</section>';
  }catch(error){console.error("Seller verified order conversations:",error);host.innerHTML='<div class="seller-empty seller-chat-load-error">Verified orders could not load: '+safe(error.message||"Database request failed")+'. Apply the seller-order read policy migration in Supabase.</div>';}
 }
 window.refreshSellerOrderConversations=refreshSellerOrders;
 async function openChat(orderId,title){
  const client=getAnnotationClient(),user=await currentAuthUser();if(!client||!user)throw new Error("Please sign in again.");
  const {data:order,error}=await client.from("ebook_payments").select("id,user_id,seller_id,status,completed_at,chat_locked_at,book_id").eq("id",orderId).maybeSingle();
  if(error)throw error;if(!order||!["verified","completed"].includes(order.status))throw new Error("Only verified paid orders can open private chat.");
  const booksById=await orderBooks(client,[order]);
  activeOrder={...order,title,userId:user.id,buyerId:order.user_id};ensureModal();
  document.getElementById("lyricsChatTitle").textContent=title||booksById.get(String(order.book_id))?.title||"Purchased item";
  document.getElementById("lyricsChatStatus").textContent=order.status==="completed"?"Completed · 48-hour support window":"Verified payment · secure private chat";
  document.getElementById("lyricsChatOverlay").hidden=false;
  await loadMessages();await loadOrderRequests();
  if(chatChannel)client.removeChannel(chatChannel);
  chatChannel=client.channel("ebook-order-chat-"+orderId).on("postgres_changes",{event:"INSERT",schema:"public",table:"ebook_lyrics_order_messages",filter:"order_id=eq."+orderId},()=>loadMessages()).on("postgres_changes",{event:"*",schema:"public",table:"ebook_order_chat_requests",filter:"order_id=eq."+orderId},()=>loadOrderRequests()).subscribe();
 }
 async function loadOrderRequests(){
  if(!activeOrder)return;
  const client=getAnnotationClient(),host=document.getElementById("lyricsChatRequests");if(!host)return;
  const {data,error}=await client.from("ebook_order_chat_requests").select("id,request_type,details,status,seller_note,created_at").eq("order_id",activeOrder.id).order("created_at",{ascending:true});
  if(error){host.innerHTML='<small>Request actions unavailable: '+safe(error.message)+'</small>';console.warn("Order chat requests:",error);return;}
  const isBuyer=activeOrder.userId===activeOrder.buyerId,rows=data||[];
  host.innerHTML='<h5>Revision & store requests</h5>'+(rows.length?rows.map(r=>'<article class="lyrics-chat-request"><strong>'+(r.request_type==="remove_from_store"?"Permanent store removal":"Revision request")+'</strong><p>'+safe(r.details||"No extra details supplied.")+'</p><small>Status: '+safe(r.status==="completed"?"Completed":"Waiting for seller")+(r.seller_note?" · "+safe(r.seller_note):"")+'</small>'+(r.status==="requested"&&!isBuyer?'<div class="lyrics-chat-request-actions"><button type="button" class="lyrics-chat-request-btn '+(r.request_type==="remove_from_store"?"remove":"")+'" data-chat-request-complete="'+safe(r.id)+'" data-chat-remove="'+(r.request_type==="remove_from_store"?"yes":"no")+'">'+(r.request_type==="remove_from_store"?"Confirm & Remove Item from Store":"Mark Request Completed")+'</button></div>':"")+'</article>').join(""):'<small>No revision or store-removal requests yet.</small>')+(isBuyer&&chatWritable(activeOrder)?'<textarea id="lyricsChatRequestDetails" class="lyrics-chat-request-details" maxlength="1500" placeholder="Optional details about your revision or removal request…"></textarea><div class="lyrics-chat-request-actions"><button type="button" class="lyrics-chat-request-btn" data-chat-request-create="revision">Request Revision</button><button type="button" class="lyrics-chat-request-btn remove" data-chat-request-create="remove_from_store">Request Permanent Store Removal</button></div>':"");
 }
 async function loadMessages(){
  if(!activeOrder)return;const client=getAnnotationClient(),host=document.getElementById("lyricsChatMessages"),locked=!chatWritable(activeOrder);
  document.getElementById("lyricsChatLocked").hidden=!locked;
  const form=document.getElementById("lyricsChatCompose");form.hidden=locked;
  const {data,error}=await client.from("ebook_lyrics_order_messages").select("id,sender_id,message_type,body,attachment_path,attachment_name,attachment_mime,created_at").eq("order_id",activeOrder.id).order("created_at",{ascending:true}).limit(300);
  if(error){host.innerHTML='<p>Messages could not load. Please retry.</p>';console.warn(error);return;}
  const rows=data||[];
  const html=await Promise.all(rows.map(async m=>{
   let body=safe(m.body),attachment="";
   if(m.attachment_path){const {data:signed,error:signError}=await client.storage.from(bucket).createSignedUrl(m.attachment_path,300);if(!signError&&signed?.signedUrl){attachment=m.message_type==="audio"?'<audio controls preload="none" src="'+safe(signed.signedUrl)+'"></audio>':'<a href="'+safe(signed.signedUrl)+'" target="_blank" rel="noopener">Open '+safe(m.attachment_name||"attachment")+' ↗</a>';}}
   return '<article class="lyrics-chat-message '+(m.sender_id===activeOrder.userId?"mine":"")+'">'+(body?body.replace(/\n/g,"<br>"):"")+attachment+'<small>'+safe(new Date(m.created_at).toLocaleString())+'</small></article>';
  }));
  host.innerHTML=html.join("")||'<p class="lyrics-chat-note">No messages yet. Keep all order discussion here.</p>';host.scrollTop=host.scrollHeight;
 }
 async function sendMessage(event){
  event.preventDefault();if(!activeOrder)return;const form=event.currentTarget,button=form.querySelector("button[type=submit]"),client=getAnnotationClient(),user=await currentAuthUser();
  const body=String(form.elements.body.value||"").trim(),file=form.elements.attachment.files?.[0];
  if((body&&contactText(body))||(file&&contactText(file.name))){notify("Phone numbers, email, social handles and external links are blocked in order chat, including attachment names.","error");return;}
  if(!body&&!file){notify("Write a message or attach a file.","error");return;}
  if(file){const audio=file.type.startsWith("audio/"),allowedAudio=["audio/mpeg","audio/mp4","audio/wav","audio/ogg","audio/webm","audio/aac"].includes(file.type),allowedFile=["text/plain","application/pdf"].includes(file.type);if(file.size>maxBytes||(!audio&&!allowedFile)||(audio&&!allowedAudio)){notify("Attach MP3/M4A/WAV/OGG/WEBM/AAC audio or TXT/PDF up to 5 MB.","error");return;}}
  button.disabled=true;
  try{
   let payload={order_id:activeOrder.id,sender_id:user.id,message_type:"text",body};
   if(file){
    const ext=(file.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,8)||"bin";
    const path=activeOrder.id+"/"+crypto.randomUUID()+"."+ext;
    const upload=await client.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false});if(upload.error)throw upload.error;
    payload={...payload,message_type:file.type.startsWith("audio/")?"audio":"file",body:body.slice(0,2000),attachment_path:path,attachment_name:file.name.slice(0,160),attachment_mime:file.type,attachment_size:file.size};
   }
   const {error}=await client.from("ebook_lyrics_order_messages").insert(payload);if(error)throw error;
   form.reset();await loadMessages();
  }catch(error){console.error("Lyrics chat send failed:",error);notify(error.message||"Message could not be sent.","error");}
  finally{button.disabled=false;}
 }
 async function completeOrder(id){
  const ok=await EbookDialog.confirm("Mark this Lyrics order as completed? Chat will stay open for 48 hours, then become read-only.");if(!ok)return;
  const client=getAnnotationClient(),{data,error}=await client.rpc("ebook_complete_lyrics_order",{p_order_id:id});
  if(error){notify(error.message||"Order could not be completed.","error");return;}
  notify("Order completed. Chat remains open for 48 hours.");await refreshBuyerOrders();await refreshSellerOrders();
 }
 document.addEventListener("click",async event=>{
  const open=event.target.closest("[data-lyrics-chat]"),complete=event.target.closest("[data-lyrics-complete]"),create=event.target.closest("[data-chat-request-create]"),finish=event.target.closest("[data-chat-request-complete]"),sellerNav=event.target.closest('[data-seller-jump="sellerOrderChat"]');
  if(open){try{await openChat(open.dataset.lyricsChat,open.dataset.lyricsTitle);}catch(error){notify(error.message||"Chat could not open.","error");}}
  if(complete)await completeOrder(complete.dataset.lyricsComplete);
  if(create&&activeOrder){
   const kind=create.dataset.chatRequestCreate,details=document.getElementById("lyricsChatRequestDetails")?.value||"";
   if(details&&contactText(details)){notify("Contact details and external links are blocked in order requests.","error");return;}
   const promptText=kind==="remove_from_store"?"Confirm that you want the seller to permanently remove this purchased item from the public store?":"Send this revision request to the seller?";
   if(!await EbookDialog.confirm(promptText))return;
   create.disabled=true;
   const {error}=await getAnnotationClient().rpc("ebook_create_order_chat_request",{p_order_id:activeOrder.id,p_request_type:kind,p_details:details});
   if(error){notify(error.message||"Request could not be sent.","error");create.disabled=false;return;}
   notify(kind==="remove_from_store"?"Removal request sent to seller.":"Revision request sent to seller.");await loadOrderRequests();
  }
  if(finish&&activeOrder){
   const remove=finish.dataset.chatRemove==="yes";
   if(!await EbookDialog.confirm(remove?"Confirm & permanently remove this item from the public store?":"Mark this revision request as completed?"))return;
   finish.disabled=true;
   const {error}=await getAnnotationClient().rpc("ebook_seller_complete_order_chat_request",{p_request_id:finish.dataset.chatRequestComplete,p_remove_from_store:remove,p_note:"Completed in private order chat."});
   if(error){notify(error.message||"Request could not be completed.","error");finish.disabled=false;return;}
   notify(remove?"Item removed from the public store.":"Revision request marked completed.");await loadOrderRequests();await refreshSellerOrders();
  }
  if(sellerNav)setTimeout(()=>refreshSellerOrders(),0);
 });
 const oldBuyerRefresh=refreshMyPurchases;
 refreshMyPurchases=async function(){const result=await oldBuyerRefresh.apply(this,arguments);await refreshBuyerOrders().catch(e=>console.warn(e));return result;};
 const oldSellerRefresh=loadSellerStudio;
 loadSellerStudio=async function(){const result=await oldSellerRefresh.apply(this,arguments);await refreshSellerOrders().catch(e=>console.warn(e));return result;};
 window.addEventListener("online",()=>{refreshBuyerOrders();refreshSellerOrders();});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden){refreshBuyerOrders();refreshSellerOrders();if(!document.getElementById("lyricsChatOverlay")?.hidden)loadMessages();}});
 styles();
 refreshTimer=setInterval(()=>{if(!document.hidden){refreshBuyerOrders();refreshSellerOrders();if(activeOrder){loadMessages();loadOrderRequests();}}},15000);
 window.addEventListener("beforeunload",()=>{if(chatChannel)getAnnotationClient()?.removeChannel(chatChannel);clearInterval(refreshTimer);});
})();



/* EBOOK LEARN · Secure full-screen Help & Support tickets */
(()=>{
 const page=document.getElementById("ebookSupportPage");
 const openButton=document.getElementById("sidebarSupportOpen");
 const form=document.getElementById("ebookSupportForm");
 if(!page||!openButton||!form)return;
 const $=id=>document.getElementById(id);
 const preview=$("supportTicketPreview"),feedback=$("supportFeedback"),submit=$("supportSubmitButton");
 let activeTicket="";
 const makeTicket=()=>{
  const year=new Date().getFullYear();
  const bytes=new Uint32Array(1);crypto.getRandomValues(bytes);
  return "#EBL-"+year+"-"+String(bytes[0]%9000+1000);
 };
 const resetTicket=()=>{
  activeTicket=makeTicket();preview.textContent=activeTicket;
  form.hidden=false;$("supportSuccess").hidden=true;feedback.textContent="";
  submit.disabled=false;submit.innerHTML="<span>Submit Support Ticket</span><b>→</b>";
 };
 const setSupportView=view=>{
  const showHistory=view==="history";
  $("supportSubmitView").hidden=showHistory;$("supportHistoryView").hidden=!showHistory;
  $("supportShowSubmit").classList.toggle("active",!showHistory);$("supportShowHistory").classList.toggle("active",showHistory);
  $("supportShowSubmit").setAttribute("aria-pressed",String(!showHistory));$("supportShowHistory").setAttribute("aria-pressed",String(showHistory));
  page.querySelector(".ebook-support-scroll")?.scrollTo({top:0,behavior:"smooth"});
 };
 $("supportShowSubmit")?.addEventListener("click",()=>setSupportView("submit"));
 $("supportShowHistory")?.addEventListener("click",async()=>{setSupportView("history");await loadSupportTickets();});
 const closePage=()=>{
  page.classList.remove("open");page.setAttribute("aria-hidden","true");
  document.body.classList.remove("ebook-support-open");
 };
 let openPage=async()=>{
  $("sidebarClose")?.click();

  page.classList.add("open");page.setAttribute("aria-hidden","false");
  document.body.classList.add("ebook-support-open");
  page.querySelector(".ebook-support-scroll")?.scrollTo(0,0);
  resetTicket();setSupportView("submit");
  
  $("supportName").readOnly=false;$("supportEmail").readOnly=false;$("supportWhatsapp").readOnly=false;
  const client=window.EbookAuth?.getClient?.();
  if(client){
   try{
    const {data}=await client.auth.getSession(),user=data?.session?.user;
    if(user){
     $("supportName").value=user.user_metadata?.full_name||user.user_metadata?.name||"";
     $("supportEmail").value=user.email||"";
     $("supportWhatsapp").value=user.user_metadata?.phone||user.user_metadata?.whatsapp||"";
     try{const {data:contact}=await client.from("ebook_seller_applications").select("whatsapp_number").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle();if(contact?.whatsapp_number)$("supportWhatsapp").value=contact.whatsapp_number;}catch{}
     $("supportName").readOnly=true;$("supportEmail").readOnly=true;
    }else{$("supportName").value="";$("supportEmail").value="";feedback.textContent="Please sign in to your EBOOK LEARN account before creating or viewing a support chat."; }
   }catch(error){console.warn("Support account details unavailable:",error);}
  }
  $("ebookSupportBack").focus();
 };
 openButton.addEventListener("click",()=>openPage());
 $("ebookSupportBack")?.addEventListener("click",closePage);
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&page.classList.contains("open"))closePage();});
 form.addEventListener("submit",async event=>{
  event.preventDefault();feedback.textContent="";
  const name=$("supportName").value.trim(),email=$("supportEmail").value.trim();
  const subject=$("supportSubject").value.trim(),message=$("supportMessage").value.trim();
  if(name.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){feedback.textContent="Enter your name and a valid contact email.";return;}
  if(subject.length<3||message.length<10){feedback.textContent="Add a clear subject and a message with at least 10 characters.";return;}
  const client=window.EbookAuth?.getClient?.();if(!client){feedback.textContent="Please sign in to create a support chat.";return;}
  submit.disabled=true;submit.innerHTML="<span>Creating secure chat…</span><b>↻</b>";
  try{
   const {data:authData,error:authError}=await client.auth.getUser();if(authError)throw authError;
   const user=authData?.user;if(!user?.id||!user.email)throw new Error("Please sign in before creating a support ticket.");
   if(user.email.toLowerCase()!==email.toLowerCase())throw new Error("Use the Gmail address registered to your signed-in account.");
   const {data:existingTickets,error:ticketCheckError}=await client.from("ebook_support_tickets").select("id,status,support_state").eq("user_id",user.id).is("deleted_at",null).limit(100);
   if(ticketCheckError)throw ticketCheckError;
   const pendingCount=(existingTickets||[]).filter(ticket=>String(ticket.status||"").toLowerCase()!=="closed"&&String(ticket.support_state||"").toLowerCase()!=="closed").length;
   if(pendingCount>=2)throw new Error("You already have 2 pending support tickets. Please wait until support closes at least one ticket before creating a new one.");
   const {data:created,error}=await client.from("ebook_support_tickets").insert({
    ticket_number:activeTicket,user_id:user.id,customer_name:name,customer_email:user.email.toLowerCase(),
    customer_whatsapp:$("supportWhatsapp").value.trim(),category:$("supportCategory").value,
    subject,message,status:"open",support_state:"pending"
   }).select("id,ticket_number").single();
   if(error)throw error;
   activeTicket=created.ticket_number;$("supportTicketConfirmed").textContent=activeTicket;preview.textContent=activeTicket;
   form.hidden=true;$("supportSuccess").hidden=false;
   await loadSupportTickets();await openSupportConversation(created.id,false);setSupportView("history");
  }catch(error){
   feedback.textContent=error?.message||"Ticket could not be submitted. Please try again.";
   submit.disabled=false;submit.innerHTML="<span>Submit Support Ticket</span><b>→</b>";
  }
 });
 $("supportNewTicket")?.addEventListener("click",()=>{
  const savedName=$("supportName").value,savedEmail=$("supportEmail").value,savedWhatsapp=$("supportWhatsapp").value;
  form.reset();$("supportName").value=savedName;$("supportEmail").value=savedEmail;$("supportWhatsapp").value=savedWhatsapp;
  resetTicket();setSupportView("submit");
 });

 const historyList=$("supportTicketList"),conversation=$("supportConversation"),adminCard=$("supportAdminCard"),adminList=$("supportAdminList");
 let supportTickets=[],selectedSupportTicket="",supportAdminMode=false,supportHoldInterval=null;
 const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const supportCall=async(action,extra={})=>{
  const client=window.EbookAuth?.getClient?.();if(!client)throw new Error("Please sign in to use live support.");
  const {data:authData,error:authError}=await client.auth.getUser();if(authError)throw authError;
  const user=authData?.user;if(!user?.id)throw new Error("Please sign in to use live support.");
  if(action==="list"){
   const {data:tickets,error}=await client.from("ebook_support_tickets").select("id,ticket_number,user_id,customer_name,customer_email,customer_whatsapp,category,subject,message,status,support_state,created_at,replied_at,last_seen_at,user_blocked,cooldown_seconds,cooldown_until").eq("user_id",user.id).is("deleted_at",null).order("created_at",{ascending:false}).limit(100);
   if(error)throw error;const ids=(tickets||[]).map(t=>t.id);let counts={};
   if(ids.length){const {data:messages,error:me}=await client.from("ebook_support_messages").select("ticket_id").in("ticket_id",ids);if(me)throw me;for(const m of messages||[])counts[m.ticket_id]=(counts[m.ticket_id]||0)+1;}
   return {ok:true,tickets:(tickets||[]).map(t=>({...t,message_count:(counts[t.id]||0)+1}))};
  }
  const ticketId=extra.ticketId;if(!ticketId)throw new Error("Ticket not found.");
  const {data:ticket,error:te}=await client.from("ebook_support_tickets").select("id,ticket_number,user_id,customer_email,customer_name,customer_whatsapp,category,subject,message,status,support_state,created_at,deleted_at,user_blocked,cooldown_seconds,cooldown_until").eq("id",ticketId).eq("user_id",user.id).is("deleted_at",null).maybeSingle();
  if(te)throw te;if(!ticket)throw new Error("Ticket not found.");
  const {data:holds,error:holdError}=await client.from("ebook_support_tickets").select("cooldown_until").eq("user_id",user.id).gt("cooldown_until",new Date().toISOString()).order("cooldown_until",{ascending:false}).limit(1);
  if(holdError)throw holdError;if(holds?.[0]?.cooldown_until)ticket.cooldown_until=holds[0].cooldown_until;
  if(action==="detail"){
   const {data:messages,error}=await client.from("ebook_support_messages").select("id,sender_type,sender_name,body,created_at").eq("ticket_id",ticket.id).order("created_at",{ascending:true});
   if(error)throw error;
   return {ok:true,ticket,messages:[{id:"original-"+ticket.id,sender_type:"customer",sender_name:ticket.customer_name,body:ticket.message,created_at:ticket.created_at},...(messages||[])]};
  }
  if(action==="reply"){
   if(ticket.support_state==="closed"||ticket.status==="closed")throw new Error("Ticket Closed. Please contact support to reopen it.");
   if(ticket.user_blocked)throw new Error("Messaging is disabled for this account. Please contact support by email.");
   if(ticket.cooldown_until&&new Date(ticket.cooldown_until).getTime()>Date.now())throw new Error("Please wait until the message hold timer ends.");
   const message=String(extra.message||"").trim().slice(0,5000);if(message.length<2)throw new Error("Write a message before sending.");
   const senderName=String(user.user_metadata?.full_name||user.user_metadata?.name||ticket.customer_name||"Customer").slice(0,80);
   const {error}=await client.from("ebook_support_messages").insert({ticket_id:ticket.id,sender_type:"customer",sender_user_id:user.id,sender_name:senderName,body:message});
   if(error)throw error;return {ok:true};
  }
  throw new Error("Unsupported support action.");
 };
 const ticketState=t=>String(t.support_state||t.status||"pending").toLowerCase();
 const stateLabel=s=>({pending:"Pending",seen:"Seen",replied:"Replied",closed:"Closed"}[s]||"Pending");
 const renderStats=()=>{
  const total=supportTickets.length,messages=supportTickets.reduce((n,t)=>n+Number(t.message_count||1),0),pending=supportTickets.filter(t=>["pending","seen"].includes(ticketState(t))).length;
  $("supportTotalTickets").textContent=total;$("supportTotalMessages").textContent=messages;$("supportPendingCount").textContent=pending;$("supportTicketCount").textContent=total+" tickets";
 };
 const renderTicketList=(target,rows,admin=false)=>{
  if(!rows.length){target.innerHTML=admin?'<div class="support-empty-state"><span>✦</span><b>Inbox is clear</b><small>No support tickets are waiting in the admin inbox.</small></div>':'<div class="support-empty-state"><span>✉</span><b>No tickets linked to this account</b><small>Your previous support chats appear here when you sign in with the same EBOOK LEARN account used to create them.</small><small class="support-account-hint">If you used another account earlier, sign out and sign in with that account, then tap Refresh.</small></div>';return;}
  target.innerHTML=rows.map(t=>'<button type="button" class="support-ticket-row '+(t.id===selectedSupportTicket?'active':'')+'" data-support-ticket="'+escapeHtml(t.id)+'"><span class="support-ticket-row-top"><b>'+escapeHtml(t.ticket_number||"Support ticket")+'</b><i class="support-state '+escapeHtml(ticketState(t))+'">'+stateLabel(ticketState(t))+'</i></span><strong>'+escapeHtml(t.subject)+'</strong><small>'+(admin?escapeHtml(t.customer_name||t.customer_email)+" · "+escapeHtml(t.customer_whatsapp||"No WhatsApp")+" · ":"")+escapeHtml(t.category||"General")+' · '+Number(t.message_count||1)+' messages</small><time>'+new Date(t.created_at).toLocaleDateString()+'</time></button>').join("");
  target.querySelectorAll("[data-support-ticket]").forEach(button=>button.addEventListener("click",()=>openSupportConversation(button.dataset.supportTicket,admin)));
 };
 const loadSupportTickets=async()=>{
  try{const data=await supportCall("list");supportTickets=data.tickets||[];renderStats();renderTicketList(historyList,supportTickets,false);}
  catch(error){historyList.innerHTML='<p class="support-empty">'+escapeHtml(error.message)+'</p>';}
 };
 let openSupportConversation=async(id,admin=false)=>{
  selectedSupportTicket=id;supportAdminMode=admin;if(supportHoldInterval){clearInterval(supportHoldInterval);supportHoldInterval=null;}
  const target=admin?adminList:historyList;const rows=admin?(window.__supportAdminTickets||[]):supportTickets;renderTicketList(target,rows,admin);
  conversation.innerHTML='<div class="support-loading">Loading conversation…</div>';
  try{
   if(admin)await supportCall("admin-seen",{ticketId:id});
   const data=await supportCall("detail",{ticketId:id}),t=data.ticket;
   conversation.innerHTML='<header class="support-conversation-head"><div><small>'+escapeHtml(t.ticket_number)+'</small><h3>'+escapeHtml(t.subject)+'</h3><span>'+escapeHtml(t.customer_email||"")+'</span></div><div class="support-conversation-head-actions"><i class="support-state '+escapeHtml(ticketState(t))+'">'+stateLabel(ticketState(t))+'</i><button type="button" class="support-conversation-dismiss" id="supportConversationDismiss" aria-label="Close message" title="Close message">×</button></div></header><div class="support-message-stream">'+(data.messages||[]).map(m=>'<article class="support-message '+(m.sender_type==="support"?'from-support':'from-customer')+'"><header><b>'+escapeHtml(m.sender_name|| (m.sender_type==="support"?"Support":"You"))+'</b><time>'+new Date(m.created_at).toLocaleString()+'</time></header><p>'+escapeHtml(m.body).replace(/\n/g,"<br>")+'</p></article>').join("")+'</div>'+(ticketState(t)==="closed"?'<p class="support-closed-note">This ticket is closed. '+(admin?"Re-open it to continue.":"Create a new ticket if you need more help.")+'</p>':'<form class="support-reply-form" id="supportReplyForm"><textarea id="supportReplyText" maxlength="5000" rows="3" placeholder="'+(admin?'Write a reply to the customer…':'Reply to this ticket…')+'" required></textarea><button type="submit">'+(admin?'Send Support Reply':'Send Reply')+' →</button></form>')+(admin?'<button type="button" class="support-close-ticket" id="supportCloseTicket">Close Ticket</button>':'');
   if(admin){conversation.insertAdjacentHTML("beforeend",'<div class="support-admin-controls"><div><b>'+escapeHtml(t.customer_name||"User")+'</b><small>'+escapeHtml(t.customer_email||"")+' · WhatsApp: '+escapeHtml(t.customer_whatsapp||"Not provided")+'</small></div><button type="button" id="supportCloseTicket">'+(ticketState(t)==="closed"?"Re-open Ticket":"Close Ticket")+'</button><button type="button" id="supportBlockUser">'+(t.user_blocked?"Unblock User":"Block User")+'</button><label>Hold <select id="supportCooldown"><option value="0">Off</option><option value="10">10 sec</option><option value="60">1 min</option><option value="120">2 min</option><option value="300">5 min</option><option value="600">10 min</option><option value="1800">30 min</option></select></label><button type="button" id="supportSetCooldown">Apply</button></div>');$("supportCooldown").value=String(t.cooldown_seconds||0);}
    else if(ticketState(t)!=="closed"&&t.user_blocked){const f=$("supportReplyForm");if(f)f.hidden=true;conversation.insertAdjacentHTML("beforeend",'<p class="support-closed-note">Messaging is paused for this account. Please contact support by email.</p>');}
    else if(!admin&&t.cooldown_until&&new Date(t.cooldown_until).getTime()>Date.now()){const f=$("supportReplyForm");if(f)f.hidden=true;conversation.insertAdjacentHTML("beforeend",'<p class="support-cooldown-note" id="supportCooldownNotice">Please wait before sending another message…</p>');const until=new Date(t.cooldown_until).getTime();supportHoldInterval=setInterval(()=>{const left=Math.max(0,Math.ceil((until-Date.now())/1000));const el=$("supportCooldownNotice");if(el)el.textContent=left?("Message hold · "+left+" seconds remaining"):"You can send a message now.";if(!left){clearInterval(supportHoldInterval);supportHoldInterval=null;openSupportConversation(id,false);}},1000);}
    $("supportConversationDismiss")?.addEventListener("click",()=>{if(supportHoldInterval){clearInterval(supportHoldInterval);supportHoldInterval=null;}selectedSupportTicket="";renderTicketList(admin?adminList:historyList,admin?(window.__supportAdminTickets||[]):supportTickets,admin);conversation.innerHTML='<div class="support-conversation-empty"><span>✉</span><b>Message closed</b><small>Select a ticket whenever you want to open it again.</small></div>';});
   const reply=$("supportReplyForm");reply?.addEventListener("submit",async e=>{e.preventDefault();const text=$("supportReplyText").value.trim();if(text.length<2)return;const btn=reply.querySelector("button");btn.disabled=true;try{await supportCall(admin?"admin-reply":"reply",{ticketId:id,message:text});await openSupportConversation(id,admin);await loadSupportTickets();if(admin)await loadAdminSupport();}catch(err){btn.disabled=false;alert(err.message);}});
   $("supportDeleteTicket")?.addEventListener("click",async()=>{if(!confirm("Delete this ticket from your history?"))return;try{await supportCall("delete",{ticketId:id});selectedSupportTicket="";conversation.innerHTML='<div class="support-conversation-empty"><span>✓</span><b>Ticket removed</b></div>';await loadSupportTickets();}catch(err){alert(err.message);}});
   $("supportCloseTicket")?.addEventListener("click",async()=>{const close=ticketState(t)!=="closed";if(!confirm(close?"Close this support ticket?":"Re-open this support ticket?"))return;try{await supportCall(close?"admin-close":"admin-reopen",{ticketId:id});await loadAdminSupport();await openSupportConversation(id,true);}catch(err){alert(err.message);}});
    $("supportBlockUser")?.addEventListener("click",async()=>{const block=!t.user_blocked;if(!confirm(block?"Block this user?":"Unblock this user?"))return;try{await supportCall(block?"admin-block":"admin-unblock",{ticketId:id});await loadAdminSupport();await openSupportConversation(id,true);}catch(err){alert(err.message);}});
    $("supportSetCooldown")?.addEventListener("click",async()=>{try{await supportCall("admin-set-cooldown",{ticketId:id,seconds:Number($("supportCooldown").value||0)});await openSupportConversation(id,true);}catch(err){alert(err.message);}});
  }catch(error){conversation.innerHTML='<p class="support-empty">'+escapeHtml(error.message)+'</p>';}
 };
 const loadAdminSupport=async()=>{
  try{const data=await supportCall("admin-list");window.__supportAdminTickets=data.tickets||[];renderTicketList(adminList,window.__supportAdminTickets,true);}
  catch(error){adminList.innerHTML='<p class="support-empty">'+escapeHtml(error.message)+'</p>';}
 };
 $("supportRefresh")?.addEventListener("click",loadSupportTickets);
 $("supportAdminRefresh")?.addEventListener("click",loadAdminSupport);
 $("supportGmailSync")?.addEventListener("click",async()=>{const status=$("supportAdminFeedback");status.textContent="Checking Gmail connection…";try{const result=await supportCall("gmail-sync");status.textContent="Imported "+result.imported+" Gmail replies. Skipped "+result.skipped+" messages.";await loadAdminSupport();}catch(error){status.textContent=error.message;}});
 const previousOpenPage=openPage;
 openPage=async()=>{await previousOpenPage();const client=window.EbookAuth?.getClient?.();let user=null;try{const {data,error}=await client?.auth.getUser();if(error)throw error;user=data?.user||null;}catch{};const isAdmin=user?.id==="5ffc77c7-7278-4ec9-9480-a9838fe3e389"&&user?.email?.toLowerCase()==="sboro3235@gmail.com"&&user?.app_metadata?.role==="admin"&&(user?.app_metadata?.owner===true||user?.app_metadata?.owner==="true");adminCard.hidden=true;let link=$("sidebarAdminSupportOpen");if(link)link.hidden=true;await loadSupportTickets();};
 // Do not rebuild the active conversation on a timer. Realtime updates and manual Refresh keep chat stable.
})();
document.addEventListener("error",event=>{const image=event.target;if(!(image instanceof HTMLImageElement))return;const source=image.getAttribute("src");if(!source||!source.trim()||image.naturalWidth===0){image.hidden=true;const preview=image.closest(".seller-cover-preview,.seller-receipt-preview,.ebook-support-image-preview,.ebook-intl-slot-preview");if(preview)preview.hidden=true;}},true);
const initialSeoBookId=new URLSearchParams(location.search).get("book");
if(initialSeoBookId){const found=books.find(book=>String(book.id)===String(initialSeoBookId));if(found)showBook(initialSeoBookId);else loadMarketplaceBooks().then(()=>{if(books.some(book=>String(book.id)===String(initialSeoBookId)))showBook(initialSeoBookId);}).catch(error=>console.warn("Book deep link:",error));}
window.__EBOOK_APP_READY__=true;
