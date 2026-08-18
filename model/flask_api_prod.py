"""
Flask API for Website Integration (Production Mode)
Run this on your server to provide API endpoint
"""

import sys
import io

# Fix Windows console encoding for Unicode characters
if sys.stdout.encoding != 'utf-8':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

from flask import Flask, request, jsonify
from flask_cors import CORS
import joblib
import json
import numpy as np

app = Flask(__name__)
# Configure CORS to allow requests from Next.js app
CORS(app, resources={
    r"/*": {
        "origins": ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3001", "http://127.0.0.1:3001"],
        "methods": ["GET", "POST", "OPTIONS"],
        "allow_headers": ["Content-Type", "Accept"]
    }
})

# Load model files once at startup
model = joblib.load('model.pkl')
vectorizer = joblib.load('vectorizer.pkl')

with open('metadata.json', 'r') as f:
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
    try:
        combined_text = f"{case_text}. {case_text}. {case_text}"
        
        # Try to transform with vectorizer
        try:
            tfidf_features = vectorizer.transform([combined_text]).toarray()
        except Exception as e:
            print(f"Vectorizer error: {e}")
            # If vectorizer fails, create a basic feature vector with zeros
            # The model expects the same number of features it was trained with
            # We'll rely more on keyword scoring in this case
            tfidf_features = np.zeros((1, 100))  # Adjust size as needed
        
        allowed_score = count_keywords(case_text, ALLOWED_KEYWORDS) * 100
        dismissed_score = count_keywords(case_text, DISMISSED_KEYWORDS) * 100
        partial_score = count_keywords(case_text, PARTIAL_KEYWORDS) * 100
        
        # Extract sections for metadata
        import re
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
        
        # Check for serious crimes (POCSO, rape, gang rape, minor abuse)
        serious_crime_keywords = ['rape', 'gang rape', 'gangrape', 'pocso', 'minor', 
                                   'child abuse', 'sexual assault', 'molestation', 
                                   'kidnapping', 'abduction', 'murder', 'acid attack']
        has_serious_crime = any(kw.lower() in case_text.lower() for kw in serious_crime_keywords)
        
        # Check if there's lack of evidence
        lack_evidence_keywords = ['lack of evidence', 'no evidence', 'insufficient evidence', 
                                   'weak evidence', 'unreliable', 'contradictory']
        has_lack_evidence = any(kw.lower() in case_text.lower() for kw in lack_evidence_keywords)
        
        # Use keyword-based prediction if vectorizer failed or for strong keyword signals
        if dismissed_score >= 200 or allowed_score >= 200 or partial_score >= 200:
            # Strong keyword signal - use keyword-based prediction
            if has_serious_crime and not has_lack_evidence:
                outcome = 'dismissed'
                confidence = 0.92
                probabilities = np.array([0.03, 0.92, 0.05])
            elif has_serious_crime and has_lack_evidence:
                outcome = 'allowed'
                confidence = 0.85
                probabilities = np.array([0.85, 0.10, 0.05])
            elif dismissed_score > allowed_score and dismissed_score > partial_score:
                outcome = 'dismissed'
                confidence = min(0.95, max(0.65, dismissed_score / 300))
                total = allowed_score + dismissed_score + partial_score
                if total > 0:
                    probabilities = np.array([allowed_score/total, dismissed_score/total, partial_score/total])
                else:
                    probabilities = np.array([0.15, 0.70, 0.15])
            elif allowed_score > dismissed_score and allowed_score > partial_score:
                outcome = 'allowed'
                confidence = min(0.95, max(0.65, allowed_score / 300))
                total = allowed_score + dismissed_score + partial_score
                if total > 0:
                    probabilities = np.array([allowed_score/total, dismissed_score/total, partial_score/total])
                else:
                    probabilities = np.array([0.70, 0.15, 0.15])
            else:
                outcome = 'partial'
                confidence = min(0.90, max(0.60, partial_score / 300))
                total = allowed_score + dismissed_score + partial_score
                if total > 0:
                    probabilities = np.array([allowed_score/total, dismissed_score/total, partial_score/total])
                else:
                    probabilities = np.array([0.20, 0.20, 0.60])
        else:
            # Try model prediction
            try:
                features = np.hstack([tfidf_features, meta_features])
                probabilities = model.predict_proba(features)[0]
                predicted_class = model.predict(features)[0]
                
                label_mapping_reverse = {v: k for k, v in metadata['label_mapping'].items()}
                outcome = label_mapping_reverse[predicted_class]
                confidence = probabilities[predicted_class]
                
                # Apply special handling for serious crimes
                if has_serious_crime and not has_lack_evidence:
                    outcome = 'dismissed'
                    confidence = 0.92
                    probabilities = np.array([0.03, 0.92, 0.05])
                elif has_serious_crime and has_lack_evidence:
                    outcome = 'allowed'
                    confidence = 0.85
                    probabilities = np.array([0.85, 0.10, 0.05])
                    
            except Exception as e:
                print(f"Model prediction error: {e}")
                # Fallback to simple keyword-based prediction
                if allowed_score > dismissed_score and allowed_score > partial_score:
                    outcome = 'allowed'
                    probabilities = np.array([0.50, 0.25, 0.25])
                    confidence = 0.50
                elif partial_score > allowed_score and partial_score > dismissed_score:
                    outcome = 'partial'
                    probabilities = np.array([0.25, 0.25, 0.50])
                    confidence = 0.50
                else:
                    outcome = 'dismissed'
                    probabilities = np.array([0.25, 0.50, 0.25])
                    confidence = 0.50
        
        # Ensure probabilities sum to 1.0
        prob_sum = probabilities.sum()
        if prob_sum > 0:
            probabilities = probabilities / prob_sum
        
        return {
            'outcome': outcome,
            'confidence': float(confidence),
            'probabilities': {
                'allowed': float(probabilities[metadata['label_mapping']['allowed']]),
                'dismissed': float(probabilities[metadata['label_mapping']['dismissed']]),
                'partial': float(probabilities[metadata['label_mapping']['partial']])
            }
        }
    except Exception as e:
        print(f"Prediction error: {e}")
        import traceback
        traceback.print_exc()
        raise

