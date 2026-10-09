# Streetlight Care — AI Pipeline Specification

## 1. Overview & Philosophy
The AI pipeline in **Streetlight Care** is designed as an advisory assistant to municipal engineers and administrators. 

> **Important Principle**: AI output is an automated decision-support signal, **never** an infallible verdict. Specifically, automated image detection models cannot definitively prove whether an image is physical reality or synthetic. The human administrator remains the ultimate authority for civic verification and maintenance dispatch.

---

## 2. Multi-Stage Pipeline Architecture

```
[Uploaded Image + GPS + Metadata]
              │
              ├───► Stage 1: Streetlight Presence Detection
              │     Checks if image contains a streetlight pole, fixture, or luminaire.
              │
              ├───► Stage 2: Fault Classification & Severity
              │     Categorizes fault (e.g., Outage, Pole Damage, Exposed Wiring)
              │     Assigns severity score [0.0 - 1.0] to prioritize dangerous issues.
              │
              ├───► Stage 3: Duplicate Image & Report Detection
              │     Checks SHA-256 and geographic cluster (reports within 25m within 7 days).
              │
              └───► Stage 4: Authenticity & Suspicion Risk Engine
                    Computes composite risk score based on multi-signal indicators.
```

---

## 3. Authenticity Risk Scoring Signals

The authenticity score is calculated across multiple heuristic and model-driven signals:
1. **Direct Camera Capture vs Gallery Upload**: Verification if captured via direct PWA camera feed or picked from saved gallery.
2. **EXIF & Metadata Integrity**: Timestamp coherency against upload time, camera device indicators.
3. **Geographic Feasibility**: GPS coordinate match with Macche community boundary.
4. **Perceptual Fingerprint / Known Internet Re-use**: Duplicate check against existing reports.
5. **AI Artifact Heuristics**: Edge smoothness, synthetic texture artifacts, and lighting coherence.

### Score Interpretations:
- **Low Risk (0.00 - 0.35)**: Consistent camera capture, valid local GPS, no duplicates.
- **Medium Risk (0.36 - 0.70)**: Missing EXIF or slight distance variance; administrator visual check advised.
- **High Risk (0.71 - 1.00)**: Duplicate image detected, coordinates outside Macche, or synthetic anomaly flags.

Citizens see clear, understandable language explaining their report's verification status without jargon.
