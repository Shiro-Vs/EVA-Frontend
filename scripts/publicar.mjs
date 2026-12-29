// Publica una actualización por internet (EAS Update) para la gente que ya tiene la app instalada.
// Uso:  npm run publicar -- "Qué cambió"            (canal «preview»: tú y tus amigos)
//       npm run publicar:produccion -- "Qué cambió"  (canal «production»)
// Siempre usa las direcciones de PRODUCCIÓN de eas.json, aunque tu .env apunte a tu PC: una actualización con la IP de tu casa dejaría la app sin conexión.
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";

const [channel, ...rest] = process.argv.slice(2);
const message = rest.join(" ").trim();
if (!channel || !message) {
  console.error('Falta el mensaje. Ejemplo: npm run publicar -- "Mejoré la pantalla de Dinero"');
  process.exit(1);
}

const eas = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url), "utf8"));
const env = eas.build?.[channel]?.env;
if (!env?.EXPO_PUBLIC_API_URL) {
  console.error(`eas.json no tiene variables de entorno para el perfil «${channel}».`);
  process.exit(1);
}
if (/localhost|127\.0\.0\.1|192\.168\./.test(env.EXPO_PUBLIC_API_URL)) {
  console.error(`La dirección de la API en eas.json (${env.EXPO_PUBLIC_API_URL}) es local: no se publica.`);
  process.exit(1);
}

let gitCommit = "";
try {
  const g = spawnSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" });
  if (g.status === 0) gitCommit = g.stdout.trim();
} catch {}

const publishEnv = {
  ...process.env,
  ...env,
  EXPO_PUBLIC_UPDATE_MESSAGE: message,
  EXPO_PUBLIC_UPDATE_DATE: new Date().toISOString(),
  ...(gitCommit ? { EXPO_PUBLIC_GIT_COMMIT: gitCommit } : {}),
};

console.log(`Publicando en el canal «${channel}»${gitCommit ? ` (${gitCommit})` : ""}: ${message}`);

const isWin = process.platform === "win32";
function npx(args) {
  const r = isWin
    ? spawnSync(`npx ${args.map((a) => `"${a.replace(/["\r\n]/g, "'")}"`).join(" ")}`, { stdio: "inherit", shell: true, env: publishEnv })
    : spawnSync("npx", args, { stdio: "inherit", env: publishEnv });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// 1) Compilar SIEMPRE sin caché: Metro guarda las variables EXPO_PUBLIC_* ya incrustadas y podría reutilizar las de otra compilación.
rmSync("dist", { recursive: true, force: true });
npx(["expo", "export", "--clear", "--output-dir", "dist", "--dump-sourcemap", "--dump-assetmap", "--platform", "android", "--platform", "ios"]);

// 2) No publicar si algún paquete no lleva la dirección del servidor.
for (const platform of ["android", "ios"]) {
  const dir = `dist/_expo/static/js/${platform}`;
  const bundles = readdirSync(dir).filter((f) => /\.(hbc|js)$/.test(f));
  if (!bundles.length || !bundles.every((f) => readFileSync(`${dir}/${f}`).includes(env.EXPO_PUBLIC_API_URL))) {
    console.error(`El paquete de ${platform} no contiene ${env.EXPO_PUBLIC_API_URL}: no se publica.`);
    process.exit(1);
  }
}

// 3) Publicar exactamente lo que se comprobó.
npx(["--yes", "eas-cli", "update", "--channel", channel, "--message", message, "--skip-bundler", "--input-dir", "dist"]);
