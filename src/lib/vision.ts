export type VisionProvider = "xai" | "openai" | null;

export function readEnv(name: string): string | undefined {
  const exact = process.env[name];
  if (exact != null && exact.trim()) return exact.trim();
  const wanted = name.trim().toUpperCase();
  for (const [key, value] of Object.entries(process.env)) {
    if (key.trim().toUpperCase() === wanted && value?.trim()) return value.trim();
  }
  return undefined;
}

export function visionProvider(): VisionProvider {
  if (readEnv("XAI_API_KEY")) return "xai";
  if (readEnv("OPENAI_API_KEY")) return "openai";
  return null;
}

export function connectedServices(): Array<{ name: string; connected: boolean }> {
  return [
    { name: "xAI vision", connected: Boolean(readEnv("XAI_API_KEY")) },
    { name: "OpenAI vision", connected: Boolean(readEnv("OPENAI_API_KEY")) },
    { name: "DVLA vehicle enquiry", connected: Boolean(readEnv("DVLA_VES_API_KEY")) },
    {
      name: "DVSA MOT history",
      connected: Boolean(
        readEnv("DVSA_MOT_CLIENT_ID") &&
          readEnv("DVSA_MOT_CLIENT_SECRET") &&
          readEnv("DVSA_MOT_API_KEY") &&
          readEnv("DVSA_MOT_TOKEN_URL"),
      ),
    },
  ];
}

type VisionResult = { text: string; provider: Exclude<VisionProvider, null> };

export async function askVision(prompt: string, imageBase64: string, mime = "image/jpeg"): Promise<VisionResult | null> {
  const provider = visionProvider();
  if (!provider) return null;
  const key = provider === "xai" ? readEnv("XAI_API_KEY") : readEnv("OPENAI_API_KEY");
  if (!key) return null;
  const base = provider === "xai" ? "https://api.x.ai/v1" : "https://api.openai.com/v1";
  const model =
    provider === "xai"
      ? process.env.YARDCHECK_VISION_MODEL || "grok-4.7"
      : process.env.YARDCHECK_VISION_MODEL || "gpt-4o-mini";
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 300,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: { url: `data:${mime};base64,${imageBase64}`, detail: "low" },
            },
          ],
        },
      ],
    }),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content?.trim() || "";
  return text ? { text, provider } : null;
}

export function parseJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
