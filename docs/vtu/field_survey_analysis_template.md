# Streetlight Care — Macche Community Field Survey & Analysis Template
**Project**: AI-Assisted Streetlight Fault Reporting and Monitoring System for Macche, Belagavi  
**Institution**: Visvesvaraya Technological University (VTU) Community Project for CSE  
**Target Area**: Ward No. 58 / Macche Village Gram Panchayat, Belagavi, Karnataka  
**Status**: Survey Instrument Formulated — Live Field Data Entry Pending  

---

> [!IMPORTANT]
> **Academic Integrity Notice**:
> In accordance with VTU ethical research guidelines, no survey response counts, percentages, or citizen quotes have been fabricated. This document provides the structured questionnaire instrument, demographic stratification model, and an empirical data-entry template ready to ingest real Google Forms export data.

---

## 1. Survey Objectives & Methodology
The community survey aims to evaluate:
1. Frequency and duration of street lighting outages in residential and transit corridors of Macche.
2. Perceived impact of dark streets on female pedestrian safety, senior citizen mobility, and nighttime theft/crime.
3. Effectiveness of the current traditional grievance mechanism (in-person ward visits, paper registers).
4. Community willingness to report streetlight defects via a mobile-first Progressive Web App (PWA).
5. Resident consent and privacy preferences regarding AI-assisted photograph analysis.

### Target Demographics & Sampling Strategy
- **Target Population**: Residents, shopkeepers, students, and factory workers in Macche industrial and residential zones.
- **Sample Size Target**: 100 to 150 respondents across 5 distinct zones:
  - *Zone A*: Macche Main Road & Bus Stop Corridor (Commercial/Highway)
  - *Zone B*: VTU Extension & Institutional Enclave (Student/Commuter)
  - *Zone C*: Old Village Residential Core (Gaothan / High density)
  - *Zone D*: Macche Industrial Estate Outer Belt (Warehousing/Low footfall)
  - *Zone E*: Rural Transition & Agricultural Outskirts

---

## 2. Standardized Community Questionnaire (Instrument)

### Part A: Demographic Profile
1. **Age Group**: `[ ] 18–25` | `[ ] 26–40` | `[ ] 41–60` | `[ ] 60+`
2. **Gender**: `[ ] Female` | `[ ] Male` | `[ ] Prefer not to disclose`
3. **Primary Occupation**: `[ ] Student` | `[ ] Industrial/Factory Worker` | `[ ] Business/Shop Owner` | `[ ] Homemaker` | `[ ] Other`
4. **Primary Neighborhood / Landmark in Macche**: `[ Text Field ]`

### Part B: Street Lighting Conditions & Safety
5. **How frequently do streetlights fail or remain unlit in your street?**
   - `[ ] Almost every night (Chronic)`
   - `[ ] 2–3 times a week`
   - `[ ] 1–2 times a month`
   - `[ ] Rarely / Never`
6. **How long does it typically take for authorities to repair a broken streetlight?**
   - `[ ] Within 48 hours`
   - `[ ] 3 to 7 days`
   - `[ ] 2 to 4 weeks`
   - `[ ] More than a month`
   - `[ ] Never repaired unless election period`
7. **How does inadequate street lighting affect your daily life? (Multi-select)**
   - `[ ] Fear of walking alone after 8:00 PM`
   - `[ ] Risk of vehicular or two-wheeler accidents on unpaved roads`
   - `[ ] Increased risk of stray animal attacks (dogs/cattle)`
   - `[ ] Threat of burglary or theft around parked vehicles`
   - `[ ] Negatively impacts evening retail business hours`
8. **On a scale of 1 to 5, how safe do women in your household feel walking at night in Macche?**
   - `(1 = Completely Unsafe, 5 = Highly Safe)`

### Part C: Existing Redressal Mechanism vs. Streetlight Care App
9. **Have you ever lodged a formal streetlight complaint with the Belagavi City Corporation / Gram Panchayat?**
   - `[ ] Yes, in person at the ward office`
   - `[ ] Yes, via phone call to local ward corporator/engineer`
   - `[ ] No, did not know where or how to report`
   - `[ ] No, lacked faith that action would be taken`
10. **Would you use a smartphone web app where you take a photo of the broken light and track repairs in real-time?**
    - `[ ] Definitely yes`
    - `[ ] Probably yes`
    - `[ ] Indifferent`
    - `[ ] Unlikely / Prefer phone calls`
11. **Do you consent to automated AI verification of your submitted streetlight photo to filter duplicates and detect broken fixtures?**
    - `[ ] Full Consent`
    - `[ ] Consent if photos remain private and not shared publicly`
    - `[ ] No / Do not trust AI`

---

## 3. Empirical Data-Entry Ledger (Pending Field Response Ingestion)

*Paste raw CSV aggregate values from Google Forms export into this matrix:*

| Metric / Question ID | Survey Question | Response Options | Recorded Responses (N) | Percentage (%) | Interpretation Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Q1** | Age Breakdown | 18–25 / 26–40 / 41–60 / 60+ | `[PENDING]` | `[PENDING]` | Target sample: N ≥ 100 |
| **Q2** | Gender Distribution | Female / Male / Other | `[PENDING]` | `[PENDING]` | Minimum 40% female target |
| **Q5** | Outage Frequency | Chronic / Weekly / Monthly / Rare | `[PENDING]` | `[PENDING]` | Baseline problem severity indicator |
| **Q6** | Municipal Repair Latency | <48h / 1–7d / 1–4wk / >1mo / None | `[PENDING]` | `[PENDING]` | Quantifies SLA failure |
| **Q7** | Safety Impact Drivers | Walking Fear / Accidents / Animals | `[PENDING]` | `[PENDING]` | Qualitative community risk factors |
| **Q8** | Night Safety Score | 1 to 5 (Mean & Std Dev) | `[PENDING]` | `[PENDING]` | Target: Baseline civic safety index |
| **Q9** | Past Complaint History | In-person / Phone / Did not know / Apathy | `[PENDING]` | `[PENDING]` | Identifies grievance barrier |
| **Q10** | PWA Adoption Willingness | Definite / Probable / Indifferent / No | `[PENDING]` | `[PENDING]` | Demand validation for digital app |
| **Q11** | AI Verification Consent | Full / Private Only / Refused | `[PENDING]` | `[PENDING]` | Validates Phase 5 privacy architecture |

---

## 4. Key Qualitative Field Interview Hypotheses (To Be Validated)

1. **Information Asymmetry**: Residents do not know which department owns a specific streetlight pole (HESCOM electricity board vs. Belagavi City Corporation vs. Gram Panchayat).
2. **Accountability Deficit**: When residents report an issue verbally, there is no unique tracking ID, meaning no accountability or SLA tracking exists.
3. **Ghost Resolutions**: In manual paper systems, contractors claim repairs have been completed without photographic before/after proof.
4. **Photographic Verification Demand**: Residents strongly favor receiving an SMS or app update with a "repaired photo" before a ticket is officially closed.

---

## 5. Next Steps for VTU Submission Team
1. Disseminate Google Forms questionnaire link across Macche community WhatsApp groups, local college forums, and ward shops.
2. Conduct 25 in-person paper-based interviews in Kannada and Marathi for senior citizens and non-smartphone users.
3. Export CSV data from Google Forms, calculate descriptive statistics (mean, median, percentages), and populate the data-entry ledger above.
4. Insert final charts into Chapter 4 of the VTU final project report.
