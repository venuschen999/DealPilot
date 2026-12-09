// Vercel build command (vercel.json). Runs `prisma migrate deploy` against the
// database this deployment is allowed to change, then `next build`.
// Any failure exits non-zero, so Vercel marks the deployment failed and the
// current production deployment keeps serving. Rules: src/lib/deploy/build-plan.mts.
import { spawnSync } from "node:child_process";
import { planVercelBuild } from "../src/lib/deploy/build-plan.mts";

function run(command, args, env) {
  const result = spawnSync(command, args, { stdio: "inherit", env });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

const plan = planVercelBuild(process.env);
if (!plan.ok) {
  console.error(`[vercel-build] Refusing to build: ${plan.error}`);
  process.exit(1);
}

console.log(
  `[vercel-build] target=${plan.target} ref=${process.env.VERCEL_GIT_COMMIT_REF ?? "-"} sha=${(process.env.VERCEL_GIT_COMMIT_SHA ?? "-").slice(0, 7)}`,
);

for (const step of plan.steps) {
  if (step.kind === "migrate") {
    console.log(
      `[vercel-build] prisma migrate deploy on ${step.host} (direct connection)`,
    );
    // Only this child process sees the direct URL: Migrate needs a single
    // session (advisory lock), which a transaction-mode pooler can't give.
    const status = run("npx", ["--no-install", "prisma", "migrate", "deploy"], {
      ...process.env,
      DATABASE_URL: step.databaseUrl,
    });
    if (status !== 0) {
      console.error(
        `[vercel-build] prisma migrate deploy failed (exit ${status}); not building. See docs/plans/11-deployment.md "Rollback and migration strategy".`,
      );
      process.exit(status);
    }
  } else {
    const status = run("npx", ["--no-install", "next", "build"], process.env);
    if (status !== 0) process.exit(status);
  }
}
