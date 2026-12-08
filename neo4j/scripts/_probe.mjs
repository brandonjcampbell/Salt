const { loadEnv } = await import("../server/aura.mjs"); loadEnv();
const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
  body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 5, messages: [{ role: "user", content: "hi" }] }) });
const b = await r.json(); console.log(r.status, "resolved model:", b.model, "| usage:", JSON.stringify(b.usage));
