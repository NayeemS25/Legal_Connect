import { UserError } from './request';

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const isAiConfigured = () => Boolean(process.env.AI_BASE_URL && process.env.AI_MODEL);

/** Calls any service with an OpenAI-compatible API (Groq, Gemini, Ollama...). */
export async function askAi(messages: AiMessage[], maxTokens = 1500): Promise<string> {
  if (!isAiConfigured()) {
    throw new UserError('The AI assistant has not been set up yet. See "Free AI setup" in the README.', 503);
  }

  let response: Response;
  try {
    response = await fetch(`${process.env.AI_BASE_URL!.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.AI_API_KEY && { Authorization: `Bearer ${process.env.AI_API_KEY}` }),
      },
      body: JSON.stringify({ model: process.env.AI_MODEL, messages, max_tokens: maxTokens, temperature: 0.2 }),
      signal: AbortSignal.timeout(55_000),
    });
  } catch (error) {
    console.error('AI request failed:', error);
    throw new UserError('The AI assistant could not be reached. Please try again.', 503);
  }

  if (response.status === 429) {
    throw new UserError('The free AI limit has been reached for now. Please try again later.', 429);
  }
  if (!response.ok) {
    console.error('AI service returned', response.status, (await response.text()).slice(0, 500));
    throw new UserError('The AI assistant is unavailable. Please try again later.', 503);
  }

  const data = await response.json();
  const answer = data.choices?.[0]?.message?.content;
  if (typeof answer !== 'string' || !answer.trim()) {
    throw new UserError('The AI assistant gave no answer. Please try rephrasing.', 502);
  }
  // Answers are shown as plain text, so drop bold markers.
  return answer.replace(/\*\*(.+?)\*\*/g, '$1').trim();
}
