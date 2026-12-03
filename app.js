/* 只读展示页：所有数据来自 data/catalog.json 静态快照，无任何 /api 调用。 */
const siteNames={US:'美国',UK:'英国',DE:'德国',FR:'法国',VN:'越南'};
const state={datasets:[],market:{},page:'downloads'};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthsFor=(channel,site,category)=>[...new Set(state.datasets.filter(d=>d.channel===channel&&d.site===site&&d.category===category).map(d=>d.month))].sort().reverse();
const categoriesFor=(channel,site)=>[...new Set(state.datasets.filter(d=>d.channel===channel&&d.site===site).map(d=>d.category))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
const labelMonth=m=>/^\d{4}-\d{2}$/.test(m)?`${m.slice(0,4)}年${Number(m.slice(5))}月`:m;
const fmtNumber=n=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0}).format(Number(n)||0);
const fmtMoney=(n,currency)=>new Intl.NumberFormat('en-US',{style:'currency',currency:currency||'USD',maximumFractionDigits:0}).format(Number(n)||0);
const channelLabel=c=>c==='amazon'?'Amazon':'TikTok';

function setOptions(select,items,selected,label){
  select.innerHTML=items.length?items.map(v=>`<option value="${esc(v)}">${esc(label?label(v):v)}</option>`).join(''):'<option value="">暂无可用数据</option>';
  if(items.includes(selected))select.value=selected;
}
function syncFilterControls(prefix,previous={}){
  const channel=$(`#${prefix}Channel`),site=$(`#${prefix}Site`),category=$(`#${prefix}Category`),month=$(`#${prefix}Month`);
  const channels=[...new Set(state.datasets.map(d=>d.channel))];
  setOptions(channel,channels,previous.channel||channel.value,channelLabel);
  const sites=[...new Set(state.datasets.filter(d=>d.channel===channel.value).map(d=>d.site))];
  setOptions(site,sites,previous.site||site.value,v=>siteNames[v]||v);
  const cats=categoriesFor(channel.value,site.value);setOptions(category,cats,previous.category||category.value);
  const months=monthsFor(channel.value,site.value,category.value);setOptions(month,months,previous.month||month.value,labelMonth);
}
function syncDownloadControls(previous={}){
  const channel=$('#downloadChannel'),site=$('#downloadSite'),category=$('#downloadCategory'),months=$('#downloadMonthOptions');
  const channels=[...new Set(state.datasets.map(d=>d.channel))];setOptions(channel,channels,previous.channel||channel.value,channelLabel);
  const sites=[...new Set(state.datasets.filter(d=>d.channel===channel.value).map(d=>d.site))];setOptions(site,sites,previous.site||site.value,v=>siteNames[v]||v);
  const cats=categoriesFor(channel.value,site.value);setOptions(category,cats,previous.category||category.value);
  const available=monthsFor(channel.value,site.value,category.value),want=previous.months||[available[0]];
  months.innerHTML=available.map(m=>`<label class="month-choice"><input type="checkbox" value="${esc(m)}" ${want.includes(m)?'checked':''}><span>${labelMonth(m)}</span></label>`).join('')||'<p class="empty">该筛选条件暂无数据月份。</p>';
  $('#selectionText').textContent=`已选择 ${months.querySelectorAll('input:checked').length} 个月份`;
  $('#packageCount').textContent=`${available.length} 个数据文件`;
  $('#downloadRows').innerHTML=available.map(m=>{
    const d=state.datasets.find(x=>x.channel===channel.value&&x.site===site.value&&x.category===category.value&&x.month===m);
    const csv=d?.csv?`<a class="download-link" href="${esc(d.csv)}" download>CSV ↓</a>`:'—';
    return `<tr><td>${channelLabel(channel.value)}</td><td>${esc(siteNames[site.value]||site.value)}</td><td>${esc(category.value)}</td><td>${labelMonth(m)}</td><td>${fmtNumber(d?.sampled_products)} 个去重商品</td><td><span class="file-type">${esc(d?.source||'数据')}</span></td><td>${esc(d?.updated_at||'')}</td><td>${csv}</td></tr>`;
  }).join('')||'<tr><td colspan="8">当前没有可下载数据</td></tr>';
}

