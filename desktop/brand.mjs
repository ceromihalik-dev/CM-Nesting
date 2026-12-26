import fs from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const local=createRequire(process.cwd()+'/package.json');
const {NtExecutable,NtExecutableResource}=await import(pathToFileURL(local.resolve('pe-library')));
const {Resource,Data}=await import(pathToFileURL(local.resolve('resedit')).href.replace('/cjs.cjs','/dist/index.js'));
const [input,icon,output]=process.argv.slice(2);
const exe=NtExecutable.from(fs.readFileSync(input),{ignoreCert:true});
const res=NtExecutableResource.from(exe);
const group=Resource.IconGroupEntry.fromEntries(res.entries)[0];
Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,Data.IconFile.from(fs.readFileSync(icon)).icons.map(x=>x.data));
const vi=Resource.VersionInfo.fromEntries(res.entries)[0];
const pkg=JSON.parse(fs.readFileSync(new URL('./package.json',import.meta.url),'utf8'));
const version=pkg.version.split('.').map(Number);
vi.setFileVersion(...version,0,1033);vi.setProductVersion(...version,0,1033);
vi.setStringValues({lang:1033,codepage:1200},{FileDescription:'CM Nesting',ProductName:'CM Nesting',InternalName:'CM-Nesting',OriginalFilename:'CM-Nesting.exe',CompanyName:pkg.author.name,LegalCopyright:'© 2026 '+pkg.author.name+' | Electron contributors'});
vi.outputToResourceEntries(res.entries);res.outputResource(exe);
fs.writeFileSync(output,Buffer.from(exe.generate()));

