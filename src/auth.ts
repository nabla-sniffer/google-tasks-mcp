import http from "node:http";
import { URL } from "node:url";
import { createOAuthClient, saveTokens, SCOPES, REDIRECT_URI } from "./oauth.js";

async function main() {
  const client = createOAuthClient();

  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
  });

  const port = Number(new URL(REDIRECT_URI).port);

  console.log("\nOpen this URL in your browser to authorize Google Tasks access:\n");
  console.log(authUrl);
  console.log(`\nWaiting for redirect on ${REDIRECT_URI} ...\n`);

  const code: string = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (!req.url) return;
      const url = new URL(req.url, REDIRECT_URI);
      const authCode = url.searchParams.get("code");
      const error = url.searchParams.get("error");

      if (error) {
        res.writeHead(400, { "Content-Type": "text/plain" });
        res.end(`Authorization failed: ${error}`);
        server.close();
        reject(new Error(`OAuth error: ${error}`));
        return;
      }

      if (authCode) {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("Authorization complete. You can close this tab and return to the terminal.");
        server.close();
        resolve(authCode);
      }
    });

    server.listen(port);
  });

  const { tokens } = await client.getToken(code);
  saveTokens(tokens);

  console.log("Tokens saved to token.json. The MCP server is ready to use.");
}

main().catch((err) => {
  console.error("Auth failed:", err.message ?? err);
  process.exit(1);
});
