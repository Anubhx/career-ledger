export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

// The hosted demo serves the API from the same address as the app.
export const API_BASE = IS_DEMO ? "" : (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000");
