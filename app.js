const cityBounds = [[101.615139, 3.0333979], [101.7584948, 3.2445538]];
const viewBounds = [[100.9, 2.7], [102.47, 3.6]];
const categories = [
  {id:'all', label:'All', color:'#698276'},
  {id:'food', label:'Food & drinks', color:'#cf713b'},
  {id:'sights', label:'Sights & monuments', color:'#ad8436'},
  {id:'fun', label:'Fun & attractions', color:'#d45752'},
  {id:'shopping', label:'Shopping', color:'#3183a4'},
  {id:'nature', label:'Nature', color:'#438861'},
  {id:'nightlife', label:'Nightlife', color:'#995339'},
  {id:'stay', label:'Stays', color:'#597e90'},
  {id:'transport', label:'Transport', color:'#6b7074'},
  {id:'other', label:'Other', color:'#879184'}
];
let map, places = [], markers = [], activePopup, openPlaceRef=null, category = 'all', subcategory = 'all', priceFilter = 'all', filteredPlaces=[];
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};
const message = text => $('map-message').textContent = text;
const getCategory = id => categories.find(item => item.id === id) || categories.at(-1);
const hasPin = place => Number.isFinite(place.lat) && Number.isFinite(place.lng);
const BDT_RATE = 29.76;
const fmtNum = value => Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const bdtRound = value => Math.round(value * BDT_RATE / 10) * 10;
const priceLevelKeys = ['cheap','cheap','moderate','pricey','expensive'];
function priceInfo(place){
  if(!Number.isFinite(place.priceLevel))return null;
  const [lo,hi]=place.priceMYR||[0,0];
  const basis=place.priceBasis||'person';
  const free=place.priceLevel===0||hi===0;
  const range=free?t('free'):`≈ RM ${lo}–${hi} · ৳${fmtNum(bdtRound(lo))}–${fmtNum(bdtRound(hi))}`;
  const basisLabel=free?'':t(basis==='night'?'perNight':basis==='entry'?'entry':'perPerson');
  const levelLabel=free?t('free'):t(priceLevelKeys[place.priceLevel]||'moderate');
  return {level:place.priceLevel,free,range,basisLabel,levelLabel};
}
function priceNode(place,compact=false){
  const info=priceInfo(place);
  if(!info)return null;
  const node=el('span',compact?'price-inline':'price-meter');
  const signs=el('span','price-signs');signs.setAttribute('aria-hidden','true');
  for(let i=1;i<=4;i++){const sign=el('span',i<=info.level?'on':'','$');signs.append(sign);}
  node.append(signs,el('span','price-text',info.range));
  if(!compact&&info.basisLabel)node.append(el('small','price-basis',info.basisLabel));
  node.setAttribute('aria-label',`${t('priceGeneral')}: ${info.levelLabel}${info.free?'':', '+info.range+(info.basisLabel?' · '+info.basisLabel:'')}`);
  node.title=`${t('priceGeneral')}: ${info.levelLabel}`;
  return node;
}
const hay = place => `${place.type || ''} ${place.name || ''} ${place.description || ''}`.toLowerCase();
const subcategoryDefs = {
  food: [
    {id:'dessert', emoji:'🍨', en:'Dessert', ms:'Pencuci mulut', test:p=>/dessert|ice cream|soft serve|quesillo|kunafa|pudding|patisserie/i.test(hay(p))},
    {id:'cafe', emoji:'☕', en:'Cafés', ms:'Kafe', test:p=>/cafe|coffee|tea house|bakery|boulangerie|kopitiam/i.test(hay(p))},
    {id:'dinner', emoji:'🍽️', en:'Lunch & dinner', ms:'Makan tengah hari & malam', test:p=>/restaurant|dining|steakhouse|modern/i.test(p.type||'')},
    {id:'street', emoji:'🌯', en:'Street food', ms:'Makanan jalanan', test:p=>/street food|food street|snack|kiosk|hawker/i.test(hay(p))},
    {id:'noodles', emoji:'🍜', en:'Noodles', ms:'Mi', test:p=>/noodle|mee tarik|hokkien|ramen|laksa|\bmee\b/i.test(hay(p))},
    {id:'seafood', emoji:'🐟', en:'Seafood', ms:'Makanan laut', test:p=>/seafood|grill fish|\bfish\b|prawn|crab|oyster|squid/i.test(hay(p))},
    {id:'grill', emoji:'🥩', en:'Grill & steak', ms:'Panggang & stik', test:p=>/grill|steak|bbq|barbecue|wagyu/i.test(hay(p))},
    {id:'buffet', emoji:'🍱', en:'Buffet', ms:'Bufet', test:p=>/buffet|shabu|sukiyaki/i.test(hay(p))},
    {id:'indian', emoji:'🍛', en:'Indian', ms:'India', test:p=>/indian|curry|nasi kandar|biryani/i.test(hay(p))}
  ],
  sights: [
    {id:'temple', emoji:'🛕', en:'Temples', ms:'Kuil', test:p=>/temple/i.test(p.type||'')},
    {id:'mosque', emoji:'🕌', en:'Mosques', ms:'Masjid', test:p=>/mosque/i.test(p.type||'')},
    {id:'museum', emoji:'🏛️', en:'Museums', ms:'Muzium', test:p=>/museum/i.test(p.type||'')},
    {id:'landmark', emoji:'🗼', en:'Landmarks', ms:'Mercu tanda', test:p=>/landmark|tower|observation|historic/i.test(p.type||'')},
    {id:'district', emoji:'🏙️', en:'Districts', ms:'Kawasan', test:p=>/district|neighborhood|crossing/i.test(p.type||'')},
    {id:'bridge', emoji:'🌉', en:'Bridges', ms:'Jambatan', test:p=>/bridge/i.test(p.type||'')},
    {id:'arts', emoji:'🎨', en:'Arts & culture', ms:'Seni & budaya', test:p=>/arts|street art|culture/i.test(p.type||'')}
  ],
  shopping: [
    {id:'mall', emoji:'🛍️', en:'Malls', ms:'Pusat beli-belah', test:p=>/shopping/i.test(p.type||'')&&!/market|souvenir|bookshop|perfume|batik/i.test(hay(p))},
    {id:'market', emoji:'🧺', en:'Markets', ms:'Pasar', test:p=>/market/i.test(p.type||'')},
    {id:'souvenir', emoji:'🎁', en:'Souvenirs & batik', ms:'Cenderamata & batik', test:p=>/souvenir|batik|craft/i.test(hay(p))},
    {id:'bookshop', emoji:'📚', en:'Bookshops', ms:'Kedai buku', test:p=>/bookshop/i.test(hay(p))},
    {id:'perfume', emoji:'🧴', en:'Perfume', ms:'Minyak wangi', test:p=>/perfume/i.test(hay(p))}
  ],
  fun: [
    {id:'attractions', emoji:'🎡', en:'Attractions', ms:'Tarikan', test:p=>/immersive|attraction|aquarium|theme park|bird park|science/i.test(p.type||'')},
    {id:'spa', emoji:'💆', en:'Spas', ms:'Spa', test:p=>/spa/i.test(p.type||'')}
  ],
  nature: [
    {id:'park', emoji:'🌳', en:'Parks', ms:'Taman', test:p=>/park|nature|canopy|garden/i.test(p.type||'')},
    {id:'waterfront', emoji:'🌊', en:'Waterfront', ms:'Tebing air', test:p=>/waterfront|river/i.test(p.type||'')}
  ],
  nightlife: [
    {id:'bar', emoji:'🍸', en:'Bars', ms:'Bar', test:p=>/bar|cocktail/i.test(hay(p))},
    {id:'rooftop', emoji:'🌃', en:'Rooftops', ms:'Bumbung', test:p=>/rooftop/i.test(hay(p))},
    {id:'dining', emoji:'🍽️', en:'Dining', ms:'Makan malam', test:p=>/dining|nightlife/i.test(p.type||'')}
  ],
  stay: [
    {id:'hotel', emoji:'🏨', en:'Hotels', ms:'Hotel', test:p=>/accommodation|hotel/i.test(hay(p))}
  ],
  transport: [
    {id:'station', emoji:'🚆', en:'Stations', ms:'Stesen', test:p=>/transport|station|train/i.test(hay(p))}
  ]
};
const subDefsFor = cat => subcategoryDefs[cat] || [];
const subLabel = def => language === 'ms' ? def.ms : def.en;
const matchesSub = place => {
  if(subcategory==='all')return true;
  const def=subDefsFor(category).find(item=>item.id===subcategory);
  return !def||def.test(place);
};

