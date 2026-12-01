import { jsPDF } from 'jspdf';
import type { AssessmentComputationResult } from '../shared/framework.ts';
import type { PersonalityProfile } from '../shared/profiles64.ts';

export function downloadPersonalityReportPdf(
  profile: PersonalityProfile,
  result: AssessmentComputationResult | null,
  createdAt?: string
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 56;

  const checkSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 56;
    }
  };

  const addHeading = (text: string, size = 13) => {
    checkSpace(28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(15, 23, 42);
    doc.text(text, margin, y);
    y += size + 8;
  };

  const addParagraph = (text: string, size = 10) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      checkSpace(15);
      doc.text(line, margin, y);
      y += 14.5;
    }
    y += 6;
  };

  const addBulletList = (items: string[]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    for (const item of items) {
      const lines = doc.splitTextToSize(`•  ${item}`, maxWidth - 8) as string[];
      for (const line of lines) {
        checkSpace(15);
        doc.text(line, margin + 4, y);
        y += 14.5;
      }
    }
    y += 6;
  };

  // Header Banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(29, 78, 216);
  doc.text('NEURO85 PERSONALITY REPORT', margin, y);
  y += 22;

  doc.setFontSize(22);
  doc.setTextColor(15, 23, 42);
  doc.text(`${profile.archetypeName} (${profile.formattedCode})`, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  const taglineLines = doc.splitTextToSize(profile.tagline, maxWidth) as string[];
  for (const line of taglineLines) {
    doc.text(line, margin, y);
    y += 15;
  }

  y += 4;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const dateLabel = createdAt ? new Date(createdAt).toLocaleDateString() : new Date().toLocaleDateString();
  const metaLine = result
    ? `Cluster: ${profile.clusterName}  ·  Profile Clarity Index: ${result.clarityIndex}%  ·  Generated: ${dateLabel}`
    : `Cluster: ${profile.clusterName}  ·  Reference Profile  ·  Generated: ${dateLabel}`;
  doc.text(metaLine, margin, y);
  y += 14;

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  if (result) {
    addHeading('Six-Dimension Breakdown', 13);
    for (const d of result.dimensions) {
      checkSpace(34);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${d.dimensionName}: ${d.selectedPoleLabel} (${d.selectedPoleCode}) — ${d.clarityBand}`,
        margin,
        y
      );
      y += 14;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `${d.poleALabel} (${d.poleACode}) ${d.poleAPercentage}%   vs.   ${d.poleBLabel} (${d.poleBCode}) ${d.poleBPercentage}%`,
        margin,
        y
      );
      y += 16;
    }
    y += 6;
  }

  addHeading('01. Personality Overview');
  addParagraph(profile.sections.overview);

  addHeading('02. Core Characteristics');
  addBulletList(profile.sections.coreCharacteristics);

  addHeading('03. Natural Strengths');
  addBulletList(profile.sections.naturalStrengths);

  addHeading('04. Potential Challenges');
  addBulletList(profile.sections.potentialChallenges);

  addHeading('05. Decision-Making Tendencies');
  addParagraph(profile.sections.decisionMaking);

  addHeading('06. Communication Preferences');
  addParagraph(profile.sections.communicationPreferences);

  addHeading('07. Social Interaction Tendencies');
  addParagraph(profile.sections.socialInteraction);

  addHeading('08. Learning Preferences');
  addParagraph(profile.sections.learningPreferences);

  addHeading('09. Workplace Behavior');
  addParagraph(profile.sections.workplaceBehavior);

  addHeading('10. Relationship Tendencies');
  addParagraph(profile.sections.relationshipTendencies);

  addHeading('11. Career Environment Preferences');
  addBulletList(profile.sections.careerEnvironments);

  addHeading('12. Personal Development Recommendations');
  addBulletList(profile.sections.developmentRecommendations);

  checkSpace(54);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const disclaimer =
    'Ethical & Psychometric Notice: Neuro85 is designed for self-discovery and educational reflection. Classifications describe behavioral preferences and tendencies, not fixed limitations, clinical diagnoses, or predictive guarantees.';
  const discLines = doc.splitTextToSize(disclaimer, maxWidth) as string[];
  for (const line of discLines) {
    doc.text(line, margin, y);
    y += 12;
  }

  doc.save(`Neuro85-${profile.code}-Report.pdf`);
}
