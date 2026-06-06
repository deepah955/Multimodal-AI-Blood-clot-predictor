from typing import Dict, Any

class PatientRiskProfiler:
    def __init__(self):
        # Baseline Risk Scoring Rules (Clinical Ruleset)
        self.rules = {
            "age": {
                ">60": 2,
                ">75": 3,
                ">40": 1,
                "<40": 0
            },
            "bmi": {
                ">30": 2,
                ">40": 4,
                ">25": 1,
                "<25": 0
            },
            "smoking_status": {
                "current": 1,
                "former": 0,
                "never": 0
            },
            "recent_surgery": {
                "yes": 3,
                "no": 0
            },
            "cancer_history": {
                "yes": 4,
                "no": 0
            },
            "pregnancy_status": {
                "yes": 2,
                "no": 0
            },
            "previous_clot": {
                "yes": 4,
                "no": 0
            }
        }

    def compute_baseline_risk(self, patient_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Calculates a clinical risk score based on EHR demographic/history data.
        """
        score = 0
        
        # Age
        age = patient_data.get("age", 0)
        if age > 75: score += 3
        elif age > 60: score += 2
        elif age > 40: score += 1
        
        # BMI
        bmi = patient_data.get("bmi", 0)
        if bmi > 40: score += 4
        elif bmi > 30: score += 2
        elif bmi > 25: score += 1
        
        # Other factors
        if patient_data.get("smoking_status") == "current": score += 1
        if patient_data.get("recent_surgery") == "yes": score += 3
        if patient_data.get("cancer_history") == "yes": score += 4
        if patient_data.get("pregnancy_status") == "yes": score += 2
        if patient_data.get("previous_clot") == "yes": score += 4
        
        # Risk Category
        category = "Low"
        if score > 8: category = "High"
        elif score > 4: category = "Moderate"
        
        return {
            "base_risk_score": score,
            "risk_category": category,
            "factors_contributing": [k for k, v in patient_data.items() if v in ["yes", "current"] or (isinstance(v, int) and v > 25)]
        }

# Example usage
if __name__ == "__main__":
    profiler = PatientRiskProfiler()
    patient = {
        "age": 62,
        "bmi": 32,
        "smoking_status": "current",
        "recent_surgery": "yes",
        "cancer_history": "no",
        "previous_clot": "no"
    }
    print("Patient Risk Result:", profiler.compute_baseline_risk(patient))
