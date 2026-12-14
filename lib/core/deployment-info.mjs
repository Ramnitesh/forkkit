export function getDeploymentInfo(env = process.env) {
  const sha =
    env.RELEASE_SHA ||
    env.GIT_SHA ||
    env.VERCEL_GIT_COMMIT_SHA ||
    env.RAILWAY_GIT_COMMIT_SHA ||
    null;

  return {
    environment: env.NODE_ENV || "development",
    release: env.RELEASE_ID || env.VERCEL_DEPLOYMENT_ID || null,
    sha: sha ? String(sha).slice(0, 64) : null,
  };
}
