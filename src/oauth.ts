import { google } from "googleapis";
import { OAuth2Client } from "google-auth-library";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(PROJECT_ROOT, ".env") });

export const TOKEN_PATH = path.join(PROJECT_ROOT, "token.json");
export const SCOPES = ["https://www.googleapis.com/auth/tasks"];
export const REDIRECT_URI = "http://localhost:53682/oauth2callback";

export function getClientCredentials() {
  const clientId = process.env.GOOGLE_TASKS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_TASKS_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing GOOGLE_TASKS_CLIENT_ID / GOOGLE_TASKS_CLIENT_SECRET. " +
        "Set them in .env (see README.md) before running `npm run auth` or starting the server."
    );
  }
  return { clientId, clientSecret };
}

export function createOAuthClient(): OAuth2Client {
  const { clientId, clientSecret } = getClientCredentials();
  return new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI);
}

export function loadSavedClient(): OAuth2Client {
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error(
      `No token file found at ${TOKEN_PATH}. Run "npm run auth" first to authorize this app.`
    );
  }
  const client = createOAuthClient();
  const tokens = JSON.parse(fs.readFileSync(TOKEN_PATH, "utf-8"));
  client.setCredentials(tokens);

  client.on("tokens", (newTokens) => {
    const merged = { ...tokens, ...newTokens };
    fs.writeFileSync(TOKEN_PATH, JSON.stringify(merged, null, 2));
  });

  return client;
}

export function saveTokens(tokens: unknown) {
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
}
