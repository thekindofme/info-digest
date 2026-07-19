import { loadReadIds, markRead } from './read-state.js';
import { nextTheme, readTheme, THEME_STORAGE_KEY } from './theme-state.js';
const params = new URLSearchParams(location.search); const origin = params.get('origin');
const $ = (s) => document.querySelector(s); const frame = $('#digest'); const status = $('#status'); const toast = $('#toast');
let days = [], currentPath = '/', currentDate = null;
const readIds = loadReadIds(localStorage); let favoriteIds = new Set(); let readFilter = ['all','unread','read','favorite'].includes(localStorage.getItem('info-digest.read-filter')) ? localStorage.getItem('info-digest.read-filter') : 'all';
let selectedTheme = readTheme(localStorage);
frame.src = origin;
function message(text){toast.textContent=text;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),3500)}
function setStatus(s){status.textContent=s.busy?'Refreshing…':s.lastError?'Refresh failed':s.lastResult?.fetched!=null?`${s.lastResult.fetched} new · updated now`:'Ready';status.title=s.lastError??'';$('#refresh').classList.toggle('spinning',!!s.busy)}
function go(path){frame.src=origin+(path==='/'?'':path);currentPath=path;syncChrome()}
function command(type,data={}){frame.contentWindow?.postMessage({type,...data},'*')}
function syncReadState(){command('digest-read-state',{ids:[...readIds],favorites:[...favoriteIds],filter:readFilter})}
function niceDate(ymd){return new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'}).format(new Date(`${ymd}T12:00:00`))}
function shortDate(ymd){return new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(new Date(`${ymd}T12:00:00`))}
function renderDays(){
  const html=days.map((d,i)=>`<button class="day-row" data-date="${d.date}" aria-label="${niceDate(d.date)}, ${d.count} items"><span><b>${i===0?'Today':shortDate(d.date)}</b><small>${d.count} items</small></span><em>${d.topTopics.join(' · ')}</em></button>`).join('');
  $('#recent-days').innerHTML=html;$('#issue-list').innerHTML=html;
  document.querySelectorAll('.day-row').forEach(b=>b.onclick=()=>{go(b.dataset.date===days[0]?.date?'/':`/d/${b.dataset.date}/`);$('#issue-popover').hidden=true});syncChrome();
}
function syncChrome(){
  const latest=days[0]?.date;const idx=days.findIndex(d=>d.date===currentDate);const day=days[idx];
  $('#issue-title').textContent=day?niceDate(day.date):(currentPath.startsWith('/archive')?'All Digests':currentPath.startsWith('/topic')?'Topic':'Info Digest');
  $('#issue-subtitle').textContent=day?`${day.count} items${day.topTopics.length?' · '+day.topTopics.join(' · '):''}`:'';
  $('#latest').hidden=!day||day.date===latest;$('#older').disabled=idx<0||idx>=days.length-1;$('#newer').disabled=idx<=0;
  document.querySelectorAll('.day-row').forEach(b=>b.classList.toggle('selected',b.dataset.date===currentDate));
  $('#today-nav').classList.toggle('selected',currentPath==='/'||currentDate===latest);$('#archive-nav').classList.toggle('selected',currentPath.startsWith('/archive'));
}
window.addEventListener('message',async(e)=>{if(e.data?.type==='digest-item-read'){if(markRead(localStorage,readIds,e.data.id))syncReadState();return}if(e.data?.type==='digest-item-favorite'){const state=await window.digestDesktop.toggleFavorite(e.data.id);favoriteIds=new Set(state.favorites);syncReadState();return}if(e.data?.type!=='digest-location')return;currentPath=e.data.path;currentDate=e.data.date||null;syncChrome();syncReadState()});
frame.addEventListener('load',()=>{syncReadState();if(selectedTheme)window.digestDesktop.setTheme(selectedTheme)});
window.digestDesktop.status().then(setStatus);window.digestDesktop.onStatus(setStatus);window.digestDesktop.days().then(d=>{days=d;renderDays()});
window.digestDesktop.userState().then(state=>{favoriteIds=new Set(state.favorites);syncReadState()});
$('#today-nav').onclick=$('#latest').onclick=()=>go('/');$('#archive-nav').onclick=()=>go('/archive/');
$('#search-nav').onclick=$('#toolbar-search').onclick=()=>command('digest-search',{preserve:true});
$('#back').onclick=()=>command('digest-history',{direction:'back'});$('#forward').onclick=()=>command('digest-history',{direction:'forward'});
$('#older').onclick=()=>{const i=days.findIndex(d=>d.date===currentDate);if(i>=0&&i<days.length-1)go(`/d/${days[i+1].date}/`)};
$('#newer').onclick=()=>{const i=days.findIndex(d=>d.date===currentDate);if(i>0)go(i===1?'/':`/d/${days[i-1].date}/`)};
$('#issue').onclick=()=>{$('#issue-popover').hidden=!$('#issue-popover').hidden};
$('#sidebar-toggle').onclick=()=>document.body.classList.toggle('sidebar-collapsed');
$('#refresh').onclick=async()=>{try{message('Checking all sources…');const r=await window.digestDesktop.refresh();days=await window.digestDesktop.days();renderDays();go('/');message(`Updated: ${r.fetched} new items${r.errors.length?`, ${r.errors.length} sources failed`:''}`)}catch(error){message(`Refresh failed: ${error.message}`)}};
$('#export').onclick=async()=>{message('Preparing today’s Music playlist…');const r=await window.digestDesktop.exportToday();message(`Added ${r.files.length} tracks to Info Digest Daily`)};
$('#theme').onclick=()=>{selectedTheme=nextTheme(selectedTheme,matchMedia('(prefers-color-scheme: dark)').matches);localStorage.setItem(THEME_STORAGE_KEY,selectedTheme);document.documentElement.dataset.theme=selectedTheme;window.digestDesktop.setTheme(selectedTheme)};
$('#read-filter').value=readFilter;$('#read-filter').onchange=(e)=>{readFilter=e.target.value;localStorage.setItem('info-digest.read-filter',readFilter);syncReadState()};
window.digestDesktop.onCommand((c)=>({today:()=>go('/'),archive:()=>go('/archive/'),search:()=>command('digest-search',{preserve:true}),back:()=>command('digest-history',{direction:'back'}),forward:()=>command('digest-history',{direction:'forward'}),older:()=>$('#older').click(),newer:()=>$('#newer').click(),sidebar:()=>$('#sidebar-toggle').click(),export:()=>$('#export').click()}[c]?.()));
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#issue-popover').hidden=true});
