import { NextRequest, NextResponse } from 'next/server';
import { extractDocument, ExtractionError } from '@/lib/extract';
import { runPipeline } from '@/lib/engine/pipeline';
import { DEFAULT_RULES, type RulesConfig } from '@/lib/config/rules';
import { DEFAULT_CAPABILITIES } from '@/lib/config/capabilities';
import type { Capability } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

function fail(message: string, hint: string | undefined, status: number) {
  return NextResponse.json({ error: message, hint }, { status });
}

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail('The upload could not be read.', 'Try the upload again, or use a smaller file.', 400);
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return fail('No file was attached to the request.', 'Choose a PDF, DOCX or TXT and try again.', 400);
  }

  // Config overrides let the Configuration page change engine behaviour without
  // a redeploy. Malformed overrides fall back to defaults rather than erroring.
  let rules: RulesConfig = DEFAULT_RULES;
  let capabilities: Capability[] = DEFAULT_CAPABILITIES;
  const rawRules = form.get('rules');
  const rawCaps = form.get('capabilities');
  const configWarnings: string[] = [];

  if (typeof rawRules === 'string' && rawRules.trim()) {
    try {
      const parsed = JSON.parse(rawRules);
      if (parsed && Array.isArray(parsed.negative) && parsed.scoring) rules = parsed;
      else configWarnings.push('Saved rule configuration was incomplete. Default rules were used.');
    } catch {
      configWarnings.push('Saved rule configuration could not be read. Default rules were used.');
    }
  }
  if (typeof rawCaps === 'string' && rawCaps.trim()) {
    try {
      const parsed = JSON.parse(rawCaps);
      if (Array.isArray(parsed) && parsed.length) capabilities = parsed;
      else configWarnings.push('Saved capability matrix was empty. The default matrix was used.');
    } catch {
      configWarnings.push('Saved capability matrix could not be read. The default matrix was used.');
    }
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const doc = await extractDocument({ name: file.name, buffer });
    const result = await runPipeline(doc, { rules, capabilities });
    result.warnings.push(...configWarnings);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ExtractionError) {
      return fail(err.message, err.hint, 422);
    }
    console.error('Analysis failed:', err);
    const detail = err instanceof Error ? err.message : 'Unknown error';
    return fail(
      'The analysis stopped before it finished.',
      `${detail}. If this repeats, check that ANTHROPIC_API_KEY is set, or clear it to run in deterministic mode.`,
      500,
    );
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    llmConfigured: Boolean(process.env.ANTHROPIC_API_KEY) && process.env.DISABLE_LLM !== 'true',
    model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6',
    rulesVersion: DEFAULT_RULES.version,
    capabilityCount: DEFAULT_CAPABILITIES.length,
  });
}
