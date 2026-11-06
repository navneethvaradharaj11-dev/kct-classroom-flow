import type { KnowledgeItem } from "./types";

export const kctCampusLifeKnowledge: KnowledgeItem[] = [
  {
    id: "kb-kct-campus-heritage",
    title: "Kumaraguru College of Technology (KCT) Heritage & Campus Life",
    category: "General",
    summary:
      "History, vision, campus infrastructure, and autonomous status of Kumaraguru College of Technology, Coimbatore.",
    content:
      "Kumaraguru College of Technology (KCT) is an autonomous engineering institution affiliated with Anna University, located in Saravanampatti, Coimbatore, Tamil Nadu, India:\n" +
      "• Founded: Established in 1984 under the aegis of the Ramanandha Adigalar Foundation, founded by the visionary philanthropist Arutchelvar Dr. N. Mahalingam.\n" +
      "• Motto: 'Character is Life' (ஒழுக்கமே உயிர்).\n" +
      "• Accreditation: Accredited with NAAC A++ Grade, with NBA-accredited undergraduate engineering programs.\n" +
      "• Innovation Hubs: KCT Garage (student automotive and makerspace), FORGE Innovation Accelerator, and C-Cube (Kumaraguru Centre for Industrial Research).\n" +
      "• Campus Ecosystem: Spans over 150 serene green acres featuring the iconic Mahalingam Vigyan Bhavan, D-Block auditorium, open-air amphitheater, and high-tech sports facilities.\n\n" +
      "KCT PULSE was built in alignment with KCT's commitment to pedagogical innovation and progressive technological adoption.",
    keywords: [
      "kct",
      "kumaraguru",
      "kumaraguru college of technology",
      "coimbatore",
      "saravanampatti",
      "mahalingam",
      "arutchelvar",
      "character is life",
      "anna university",
      "autonomous",
      "campus",
      "history",
      "motto",
    ],
    suggestedQuestions: [
      "What is the motto of KCT?",
      "When was Kumaraguru College of Technology founded?",
      "Where is KCT located?",
    ],
    relatedTopics: ["kb-platform-overview", "kb-project-leadership"],
  },
  {
    id: "kb-kct-domain-security-policy",
    title: "Institutional Domain Policy (@kct.ac.in)",
    category: "Security",
    summary:
      "Why faculty sign-in is strictly limited to verified @kct.ac.in institutional accounts.",
    content:
      "To safeguard academic integrity and prevent unauthorized access to classroom controls, KCT PULSE enforces strict institutional identity rules:\n" +
      "• Faculty & Staff: Must authenticate using an authorized Google Workspace or Microsoft account with the `@kct.ac.in` domain extension.\n" +
      "• Non-KCT Accounts: Personal Gmail (`@gmail.com`), Yahoo, or external domain accounts are automatically denied access with a clear security notice.\n" +
      "• Students: Do NOT require `@kct.ac.in` accounts or app logins. Students join dynamically by entering a 6-character session PIN or scanning a projector QR code on any device.\n" +
      "• Inactivity Protection: Faculty sessions automatically time out after 30 minutes of inactivity for workstation security in lecture halls.",
    keywords: [
      "email policy",
      "kct email",
      "kct ac in",
      "domain restriction",
      "institutional login",
      "google sign in",
      "microsoft sign in",
      "why kct email",
      "unauthorized domain",
    ],
    suggestedQuestions: [
      "Can I log in with a personal Gmail account?",
      "Why is @kct.ac.in required for faculty?",
      "Do students need an institutional email to join?",
    ],
    relatedTopics: ["kb-login-authentication", "kb-privacy-security"],
  },
];