/* 读取随仓库一起发布的静态快照（无后端） */
async function loadCatalog(){
  const response=await fetch('data/catalog.json',{cache:'no-store'});
  if(!response.ok)throw new Error('无法读取静态数据快照');
  const payload=await response.json();
  state.datasets=payload.datasets||[];
  state.market=payload.market||{};
  $('#generatedAt').textContent=payload.generated_at||'—';
  syncDownloadControls();syncFilterControls('overview');renderOverview();
}
function chosenMonths(){return [...$('#downloadMonthOptions').querySelectorAll('input:checked')].map(x=>x.value).sort();}
function filenameBase(v){return String(v||'data').replace(/[^\w\u4e00-\u9fff.-]+/g,'_').slice(0,60);}
async function downloadSelected(){
  const channel=$('#downloadChannel').value,site=$('#downloadSite').value,category=$('#downloadCategory').value,months=chosenMonths();
  if(!months.length){toast('请先选择月份');return;}
  const rows=months.map(m=>state.datasets.find(x=>x.channel===channel&&x.site===site&&x.category===category&&x.month===m)).filter(Boolean);
  const links=rows.map(d=>d?.csv).filter(Boolean);
  if(!links.length){toast('所选月份没有可下载文件');return;}
  for(const href of links){const a=document.createElement('a');a.href=href;a.download=href.split('/').pop()||'data.csv';document.body.appendChild(a);a.click();a.remove();}
  toast(`已下载 ${links.length} 个 CSV 文件`);
}

