
const EXEC_MESSAGE =
  "Command injection: an interpolated template literal in exec/execSync. Use execFile(cmd, [args]).";
const noInterpolatedExec = {
  create(context) {
    const report = (node) => context.report({ node, message: EXEC_MESSAGE });
    return {
      "CallExpression[callee.name=/^exec(Sync)?$/] > TemplateLiteral[expressions.length>0]": report,
      "CallExpression[callee.property.name='execSync'] > TemplateLiteral[expressions.length>0]":
        report,
    };
  },
};
const noAbortsignalTimeout = {
  create(context) {
    return {
      "MemberExpression[object.name='AbortSignal'][property.name='timeout']": (node) =>
        context.report({
          node,
          message: "AbortSignal.timeout is forbidden on Bun — use fetchWithTimeout(url, init, ms).",
        }),
    };
  },
};
const FORBIDDEN_BUN = ["serve", "file", "sleep", "write"];
const noBunRuntimeOnlyApis = {
  create(context) {
    return {
      [`MemberExpression[object.name='Bun'][property.name=/^(${FORBIDDEN_BUN.join("|")})$/]`]: (
        node,
      ) =>
        context.report({
          node,
          message:
            "Bun.* runtime-only API; use the Node-compatible equivalent (node:fs, node:timers, undici fetch, http.createServer).",
        }),
    };
  },
};
export default {
  meta: { name: "gridwork" },
  rules: {
    "no-interpolated-exec": noInterpolatedExec,
    "no-abortsignal-timeout": noAbortsignalTimeout,
    "no-bun-runtime-only-apis": noBunRuntimeOnlyApis,
  },
};
