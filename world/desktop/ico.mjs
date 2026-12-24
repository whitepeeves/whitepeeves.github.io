import * as R from 'resedit'; import fs from 'node:fs'
const [exe, ico] = process.argv.slice(2)
const pe = R.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = R.NtExecutableResource.from(pe)
const icons = R.Data.IconFile.from(fs.readFileSync(ico)).icons.map(i => i.data)
const groups = R.Resource.IconGroupEntry.fromEntries(res.entries)
for(const g of groups) R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, icons)
const v = R.Resource.VersionInfo.fromEntries(res.entries)[0], lang = v.getAllLanguagesForStringValues()[0]
v.setStringValues(lang, { FileDescription: 'El bosque de las luciérnagas', ProductName: 'El bosque de las luciérnagas' }); v.outputToResourceEntries(res.entries)
res.outputResource(pe); fs.writeFileSync(exe, Buffer.from(pe.generate()))
console.log('grupos de icono', groups.length)
