const $=id=>document.getElementById(id)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const hex=(x,n=4)=>'0x'+Number(x).toString(16).padStart(n,'0').toUpperCase()
const modes=['static','dynamic','dynamic-cache','dynamic-tlb','dynamic-cache-tlb']
const labels=['Static · Ideal memory','Dynamic · Ideal memory','Dynamic + Cache','Dynamic + TLB','Dynamic + Cache + TLB']
const groups=[
['0 · Datapath','phase0_basic'],
['1 · Hazards','sample_hazards haz_exmem haz_memwb haz_priority haz_x0 haz_load_use haz_store haz_immediate'],
['2A · Branches','sample_branch br_conditions br_load br_jumps br_pattern'],
['2B · Exceptions','trap_ecall trap_illegal trap_load trap_store trap_half trap_sh trap_shift trap_jalr trap_wrong_path'],
['2C · Prediction','sample_branch br_pattern'],
['3 · Memory','mem_temporal mem_spatial mem_conflict mem_pages mem_partial mem_hold mem_walk']]
const goals={
  "phase0_basic": "Follow the store of 0x100B to address 0x20 and the load into x8. XOR should leave 0x100E in x9.",
  "sample_hazards": "Watch 5 and 10 reach the adder through forwarding. After one load-use stall, x5 should hold 30 and x6 should hold 25.",
  "haz_exmem": "EX/MEM supplies the previous result (17) to both inputs. Expect 34 in x2.",
  "haz_memwb": "The subtractor receives 21 from MEM/WB and 3 from EX/MEM in the same cycle. Expect 18 in x3.",
  "haz_priority": "Two writes target x1. The newer value 11 takes priority over 3, so x2 should hold 22.",
  "haz_x0": "Writes and loads to x0 have no effect. Expect x2 = 0 and x3 = 7 with no load-use stall.",
  "haz_load_use": "The add needs the loaded value 23 on both inputs. Watch the one-cycle stall and the result 46 in x5.",
  "haz_store": "Follow 19 from address 0 to address 4. The dependent store waits one cycle. The final load should return 19.",
  "haz_immediate": "ADDI uses the constant 5. It does not read x5. Expect x3 = 5 without a load-use stall.",
  "sample_branch": "The loop adds 1 through 5. Follow the five BNE decisions and check that address 4 holds 15 at the end.",
  "br_conditions": "Each of the six branches resolves both ways. Compare signed and unsigned results for 1 and −1. Expect x3 = 42 and no write to x31.",
  "br_load": "The branch consumes 17 immediately after a load. Watch the wrong-path store disappear and x3 reload 17.",
  "br_jumps": "JAL saves 4 in x1. JALR clears the low bit of 5 and returns to address 4. Expect 7 in x3.",
  "br_pattern": "The inner decision alternates over 32 iterations. Compare prediction misses across the same 64 conditional branches.",
  "trap_wrong_path": "The taken branch squashes ECALL and an illegal instruction. Expect zero traps and x1 = 11.",
  "mem_temporal": "All 32 requests use one address. With both structures enabled, expect one cache miss and one TLB miss.",
  "mem_spatial": "Addresses advance by four bytes. Each line holds four words, so expect four cache misses in 32 requests with caching enabled.",
  "mem_conflict": "A 256-byte stride maps every address to one set. With both structures enabled, expect 16 cache misses and four TLB misses.",
  "mem_pages": "Each 1024-byte step crosses a page boundary. With both structures enabled, expect 16 TLB misses and 16 cache misses.",
  "mem_partial": "Compare signed and unsigned byte and halfword loads. After eviction and refill, expect x7 = 0xFFFF80FF.",
  "mem_hold": "Watch how memory waits interact with forwarding, a branch and a trap. The handler should load 42 and 41 into x5 and x6.",
  "mem_walk": "Five pages compete for four FIFO entries. The first page is evicted. Expect six misses in seven requests with the TLB enabled."
}
const faults = {
  ecall:'ECALL', illegal:'An illegal instruction', shift:'An invalid shift encoding',
  jalr:'An invalid JALR encoding', load:'A word load at address 2',
  store:'A word store at address 1', half:'A halfword load at address 1',
  sh:'A halfword store at address 3'
}
for(const [key,why] of Object.entries(faults))
 goals['trap_'+key]=why+' triggers a trap. Follow the redirect to 0x100. The older store completes, younger writes are squashed and x9 should reach 46.'
