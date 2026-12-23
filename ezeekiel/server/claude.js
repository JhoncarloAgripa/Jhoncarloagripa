// The way to Claude. The API key is a secret of the server (ANTHROPIC_API_KEY). It never reaches the page.

import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-haiku-5-5";

export const claudeFor = (env, fetch) =>
  new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL, maxRetries: 1, timeout: 30_000, fetch });

/** What went wrong, for the owner to find in Cloudflare's log. */
export function reasonOf(error) {
  if (error instanceof Anthropic.AuthenticationError) return "Claude does not accept the API key.";
  if (error instanceof Anthropic.RateLimitError) return "The Claude account has reached its limit.";
  if (error instanceof Anthropic.APIConnectionError) return "Claude could not be reached.";
  if (error instanceof Anthropic.APIError) return `Claude answered with an error: ${error.message}`;
  return `Something went wrong on the server: ${error}`;
}
