from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
import io
import datetime

class ClinicalReportGenerator:
    def __init__(self):
        self.styles = getSampleStyleSheet()
        self.custom_style = ParagraphStyle(
            'CustomStyle',
            parent=self.styles['Normal'],
            fontSize=10,
            leading=12,
            textColor=colors.black
        )

    def generate_patient_report(self, patient_data: dict, prediction_results: dict):
        """
        Creates a clinical-grade PDF report for the healthcare provider.
        """
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter)
        story = []

        # Header
        header_text = f"<b>Multimodal Blood Clot Prediction Report</b>"
        story.append(Paragraph(header_text, self.styles['Title']))
        story.append(Spacer(1, 0.2*inch))
        
        # Date and Patient ID
        story.append(Paragraph(f"Date: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M')}", self.styles['Normal']))
        story.append(Paragraph(f"Patient ID: {patient_data.get('patient_id', 'N/A')}", self.styles['Normal']))
        story.append(Spacer(1, 0.1*inch))
        story.append(Paragraph(f"Name: {patient_data.get('name', 'N/A')}", self.styles['Normal']))
        story.append(Spacer(1, 0.3*inch))

        # Risk Summary Section
        story.append(Paragraph("<b>1. Risk Assessment Summary</b>", self.styles['Heading2']))
        story.append(Spacer(1, 0.1*inch))
        
        risk_score = prediction_results.get("overall_clot_risk", 0)
        risk_color = colors.red if risk_score > 70 else colors.orange if risk_score > 40 else colors.green
        
        summary_data = [
            ["Metric", "Value", "Status"],
            ["Overall Clot Risk", f"{risk_score:.2f}%", "CRITICAL" if risk_score > 75 else "STABLE"],
            ["Estimated Onset Window", f"~{prediction_results.get('risk_timeframe_days', 0)} Days", "ACTION REQUIRED" if risk_score > 40 else "MONITOR"],
            ["Primary Target Location", prediction_results.get("predicted_location", "Unknown"), "REVIEW SCAN"]
        ]
        
        table = Table(summary_data, colWidths=[2*inch, 2*inch, 2*inch])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#e60000")),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.whitesmoke),
            ('GRID', (0, 0), (-1, -1), 1, colors.grey)
        ]))
        story.append(table)
        story.append(Spacer(1, 0.3*inch))

        # Hemodynamic Metrics
        story.append(Paragraph("<b>2. Hemodynamic & CFD Analysis</b>", self.styles['Heading2']))
        story.append(Spacer(1, 0.1*inch))
        metrics = prediction_results.get("simulation_metrics", {})
        
        story.append(Paragraph(f"- Peak Wall Shear Stress: {metrics.get('shear_stress_max', 0):.4f} Pa", self.styles['Normal']))
        story.append(Paragraph(f"- Average Flow Velocity: {metrics.get('velocity_avg', 0):.2f} cm/s", self.styles['Normal']))
        story.append(Paragraph(f"- Stagnation Pockets Detected: {metrics.get('stagnation_pockets', 0)}", self.styles['Normal']))
        story.append(Spacer(1, 0.3*inch))

        # Clinical Recommendation
        story.append(Paragraph("<b>3. AI Clinical Insight</b>", self.styles['Heading2']))
        story.append(Spacer(1, 0.1*inch))
        
        insight = "The multimodal fusion model detects significant turbulence and low-shear stress indices in the vascular segment. Prophylactic anticoagulation protocol is suggested for clinical review." if risk_score > 60 else "No acute thrombus formation risk detected. Continue scheduled monitoring."
        story.append(Paragraph(insight, self.custom_style))

        # Build PDF
        doc.build(story)
        buffer.seek(0)
        return buffer

report_gen = ClinicalReportGenerator()
