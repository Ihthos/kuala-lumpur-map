/* GPS fixes remain on-device until a user selects an in-map route. */
let gpsWatch=null,gpsFix=null,gpsMarker=null,gpsFollowing=false,gpsStatus='off';
let destination=null,lastRouteFix=null,lastRouteTime=0,routeGeneration=0,routeBusy=false,routeResult=null;
const emptyGeo={type:'FeatureCollection',features:[]};
function feature(geometry){return {type:'Feature',properties:{},geometry};}
function setupNavigation(){
  map.addSource('gps-accuracy',{type:'geojson',data:emptyGeo});
  map.addLayer({id:'gps-accuracy',type:'fill',source:'gps-accuracy',paint:{'fill-color':'#1684e5','fill-opacity':0.12}});
  map.addLayer({id:'gps-edge',type:'line',source:'gps-accuracy',paint:{'line-color':'#1684e5','line-opacity':0.55,'line-width':1}});
  map.addSource('driving-route',{type:'geojson',data:emptyGeo});
  map.addLayer({id:'route-outline',type:'line',source:'driving-route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'white','line-width':9}});
  map.addLayer({id:'route-line',type:'line',source:'driving-route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#0875c1','line-width':5.5}});
  if(gpsFix)updateGpsMarker(gpsFix);
  map.on('dragstart',()=>{gpsFollowing=false;});
  map.on('zoomstart',event=>{if(event.originalEvent)gpsFollowing=false;});
}
function updateGpsUi(){
  const active=gpsWatch!==null;
  const precision=gpsFix&&active?' ±'+Math.round(gpsFix.accuracy)+' m':'';
  $('location-status').textContent=t(gpsStatus)+precision;
  $('gps-badge').textContent=t(gpsStatus)+precision;
  $('gps-badge').hidden=!active && gpsStatus==='off';
  $('location-toggle').textContent=t(active?'stop':'enable');
  $('gps-stop').hidden=!active;
  $('locate-map').setAttribute('aria-pressed',String(active));
  document.querySelector('.sidebar-footer').classList.toggle('active',active);
}
function accuracyPolygon(fix){
  const points=[],radius=fix.accuracy/111320,longitudeFactor=Math.cos(fix.latitude*Math.PI/180);
  for(let i=0;i<=64;i++){const a=i*2*Math.PI/64;points.push([fix.longitude+Math.cos(a)*radius/longitudeFactor,fix.latitude+Math.sin(a)*radius]);}
  return feature({type:'Polygon',coordinates:[points]});
}
function distanceMeters(a,b){
  const lat=(b.latitude-a.latitude)*Math.PI/180,lng=(b.longitude-a.longitude)*Math.PI/180;
  const h=Math.sin(lat/2)**2+Math.cos(a.latitude*Math.PI/180)*Math.cos(b.latitude*Math.PI/180)*Math.sin(lng/2)**2;
  return 6371000*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
function centerGps(){
  if(gpsFix&&map){
    map.easeTo({center:[gpsFix.longitude,gpsFix.latitude],zoom:Math.max(map.getZoom(),16),duration:400});
  }
}
function updateGpsMarker(fix){
  if(map?.getSource('gps-accuracy')){
      map.getSource('gps-accuracy').setData(accuracyPolygon(fix));
      if(!gpsMarker){
        const dot=el('div','gps-dot');dot.setAttribute('aria-label','GPS');
        gpsMarker=new maplibregl.Marker({element:dot}).setLngLat([fix.longitude,fix.latitude]).addTo(map);
      }else gpsMarker.setLngLat([fix.longitude,fix.latitude]);
    }
}
function startGps(){
  if(gpsWatch!==null){gpsFollowing=true;centerGps();return;}
  if(!navigator.geolocation||!window.isSecureContext){gpsStatus='unavailable';updateGpsUi();return;}
  gpsFollowing=true;gpsStatus='finding';
  gpsWatch=navigator.geolocation.watchPosition(({coords})=>{
    gpsFix=coords;gpsStatus='live';
    updateGpsMarker(coords);
    if(coords.longitude<viewBounds[0][0]||coords.longitude>viewBounds[1][0]||coords.latitude<viewBounds[0][1]||coords.latitude>viewBounds[1][1])gpsStatus='outside';
    else if(gpsFollowing)centerGps();
    updateGpsUi();
    if(destination&&distanceMeters(coords,{latitude:destination.lat,longitude:destination.lng})<35){routeResult='arrival';renderRoute();}
    else if(destination&&(!lastRouteFix||(Date.now()-lastRouteTime>30000&&distanceMeters(lastRouteFix,coords)>150)))fetchRoute(!lastRouteFix);
  },error=>{
    if(error.code===1){stopGps();gpsStatus='denied';}
    else gpsStatus='unavailable';
    if(destination){routeResult='routeError';renderRoute();}
    updateGpsUi();
  },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
  updateGpsUi();
}
function stopGps(){
  if(gpsWatch!==null)navigator.geolocation.clearWatch(gpsWatch);
  gpsWatch=null;gpsFix=null;gpsFollowing=false;gpsStatus='off';
  gpsMarker?.remove();gpsMarker=null;
  map?.getSource('gps-accuracy')?.setData(emptyGeo);
  if(destination)clearRoute();
  updateGpsUi();
}
function toggleLocation(){if(gpsWatch===null)startGps();else stopGps();}
function renderRoute(){
  $('route-card').hidden=!destination;
  if(!destination)return;
  $('route-name').textContent=destination.name;
  $('route-summary').textContent=typeof routeResult==='object'&&routeResult ? (routeResult.distance/1000).toFixed(1)+' '+t('routeKm')+' · '+Math.round(routeResult.duration/60)+' '+t('routeMin') : t(routeResult||'routeWait');
}
function startRoute(place){
  if(!hasPin(place))return;
  destination=place;lastRouteFix=null;routeResult='routeWait';routeGeneration++;routeBusy=false;gpsFollowing=true;
  map?.getSource('driving-route')?.setData(emptyGeo);
  activePopup?.remove();closeMenu();renderRoute();
  if(gpsFix)fetchRoute(true);else startGps();
}
async function fetchRoute(force=false){
  if(!destination||!gpsFix||!map?.getSource('driving-route')||routeBusy&&!force)return;
  const generation=++routeGeneration,from=gpsFix,to=destination;
  routeBusy=true;lastRouteFix=from;lastRouteTime=Date.now();routeResult='routeLoading';renderRoute();
  try{
    const url='https://router.project-osrm.org/route/v1/driving/'+from.longitude+','+from.latitude+';'+to.lng+','+to.lat+'?overview=full&geometries=geojson';
    const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Route request failed');
    const data=await response.json(), route=data.routes?.[0];
    if(!route)throw Error('No route');
    if(generation!==routeGeneration)return;
    map.getSource('driving-route').setData(feature(route.geometry));
    routeResult=route;
    if(force){const bounds=new maplibregl.LngLatBounds();route.geometry.coordinates.forEach(p=>bounds.extend(p));map.fitBounds(bounds,{padding:55,maxZoom:16,duration:550});}
  }catch(error){if(generation===routeGeneration)routeResult='routeError';}
  finally{if(generation===routeGeneration){routeBusy=false;renderRoute();}}
}
function clearRoute(){
  destination=null;lastRouteFix=null;routeResult=null;routeGeneration++;routeBusy=false;
  map?.getSource('driving-route')?.setData(emptyGeo);renderRoute();
}
