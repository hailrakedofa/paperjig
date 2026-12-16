'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const output = read('index.html')
  .replace(/<link rel="stylesheet" href="(src\/[a-z]+\.css)">/g,
    (_,src) => '<style>\n'+read(src)+'</style>')
  .replace(/<script src="(src\/[a-z]+\.js)"><\/script>/g,
    (_,src) => '<script>\n'+read(src)+'</script>');
if (output.includes('src="src/') || output.includes('href="src/')) throw Error('Unpacked file');
if (process.argv.includes('--check')) {
  if (read('Paperjig.html') !== output) throw Error('Rebuild Paperjig.html with node tools/build.js');
} else {
  fs.writeFileSync(path.join(root,'Paperjig.html'), output);
}
console.log('Paperjig.html: '+Buffer.byteLength(output)+' bytes');
