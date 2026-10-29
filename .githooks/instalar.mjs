// Liga os ganchos de .githooks/ (npm run hooks:instalar). Em Node para funcionar igual no
// PowerShell, no cmd e no WSL. Se o repositório já tiver ganchos, só avisa: não sobrescreve.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

let hooksPath = "";
try {
  hooksPath = git("config", "--get", "core.hooksPath");
} catch {
  // sem core.hooksPath: o git config sai com código 1
}

const pastaHooks = git("rev-parse", "--git-path", "hooks");
const ganchosLocais = existsSync(pastaHooks)
  ? readdirSync(pastaHooks).filter((nome) => !nome.endsWith(".sample"))
  : [];

if (hooksPath) {
  console.log(`[kanban] core.hooksPath já está configurado (${hooksPath}); nada foi alterado.`);
} else if (ganchosLocais.length > 0) {
  console.log(`[kanban] já existem ganchos em ${pastaHooks} (${ganchosLocais.join(", ")}); nada foi alterado.`);
} else {
  git("config", "core.hooksPath", ".githooks");
  console.log("[kanban] ganchos ligados: core.hooksPath = .githooks");
}
