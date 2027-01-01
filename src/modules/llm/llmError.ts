// An error with a message that is safe to show to the user.
export class LlmUserError extends Error {
  status = 400;
}

// Turns a provider error into a message the user can act on.
export function getLlmErrorMessage(error: unknown): string {
  if (error instanceof LlmUserError) return error.message;

  const { status, message = "" } = (error ?? {}) as {
    status?: number;
    message?: string;
  };
  const text = String(message).toLowerCase();

  if (status === 401 || status === 403 || /api.?key|unauthorized/.test(text)) {
    return "Your API key was rejected. Check it in Settings.";
  }
  if (status === 402 || /credit|billing|payment/.test(text)) {
    return "Your AI provider says this account has no credit left.";
  }
  if (status === 429 || /quota|rate.?limit|too many requests/.test(text)) {
    return "Your AI provider's limit is reached. Wait a while or choose another model in Settings.";
  }
  if (status === 404 || /model.*(not found|does not exist)/.test(text)) {
    return "This model isn't available for your API key. Choose another one in Settings.";
  }
  if (/timeout|timed out|aborted/.test(text)) {
    return "Your AI provider took too long to answer. Try again.";
  }
  return "Your AI provider returned an error. Try again or choose another model in Settings.";
}
