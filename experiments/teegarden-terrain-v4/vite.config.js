import { defineConfig } from 'vite';

// 선지 에셋 모델(.glb)을 주소로 불러온다. 독립 HTML(scripts/deliver.mjs)에서는 데이터 주소로 넣는다.
// base 는 GitHub Pages 처럼 하위 경로에 올려도 열리도록 상대 경로로 둔다.
// three.js 는 따로 한 묶음(three-*.js)으로 낸다 (2026-12-12 최적화): 게임 코드를 고쳐 다시 올려도 three 묶음 이름은 그대로라
//   한 번 받은 사람은 다시 받지 않는다. 화면과 동작은 같다.
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  build: {
    rollupOptions: {
      output: {
        manualChunks: id => (id.includes('/node_modules/three/') ? 'three' : undefined),
      },
    },
  },
});
