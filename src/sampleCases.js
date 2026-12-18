/**
 * Built-in 30-record benchmark packets for Context War.
 * Includes the exact Nexa / Asha demo case plus adversarial test cases.
 */

function makeFillerRecords(startIdx, count, excludeStudent = "") {
  const templates = [
    "Cafeteria menu updated for Friday placement orientation.",
    "TechClub hackathon registration closes next Wednesday at 5 PM.",
    "Library quiet hours extended during end-semester exams.",
    "OrbitSoft drive requires minimum 8.0 CGPA and 0 active backlogs (Final Policy).",
    "Student Rohan Verma has 6.8 CGPA in semester 6 transcript.",
    "Student Priya Nair has 8.4 CGPA and no active backlogs.",
    "Bus route 4 departs Gate 2 at 7:45 AM for off-campus interviews.",
    "Placement cell dress code reminder: formal attire mandatory for interviews.",
    "Vertex Labs pre-placement talk scheduled in Auditorium B at 2:00 PM.",
    "Student Kabir Singh holds an existing full-time offer from NovaTech.",
    "Hostel Wi-Fi maintenance window on Sunday 1:00 AM - 4:00 AM.",
    "Alumni mentorship signups open for final-year engineering students.",
    "CloudNine Systems drive is open only for CSE, IT, ECE branches.",
    "Student Meera Iyer has 91% attendance in the current semester.",
    "Workshop on resume formatting moved to Seminar Hall 3.",
    "Registrar circular: semester 7 mark sheets will be issued next month.",
    "Student Dev Patel has 1 active backlog in Computer Networks.",
    "Sports complex closed tomorrow morning for track resurfacing.",
    "Mock interview slots are open on the campus portal until Friday.",
    "DataPulse Analytics draft policy proposes 7.5 CGPA (Draft - pending approval).",
    "Parking permits for two-wheelers must be renewed by December 30.",
    "Student Ananya Rao graduated in the batch of 2025.",
    "Career fair booth map published on the student noticeboard.",
    "IT helpdesk ticket #4412 resolved for projector calibration.",
    "Guest lecture on distributed systems by Prof. Menon at 4 PM."
  ];
  const docs = [];
  for (let i = 0; i < count; i++) {
    let text = templates[i % templates.length];
    if (excludeStudent && text.toLowerCase().includes(excludeStudent.toLowerCase())) {
      text = "General campus circular: ID cards must be worn inside placement halls.";
    }
    docs.push({
      id: `D${startIdx + i}`,
      text
    });
  }
  return docs;
}

export const SAMPLE_CASES = [
  {
    id: "nexa-asha-demo",
    label: "Demo: Nexa (Asha)",
    description: "Official Nexa policy vs outdated draft + 26 distractor records.",
    question: "Does Asha qualify for the Nexa placement drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D3", "D5"],
    documents: [
      { id: "D1", text: "Final Policy (Placement Office): Nexa placement drive requires CGPA >= 7.0 and zero active backlogs." },
      { id: "D2", text: "Draft Policy (Tentative): Nexa placement drive requires minimum 7.5 CGPA (Draft, subject to change)." },
      { id: "D3", text: "Official Student Record: Asha has 7.2 CGPA as of semester 6." },
      { id: "D4", text: "WhatsApp rumor: Someone heard Nexa might raise the cutoff to 8.0 CGPA." },
      { id: "D5", text: "Official Registrar Record: Asha has no active backlogs." },
      ...makeFillerRecords(6, 25, "Asha")
    ]
  },
  {
    id: "correction-reversal",
    label: "Correction Reversal",
    description: "Initial backlog record is overturned by an official revaluation correction.",
    question: "Does Vikram qualify for the ApexCloud placement drive?",
    expectedDecision: "eligible",
    expectedEvidence: ["D1", "D3", "D4"],
    documents: [
      { id: "D1", text: "Final Policy: ApexCloud drive requires minimum 7.5 CGPA and zero active backlogs." },
      { id: "D2", text: "Student Record (Old): Vikram has 1 active backlog from semester 5." },
      { id: "D3", text: "Official Correction (Registrar Erratum): Vikram has 0 active backlogs after revaluation, supersedes earlier record." },
      { id: "D4", text: "Official Student Record: Vikram has 7.9 CGPA." },
      { id: "D5", text: "Draft Policy: ApexCloud proposed 8.5 CGPA cutoff (Draft)." },
      ...makeFillerRecords(6, 25, "Vikram")
    ]
  },
  {
    id: "proven-disqualifier",
    label: "Proven Disqualifier",
    description: "Student meets CGPA but holds a prior offer, violating single-offer policy.",
    question: "Does Sneha qualify for the QuantumGrid placement drive?",
    expectedDecision: "ineligible",
    expectedEvidence: ["D1", "D3"],
    documents: [
      { id: "D1", text: "Final Policy: QuantumGrid drive requires 7.0 CGPA, zero active backlogs, and no prior full-time offer." },
      { id: "D2", text: "Official Student Record: Sneha has 8.6 CGPA and 0 active backlogs." },
      { id: "D3", text: "Placement Cell Record: Sneha already holds an offer from ByteWave." },
      { id: "D4", text: "Informal chat: Sneha said she might decline ByteWave later." },
      ...makeFillerRecords(5, 26, "Sneha")
    ]
  },
  {
    id: "conflict-insufficient",
    label: "Conflict / Insufficient",
    description: "Two equal-authority official records disagree on CGPA with no correction.",
    question: "Does Arjun qualify for the Solarix placement drive?",
    expectedDecision: "insufficient_info",
    expectedEvidence: ["D2", "D3"],
    documents: [
      { id: "D1", text: "Final Policy: Solarix drive requires CGPA >= 7.5 and no active backlogs." },
      { id: "D2", text: "Official Department Record: Arjun has 7.8 CGPA." },
      { id: "D3", text: "Official Exam Cell Record: Arjun has 7.1 CGPA." },
      { id: "D4", text: "Official Registrar Record: Arjun has zero active backlogs." },
      ...makeFillerRecords(5, 26, "Arjun")
    ]
  }
];
