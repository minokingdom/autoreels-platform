// 관리자 대시보드 집계(Rust)를 WebAssembly로 빌드해 lib/server/admin-insights.wasm 으로 복사합니다.
// 필요: Rust(cargo) + `rustup target add wasm32-unknown-unknown`. 결과 .wasm 파일은 커밋합니다(운영 서버에서는 빌드하지 않음).
import { execFileSync } from 'node:child_process';
import { copyFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const crate = path.join(root, 'rust-admin-insights');
execFileSync('cargo', ['test', '--quiet', '--manifest-path', path.join(crate, 'Cargo.toml')], { stdio: 'inherit' });
execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--manifest-path', path.join(crate, 'Cargo.toml')], { stdio: 'inherit' });
const built = path.join(crate, 'target', 'wasm32-unknown-unknown', 'release', 'autoreels_admin_insights.wasm');
const target = path.join(root, 'lib', 'server', 'admin-insights.wasm');
copyFileSync(built, target);
console.log('admin-insights.wasm', statSync(target).size, 'bytes');
