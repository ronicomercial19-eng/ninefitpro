import ts from 'typescript';import{readFile,readdir,writeFile,mkdir}from'node:fs/promises';import path from'node:path';
// Static screening: findings need manual review; this is not an end-to-end test.
await mkdir('output',{recursive:true});
const root=process.cwd(),files=[];async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())await walk(file);else if(/\.[jt]sx?$/.test(file)&&!/(\.test\.|__tests__)/.test(file))files.push(file);}}await walk(path.join(root,'src'));
const sources=new Map();for(const file of files)sources.set(file,ts.createSourceFile(file,await readFile(file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS));
const routeSet=new Set();function collectRoutes(node){if(ts.isJsxAttribute(node)&&node.name.getText()==='path'&&node.initializer&&ts.isStringLiteral(node.initializer))routeSet.add(node.initializer.text);if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==='map'&&ts.isArrayLiteralExpression(node.expression.expression)&&node.getText().includes('<Route'))for(const item of node.expression.expression.elements)if(ts.isStringLiteral(item))routeSet.add(item.text);ts.forEachChild(node,collectRoutes);}collectRoutes(sources.get(path.join(root,'src/App.tsx')));const routes=[...routeSet].filter(route=>route!=='*');const matches=target=>routes.some(route=>new RegExp('^'+route.split('/').map(piece=>piece.startsWith(':')?'[^/]+':piece.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('/')+'/?$').test(target.split(/[?#]/)[0]));
const graph=new Map(),buttons=[],targets=[];
for(const[file,sf]of sources){const counts=new Map();function count(node){if(ts.isIdentifier(node))counts.set(node.text,(counts.get(node.text)||0)+1);ts.forEachChild(node,count);}count(sf);const dependencies=new Set();const short=path.relative(root,file).replaceAll('\\','/');function visit(node){
 if((ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))&&/^(\.?\.?\/|@\/)/.test(node.text)){
  const parent=node.parent;const isImport=ts.isImportDeclaration(parent)||ts.isExportDeclaration(parent)||(ts.isCallExpression(parent)&&parent.expression.kind===ts.SyntaxKind.ImportKeyword);
  if(isImport){let owner=node.parent;while(owner&&!ts.isVariableDeclaration(owner)&&!ts.isImportDeclaration(owner))owner=owner.parent;const binding=owner&&ts.isVariableDeclaration(owner)&&ts.isIdentifier(owner.name)?owner.name.text:null;const used=!binding||(counts.get(binding)||0)>1;const base=node.text.startsWith('@/')?path.join(root,'src',node.text.slice(2)):path.resolve(path.dirname(file),node.text);const resolved=[base,base+'.tsx',base+'.ts',path.join(base,'index.tsx'),path.join(base,'index.ts')].find(p=>sources.has(p));if(resolved&&used)dependencies.add(resolved);}
 }
 if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
  const tag=node.tagName.getText(sf);if(['button','Button'].includes(tag)){
   const attrs=node.attributes.properties;const names=attrs.filter(ts.isJsxAttribute).map(a=>a.name.getText(sf));const type=attrs.find(a=>ts.isJsxAttribute(a)&&a.name.getText(sf)==='type')?.initializer?.text;let ancestor=node.parent;let managed=false,form=false;for(let i=0;ancestor&&i<5;i++,ancestor=ancestor.parent){if(ts.isJsxElement(ancestor)){const name=ancestor.openingElement.tagName.getText(sf);if(/Trigger|Close|Cancel|AlertDialogAction|^Link$/.test(name))managed=true;if(name==='form'&&type!=='button')form=true;}}
   const actionable=names.some(name=>/^(onClick|onPointerDown|onMouseDown|asChild)$/.test(name))||attrs.some(ts.isJsxSpreadAttribute)||managed||form;
   const content=ts.isJsxElement(node.parent)?node.parent.children.map(c=>ts.isJsxText(c)?c.text:ts.isJsxExpression(c)?c.expression?.getText(sf)||'':'').join(' ').replace(/\s+/g,' ').trim().slice(0,140):'';
   buttons.push({file:short,line:sf.getLineAndCharacterOfPosition(node.getStart(sf)).line+1,tag,label:content,actionable,managed,form,disabled:names.includes('disabled')});
  }
 }
 if(ts.isStringLiteral(node)&&/^\/(?!\/)/.test(node.text)){
  let context='';const p=node.parent;if(ts.isJsxAttribute(p))context=p.name.getText(sf);else if(ts.isPropertyAssignment(p))context=p.name.getText(sf);else if(ts.isCallExpression(p))context=p.expression.getText(sf);
  if(ts.isArrayLiteralExpression(p))context='arrayDestination';
  if(['to','href','path','route','url','navigate','withAthlete','arrayDestination'].includes(context)||context.endsWith('.link'))targets.push({file:short,line:sf.getLineAndCharacterOfPosition(node.getStart(sf)).line+1,target:node.text,context,exists:matches(node.text)});
 }
 ts.forEachChild(node,visit);
 }visit(sf);graph.set(file,dependencies);}
const reachable=new Set();function trace(file){if(reachable.has(file))return;reachable.add(file);for(const dependency of graph.get(file)||[])trace(dependency);}trace(path.join(root,'src/App.tsx'));
const result={date:new Date().toISOString(),routes,files:sources.size,reachableFiles:reachable.size,pages:[...sources.keys()].filter(file=>file.includes(path.sep+'pages'+path.sep)).map(file=>({file:path.relative(root,file).replaceAll('\\','/'),reachable:reachable.has(file)})),buttons:buttons.filter(b=>reachable.has(path.join(root,b.file))),unreachableButtons:buttons.filter(b=>!reachable.has(path.join(root,b.file))),invalidTargets:targets.filter(t=>!t.exists&&t.file!=='src/lib/paidAccess.ts'&&reachable.has(path.join(root,t.file)))};
await writeFile('output/existing-flows-audit.json',JSON.stringify(result,null,2));console.log(JSON.stringify({files:result.files,reachableFiles:result.reachableFiles,routes:routes.length,pages:result.pages.length,unreachablePages:result.pages.filter(p=>!p.reachable),buttons:result.buttons.length,suspectButtons:result.buttons.filter(b=>!b.actionable),invalidTargets:result.invalidTargets},null,2));
