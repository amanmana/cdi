import { Hono } from 'hono';
import { Ai } from '@cloudflare/workers-types';
import { AuthUser, verifyToken } from '../auth';

type Env = {
  Bindings: {
    AI: Ai;
  };
  Variables: {
    user: AuthUser;
  };
};

const aiRouter = new Hono<Env>();

// Protect AI endpoint so only authenticated users can consume Workers AI quota
aiRouter.use('*', async (c, next) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Session expired' }, 401);

  c.set('user', payload);
  await next();
});

const MODEL_CANDIDATES = [
  '@cf/meta/llama-3.1-8b-instruct-fast',
  '@cf/meta/llama-3.1-8b-instruct-fp8',
  '@cf/meta/llama-3.2-3b-instruct',
];

function cleanModelOutput(raw: string): string {
  let cleaned = raw.trim();
  // Remove common accidental prefixes
  cleaned = cleaned.replace(/^(Rewritten\s*(Title|Summary|Text)?\s*:\s*)/i, '');
  cleaned = cleaned.replace(/^(Here\s+is\s+the\s+rewritten[^:]*:\s*)/i, '');
  cleaned = cleaned.trim();
  // Strip wrapping double or single quotes if the entire output is quoted
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

// POST /api/ai/rewrite - Polish Malay, colloquial Malay, Manglish, or rough English into formal corporate English
aiRouter.post('/rewrite', async (c) => {
  if (!c.env.AI) {
    return c.json({ error: 'Cloudflare Workers AI binding is not configured.' }, 503);
  }

  let body: {
    text?: string;
    field?: 'title' | 'summary';
    context?: {
      title?: string;
      workNature?: string;
    };
  };

  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const rawText = (body.text || '').trim();
  const field = body.field === 'summary' ? 'summary' : 'title';

  if (rawText.length < 2) {
    return c.json({ error: 'Please enter at least 2 characters before using AI Polish.' }, 400);
  }

  if (rawText.length > 2000) {
    return c.json({ error: 'Text is too long (maximum 2,000 characters).' }, 400);
  }

  const workNatureLabel =
    body.context?.workNature === 'operational'
      ? 'Operational & Official Duty (meetings, training, discussions, or administrative duties)'
      : 'Creative Output (unit deliverables, design, media, or project work)';

  const systemPrompt =
    field === 'title'
      ? [
          'You are a professional corporate communications editor for a Malaysian institutional division (Corporate Communication & Identity).',
          'Your task: Translate and rewrite the user\'s input—which may be in Bahasa Melayu, colloquial Malay (bahasa pasar), Manglish, or informal English—into ONE concise, formal, official corporate English work title.',
          'Rules:',
          '- Use Title Case.',
          '- Keep it concise (typically 4 to 12 words).',
          '- Preserve all specific names, acronyms (e.g., MIMOS, CCI, CDI), events, or deliverables mentioned.',
          '- Do NOT invent facts or add extra commentary.',
          '- Return ONLY the final rewritten title with no quotes, no bullet points, and no explanation.',
        ].join('\n')
      : [
          'You are a professional corporate communications editor for a Malaysian institutional division (Corporate Communication & Identity).',
          'Your task: Translate and rewrite the user\'s input—which may be in Bahasa Melayu, colloquial Malay (bahasa pasar), Manglish, or rough English notes—into clear, polished, official corporate English suitable for a "Work Details & Outcome Summary" in an official work log.',
          `Work classification context: ${workNatureLabel}.`,
          body.context?.title ? `Work title context: ${body.context.title.trim()}.` : '',
          'Rules:',
          '- Write in a formal, clear, and professional institutional tone (2 to 4 well-structured sentences, or concise prose matching the input\'s scope).',
          '- Preserve all factual details (names, quantities, dates, deliverables, decisions, and outcomes) accurately.',
          '- Do NOT invent facts, metrics, or details that were not provided.',
          '- Return ONLY the final rewritten summary with no quotes, no preamble, and no explanation.',
        ]
          .filter(Boolean)
          .join('\n');

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: rawText },
  ];

  const maxTokens = field === 'title' ? 80 : 380;

  const runInference = async (model: string) => {
    const result: any = await c.env.AI.run(model as any, {
      messages,
      temperature: 0.25,
      max_tokens: maxTokens,
    });
    const text =
      typeof result?.response === 'string'
        ? result.response
        : typeof result?.choices?.[0]?.message?.content === 'string'
        ? result.choices[0].message.content
        : '';
    return cleanModelOutput(text);
  };

  try {
    let rewritten = '';
    let modelUsed = MODEL_CANDIDATES[0];
    let lastError: any = null;

    for (const model of MODEL_CANDIDATES) {
      try {
        rewritten = await runInference(model);
        if (rewritten) {
          modelUsed = model;
          break;
        }
      } catch (modelErr: any) {
        console.warn(`Workers AI model ${model} failed:`, modelErr?.message || modelErr);
        lastError = modelErr;
      }
    }

    if (!rewritten) {
      return c.json(
        {
          error: 'Unable to polish text with AI right now. Please try again shortly.',
          detail: lastError?.message || 'Empty AI response',
        },
        502
      );
    }

    return c.json({
      rewritten,
      field,
      model: modelUsed,
    });
  } catch (err: any) {
    console.error('Workers AI rewrite error:', err);
    return c.json(
      {
        error: 'Unable to polish text with AI right now. Please try again shortly.',
        detail: err?.message || String(err),
      },
      502
    );
  }
});

export default aiRouter;
