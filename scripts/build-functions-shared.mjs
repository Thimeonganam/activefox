// Đóng gói code dùng chung giữa website và Cloud Functions, để HTML do function dựng cho bài mới
// dùng ĐÚNG bộ chuyển markdown của website (một nguồn duy nhất, không bao giờ lệch nhau).
// Tự chạy trước mỗi lần deploy functions (firebase.json > functions.predeploy). Chạy tay: node scripts/build-functions-shared.mjs
import { build } from 'esbuild';

await build({
  entryPoints: ['src/lib/markdownParser.ts'],
  outfile: 'functions/lib/markdownParser.cjs',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  banner: { js: '// FILE SINH TỰ ĐỘNG từ src/lib/markdownParser.ts bởi scripts/build-functions-shared.mjs. Đừng sửa tay.' },
});
console.log('Đã sinh functions/lib/markdownParser.cjs');
