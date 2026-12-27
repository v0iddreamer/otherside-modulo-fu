// Inventário de registros reais e locais de leitura direta. Executar na raiz do repositório.
import {readFileSync,readdirSync} from 'node:fs';
import {registerSettings,registerSessionSettings,registerBroadcastSettings} from '../scripts/settings.mjs';
import {registerPortraits} from '../scripts/features/obs/portraits.mjs';
import {registerMeter} from '../scripts/perf.mjs';
import {registerVisual} from '../scripts/features/forge/visual-ui.mjs';
import {registerAppearance} from '../scripts/personal.mjs';
import {registerMigration} from '../scripts/core/migration.mjs';

const entries=new Map(),menus=[];
globalThis.foundry={applications:{api:{ApplicationV2:class {}}}};
globalThis.game={users:[],settings:{
  register(_,key,cfg){
    if(entries.has(key))throw Error('Registro duplicado '+key);
    entries.set(key,cfg);
  },
  registerMenu(_,key,cfg){menus.push([key,cfg]);}
}};
registerSettings(()=>{});
registerSessionSettings({});
registerBroadcastSettings(()=>{},()=>{});
registerAppearance(()=>{});
registerVisual();
registerPortraits();
registerMeter();
registerMigration();

const files=readdirSync('scripts',{recursive:true}).filter(f=>f.endsWith('.mjs')).sort();
const sources=files.map(f=>[f,readFileSync('scripts/'+f,'utf8')]);
console.log('# Inventário de configurações do OtherSide\n');
console.log('Gerado com `node tools/settings-inventory.mjs`. A leitura direta mostra onde começar a revisão. Uma referência no código não comprova o efeito durante uma sessão. As opções internas incluem dados salvos no mundo.\n');
for(const visible of [true,false]){
  const rows=[...entries].filter(([,cfg])=>!!cfg.config===visible);
  console.log('## '+rows.length+(visible?' opções visíveis':' registros internos')+'\n');
  console.log('| Chave | Escopo | Função | Leituras em scripts/ |\n|---|---|---|---|');
  for(const [k,cfg] of rows){
    const match=new RegExp(`(?:\\b(?:setting|pset)\\(\\s*|settings\\.get\\(MODULE_ID,\\s*)['"]${k}['"]`);
    const readers=sources.filter(([,s])=>match.test(s)).map(([f])=>'`'+f+'`');
    console.log('| `'+k+'` | '+({world:'Mesa',user:'Jogador'}[cfg.scope]??'Local')+' | '+(cfg.name||'Interno')+' | '+(readers.join(', ')||'Rever acesso indireto')+' |');
  }
  console.log('');
}
console.log('## Menus adicionais do Foundry\n');
for(const [k,m] of menus)console.log('- `'+k+'` · '+m.name+' · '+(m.restricted?'Mestre':'Todos'));
