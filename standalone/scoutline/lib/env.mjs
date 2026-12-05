// AI 키는 Scoutline 폴더의 .env.local/.env 또는 저장소 루트 .env.local에서 읽는다.
// 이미 설정된 환경 변수는 덮어쓰지 않는다.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const file of [path.join(root, '.env.local'), path.join(root, '.env'), path.resolve(root, '../../.env.local')]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
