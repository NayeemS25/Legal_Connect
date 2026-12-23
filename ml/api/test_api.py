"""
Test script for the Legal Case Predictor API
Runs local test requests against http://localhost:5000/predict
"""

import urllib.request
import json

BASE_URL = "http://localhost:5000"

def test_health():
    print("[*] Testing GET /health ...")
    req = urllib.request.Request(f"{BASE_URL}/health", method="GET")
    try:
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode())
            print(f"    Status: {resp.status}, Response: {data}")
            assert data.get("status") == "healthy"
    except Exception as e:
        print(f"    Failed: {e}")

def test_predict(case_title, case_text):
    print(f"\n[*] Testing POST /predict: {case_title}")
    payload = json.dumps({"case_text": case_text}).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE_URL}/predict",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    try:
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode())
            pred = data.get("prediction", {})
            print(f"    Predicted Outcome: {pred.get('outcome')}")
            print(f"    Confidence:        {pred.get('confidence') * 100:.2f}%")
            print(f"    Probabilities:     {pred.get('probabilities')}")
    except Exception as e:
        print(f"    Failed: {e}")

if __name__ == "__main__":
    test_health()
    
    test_predict(
        "Acquittal (Allowed)",
        "The prosecution has failed to prove the case beyond reasonable doubt under section 302 IPC. Contradictions exist in eyewitness statements. Procedural violations vitiate the trial. The petition is ALLOWED and appellant acquitted."
    )
    
    test_predict(
        "Conviction (Dismissed)",
        "Accused voluntary confession corroborated by CCTV footage and forensic evidence under section 379 IPC. Eyewitness testimonies confirm guilt beyond doubt. Appeal DISMISSED and conviction upheld."
    )
    
    test_predict(
        "Reduced Sentence (Partial)",
        "While findings of guilt are sustained under section 420 IPC, mitigating circumstances warrant reduced imprisonment from 5 years to 2 years. The appeal succeeds PARTIALLY."
    )
