/**
 * Dynamic Government Authority Response Templates (RoadSense Civic Desk).
 *
 * Implements:
 * - Varied, authentic administrative response formats for official replies.
 * - Dynamic parameter injection (Report ID, time, department).
 * - Clear identification of official action initiated.
 */

export interface AuthorityResponseTemplate {
  id: string;
  title: string;
  badge: string;
  generateBody: (reportId: string, authorityName?: string) => string;
}

export const AUTHORITY_RESPONSE_TEMPLATES: AuthorityResponseTemplate[] = [
  {
    id: 'acknowledgment_inspection',
    title: 'Inspection Scheduled',
    badge: '🔍 Site Inspection',
    generateBody: (reportId: string, authorityName = 'Road Infrastructure Wing') =>
      `Official Grievance Acknowledgment (Ref: ${reportId}):\n` +
      `Your complaint regarding visible road surface damage has been registered with the ${authorityName}.\n\n` +
      `A field inspection by the designated Junior Engineer (Roads) has been requisitioned within 48 working hours. ` +
      `Remedial patchwork and bituminous leveling will be undertaken following on-site assessment.`,
  },
  {
    id: 'work_order_issued',
    title: 'Work Order Issued',
    badge: '📋 Work Order',
    generateBody: (reportId: string, authorityName = 'Municipal Maintenance Division') =>
      `Action Initiated Notice (Ref: ${reportId}):\n` +
      `The photographic evidence and coordinates submitted have been verified by the ${authorityName}.\n\n` +
      `A formal work order for cold/hot-mix bituminous patch repair has been sanctioned and assigned to the sectoral maintenance squad. ` +
      `Cordoning and surface repair is scheduled for execution at the earliest operational window.`,
  },
  {
    id: 'field_verification_resurfacing',
    title: 'Field Verification & Resurfacing',
    badge: '🚜 Resurfacing',
    generateBody: (reportId: string, authorityName = 'Civic Works Division') =>
      `Field Status Update (${authorityName} – Ref: ${reportId}):\n` +
      `Field verification completed at the designated coordinates. Significant asphalt breakup and road cavities confirmed.\n\n` +
      `The road restoration squad has been dispatched with bituminous filling material. Surface leveling and compaction are in progress. ` +
      `Status has been escalated to Action In Progress in the municipal tracking registry.`,
  },
  {
    id: 'divisional_transfer',
    title: 'Jurisdictional Routing',
    badge: '🏛️ Sectoral Routing',
    generateBody: (reportId: string, authorityName = 'Public Works Department (Roads)') =>
      `Inter-Division Transmittal (${authorityName} – Ref: ${reportId}):\n` +
      `Your grievance has been validated within our administrative sector and marked to the Executive Maintenance Division.\n\n` +
      `The Sub-Divisional Officer (SDO) has been instructed to inspect the affected carriageway, evaluate drainage erosion around the defect, ` +
      `and expedite required bituminous patching.`,
  },
  {
    id: 'priority_redressal_registered',
    title: 'Priority Redressal Sanctioned',
    badge: '⚡ Priority Action',
    generateBody: (reportId: string, authorityName = 'Municipal Corporation Mohali') =>
      `High-Priority Civic Record (${authorityName} – Ref: ${reportId}):\n` +
      `Received via the RoadSense citizen reporting network. Due to commuter traffic density on this corridor, a High-Priority tag has been applied.\n\n` +
      `Repair estimates for surface resurfacing have been cleared. Remedial measures will be completed under standard civic service-level timelines.`,
  },
];

/**
 * Retrieve a dynamic authority response by format ID or random permutation.
 */
export function getDynamicAuthorityResponse(
  reportId: string,
  formatId?: string,
  authorityName?: string
): { body: string; formatId: string; title: string } {
  if (formatId) {
    const found = AUTHORITY_RESPONSE_TEMPLATES.find((t) => t.id === formatId);
    if (found) {
      return {
        body: found.generateBody(reportId, authorityName),
        formatId: found.id,
        title: found.title,
      };
    }
  }

  // Pick deterministic or rotating response based on reportId
  let index = 0;
  if (reportId) {
    let hash = 0;
    for (let i = 0; i < reportId.length; i++) {
      hash = (hash << 5) - hash + reportId.charCodeAt(i);
      hash |= 0;
    }
    index = Math.abs(hash) % AUTHORITY_RESPONSE_TEMPLATES.length;
  }
  const selected = AUTHORITY_RESPONSE_TEMPLATES[index] || AUTHORITY_RESPONSE_TEMPLATES[0];
  return {
    body: selected.generateBody(reportId, authorityName),
    formatId: selected.id,
    title: selected.title,
  };
}