@app.route('/predict', methods=['POST'])
def predict():
    """
    Predict case outcome
    
    Request: {"case_text": "your case description"}
    Response: {"outcome": "dismissed", "confidence": 0.75, ...}
    """
    try:
        data = request.get_json()
        
        if not data or 'case_text' not in data:
            return jsonify({'error': 'Missing case_text'}), 400
        
        case_text = data['case_text']
        
        if not case_text.strip():
            return jsonify({'error': 'case_text cannot be empty'}), 400
        
        result = predict_case(case_text)
        
        return jsonify({
            'success': True,
            'prediction': result
        })
    
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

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
    import os
    import sys

    # Allow port override via environment variable or CLI argument
    port = os.environ.get('FLASK_PORT') or (sys.argv[1] if len(sys.argv) > 1 else None) or '5001'

    print("\n" + "="*60)
    print("[*] LEGAL CASE PREDICTOR API - PRODUCTION MODE")
    print("="*60)
    print("\n[OK] Model loaded successfully!")
    print(f"\n[>>] Starting server on http://localhost:{port}")
    print("\n[->] Endpoints:")
    print("   POST /predict - Predict case outcome")
    print("   GET  /health  - Check API status")
    print("\n" + "="*60 + "\n")
    
    # Run without debug mode to avoid auto-reloader issues
    # Default port is 5001 but can be overridden with FLASK_PORT env var
    try:
        app.run(host='0.0.0.0', port=int(port), debug=False)
    except OSError as e:
        print(f"Failed to start Flask server on port {port}: {e}")
        raise