/* 从快照的 market 映射里取数据集（market key 规则同后端 _key） */
function marketKey(channel,site,category,month){
  let h=0;for(const ch of category)h=(h*31+ch.codePointAt(0))>>>0;
  // 后端使用 sha256(类目)[:12]；快照生成时已写入 dataset.key，优先用它查找
  const found=state.datasets.find(d=>d.channel===channel&&d.site===site&&d.category===category&&d.month===month);
  return found?.key;
}
async function loadMarket(){
  const channel=$('#overviewChannel').value,site=$('#overviewSite').value,category=$('#overviewCategory').value,month=$('#overviewMonth').value;
  if(!channel||!site||!category||!month)return null;
  const key=marketKey(channel,site,category,month);
  return key?(state.market[key]||null):null;
}
function monthOffset(month,offset){const [y,m]=month.split('-').map(Number),date=new Date(Date.UTC(y,m-1+offset,1));return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}`;}
function comparable(data,month){return state.datasets.find(x=>x.channel===data.channel&&x.site===data.site&&x.category===data.category&&x.month===month);}
function moneyDelta(value,currency){if(value===null||value===undefined)return '—';return `${value>=0?'+':''}${fmtMoney(value,currency)}`;}

function renderTrend(datasets,current){
  const svg=$('#trendChart'),rows=$('#trendRows');
  const trend=datasets.filter(x=>x.channel===current.channel&&x.site===current.site&&x.category===current.category).sort((a,b)=>a.month.localeCompare(b.month)).slice(-12);
  if(!trend.length){svg.innerHTML='';rows.innerHTML='<tr><td colspan="4">没有可绘制的月度数据</td></tr>';return;}
  const yoy=trend.map(d=>{const prior=comparable(d,monthOffset(d.month,-12));return prior?Number(d.metrics.revenue)-Number(prior.metrics.revenue):null;});
  const knownYoy=yoy.filter(v=>v!==null);
  const maxR=Math.max(1,...trend.map(x=>Number(x.metrics?.revenue)||0)),maxS=Math.max(1,...trend.map(x=>Number(x.metrics?.sales)||0));
  const minY=knownYoy.length?Math.min(...knownYoy):0,maxY=knownYoy.length?Math.max(...knownYoy):1,rangeY=Math.max(1,maxY-minY);
  const x0=76,x1=850,y0=22,y1=220,w=(x1-x0)/trend.length,bw=Math.min(28,w*.28);let body='';
  for(let g=0;g<4;g++){const y=y0+(y1-y0)*g/3;body+=`<line class="grid-line" x1="${x0}" y1="${y}" x2="${x1}" y2="${y}"/><text class="axis-label" x="3" y="${y+4}">${fmtMoney(maxR*(1-g/3),current.currency)}</text><text class="axis-label" x="856" y="${y+4}">${fmtNumber(maxS*(1-g/3))}</text>`;}
  const points=[];
  trend.forEach((d,i)=>{
    const x=x0+w*i+w/2,rh=(Number(d.metrics?.revenue)||0)/maxR*(y1-y0),sh=(Number(d.metrics?.sales)||0)/maxS*(y1-y0);
    body+=`<rect class="bar-amazon" x="${x-bw-3}" y="${y1-rh}" width="${bw}" height="${rh}" rx="4"><title>${labelMonth(d.month)} 销额 ${fmtMoney(d.metrics.revenue,d.currency)}</title></rect><rect class="bar-tiktok" x="${x+3}" y="${y1-sh}" width="${bw}" height="${sh}" rx="4"><title>${labelMonth(d.month)} 销量 ${fmtNumber(d.metrics.sales)}</title></rect><text class="axis-label" x="${x}" y="${y1+21}" text-anchor="middle">${Number(d.month.slice(5))}月</text>`;
    if(yoy[i]!==null){const y=y1-((yoy[i]-minY)/rangeY)*(y1-y0);points.push({x,y,value:yoy[i],month:d.month,currency:d.currency});}
  });
  if(points.length){body+=`<polyline class="yoy-line" points="${points.map(p=>`${p.x},${p.y}`).join(' ')}"/>`;points.forEach(p=>{body+=`<circle class="yoy-dot" cx="${p.x}" cy="${p.y}" r="3"><title>${labelMonth(p.month)} 同比 ${moneyDelta(p.value,p.currency)}</title></circle>`;});}
  svg.innerHTML=body;
  rows.innerHTML=trend.map((d,i)=>`<tr><td>${labelMonth(d.month)}</td><td>${fmtMoney(d.metrics.revenue,d.currency)}</td><td>${fmtNumber(d.metrics.sales)}</td><td>${yoy[i]===null?'—':moneyDelta(yoy[i],d.currency)}</td></tr>`).join('');
}

function renderOverview(){
  loadMarket().then(data=>{
    if(!data){
      $('#overviewScope').textContent='当前站点/类目暂无数据。';
      $('#revenueValue').textContent='—';$('#unitsValue').textContent='—';$('#activeValue').textContent='—';$('#newValue').textContent='—';
      $('#revenueDelta').textContent='等待数据';$('#unitsDelta').textContent='等待数据';
      $('#brandRows').innerHTML='<tr><td colspan="6">暂无数据</td></tr>';$('#newProductRows').innerHTML='<tr><td colspan="5">暂无新上架产品数据</td></tr>';renderTrend([],{});return;
    }
    const priorYear=comparable(data,monthOffset(data.month,-12)),delta=priorYear?Number(data.metrics.revenue)-Number(priorYear.metrics.revenue):null,priorMonth=comparable(data,monthOffset(data.month,-1));
    $('#overviewScope').textContent=`${siteNames[data.site]||data.site} · ${channelLabel(data.channel)} · ${data.category} · ${labelMonth(data.month)} · ${data.dedupe_key==='parent_id'?'按父 ASIN 去重':'按商品 ID 去重'} · ${data.completeness==='partial'?'样本数据':'已导入数据'} · ${data.source}`;
    $('#revenueValue').textContent=fmtMoney(data.metrics.revenue,data.currency);
    $('#unitsValue').textContent=fmtNumber(data.metrics.sales);
    $('#activeValue').textContent=fmtNumber(data.metrics.products);
    $('#newValue').textContent=fmtNumber(data.metrics.new_products);
    $('#revenueDelta').textContent=delta===null?'暂无上年同期数据':`销额同比 ${moneyDelta(delta,data.currency)}`;
    $('#unitsDelta').textContent=`${data.source}`;
    $('#activeLabel').textContent=data.channel==='amazon'?'去重父体数':'去重商品数';
    $('#brandRows').innerHTML=(data.brands||[]).slice(0,10).map(b=>{
      const py=priorYear?.brands?.find(x=>x.brand===b.brand),pm=priorMonth?.brands?.find(x=>x.brand===b.brand);
      const brandDelta=py?Number(b.revenue)-Number(py.revenue):null,rankDelta=pm?Number(pm.rank)-Number(b.rank):null;
      const rankText=rankDelta===null?'—':rankDelta>0?`▲ +${rankDelta}`:rankDelta<0?`▼ ${rankDelta}`:'— 0';
      return `<tr><td><span class="rank-number ${b.rank<=3?'top':''}">${b.rank}</span></td><td>${esc(b.brand)}</td><td>${fmtMoney(b.revenue,data.currency)}</td><td>${fmtNumber(b.sales)}</td><td>${brandDelta===null?'—':moneyDelta(brandDelta,data.currency)}</td><td>${rankText}</td></tr>`;
    }).join('')||'<tr><td colspan="6">暂无品牌数据</td></tr>';
    $('#newProductRows').innerHTML=(data.new_products||[]).map(p=>`<tr><td>${esc(p.title||p.product_id)}</td><td>${esc(p.first_listed_on)}</td><td>${fmtNumber(p.rank)}</td><td>${fmtNumber(p.sales)}</td><td>${fmtMoney(p.revenue,data.currency)}</td></tr>`).join('')||'<tr><td colspan="5">暂无新上架产品数据</td></tr>';
    $('#newProductsCount').textContent=`${data.metrics.new_products} 个新品`;
    renderTrend(state.datasets,data);
  });
}

function toast(message){const t=$('#toast');t.textContent=message;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3200);}
function setPage(page){state.page=page;document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===page));document.querySelectorAll('.page').forEach(s=>s.classList.toggle('active',s.id===`${page}Page`));$('#pageTitle').textContent=page==='downloads'?'数据下载':'大盘概况';}
/* ---- 静态登录：sha256(用户名 + ':' + 密码) 比对，会话存 sessionStorage ---- */
const LOGIN_USER = 'bear001';
// sha256("bear001:bear001")，源码中不出现明文密码
const LOGIN_PASS_HASH = 'a5f9102fe9a3af3ac93a8bf0a89da7e1a8436098f229b100d2351a959a333efa';

async function sha256hex(text){
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function isUnlocked(){return sessionStorage.getItem('besttAuth')==='1';}
function showApp(){
  document.body.classList.remove('locked');
  const overlay=$('#loginOverlay');
  if(overlay) overlay.classList.add('hidden');
}
function showLogin(){
  document.body.classList.add('locked');
  const overlay=$('#loginOverlay');
  if(overlay) overlay.classList.remove('hidden');
}
function initLogin(){
  if(isUnlocked()){showApp();return;}
  showLogin();
  $('#loginForm').addEventListener('submit', async e=>{
    e.preventDefault();
    const user=$('#loginUser').value.trim();
    const pass=$('#loginPass').value;
    const hash=await sha256hex(`${user}:${pass}`);
    if(user===LOGIN_USER && hash===LOGIN_PASS_HASH){
      sessionStorage.setItem('besttAuth','1');
      $('#loginError').textContent='';
      showApp();
      loadCatalog().catch(err=>toast(err.message||'无法读取静态数据快照'));
    }else{
      $('#loginError').textContent='用户名或密码错误，请重试。';
      $('#loginPass').value='';
    }
  });
  const logout=$('#logoutBtn');
  if(logout) logout.addEventListener('click',()=>{
    sessionStorage.removeItem('besttAuth');
    showLogin();
  });
}

document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>setPage(b.dataset.page)));
for(const prefix of ['overview']){for(const id of ['Channel','Site','Category','Month'])$(`#${prefix}${id}`).addEventListener('change',()=>{syncFilterControls(prefix);renderOverview();});}
for(const id of ['downloadChannel','downloadSite','downloadCategory'])$(`#${id}`).addEventListener('change',()=>syncDownloadControls());
$('#downloadMonthOptions').addEventListener('change',()=>{$('#selectionText').textContent=`已选择 ${chosenMonths().length} 个月份`;});
$('#selectAllMonths').addEventListener('click',()=>{$('#downloadMonthOptions').querySelectorAll('input').forEach(x=>x.checked=true);$('#selectionText').textContent=`已选择 ${chosenMonths().length} 个月份`;});
$('#clearMonths').addEventListener('click',()=>{$('#downloadMonthOptions').querySelectorAll('input').forEach(x=>x.checked=false);$('#selectionText').textContent='已选择 0 个月份';});
$('#downloadBtn').addEventListener('click',downloadSelected);
initLogin();
if(isUnlocked()) loadCatalog().catch(e=>toast(e.message||'无法读取静态数据快照'));
