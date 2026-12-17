import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';

const manifest=new URL('./package.json',import.meta.url);

export default defineConfig({
  plugins:[{
    name:'game-version',
    transformIndexHtml(html){
      const {version}=JSON.parse(readFileSync(manifest,'utf8'));
      return html.replaceAll('%GAME_VERSION%',version);
    },
  }],
  server:{
    host:'127.0.0.1',port:5191,strictPort:true,
    headers:{'Cache-Control':'no-cache'},
    watch:{
      // Windows may exclusively lock Electron runtime files during packaging.
      // These trees are not web source and must never crash the dev watcher.
      // Watch UI images so newly added reward icons are available immediately.
      ignored:['**/release/**','**/output/**','**/dist/**','**/tools/**','**/assets-source/**','**/docs/**','**/desktop/**','**/public/models/**'],
    },
  },
});
