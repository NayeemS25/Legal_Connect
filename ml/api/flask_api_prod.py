"""
Internal prediction service. Only the Next.js server should call it.

Environment variables:
  PREDICT_API_KEY  shared secret; callers must send it as X-API-Key.
                   Required when HOST is not a loopback address.
  HOST, PORT       default to 127.0.0.1 and 5000
"""

import hmac
import json
import os
import re
from pathlib import Path

import joblib
import numpy as np
from flask import Flask, request, jsonify

MAX_TEXT_LENGTH = 10_000
API_KEY = os.environ.get('PREDICT_API_KEY', '')

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 64 * 1024

BASE_DIR = Path(__file__).resolve().parent

# Load model files once at startup
model = joblib.load(BASE_DIR / 'model.pkl')
vectorizer = joblib.load(BASE_DIR / 'vectorizer.pkl')

with open(BASE_DIR / 'metadata.json', 'r') as f:
    metadata = json.load(f)

# Keywords
ALLOWED_KEYWORDS = [
    'acquitted', 'acquittal', 'exonerated', 'not guilty', 'innocent',
    'illegal detention', 'false evidence', 'wrongful', 'violation of rights',
    'insufficient evidence', 'benefit of doubt', 'procedural lapse',
    'lack of evidence', 'no evidence', 'weak evidence', 'lack', 'absence',
    'unreliable', 'contradictory', 'discrepancies', 'doubt', 'fabricated',
    'planted evidence', 'coerced', 'tortured', 'forced confession'
]

DISMISSED_KEYWORDS = [
    'guilty', 'convicted', 'confession', 'confessed', 'CCTV', 'forensic',
    'eyewitness', 'DNA', 'beyond doubt', 'upheld',
    'confirmed', 'sustained', 'fingerprint', 'recovered', 'testimony',
    'proven', 'established', 'corroborated',
    'rape', 'gang rape', 'gangrape', 'pocso', 'minor', 'sexual assault',
    'sexual harassment', 'molestation', 'kidnapping', 'abduction',
    'murder', 'dowry death', 'acid attack', 'domestic violence',
    'victim statement', 'medical evidence', 'injury marks', 'forcible',
    'against consent', 'criminal intimidation', 'threat'
]

PARTIAL_KEYWORDS = [
    'compensation', 'damages', 'alternative relief', 'conditional',
    'modification', 'remand', 'further inquiry', 'partly allowed'
]

def count_keywords(text, keywords):
    text_lower = text.lower()
    return sum(text_lower.count(kw.lower()) for kw in keywords)

def predict_case(case_text):
    combined_text = f"{case_text}. {case_text}. {case_text}"
    tfidf_features = vectorizer.transform([combined_text]).toarray()
    
    allowed_score = count_keywords(case_text, ALLOWED_KEYWORDS) * 100
    dismissed_score = count_keywords(case_text, DISMISSED_KEYWORDS) * 100
    partial_score = count_keywords(case_text, PARTIAL_KEYWORDS) * 100
    
    # Extract sections for metadata
    sections = re.findall(r'\b(\d+[A-Z]?)\s*IPC\b', case_text, re.IGNORECASE)
    num_sections = len(sections)
    
    # Create metadata features (6 features total)
    meta_features = np.array([[
        num_sections,           # Number of IPC sections
        len(case_text.split()), # Word count
        0,                      # Placeholder for case type
        allowed_score,          # Keyword scores
        dismissed_score,
        partial_score
    ]])
    
    features = np.hstack([tfidf_features, meta_features])
    
    probabilities = model.predict_proba(features)[0]
    predicted_class = model.predict(features)[0]
    
    label_mapping_reverse = {v: k for k, v in metadata['label_mapping'].items()}
    outcome = label_mapping_reverse[predicted_class]
    confidence = probabilities[predicted_class]
    
    return {
        'outcome': outcome,
        'confidence': float(confidence),
        'probabilities': {
            'allowed': float(probabilities[metadata['label_mapping']['allowed']]),
            'dismissed': float(probabilities[metadata['label_mapping']['dismissed']]),
            'partial': float(probabilities[metadata['label_mapping']['partial']])
        }
    }

@app.route('/predict', methods=['POST'])
def predict():
    """
    Predict case outcome
    
    Request: {"case_text": "your case description"}
    Response: {"outcome": "dismissed", "confidence": 0.75, ...}
    """
    if API_KEY and not hmac.compare_digest(
        request.headers.get('X-API-Key', '').encode(), API_KEY.encode()
    ):
        return jsonify({'success': False, 'error': 'Unauthorized'}), 401

    data = request.get_json(silent=True)
    case_text = data.get('case_text') if isinstance(data, dict) else None
    if not isinstance(case_text, str) or not case_text.strip():
        return jsonify({'success': False, 'error': 'case_text must be non-empty text'}), 400
    if len(case_text) > MAX_TEXT_LENGTH:
        return jsonify({'success': False, 'error': 'case_text is too long'}), 413

    try:
        return jsonify({'success': True, 'prediction': predict_case(case_text)})
    except Exception:
        app.logger.exception('Prediction failed')
        return jsonify({'success': False, 'error': 'Prediction failed'}), 500

@app.route('/', methods=['GET'])
def home():
    """Welcome page"""
    return jsonify({
        'message': 'Legal Case Outcome Predictor API',
        'status': 'running',
        'endpoints': {
            'POST /predict': 'Predict case outcome',
            'GET /health': 'Check API health'
        },
        'usage': 'POST to /predict with {"case_text": "your case details"}'
    })

@app.route('/health', methods=['GET'])
def health():
    """Check if API is running"""
    return jsonify({'status': 'healthy', 'model': 'loaded'})

if __name__ == '__main__':
    host = os.environ.get('HOST', '127.0.0.1')
    port = int(os.environ.get('PORT', '5000'))
    if host not in ('127.0.0.1', 'localhost', '::1') and not API_KEY:
        raise SystemExit('Set PREDICT_API_KEY before exposing this service on a network.')
    print(f'Prediction service running on http://{host}:{port}')
    app.run(host=host, port=port, debug=False)
