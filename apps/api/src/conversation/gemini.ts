// Gemini pela Interactions API, com `fetch`. A chave vai só no cabeçalho.
import { conversationAnswerSchema, conversationSummaryResponseSchema } from '@fluengo/contracts';
import { z } from 'zod';
import { summaryFields, summaryPrompt, turnFields, turnPrompt } from './prompt.ts';
import { ProviderFailure, type ConversationInput, type ConversationProvider } from './provider.ts';

const url = 'https://generativelanguage.googleapis.com/v1beta/interactions';

const responseSchema = z.object({
  status: z.literal('completed'),
  steps: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    }),
  ),
});

interface Node {
  $schema?: unknown;
  description?: string;
  properties?: Record<string, Node>;
  items?: Node;
}

/** O esquema do contrato, com a descrição (e o idioma) de cada campo. */
function jsonSchema(schema: z.ZodType, fields: Record<string, string>) {
  const full = z.toJSONSchema(schema) as Node;
  delete full.$schema;
  for (const [path, description] of Object.entries(fields)) {
    let node = full;
    // Uma lista no caminho é atravessada até o item.
    for (const name of path.split('.')) node = (node.items ?? node).properties![name]!;
    node.description = description;
  }
  return full;
}

export function geminiProvider(options: {
  key: string;
  model: string;
  send?: typeof fetch;
}): ConversationProvider {
  const send = options.send ?? fetch;

  async function ask(
    instruction: string,
    { messages }: ConversationInput,
    schema: Node,
    signal: AbortSignal,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await send(url, {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': options.key },
        body: JSON.stringify({
          model: options.model,
          // Sem isto o Google guarda a interação para consulta posterior.
          store: false,
          system_instruction: instruction,
          // As falas vão como dado, em JSON, e nunca dentro das instruções.
          input: JSON.stringify({ conversation: messages }),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
          generation_config: { thinking_level: 'minimal', max_output_tokens: 1200 },
        }),
      });
    } catch {
      throw new ProviderFailure('unavailable');
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ProviderFailure(response.status === 429 ? 'limit' : 'unavailable', response.status);
    }
    try {
      const { steps } = responseSchema.parse(await response.json());
      const text = steps
        .filter((step) => step.type === 'model_output')
        .flatMap((step) => step.content ?? [])
        .map((part) => (part.type === 'text' ? (part.text ?? '') : ''))
        .join('');
      return JSON.parse(text) as unknown;
    } catch {
      throw new ProviderFailure('unavailable');
    }
  }

  return {
    turn: (input, signal) =>
      ask(
        turnPrompt(input),
        input,
        jsonSchema(conversationAnswerSchema, turnFields(input)),
        signal,
      ),
    summary: (input, signal) =>
      ask(
        summaryPrompt(input),
        input,
        jsonSchema(conversationSummaryResponseSchema, summaryFields(input)),
        signal,
      ),
  };
}