const tests=Object.keys(goals)
const names=['Pipeline','Registers & memory','Waveform','Write log','Compare modes','Metric guide']
const stages=['IF','ID','EX','MEM','WB'],titles=['Fetch','Decode','Execute','Memory','Writeback']
const colors=['#3161c2','#7743c0','#b45b07','#087b85','#087653'],tints=['#edf3ff','#f4efff','#fff4e1','#e7f7fa','#e5f8f0']
const style=i=>'style="--tone:'+colors[i]+';--tint:'+tints[i]+'"'
const tag=i=>'<span class="tag" '+style(i)+'>'+stages[i]+'</span>'
let name='sample_branch',group=2,data,idx=0,tab=0,timer,seq=0,busy=false,stop=false
$('mode').innerHTML=modes.map((m,i)=>'<option value="'+m+'">'+labels[i]+'</option>').join('')
$('compact').innerHTML=groups.map(([title,items],i)=>'<optgroup label="Phase '+title+'">'+items.split(' ').map(t=>'<option value="'+i+':'+t+'">'+title.split(' ')[0]+' · '+t+'</option>').join('')+'</optgroup>').join('')
$('compact').onchange=()=>{let [i,t]=$('compact').value.split(':');selectTest(+i,t)}
function library(){
 $('compact').value=group+':'+name
 let q=$('search').value.toLowerCase()
 $('list').innerHTML=groups.map(([title,items],i)=>{
 let links=items.split(' ').filter(t=>t.includes(q)).map(t=>'<button class="'+(group===i&&name===t?'active':'')+'" onclick="selectTest('+i+',\''+t+'\')">'+t+'</button>').join('')
 return links?'<h4>'+title+'</h4>'+links:''}).join('')||'No matching programs'
}
function selectTest(i,t){
 if(busy)return
 group=i;name=t;$('mode').selectedIndex=i===5?4:i===4?1:0
 tab=i===4?4:0;load()
}
function pause(){clearInterval(timer);timer=null;$('play').textContent='▶ Play'}
function error(e){$('error').hidden=false;$('error').textContent=e.message}
async function request(path,method='GET'){
 let r=await fetch(path,{method}),v=await r.json()
 if(!r.ok)throw Error(v.error||'Request failed')
 return v
}
async function load(){
 pause();let ticket=++seq;library()
 $('error').hidden=true;$('dashboard').hidden=true;$('metrics').innerHTML='';$('foot').textContent=''
 $('phase').textContent='Phase '+groups[group][0];$('name').textContent=name+'.s';$('goal').textContent=goals[name]
 try{
 const result=await request('/'+$('source').value+'/'+$('mode').value+'/'+name)
 if(ticket!==seq)return
 data=result
 if(!data.new&&$('source').value==='latest'){
 $('source').value='trace';error(Error('No new run for this selection. Showing original results. Select Run test to simulate it.'))
 data=await request('/trace/'+$('mode').value+'/'+name)
 if(ticket!==seq)return
 }
 const r=data.row
 let items=[['Trace check','✓ PASS'],['Cycles',r.cycles],['Retired',r.retired],['CPI',r.cpi],['Branches',r.branches],['Misses',r.misses],['Miss rate',pct(r.miss_pct)]]
 if(group===5)items.splice(4,3,['Wait cycles',r.waits],['Cache hit',pct(r.cache_hit_pct)],['TLB hit',pct(r.tlb_hit_pct)])
 if(group===3)items.splice(4,3,['Traps',r.traps],['Wait cycles',r.waits],['Branches',r.branches])
 $('metrics').innerHTML=items.map(([k,v],i)=>'<div><label>'+k+'</label><b class="'+(!i?'pass':'')+'">'+v+'</b></div>').join('')
 $('foot').textContent=(data.new?'Live run  /  Results/GUI':'Verilator 5.034  /  Results/evidence.zip/Phase-3')+'/'+r.mode+'/'+name+'  ·  dump.vcd + retire_log.txt + '+(data.new?'row.json':'Results/Phase-3/metrics.csv')
 $('slider').max=data.frames.length
 idx=Math.max(0,data.frames.findIndex(f=>group===3?f.trap_ex||f.mispredict:group===5?f.mem_wait||f.request:group===1?f.stall_if||f.fwd_a_sel||f.fwd_b_sel:f.resolve_branch||f.redirect||f.request))
 $('dashboard').hidden=false;show(tab)
 }catch(e){if(ticket===seq)error(e)}
}
function pct(v){return v===''?'—':v+'%'}
function show(i){
 tab=i;pause();$('tabs').innerHTML=names.map((n,j)=>'<button class="'+(j===i?'active':'')+'" onclick="show('+j+')">'+n+'</button>').join('')
 $('playback').hidden=i>=4;paint()
}
function pcs(f){return [f.if_pc,f.ifid_valid_q?f.ifid_pc_q:null,f.idex_valid_q?f.idex_pc_q:null,f.exmem_valid_q?f.exmem_pc4_q-4:null,f.memwb_valid_q?f.retire_pc:null]}
function inst(pc){return pc===null?'—':esc(data.code[pc/4]||'nop')}
function info(f){
 const events=[]
 if(f.mem_wait){
   if(f.tlb_miss) events.push('TLB miss. Starting a page table walk.')
   else if(f.walking) events.push('Installing the translation in the TLB.')
   else events.push('Filling cache word '+(f.beat+1)+' of 4. IF through MEM are held.')
 }else{
   if(f.trap_ex) events.push('Trap in EX. Discard this instruction and younger instructions, then redirect to 0x100.')
   else if(f.resolve_branch) events.push((f.mispredict?'Misprediction. Flush IF and ID.':'Correct prediction.')+' Predicted '+hex(f.idex_next_q)+', actual '+hex(f.actual_pc)+'.')
   else if(f.redirect) events.push(f.halt_ex?'EBREAK reached EX. Waiting for writeback.':'Jump to '+hex(f.redirect_pc)+' and flush younger instructions.')
   if(f.stall_if) events.push('Load-use hazard. Hold IF and ID and insert a bubble into EX.')
   if(f.request) events.push((f.req_we?'Store '+(f.exmem_store_data_q % (2**(8*(2**f.req_size))))+' at ':'Load '+f.mem_rdata+' from ')+hex(f.exmem_alu_result_q)+'.')
   if(f.idex_valid_q) for(const [input,sel] of [['A',f.fwd_a_sel],['B',f.fwd_b_sel]])
     if(sel) events.push('Forward '+input+' from '+(sel===1?'EX/MEM':'MEM/WB')+'.')
 }
 if(f.wb_rd_we&&f.wb_rd_addr) events.push('Write '+f.wb_rd_data+' to x'+f.wb_rd_addr+'.')
 if(f.memwb_valid_q&&data.code[f.retire_pc/4]==='ebreak') events.push('EBREAK retired. Execution complete.')
 return events.join(' ')||'Instructions advance through the pipeline. Follow their addresses above.'
}
function panel(title,body){return '<div class="panel"><h3>'+title+'</h3><div class="scroll">'+body+'</div></div>'}
function table(head,rows,cls=''){return '<table class="'+cls+'"><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'}
function tr(a,attr=''){return '<tr '+attr+'>'+a.map(x=>'<td>'+x+'</td>').join('')+'</tr>'}
function go(i){idx=Math.max(0,Math.min(data.frames.length-1,i));paint()}
function paint(){
 let f=data.frames[idx],p=pcs(f)
 $('position').textContent='Cycle '+(idx+1)+' / '+data.frames.length+' · '+f.ns+' ns'
 $('slider').value=idx+1
 $('pipeline').innerHTML=stages.map((s,i)=>'<div class="stage" '+style(i)+'><small>'+(p[i]===null?'':hex(p[i]))+'</small><b>'+s+'</b><i>'+titles[i]+'</i><code>'+inst(p[i])+'</code></div>').join('')
 $('explain').textContent=info(f)
 let v=$('view')
 if(tab===0){
 let code=data.code.map((s,i)=>tr([hex(i*4),esc(s),p.map((pc,j)=>pc===i*4?tag(j):'').join('')],p.includes(i*4)?'class="on"':''))
 let active=group===0?'exmem_alu_result_q request req_we mem_rdata wb_rd_we wb_rd_addr wb_rd_data':group===5?'request physical tlb_hit tlb_miss walking cache_miss beat resp_ready mem_wait':group===1?'fwd_a_sel fwd_b_sel rs1_fwd rs2_fwd stall_if bubble_ex mem_wait':group===3?'trap_ex redirect redirect_pc mem_wait wb_rd_we wb_rd_addr wb_rd_data':'resolve_branch jump_taken_ex idex_next_q actual_pc mispredict redirect redirect_pc stall_if mem_wait'
 let signals=active.split(' ').map(k=>tr([k,k.endsWith('pc')||k==='idex_next_q'||k==='physical'?hex(f[k]):f[k]],f[k]===1?'class="on"':''))
 v.innerHTML='<div class="split">'+panel('Assembly · '+name+'.s',table(['PC','Instruction','Stage'],code))+panel('Signals · before rising edge',table(['Signal','Value'],signals))+'</div>'
 let line=v.querySelector('.scroll .on');if(line)line.closest('.scroll').scrollTop=Math.max(0,line.offsetTop-line.closest('table').offsetTop-90)
 }else if(tab===1)stateView()
 else if(tab===2)wave()
 else if(tab===3)logView()
 else if(tab===4)compare()
 else help()
}
function stateView(){
 let reg=Array(32).fill(0),bytes={},last=-1,store=-1
 for(let i=0;i<=idx;i++){
 let f=data.frames[i]
 if(f.wb_rd_we&&f.wb_rd_addr){reg[f.wb_rd_addr]=f.wb_rd_data;if(i===idx)last=f.wb_rd_addr}
 if(f.request&&f.req_we&&!f.mem_wait){
 let addr=f.exmem_alu_result_q
 for(let j=0;j<2**f.req_size;j++)bytes[addr+j]=(f.exmem_store_data_q>>>(8*j))&255
 if(i===idx)store=addr&~3
 }}
 let lines=[...new Set(Object.keys(bytes).map(a=>a&~3))].map(a=>{
 let val=0;for(let j=0;j<4;j++)val+=(bytes[a+j]||0)*256**j
 return tr([hex(a),hex(val,8),val],store===a?'class="on"':'')
 })
 $('view').innerHTML='<div class="split">'+panel('Registers · after edge',table(['Register','Hex','Signed'],reg.map((x,i)=>tr(['x'+i,hex(x,8),x|0],i===last?'class="on"':''))))+panel('Stored words · virtual address',lines.length?table(['Address','Hex','Unsigned'],lines):'<p class="note">No completed stores yet.</p>')+'</div>'
 let line=$('view').querySelector('.on');if(line)line.closest('.scroll').scrollTop=line.offsetTop-line.closest('table').offsetTop-70
}
function logView(){
 let records=[]
 data.frames.forEach((f,i)=>{
 if(f.memwb_valid_q&&((f.wb_rd_we&&f.wb_rd_addr)||/^(sw|sh|sb)\s/i.test(data.code[f.retire_pc/4]||'')))records.push(i)
 })
 $('view').innerHTML=panel('Final write comparison · select a row to seek',table(['Cycle','Verilator','Golden model','Match'],data.trace.map((s,i)=>tr([records[i]+1,esc(s),esc(data.expected[i]),s===data.expected[i]?'✓':'×'],'class="jump '+(records[i]===idx?'on':'')+'" onclick="go('+records[i]+')"'))))+'<p class="note" >The WB log lists writes in order. R marks a register write and M marks a memory store. The first field is the PC. Data values are hexadecimal.</p>'
}
function wave(){
 let keys='stall_if bubble_ex fwd_a_sel fwd_b_sel resolve_branch mispredict redirect trap_ex request tlb_miss walking cache_miss mem_wait wb_rd_we'.split(' ')
 let start=Math.max(0,Math.min(idx-8,data.frames.length-18)),frames=data.frames.slice(start,start+18)
 let step=44,w=159+step*frames.length,h=32+keys.length*26
 let svg='<svg onclick="go('+start+'+Math.max(0,Math.floor((event.clientX-this.getBoundingClientRect().left-150)/44)))" width="'+w+'" height="'+h+'"><rect x="'+(150+(idx-start)*step)+'" y="0" width="44" height="'+h+'" fill="#fff0ca"/>'
 frames.forEach((f,i)=>{let x=150+i*step;svg+='<path stroke="#dce5ec" d="M'+x+' 0v'+h+'"/><text x="'+(x+11)+'" y="19">'+(start+i+1)+'</text>'})
 keys.forEach((k,j)=>{
 let y=48+j*26
 svg+='<text x="12" y="'+y+'">'+k+'</text>'
 let path='M150 '+(y-(frames[0][k]?14:0))
 frames.forEach((f,i)=>{let a=f[k],x=150+i*step
 if(k.startsWith('fwd'))svg+='<text x="'+(x+15)+'" y="'+y+'">'+a.toString(2).padStart(2,'0')+'</text>'
 else path+=' V'+(y-(a?14:0))+' h44'
 })
 svg+='<path d="'+path+'" fill="none" stroke="#008678" stroke-width="2"/>'
 })
 $('view').innerHTML=panel('Waveform · rising-edge samples from dump.vcd','<div id="wave">'+svg+'</svg></div>')
 $('wave').scrollLeft=(idx-start)*step-400
}
function compare(){
 let rows=data.compare.filter(Boolean),max=Math.max(...rows.map(r=>r.cycles))
 $('view').innerHTML=panel('Same program · '+name,table(['Mode','Cycles','Retired','CPI','Misses','Miss rate','Waits','Cache hit','TLB hit','Traps'],rows.map(r=>tr([r.mode,r.cycles+'<span class="bar" style="width:'+Math.round(100*r.cycles/max)+'px"></span>',r.retired,r.cpi,r.misses,pct(r.miss_pct),r.waits,pct(r.cache_hit_pct),pct(r.tlb_hit_pct),r.traps],'class="jump '+(r.mode===data.row.mode?'on':'')+'" onclick="chooseMode(\''+r.mode+'\')"'))))+'<div class="note" >Select a row to replay it. Compare static and dynamic prediction with ideal memory, then compare dynamic against the full hierarchy. A dash means disabled or unused. New runs shows only configurations you have run.</div>'
}
function chooseMode(m){$('mode').value=m;tab=0;load()}
function help(){
 let r=data.row
 const rows=[
 ['Cycles',r.cycles,'Clock cycles counted by the testbench until EBREAK reaches writeback.'],
 ['Retired',r.retired,'Completed instructions, including loop iterations, NOP and EBREAK. Squashed instructions are excluded.'],
 ['CPI',r.cpi,'Average cycles per instruction = '+r.cycles+' ÷ '+r.retired+'.'],
 ['Branches',r.branches,'Resolved conditional branches. JAL and JALR are excluded.'],
 ['Misses',r.misses,'Incorrect next-PC predictions. A recovered misprediction is normal.'],
 ['Miss rate',pct(r.miss_pct),+r.branches?'Misprediction rate = '+r.misses+' ÷ '+r.branches+' × 100%.':'No conditional branches executed.'],
 ['Accesses',r.accesses,'Completed data reads and writes, excluding retries.'],
 ['Cache misses',r.cache_misses,'Line fills. Each fill costs four cycles.'],
 ['TLB misses',r.tlb_misses,'Page table walks. Each walk costs two cycles.'],
 ['Waits',r.waits,'Total cycles spent waiting for data memory.'],
 ['Traps',r.traps,'Exceptions that redirected execution to the handler at 0x100.'],
 ['PASS','✓','The write trace matches the reference and EBREAK retired. Metrics cover the entire run.'],
 ['Forwarding','00 / 01 / 10','Select ID/EX, EX/MEM or MEM/WB respectively. The signal panel shows decimal values.']]
 $('view').innerHTML=panel('Metrics · '+name,table(['Metric','Value','How to read it'],rows.map(row=>tr(row)),'help'))
}
function toggle(){
 if(timer)return pause()
 if(idx===data.frames.length-1)go(0)
 $('play').textContent='Ⅱ Pause'
 timer=setInterval(()=>{go(idx+1);if(idx===data.frames.length-1)pause()},+$('speed').value)
}
$('play').onclick=toggle
$('speed').onchange=()=>{if(timer){pause();toggle()}}
$('slider').oninput=e=>{pause();go(+e.target.value-1)}
$('prev').onclick=()=>{pause();go(idx-1)}
$('next').onclick=()=>{pause();go(idx+1)}
$('event').onclick=()=>{
 pause()
 let i=data.frames.findIndex((f,i)=>i>idx&&(f.resolve_branch||f.redirect||f.stall_if||f.cache_miss||f.tlb_miss||f.request&&!f.mem_wait||f.wb_rd_we&&f.wb_rd_addr))
 go(i<0?data.frames.length-1:i)
}
$('source').onchange=$('mode').onchange=load
$('search').oninput=library
document.onkeydown=e=>{
 if(!data||tab>=4||['SELECT','INPUT','BUTTON'].includes(e.target.tagName))return
 if(e.key==='ArrowLeft')$('prev').click()
 if(e.key==='ArrowRight')$('next').click()
 if(e.key===' '){e.preventDefault();toggle()}
}
async function simulate(all){
 if(busy){stop=true;return}
 pause();busy=true;stop=false;$('error').hidden=true
 for(let id of ['source','mode','run','compact'])$(id).disabled=true
 $('all').textContent='Stop'
 let n=0,fails=[]
 const tasks=all?modes.flatMap(m=>tests.map(t=>[m,t])):[[$('mode').value,name]]
 for(let [m,t] of tasks){
 if(stop)break
 $('status').textContent=(n+1)+' / '+tasks.length+' · '+t
 try{await request('/run/'+m+'/'+t,'POST')}catch(e){fails.push(m+' / '+t+' — '+e.message);if(e.message.includes('Rebuild')){n++;break}}
 n++
 }
 $('status').textContent=(n-fails.length<0?0:n-fails.length)+' passed · '+fails.length+' failed'+(stop?' · stopped':'')
 $('all').textContent='Run all · 150'
 for(let id of ['source','mode','run','compact'])$(id).disabled=false
 busy=false
 if(n&&!fails.length&&!stop){$('source').value='latest';await load()}
 if(fails.length)error(Error(fails.join('\n')))
}
$('run').onclick=()=>simulate(false)
$('all').onclick=()=>simulate(true)
load()
