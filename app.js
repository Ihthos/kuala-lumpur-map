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
let map, places = [], markers = [], activePopup, openPlaceRef=null, category = 'all', filteredPlaces=[];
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
    button.addEventListener('click',()=>{category=item.id;renderCategories();renderPlaces();});
    return button;
  }));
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
  const filtered=places.filter(p=>(category==='all'||getCategory(p.category).id===category)&&[p.name,p.description,p.descriptionMs,p.address,p.type,placeType(p),t(p.category),getCategory(p.category).label].some(v=>String(v||'').toLowerCase().includes(query)));
  $('place-count').textContent=filtered.length+' '+t(filtered.length===1?'place':'places');
  if(!keepPopup)activePopup?.remove();
  filteredPlaces=filtered;renderMarkers();
  if(keepPopup&&activePopup&&openPlaceRef&&hasPin(openPlaceRef))activePopup.setDOMContent(detailContent(openPlaceRef));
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
  const groups=[];
  for(const place of filteredPlaces.filter(hasPin)){
    const point=map.project([place.lng,place.lat]);
    const group=groups.find(g=>Math.hypot(g.point.x-point.x,g.point.y-point.y)<42);
    if(group)group.places.push(place);else groups.push({point,places:[place]});
  }
  groups.forEach(({places:group})=>{
    const first=group[0];
    const same=group.every(p=>p.lat===first.lat&&p.lng===first.lng);
    const center=group.reduce((sum,p)=>[sum[0]+p.lng/group.length,sum[1]+p.lat/group.length],[0,0]);
    const markerElement=el('button','place-marker');
    markerElement.type='button';
    const emojiCounts=new Map();
    group.forEach(place=>{const emoji=placeEmoji(place);emojiCounts.set(emoji,(emojiCounts.get(emoji)||0)+1);});
    const emoji=[...emojiCounts].sort((a,b)=>b[1]-a[1])[0][0];
    markerElement.append(el('span','marker-emoji',emoji));
    if(group.length>1){markerElement.classList.add('group-marker');markerElement.append(el('span','marker-count',String(group.length)));}
    markerElement.setAttribute('aria-label',group.length>1?group.length+' '+t(same?'atLocation':'nearby'):first.name);
    const marker=new maplibregl.Marker({element:markerElement}).setLngLat(center).addTo(map);
    markers.push(marker);
    markerElement.addEventListener('click',event=>{
      event.stopPropagation();
      if(group.length===1){openPlace(first);return;}
      activePopup?.remove();closeMenu();
      if(!same&&map.getZoom()<16){
        gpsFollowing=false;map.flyTo({center,zoom:Math.min(16,map.getZoom()+2),duration:450});return;
      }
      const panel=el('div','group-popup');
      panel.append(el('strong','',group.length+' '+t(same?'atLocation':'nearby')));
      group.forEach(place=>{
        const button=el('button','place-row',placeEmoji(place)+' '+place.name);
        button.type='button';button.addEventListener('click',()=>openPlace(place));panel.append(button);
      });
      activePopup=new maplibregl.Popup({offset:18,maxWidth:'300px'}).setLngLat(center).setDOMContent(panel).addTo(map);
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
  $('search').addEventListener('input',renderPlaces);
  $('fit-city').addEventListener('click',showCity);
  $('locate-map').addEventListener('click',startGps);
  $('gps-stop').addEventListener('click',stopGps);
  $('location-toggle').addEventListener('click',toggleLocation);
  $('menu-toggle').addEventListener('click',()=>setMenu(true));
  $('menu-close').addEventListener('click',closeMenu);
  $('refresh-route').addEventListener('click',()=>fetchRoute(true));
  $('clear-route').addEventListener('click',clearRoute);
  $('language-toggle').addEventListener('click',()=>{language=language==='en'?'ms':'en';try{localStorage.setItem('kl-language',language);}catch{}applyLanguage();});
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
