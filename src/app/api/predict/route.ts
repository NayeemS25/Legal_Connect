import { NextResponse } from 'next/server';
import { UserError, handleError, readRequest } from '@/lib/server/request';

const MAX_TEXT_LENGTH = 10_000;

/** POST /api/predict - signed-in users only. Body: { caseText: string } */
export async function POST(request: Request) {
  try {
    const { body: { caseText } } = await readRequest(request, 'predict', 10);
    if (typeof caseText !== 'string' || !caseText.trim()) throw new UserError('Case text is required.');
    if (caseText.length > MAX_TEXT_LENGTH) {
      throw new UserError(`Case text must be under ${MAX_TEXT_LENGTH} characters.`, 413);
    }

    let response: Response;
    try {
      response = await fetch(`${process.env.PYTHON_API_URL || 'http://localhost:5000'}/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': process.env.PREDICT_API_KEY ?? '',
        },
        body: JSON.stringify({ case_text: caseText }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`Prediction service returned ${response.status}`);
    } catch (error) {
      console.error('Prediction error:', error);
      throw new UserError('The prediction service is unavailable. Please try again later.', 503);
    }
    return NextResponse.json(await response.json());
  } catch (error) {
    return handleError(error);
  }
}