function showCity() {
  gpsFollowing=false; activePopup?.remove();
  const panelOpen=$('places-panel').classList.contains('is-open')&&matchMedia('(min-width:691px)').matches;
  map?.fitBounds(cityBounds,{padding:{top:12,bottom:12,left:panelOpen?386:12,right:12}, duration:650, pitch:0, bearing:0});
}
function renderCategories() {
  $('categories').replaceChildren(...categories.map(item => {
    const button = el('button','chip');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(category === item.id));
    const dot = el('span','category-dot');
    dot.style.setProperty('--dot',item.color);
    const count = item.id==='all' ? places.length : places.filter(p=>getCategory(p.category).id===item.id).length;
    dot.className='category-emoji'; dot.textContent=categoryEmoji(item.id);
    button.append(dot,document.createTextNode(t(item.id) + (count ? ' · '+count : '')));
    button.addEventListener('click',()=>{category=item.id;subcategory='all';priceFilter='all';renderCategories();renderPlaces();});
    return button;
  }));
  renderSubcategories();
  renderPriceFilters();
}
function renderSubcategories(){
  const host=$('subcategories');
  if(!host)return;
  if(category==='all'||!subDefsFor(category).length){
    host.hidden=true;host.replaceChildren();return;
  }
  const catPlaces=places.filter(p=>getCategory(p.category).id===category);
  const available=subDefsFor(category).map(def=>({def,count:catPlaces.filter(p=>def.test(p)).length})).filter(row=>row.count>0);
  if(available.length<2){
    host.hidden=true;host.replaceChildren();subcategory='all';return;
  }
  if(!available.some(row=>row.def.id===subcategory))subcategory='all';
  const makeChip=(emoji,label,count,active,onClick)=>{
    const button=el('button','chip');button.type='button';
    button.setAttribute('aria-pressed',String(active));
    button.append(el('span','category-emoji',emoji),document.createTextNode(label+(count?' · '+count:'')));
    button.addEventListener('click',onClick);
    return button;
  };
  host.replaceChildren(
    makeChip(categoryEmoji(category),t('all'),catPlaces.length,subcategory==='all',()=>{subcategory='all';renderSubcategories();renderPriceFilters();renderPlaces();}),
    ...available.map(({def,count})=>makeChip(def.emoji,subLabel(def),count,subcategory===def.id,()=>{subcategory=def.id;renderSubcategories();renderPriceFilters();renderPlaces();}))
  );
  host.hidden=false;
}
function renderPriceFilters(){
  const host=$('pricefilters');
  if(!host)return;
  const base=places.filter(place=>(category==='all'||getCategory(place.category).id===category)&&matchesSub(place));
  const levels=[0,1,2,3,4].map(level=>({level,count:base.filter(place=>place.priceLevel===level).length})).filter(row=>row.count>0);
  if(levels.length<2){host.hidden=true;host.replaceChildren();priceFilter='all';return;}
  if(priceFilter!=='all'&&!levels.some(row=>String(row.level)===priceFilter))priceFilter='all';
  const makePriceChip=(level,label,count,active,onClick)=>{
    const button=el('button','chip');button.type='button';
    button.setAttribute('aria-pressed',String(active));
    button.append(el('span','price-dot'+(level===null?'':' p'+level)),document.createTextNode(label+(count?' · '+count:'')));
    button.addEventListener('click',onClick);
    return button;
  };
  host.replaceChildren(
    makePriceChip(null,t('priceAny'),base.length,priceFilter==='all',()=>{priceFilter='all';renderPriceFilters();renderPlaces();}),
    ...levels.map(({level,count})=>makePriceChip(level,level===0?t('free'):t(priceLevelKeys[level]),count,String(level)===priceFilter,()=>{priceFilter=String(level);renderPriceFilters();renderPlaces();}))
  );
  host.hidden=false;
}
function externalLink(text, url) {
  if (!url || !/^https:\/\//i.test(url)) return null;
  const anchor=el('a','',text);
  anchor.href=url;anchor.target='_blank';anchor.rel='noopener noreferrer';
  return anchor;
}
function detailContent(place) {
  const body=el('div','place-details');
  body.append(el('strong','',place.name),el('small','',placeType(place)));
  const price=priceNode(place);if(price){body.append(price);body.append(el('small','price-note',t('priceNote')));}
  if(place.description) body.append(el('p','',language==='ms'&&place.descriptionMs ? place.descriptionMs : place.description));
  if(place.address) body.append(el('p','address',place.address));
  if(place.precision && place.precision!=='venue') {
    body.append(el('p','precision',place.precision==='unresolved'?t('unresolved'):t('precision')+': '+t(place.precision==='street-level'?'street':place.precision)));
  }
  if(place.branchStatus && place.branchStatus!=='identified')body.append(el('p','precision',language==='ms'&&place.branchStatusMs ? place.branchStatusMs : place.branchStatus));
  const links=el('div','detail-links');
  if(hasPin(place)){
    links.append(el('h3','',t('navigate')));
    const nav=el('div','navigation-options');
    const here=el('button','nav-choice', '🗺️ '+t('inMap'));here.type='button';here.title=t('routePrivacy');
    here.addEventListener('click',()=>startRoute(place));nav.append(here);
    const loc=encodeURIComponent(place.lat+','+place.lng);
    const options=[['Google Maps','https://www.google.com/maps/dir/?api=1&destination='+loc],['Apple Maps','https://maps.apple.com/?daddr='+loc],['Waze','https://waze.com/ul?ll='+loc+'&navigate=yes']];
    options.forEach(([label,url])=>{const link=externalLink(label+' ↗',url);link.className='nav-choice';nav.append(link);});
    const copy=el('button','nav-choice',t('copyCoords'));copy.type='button';
    copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(place.lat+','+place.lng);copy.textContent=t('copied');}catch{copy.textContent=place.lat+','+place.lng;}});
    nav.append(copy);links.append(nav);
  }else{
    const search=externalLink(t('searchGoogle')+' ↗',place.mapSearchUrl);if(search)links.append(search);
  }
  const source=externalLink(t('locationSource')+' ↗',place.coordinateSource || place.addressSource);
  if(source) links.append(source);
  if(place.reels?.length){
    const reels=el('details','reel-links');
    reels.append(el('summary','',t('sourceReels')+' ('+place.reels.length+')'));
    place.reels.forEach((url,index)=>{
      const link=externalLink('Reel '+(place.reelNumbers?.[index]??index+1),url);
      if(link)reels.append(link);
    });
    body.append(reels);
  }
  body.append(links);
  return body;
}
function openPlace(place){
  activePopup?.remove();
  if(!hasPin(place)){
    const row=document.querySelector('[data-place-id="'+place.id+'"]');
    if(row?.nextElementSibling?.classList.contains('inline-detail'))return;
    document.querySelectorAll('.inline-detail').forEach(detail=>detail.remove());
    if(row){
      const detail=el('div','inline-detail');
      detail.append(detailContent(place));
      row.after(detail);
    }
    return;
  }
  if(matchMedia('(max-width:690px)').matches) closeMenu();
  gpsFollowing=false; openPlaceRef=place;
  map.flyTo({center:[place.lng,place.lat],zoom:Math.max(map.getZoom(),16),duration:600});
  activePopup=new maplibregl.Popup({offset:18, maxWidth:'300px'}).setLngLat([place.lng,place.lat]).setDOMContent(detailContent(place)).addTo(map);
  activePopup.on('close',()=>{if(openPlaceRef===place)openPlaceRef=null;});
}
function renderPlaces(keepPopup=false) {
  const query=$('search').value.trim().toLowerCase();
  const filtered=places.filter(p=>(category==='all'||getCategory(p.category).id===category)&&matchesSub(p)&&(priceFilter==='all'||String(p.priceLevel)===priceFilter)&&[p.name,p.description,p.descriptionMs,p.address,p.type,placeType(p),t(p.category),getCategory(p.category).label].some(v=>String(v||'').toLowerCase().includes(query)));
  $('place-count').textContent=filtered.length+' '+t(filtered.length===1?'place':'places');
  if(!keepPopup)activePopup?.remove();
  filteredPlaces=filtered;renderMarkers();
  if(keepPopup===true&&activePopup&&openPlaceRef&&hasPin(openPlaceRef))activePopup.setDOMContent(detailContent(openPlaceRef));
  const results=$('results');results.replaceChildren();
  if(!filtered.length){
    const empty=el('div','empty');
    empty.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-13a7 7 0 0 0-14 0c0 6.8 7 13 7 13Z"/><circle cx="12" cy="9" r="2.5"/></svg>';
    empty.append(el('strong','',t(places.length?'noMatch':'empty')),el('p','',t(places.length?'tryAgain':'emptyText')));
    results.append(empty);return;
  }
  filtered.forEach(place=>{
    const row=el('button','place-row');row.type='button';row.dataset.placeId=place.id;
    const dot=el('span','list-emoji',placeEmoji(place));
    const name=el('span');name.append(el('strong','',place.name),el('small','',placeType(place)+(hasPin(place)?'':' · '+t('unresolved'))));
    const price=priceNode(place,true);if(price)name.append(price);
    row.append(dot,name);results.append(row);
    row.addEventListener('click',()=>openPlace(place));
  });
}
function categoryEmoji(id){
  return {all:'📍',food:'🍽️',sights:'🏛️',fun:'🎡',shopping:'🛍️',nature:'🌳',nightlife:'🍸',stay:'🏨',transport:'🚆',other:'📍'}[id]||'📍';
}
function placeEmoji(place){
  const type=(place.type||'').toLowerCase(),name=place.name.toLowerCase();
  if(place.category==='food'){
    if(/aquarium/.test(type))return '🐠';
    if(/theme park/.test(type))return '🎢';
    if(/bird park/.test(type))return '🦜';
    if(/science/.test(type))return '🔬';
    if(/nasi lemak/.test(type+' '+name))return '🍚';
    if(/dim sum/.test(type+' '+name))return '🥟';
    if(/porridge/.test(type+' '+name))return '🥣';
    if(/hawker/.test(type+' '+name))return '🍢';
    if(/steak/.test(type+' '+name))return '🥩';
    if(/banana leaf|nasi kandar/.test(type+' '+name))return '🍛';
    if(/dessert|kunafa|quesillo|ice cream/.test(type+' '+name))return '🍨';
    if(/coffee|cafe|kopitiam|tea house/.test(type+' '+name))return /tea house/.test(type)?'🍵':'☕';
    if(/bakery|boulangerie|bread|bakehouse/.test(type+' '+name))return '🥐';
    if(/fries/.test(name))return '🍟';
    if(/fish/.test(name))return '🐟';
    if(/shawarma|damascus/.test(name))return '🌯';
    if(/roti/.test(name))return '🫓';
    if(/mee|noodle/.test(name))return '🍜';
    if(/sukiyaki/.test(name))return '🍲';
    if(/curry|amman/.test(name))return '🍛';
    if(/buffet/.test(type))return '🍱';
    return '🍽️';
  }
  if(type.includes('mosque'))return '🕌';
  if(type.includes('temple'))return '🛕';
  if(type.includes('museum')||type.includes('historic'))return '🏛️';
  if(type.includes('bridge'))return '🌉';
  if(type.includes('observation')||type.includes('landmark'))return '🗼';
  if(type.includes('street art')||type.includes('arts'))return '🎨';
  if(type.includes('district'))return '🏙️';
  if(type.includes('park')||type.includes('nature'))return '🌳';
  if(type.includes('waterfront'))return '🌊';
  if(type.includes('immersive'))return '🎭';
  if(type.includes('spa'))return '💆';
  if(type.includes('bookshop'))return '📚';
  if(type.includes('perfume'))return '🧴';
  if(type.includes('souvenir')||name.includes('batik'))return '🎁';
  return categoryEmoji(place.category);
}
function renderMarkers(){
  markers.forEach(marker=>marker.remove());markers=[];
  if(!map||!map.getSource('city-boundary'))return;
  const zoom=map.getZoom(),pinned=filteredPlaces.filter(hasPin),groups=[];
  if(zoom>=16){
    const byCoord=new Map();
    pinned.forEach(place=>{
      const key=place.lat.toFixed(6)+','+place.lng.toFixed(6);
      if(!byCoord.has(key))byCoord.set(key,[]);
      byCoord.get(key).push(place);
    });
    byCoord.forEach(list=>groups.push({places:list}));
  }else{
    for(const place of pinned){
      const point=map.project([place.lng,place.lat]);
      const group=groups.find(g=>Math.hypot(g.point.x-point.x,g.point.y-point.y)<42);
      if(group)group.places.push(place);else groups.push({point,places:[place]});
    }
  }
  const addPin=(place,lngLat,fanned=false)=>{
    const markerElement=el('button','place-marker');markerElement.type='button';
    if(fanned)markerElement.classList.add('fan-marker');
    markerElement.append(el('span','marker-emoji',placeEmoji(place)));
    markerElement.setAttribute('aria-label',place.name);markerElement.title=place.name;
    const marker=new maplibregl.Marker({element:markerElement}).setLngLat(lngLat).addTo(map);
    markers.push(marker);
    markerElement.addEventListener('click',event=>{event.stopPropagation();openPlace(place);});
  };
  groups.forEach(({places:group,point})=>{
    const first=group[0];
    if(group.length>1&&zoom>=16){
      const centerPx=map.project([first.lng,first.lat]);
      const radius=Math.min(42,18+group.length*3);
      group.forEach((place,index)=>{
        const angle=-Math.PI/2+index*2*Math.PI/group.length;
        addPin(place,map.unproject([centerPx.x+Math.cos(angle)*radius,centerPx.y+Math.sin(angle)*radius]),true);
      });
      return;
    }
    const center=point?map.unproject([point.x,point.y]):[first.lng,first.lat];
    if(group.length===1){addPin(first,center);return;}
    const markerElement=el('button','place-marker');
    markerElement.type='button';
    const emojiCounts=new Map();
    group.forEach(place=>{const emoji=placeEmoji(place);emojiCounts.set(emoji,(emojiCounts.get(emoji)||0)+1);});
    const emoji=[...emojiCounts].sort((a,b)=>b[1]-a[1])[0][0];
    markerElement.append(el('span','marker-emoji',emoji));
    markerElement.classList.add('group-marker');markerElement.append(el('span','marker-count',String(group.length)));
    markerElement.setAttribute('aria-label',group.length+' '+t('nearby'));markerElement.title=t('choosePlace');
    const marker=new maplibregl.Marker({element:markerElement}).setLngLat(center).addTo(map);
    markers.push(marker);
    markerElement.addEventListener('click',event=>{
      event.stopPropagation();
      activePopup?.remove();
      if(matchMedia('(max-width:690px)').matches)closeMenu();
      gpsFollowing=false;
      map.flyTo({center,zoom:16.5,duration:550});
    });
  });
}
function closeMenu(){setMenu(false);}
function setMapLabels(show){
  if(!map)return;
  (map.getStyle()?.layers||[]).filter(layer=>['place','transportation_name','water_name'].includes(layer['source-layer'])).forEach(layer=>{
    if(map.getLayer(layer.id))map.setLayoutProperty(layer.id,'visibility',show?'visible':'none');
  });
}
function setMenu(open){
  $('places-panel').classList.toggle('is-open',open);
  $('menu-toggle').setAttribute('aria-expanded',String(open));
  $('menu-toggle').hidden=open;
  $('places-panel').inert=!open;
  document.body.classList.toggle('menu-open',open);
  if(matchMedia('(max-width:690px)').matches)setMapLabels(!open);
}
function applyLanguage(){
  document.documentElement.lang=language;
  document.querySelectorAll('[data-i18n]').forEach(n=>n.textContent=t(n.dataset.i18n));
  $('search').placeholder=t('search');$('search').setAttribute('aria-label',t('search'));
  $('menu-toggle').setAttribute('aria-label',t('openMenu'));$('menu-close').setAttribute('aria-label',t('closeMenu'));
  $('categories').setAttribute('aria-label',t('filters'));
  $('pricefilters').setAttribute('aria-label',t('priceFilters'));
  $('disclaimer-close').setAttribute('aria-label',t('close'));
  $('fit-city').setAttribute('aria-label',t('fullCity'));$('locate-map').setAttribute('aria-label',t('myLocation'));
  $('language-toggle').textContent=language==='en'?'BM':'EN';
  $('language-toggle').setAttribute('aria-label',language==='en'?'Tukar ke Bahasa Melayu':'Switch to English');
  $('language-toggle').title=language==='en'?'Bahasa Melayu':'English';
  renderCategories();renderPlaces(true);updateGpsUi();renderRoute();
}
function styleMap(style){
  style.layers=style.layers.filter(layer=>layer['source-layer']!=='poi'&&layer['source-layer']!=='aerodrome_label'&&layer.id!=='building-3d');
  const colors={background:['background-color','#f5f2e9'],water:['fill-color','#9bcbd2'],park:['fill-color','#cee1c4'],park_outline:['line-color','#9cba9c'],landcover_wood:['fill-color','#c4d9b8'],landcover_grass:['fill-color','#dce8ca'],building:['fill-color','#dcd8cd'],road_minor_casing:['line-color','#b8bbb1'],road_secondary_tertiary:['line-color','#fff6d6'],road_trunk_primary:['line-color','#f2d89a'],road_motorway:['line-color','#e9b580']};
  style.layers.forEach(layer=>{const change=colors[layer.id];if(change)layer.paint[change[0]]=change[1];});
  return style;
}
async function checkedJSON(url){const response=await fetch(url);if(!response.ok)throw Error(response.status+' '+url);return response.json();}
async function init(){
  renderCategories();renderPlaces();
  $('search').addEventListener('input',()=>renderPlaces('keep'));
  $('fit-city').addEventListener('click',showCity);
  $('locate-map').addEventListener('click',startGps);
  $('gps-stop').addEventListener('click',stopGps);
  $('location-toggle').addEventListener('click',toggleLocation);
  $('menu-toggle').addEventListener('click',()=>setMenu(true));
  $('menu-close').addEventListener('click',closeMenu);
  $('refresh-route').addEventListener('click',()=>fetchRoute(true));
  $('clear-route').addEventListener('click',clearRoute);
  $('language-toggle').addEventListener('click',()=>{language=language==='en'?'ms':'en';try{localStorage.setItem('kl-language',language);}catch{}applyLanguage();});
  const disclaimer=$('disclaimer-dialog');
  $('disclaimer-open').addEventListener('click',()=>{if(!disclaimer.open)disclaimer.showModal();});
  $('disclaimer-close').addEventListener('click',()=>disclaimer.close());
  $('disclaimer-ok').addEventListener('click',()=>disclaimer.close());
  disclaimer.addEventListener('click',event=>{if(event.target===disclaimer)disclaimer.close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){activePopup?.remove();closeMenu();}});
  setMenu(!matchMedia('(max-width:690px)').matches);applyLanguage();
  try{
    const [style,boundary,data]=await Promise.all([checkedJSON('https://tiles.openfreemap.org/styles/liberty'),checkedJSON('./boundary.geojson'),checkedJSON('./places.json')]);
    places=data.filter(p=>p&&typeof p.name==='string'&&(hasPin(p)||p.precision==='unresolved'));
    renderCategories();
    map=new maplibregl.Map({container:'map',style:styleMap(style),center:[101.692,3.143],zoom:12.5,maxBounds:viewBounds,minZoom:10,maxZoom:20,dragRotate:false,touchPitch:false,attributionControl:true});
    map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
    map.addControl(new maplibregl.ScaleControl({maxWidth:95,unit:'metric'}),'bottom-left');
    map.on('load',()=>{
      const outer=[[100,2],[103,2],[103,5],[100,5],[100,2]];
      const ring=boundary.geometry.coordinates[0];
      map.addSource('outside-city',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[outer,ring]}}});
      map.addLayer({id:'outside-city',type:'fill',source:'outside-city',paint:{'fill-color':'#f5f2e9','fill-opacity':0.97}});
      map.addSource('city-boundary',{type:'geojson',data:boundary});
      map.addLayer({id:'city-boundary',type:'line',source:'city-boundary',paint:{'line-color':'#43836b','line-width':1.6,'line-opacity':0.9,'line-dasharray':[3,2]}});
      setupNavigation();message('');renderPlaces();
      if(matchMedia('(max-width:690px)').matches)setMapLabels(!document.body.classList.contains('menu-open'));
      map.on('moveend',renderMarkers);
      map.on('idle',()=>{if(!markers.length&&filteredPlaces.some(hasPin))renderMarkers();});
    });
    map.on('error',e=>{if(!map.loaded())message(t('loading'));});
    map.on('idle',()=>message(''));
    window.addEventListener('resize',()=>{map.resize();setMapLabels(!matchMedia('(max-width:690px)').matches||!document.body.classList.contains('menu-open'));});
  }catch(error){console.error(error);message(t('loadError'));}
}
init();
