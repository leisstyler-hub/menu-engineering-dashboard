import {readdirSync,readFileSync,writeFileSync,existsSync,cpSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,join,relative,isAbsolute,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

function fingerprint(directory,boundary){
 const hash=createHash('sha256');
 const walk=(path,prefix='')=>{
  const rel=relative(boundary,realpathSync(path));if(rel.startsWith('..')||isAbsolute(rel))throw Error('Dependency escapes function artifact: '+path);
  for(const entry of readdirSync(path,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   const file=join(path,entry.name),name=prefix+entry.name,stat=lstatSync(file);
   if(stat.isSymbolicLink())throw Error('Unexpected dependency symlink: '+file);
   if(stat.isDirectory())walk(file,name+'/');else{hash.update(name+'\0');hash.update(readFileSync(file));}
  }
 };
 walk(directory);return hash.digest('hex');
}

export function preparePrivatePrebuilt(output=resolve('.vercel/output')){
 const functions=join(resolve(output),'functions'),plans=[],configs=[];
 const walk=directory=>{for(const entry of readdirSync(directory,{withFileTypes:true})){if(entry.isDirectory()){const path=join(directory,entry.name);if(entry.name.endsWith('.func'))plan(path);else walk(path);}}};
 const plan=directory=>{
  const modules=join(directory,'node_modules'),store=join(modules,'.pnpm');if(!existsSync(store))return;
  const aliases=new Map();
  for(const entry of readdirSync(store,{withFileTypes:true}).filter(e=>e.isDirectory())){
   const nested=join(store,entry.name,'node_modules');if(!existsSync(nested))continue;
   for(const child of readdirSync(nested,{withFileTypes:true}).filter(e=>e.isDirectory())){
    const packages=child.name.startsWith('@')?readdirSync(join(nested,child.name),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>[child.name+'/'+e.name,join(nested,child.name,e.name)]):[[child.name,join(nested,child.name)]];
    for(const [name,source] of packages){
     if(existsSync(join(source,'package.json'))){const metadata=JSON.parse(readFileSync(join(source,'package.json'),'utf8'));if(metadata.name!==name)throw Error('Traced package identity mismatch: '+source);}
     const digest=fingerprint(source,directory),previous=aliases.get(name);
     if(previous&&previous.digest!==digest)throw Error('Conflicting traced package versions/content for '+name+' in '+directory);
     aliases.set(name,{source,digest});
    }
   }
  }
  for(const [name,{source,digest}] of aliases){const target=join(modules,...name.split('/'));if(existsSync(target)){if(lstatSync(target).isSymbolicLink()||fingerprint(target,directory)!==digest)throw Error('Existing package alias differs: '+target);}else plans.push({source,target,name});}
  const configPath=join(directory,'.vc-config.json');
  if(existsSync(configPath)){
   const config=JSON.parse(readFileSync(configPath,'utf8'));let changed=false;
   for(const [from,to] of Object.entries(config.filePathMap||{}))if(from===to){
    if(!from.startsWith('node_modules/')||!aliases.has(from.slice('node_modules/'.length)))throw Error('Unresolved self-mapped package: '+from);
    delete config.filePathMap[from];changed=true;
   }
   if(changed){if(!Object.keys(config.filePathMap).length)delete config.filePathMap;configs.push({path:configPath,config});}
  }
 };
 // Preflight the complete output before changing any package alias.
 walk(functions);
 for(const {source,target} of plans)cpSync(source,target,{recursive:true,errorOnExist:true,force:false});
 // Physical aliases replace the builder's invalid self-referencing symlink maps.
 for(const {path,config} of configs)writeFileSync(path,JSON.stringify(config,null,2)+'\n');
 return plans.map(({target,name})=>({function:relative(functions,dirname(dirname(target))),package:name}));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const aliases=preparePrivatePrebuilt(process.argv[2]);console.log(JSON.stringify({materializedAliases:aliases.length,aliases}));
}
